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

interface Wire { max_tokens: number; reasoning?: unknown; stream?: boolean; messages: Array<{ role: string; content: unknown }> }

describe('a run\'s thinking on the wire', () => {
  const originalFetch = global.fetch;
  const managers: AIResourceManager[] = [];
  let sent: Wire[];
  let refusal: { status: number } | undefined;
  let endpointRows: Array<Record<string, unknown>> | undefined;
  let models: () => Promise<unknown>;
  let endpoints: string[];
  let reply: { content: string; finish_reason: string; reasoning: number; output: number };

  beforeEach(() => {
    OpenRouterModels.clearCache();
    sent = [];
    endpoints = [];
    refusal = undefined;
    endpointRows = undefined;
    models = async () => ({ ok: true, json: async () => ({ data: CATALOG }) });
    reply = { content: 'A report.', finish_reason: 'stop', reasoning: 0, output: 10 };
    global.fetch = jest.fn(async (url: unknown, init?: { body?: unknown }) => {
      if (String(url).endsWith('/models')) { return models(); }
      if (String(url).endsWith('/endpoints')) {
        endpoints.push(String(url));
        return endpointRows ? { ok: true, json: async () => ({ data: { endpoints: endpointRows } }) } : { ok: false };
      }
      const wire = JSON.parse(String(init?.body)) as Wire;
      sent.push(wire);
      if (refusal) {
        return new Response(JSON.stringify({ error: { code: refusal.status, message: 'This request requires more credits.' } }), { status: refusal.status });
      }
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
      options: { maxTokens: 10_000, maxTokensIsSetting: true, ...options }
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

  it('uses the live SubQ context window while respecting its separate completion limit', async () => {
    const subq = 'subquadratic/subq-savant-1.5';
    models = async () => ({ ok: true, json: async () => ({ data: [
      CATALOG[0],
      row(subq, {
        context_length: 4_194_304,
        top_provider: { context_length: 4_194_304, max_completion_tokens: 32_768 },
        reasoning: { mandatory: true, supported_efforts: ['high', 'medium', 'low', 'minimal'], default_effort: 'high' }
      })
    ] }) });
    const request = {
      toolName: 'report',
      systemMessage: 'System',
      userMessage: 'a'.repeat(4_400_000),
      policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: { maxTokens: 10_000 }
    };

    const smaller = await engineFor(ALWAYS);
    await expect(smaller.runInitial(request)).rejects.toMatchObject({ reason: 'context-window-exceeded' });
    expect(sent).toHaveLength(0);

    const larger = await engineFor(subq, { reasoningEffort: 'high' });
    await expect(larger.runInitial(request)).resolves.toMatchObject({ content: 'A report.' });
    expect(sent.map(wire => wire.max_tokens)).toEqual([32_768]);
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

  it('leaves Max Tokens out of that line when the ceiling is the caller\'s own', async () => {
    reply = { content: '', finish_reason: 'length', reasoning: 18_000, output: 18_000 };
    const result = await run(ALWAYS, { maxTokensIsSetting: undefined });
    expect(result.content).toMatch(/Lower its Reasoning in the model picker or choose another model\.$/);
    reply = { content: 'Half a report', finish_reason: 'length', reasoning: 0, output: 10_000 };
    expect((await run(ALWAYS, { maxTokensIsSetting: undefined })).content)
      .toBe('Half a report\n\n---\n\n⚠️ Response truncated. It reached this request’s fixed length limit.');
  });

  it('leaves a cut reply that has words its own notice', async () => {
    reply = { content: 'Half a report', finish_reason: 'length', reasoning: 17_000, output: 18_000 };
    const result = await run(ALWAYS);
    expect(result.replySource).toBe('provider');
    expect(result.content).toMatch(/^Half a report\n\n---\n\n⚠️ Response truncated/);
  });

  describe('after a reply that is still all thinking (addendum 2026-12-22b)', () => {
    const NOTE = '[Note from the app, not a reply: no reply was written to the message above.]';

    it.each([false, true])('keeps the exchange, with the host\'s note where the reply would be (streamed: %s)', async (streamed) => {
      const engine = await engineFor(ALWAYS);
      const options: AgentRunOptions = { maxTokens: 10_000, retainedAssistantContentSanitizer: text => `kept: ${text}`, ...(streamed && { onToken: () => undefined }) };
      reply = { content: '', finish_reason: 'length', reasoning: 18_000, output: 18_000 };
      const first = await engine.runInitial({ toolName: 'jill', systemMessage: 'System', userMessage: 'Does Alice hurry?', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options });
      expect(first).toMatchObject({ replySource: 'host-fallback' });
      expect(engine.getConversationHistoryCounts(first.conversationId!)).toEqual({ messageCount: 2, contextSourceCount: 0 });

      // A model that repeats the note is a provider reply like any other, and is kept as it was written.
      reply = { content: NOTE, finish_reason: 'stop', reasoning: 0, output: 10 };
      const second = await engine.continueConversation({ conversationId: first.conversationId!, userMessage: 'And now?', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options });
      expect(second).toMatchObject({ replySource: 'provider', content: NOTE });
      expect(sent[1].messages.map(({ role, content }) => [role, typeof content === 'string' ? content : JSON.stringify(content)])).toEqual([
        ['system', expect.stringContaining('System')], ['user', expect.stringContaining('Does Alice hurry?')],
        ['assistant', expect.stringContaining(NOTE)], ['user', expect.stringContaining('And now?')]
      ]);
      expect(JSON.stringify(sent[1].messages)).not.toContain('output tokens thinking');

      await engine.continueConversation({ conversationId: first.conversationId!, userMessage: 'Again?', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options });
      expect(JSON.stringify(sent[2].messages)).toContain(`kept: ${NOTE}`);
    });
  });

  describe('a refusal over credits', () => {
    beforeEach(() => { refusal = { status: 402 }; });

    it.each([false, true])('names Reasoning and Max Tokens when the request asked for thinking room, and is sent once (streamed: %s)', async (streamed) => {
      await expect(run(ALWAYS, streamed ? { onToken: () => undefined } : {})).rejects.toMatchObject({
        reason: 'insufficient-credits', reservedThinking: true,
        message: expect.stringMatching(/room for thinking included\. Add credits, or lower the model's Reasoning .* or Max Tokens/)
      });
      expect(sent).toHaveLength(1);
    });

    it('names Reasoning alone when the ceiling is the caller\'s own', async () => {
      const refused = run(ALWAYS, { maxTokensIsSetting: undefined });
      await expect(refused).rejects.toMatchObject({ reservedThinking: true, message: expect.stringMatching(/lower the model's Reasoning in the model picker, and try again\.$/) });
      await expect(refused).rejects.not.toMatchObject({ message: expect.stringContaining('Max Tokens') });
    });

    it('keeps today\'s words when it asked for none', async () => {
      await expect(run(PLAIN)).rejects.toMatchObject({
        reservedThinking: false, message: 'The OpenRouter account or API key has insufficient credits. Add credits and try again.'
      });
    });
  });

  describe('the output limit thinking is trimmed to', () => {
    const endpoint = (max: number, tag: string) => ({ tag, context_length: 1_000_000, max_completion_tokens: max, pricing: { prompt: '0', completion: '0' } });

    it('is the chosen speed\'s own for Fast', async () => {
      endpointRows = [endpoint(128_000, 'a'), endpoint(32_768, 'b/fast')];
      await run(ALWAYS, {}, { serviceTier: 'fast', reasoningEffort: 'high' });
      expect(sent[0].max_tokens).toBe(32_768);
    });

    it('ignores a Fast limit that could not hold the reply itself', async () => {
      endpointRows = [endpoint(128_000, 'a'), endpoint(8_192, 'b/fast'), endpoint(128_000, 'c/fast')];
      await run(ALWAYS, {}, { serviceTier: 'fast', reasoningEffort: 'high' });
      expect(sent[0].max_tokens).toBe(50_000);
    });

    it.each(['standard', undefined])('is the model\'s top one for %s, never its smallest provider\'s, which would leave no room at all', async (serviceTier) => {
      endpointRows = [endpoint(128_000, 'a'), endpoint(4_096, 'tiny')];
      await run(ALWAYS, {}, { ...(serviceTier && { serviceTier }), reasoningEffort: 'high' });
      expect(sent[0].max_tokens).toBe(50_000);
    });
  });
});
