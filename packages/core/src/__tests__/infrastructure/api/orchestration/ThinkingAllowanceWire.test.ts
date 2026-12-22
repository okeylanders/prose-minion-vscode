/**
 * What a run sends for its thinking, over the real manager, engine and client
 * with a fake network (ADR 2026-07-10, addendum 2026-12-22 T1, T3, T5, T7).
 */
/* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire names. */
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import type { AgentRunOptions, CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import { OpenRouterModels } from '@providers/OpenRouterModels';

const ALWAYS = 'test/always';
const CAN_STOP = 'test/can-stop';
const PLAIN = 'test/plain';
const UNLISTED = 'test/unlisted';
const EFFORTS = ['high', 'medium', 'low'];

const row = (id: string, extra: Record<string, unknown>) => ({
  id, context_length: 1_000_000, pricing: { prompt: '0', completion: '0' }, top_provider: { max_completion_tokens: 128_000 }, ...extra
});
const CATALOG = [
  row(ALWAYS, { reasoning: { mandatory: true, supported_efforts: EFFORTS, default_effort: 'high' } }),
  row(CAN_STOP, { reasoning: { mandatory: false, supported_efforts: [...EFFORTS, 'none'], default_effort: 'medium' } }),
  row(PLAIN, { supported_parameters: ['temperature', 'max_tokens'] })
];

interface Wire { max_tokens: number; reasoning?: unknown; stream?: boolean }

describe('a run\'s thinking on the wire', () => {
  const originalFetch = global.fetch;
  const managers: AIResourceManager[] = [];
  let sent: Wire[];
  let models: () => Promise<unknown>;
  let endpoints: string[];
  let reply: { content: string; finish_reason: string; reasoning: number; output: number };

  beforeEach(() => {
    OpenRouterModels.clearCache();
    sent = [];
    endpoints = [];
    models = async () => ({ ok: true, json: async () => ({ data: CATALOG }) });
    reply = { content: 'A report.', finish_reason: 'stop', reasoning: 0, output: 10 };
    global.fetch = jest.fn(async (url: unknown, init?: { body?: unknown }) => {
      if (String(url).endsWith('/models')) { return models(); }
      if (String(url).endsWith('/endpoints')) { endpoints.push(String(url)); return { ok: false }; }
      const wire = JSON.parse(String(init?.body)) as Wire;
      sent.push(wire);
      const usage = { prompt_tokens: 5, completion_tokens: reply.output, total_tokens: 5 + reply.output, completion_tokens_details: { reasoning_tokens: reply.reasoning } };
      if (!wire.stream) {
        return new Response(JSON.stringify({ id: 'r', choices: [{ message: { content: reply.content }, finish_reason: reply.finish_reason }], usage }));
      }
      return new Response([
        `data: ${JSON.stringify({ id: 'r', choices: [{ delta: { content: reply.content }, finish_reason: reply.finish_reason }] })}`,
        `data: ${JSON.stringify({ id: 'r', choices: [], usage })}`, 'data: [DONE]', ''
      ].join('\n\n'), { headers: { 'content-type': 'text/event-stream' } });
    }) as never;
  });
  afterEach(() => {
    global.fetch = originalFetch;
    OpenRouterModels.clearCache();
    managers.splice(0).forEach(manager => manager.dispose());
    jest.useRealTimers();
  });

  async function engineFor(model: string, preference?: Record<string, unknown>) {
    const manager = new AIResourceManager(
      { getGuideRegistry: jest.fn(), getGuideLoader: jest.fn() } as never,
      { getApiKey: async () => 'key' } as never,
      { get: (_section: string, key: string, fallback?: unknown) => key === 'assistantModel' ? model
        : key === 'modelRunPreferences' && preference ? { assistant: { [model]: preference } } : fallback } as never,
      { createProvider: jest.fn() } as never
    );
    managers.push(manager);
    await manager.ensureInitialized();
    return manager.getEngine('assistant')!;
  }
  const run = async (model: string, options: AgentRunOptions = {}, preference?: Record<string, unknown>) =>
    (await engineFor(model, preference)).runInitial({
      toolName: 'report', systemMessage: 'System', userMessage: 'Alice waits.', policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: { maxTokens: 10_000, ...options }
    });

  it.each([
    ['always reasons: its lowest effort, from a catalog nothing had read yet', ALWAYS, undefined, { effort: 'low' }, 18_000],
    ['always reasons, at the effort the writer picked', ALWAYS, { reasoningEffort: 'high' }, { effort: 'high' }, 50_000],
    ['can stop: nothing, with room for its own default', CAN_STOP, undefined, undefined, 26_000],
    ['can stop, and the writer turned it off', CAN_STOP, { reasoningEffort: 'none' }, { effort: 'none' }, 10_000],
    ['does not reason', PLAIN, undefined, undefined, 10_000],
    ['the catalog does not list: nothing, with room for a high default', UNLISTED, undefined, undefined, 50_000]
  ])('for a model that %s', async (_name, model, preference, reasoning, ceiling) => {
    await run(model, {}, preference);
    expect(sent).toHaveLength(1);
    expect(sent[0].reasoning).toEqual(reasoning);
    expect(sent[0].max_tokens).toBe(ceiling);
    // An effort needs only the catalog, so an unreadable endpoint list can't drop it.
    expect(endpoints).toEqual([]);
  });

  it('keeps the effort when the endpoint list a tier needs cannot be read', async () => {
    await run(ALWAYS, {}, { serviceTier: 'fast', reasoningEffort: 'high' });
    expect(endpoints).toHaveLength(1);
    expect(sent[0]).toMatchObject({ reasoning: { effort: 'high' }, max_tokens: 50_000 });
  });

  it('sends a safe request when the catalog wait times out: no effort, and room for a high default', async () => {
    const engine = await engineFor(ALWAYS);
    jest.useFakeTimers();
    global.fetch = Object.assign(jest.fn(((inner) => (url: unknown, init?: { signal?: AbortSignal }) => String(url).endsWith('/models')
      ? new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
      : (inner as (...args: unknown[]) => unknown)(url, init))(global.fetch))) as never;
    const running = engine.runInitial({
      toolName: 'report', systemMessage: 'System', userMessage: 'Alice waits.', policy: AGENT_RUN_POLICIES.assistantWithoutResources, options: { maxTokens: 10_000 }
    });
    await jest.advanceTimersByTimeAsync(7_999);
    expect(sent).toEqual([]);
    await jest.advanceTimersByTimeAsync(1);
    expect(await running).toMatchObject({ content: 'A report.' });
    expect(sent[0].reasoning).toBeUndefined();
    expect(sent[0].max_tokens).toBe(50_000);
  });

  it.each([false, true])('ends at a Stop during the catalog wait, with nothing sent (streamed: %s)', async (streamed) => {
    models = () => new Promise(() => undefined);
    const stop = new AbortController();
    const running = run(ALWAYS, { signal: stop.signal, ...(streamed && { onToken: () => undefined }) });
    await new Promise(resolve => setTimeout(resolve, 5));
    stop.abort();
    expect(await running).toMatchObject({ cancelled: true, content: '' });
    expect(sent).toEqual([]);
  });

  it.each([['none', 10_000], ['low', 18_000]] as const)('sends the effort the writer picked (%s) when nothing can be read', async (effort, ceiling) => {
    models = async () => { throw new Error('offline'); };
    await run(ALWAYS, {}, { reasoningEffort: effort });
    expect(sent[0]).toMatchObject({ reasoning: { effort }, max_tokens: ceiling });
  });

  it('reads the endpoint list for a routed model with a saved tier, whose price needs it', async () => {
    const manager = managers[managers.push(new AIResourceManager(
      {} as never, { getApiKey: async () => undefined } as never,
      { get: (_section: string, key: string, fallback?: unknown) => key === 'modelRunPreferences'
        ? { category: { [`${ALWAYS}:nitro`]: { serviceTier: 'standard' } } } : fallback } as never, {} as never
    )) - 1];
    await manager.captureRunPreferences('category', `${ALWAYS}:nitro`);
    expect(endpoints).toHaveLength(1);
  });

  it('gives a call the time its thinking room needs on top of its own timeout', async () => {
    const timer = jest.spyOn(global, 'setTimeout');
    await run(CAN_STOP, { timeoutMs: 15_000 });
    expect(timer.mock.calls.map(([, delay]) => delay)).toContain(175_000);
    timer.mockRestore();
  });

  it.each([
    ['the output limit leaves thinking no room', 32_000, 8_192, 0],
    ['thinking would take the whole window', 32_000, 128_000, 0.5],
    ['the window is large', 1_000_000, 128_000, 16_000]
  ])('offers a read the room it really has when %s', async (_name, window, limit, thinking) => {
    models = async () => ({ ok: true, json: async () => ({ data: [
      { ...CATALOG[1], context_length: window, top_provider: { max_completion_tokens: limit } }
    ] }) });
    const seen: CapabilityContextWindow[] = [];
    let asked = false;
    const capability = {
      catalog: 'guides', appendContract: async (message: string) => message, stripToolCalls: (text: string) => text,
      inspectRequest: () => asked ? undefined : ((asked = true), { kind: 'request', request: 'read' }),
      fulfill: async (_request: unknown, room: CapabilityContextWindow) => {
        seen.push(room);
        return { evidence: 'Tea.', artifacts: [], deliveredItems: [] };
      }
    };
    await (await engineFor(CAN_STOP)).runInitial({
      toolName: 'report', systemMessage: 'System', userMessage: 'Alice waits.', policy: AGENT_RUN_POLICIES.assistant,
      capability: capability as never, options: { maxTokens: 10_000 }
    });
    const [room] = seen;
    const free = room.contextLength - room.requestTokens - room.headroomTokens - 10_000;
    expect(room.freeInputTokens).toBe(free - Math.floor(thinking < 1 ? free * thinking : thinking));
  });

  it('adds nothing to a caller that owns its reasoning, unless the caller says so', async () => {
    await run(ALWAYS, { reasoning: { effort: 'low' } });
    await run(ALWAYS, { reasoning: { effort: 'low' }, thinkingAllowance: 8_000 });
    expect(sent.map(wire => wire.max_tokens)).toEqual([10_000, 18_000]);
  });

  it('shrinks the allowance to a small window or output limit instead of refusing the request', async () => {
    models = async () => ({ ok: true, json: async () => ({ data: [
      { ...CATALOG[0], context_length: 12_000 },
      { ...CATALOG[1], top_provider: { max_completion_tokens: 16_000 } }
    ] }) });
    await run(ALWAYS);
    await run(CAN_STOP);
    expect(sent[0].max_tokens).toBeGreaterThan(10_000);
    expect(sent[0].max_tokens).toBeLessThan(11_500);
    expect(sent[1].max_tokens).toBe(16_000);
  });

  it.each([false, true])('says so when a reply is all thinking (streamed: %s)', async (streamed) => {
    reply = { content: '', finish_reason: 'length', reasoning: 18_000, output: 18_000 };
    const shown: string[] = [];
    const result = await run(ALWAYS, streamed ? { onToken: token => shown.push(token) } : {});
    expect(result.replySource).toBe('host-fallback');
    expect(result.finishReason).toBe('length');
    expect(result.content).toBe('The model spent 18,000 of its 18,000 output tokens thinking and reached its limit before it wrote a reply. '
      + 'Lower its Reasoning in the model picker, raise Max Tokens in settings, or choose another model.');
    if (streamed) { expect(shown.join('')).toBe(result.content); }
  });

  it('leaves a cut reply that has words its own notice', async () => {
    reply = { content: 'Half a report', finish_reason: 'length', reasoning: 17_000, output: 18_000 };
    const result = await run(ALWAYS);
    expect(result.replySource).toBe('provider');
    expect(result.content).toMatch(/^Half a report\n\n---\n\n⚠️ Response truncated/);
  });
});
