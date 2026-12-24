import * as reasoningFacts from '@providers/ModelReasoningFacts';
import { gzipSync } from 'node:zlib';
import { CadenceService } from '@services/measurement/CadenceService';
import { CadenceSnapshots, type CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { CadenceListenService } from '@services/cadenceListen/CadenceListenService';
import { buildCadenceListenRequest } from '@services/cadenceListen/cadenceListenPrompt';
import { liveCatalogFacts, type PassageSearchCompletion } from '@services/search/passage/PassageSearchPrices';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { ConversationManager } from '@orchestration/ConversationManager';
import { estimateRequestTokens, measureContextWindow } from '@orchestration/RequestContextPreflight';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import * as catalog from '@providers/ModelRunCapabilities';
import { OpenRouterApiError, OpenRouterClient } from '@providers/OpenRouterClient';

const model = 'test/reader';
const sys = 'Private system instructions.';
const text = 'Quillaby waits.';
const record: CadenceSnapshotRecord = {
  id: 'window-snapshot', textIdentity: 'held-text', measurementIdentity: 'held-evidence', text, pronunciationRevision: 'held-settings',
  source: { choice: 'selection', fileName: 'draft.md', startLine: 3, endLine: 3, words: 2, bytes: 15, label: 'draft.md' },
  sentences: [{ id: 'F1:S1', text, start: 0, end: text.length, syllables: 4, stress: '1001',
    words: [{ spelling: 'Quillaby', start: 0, end: 8, stress: '100', origin: 'project' },
      { spelling: 'waits', start: 9, end: 14, stress: '1', origin: 'dictionary' }],
    terminal: 'stressed', sags: [], twin: null, breaths: [{ start: 0, end: text.length, syllables: 4 }], pileups: [] }]
};
const claim = { sentences: ['F1:S1'], measure: 'terminal', moment: 'The visitor waits.', who: 'The visitor',
  stance: 'works-against', reading: 'The ending sounds firm.', suggestion: 'The ending could fall quietly.', line: null };
const frame = (claims: unknown[], sections?: unknown[]) => '===CADENCE_LISTEN_V1===\n' + JSON.stringify({ version: 1, claims, sections }) + '\n===END_CADENCE_LISTEN_V1===';
const reply = { content: frame([claim]), finishReason: 'stop' };
/** Exercise the inclusive Listen boundary with a passage counted and scanned by the free service. */
async function measuredPassage(count: number): Promise<CadenceSnapshotRecord> {
  const text = 'Tea '.repeat(count - 1) + 'tea.';
  const engine = new CadenceService(async () => gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n'), () => ({}));
  const snapshots = new CadenceSnapshots({ cadenceFileMetadata: jest.fn(), captureCadenceSource: () => ({
    text, uriString: 'untitled:passage', fileRevision: 'revision-1', fileName: 'Untitled', version: 1, startLine: 1, endLine: 1,
    startUtf16: 0, endUtf16: text.length, reveal: async () => false, dispose: () => undefined
  }) }, engine);
  try {
    const outcome = await snapshots.measure('activeFile');
    if (outcome.status !== 'measured') { throw new Error('Expected a measurable passage'); }
    return snapshots.lookup(outcome.snapshot.id)!;
  } finally {
    snapshots.dispose();
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(settle => { resolve = settle; });
  return { resolve, promise };
}

const engines: AgentRunEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) { engine.dispose(); }
  jest.restoreAllMocks();
});

function setup() {
  const provider = new OpenRouterClient('test-only', model);
  const send = jest.spyOn(provider, 'createChatCompletion').mockResolvedValue(reply);
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const conversations = new ConversationManager(log);
  const engine = new AgentRunEngine(provider, conversations, undefined, log);
  engines.push(engine);
  let completion: PassageSearchCompletion = { serviceTier: 'fast', requestedServiceTier: 'fast', reasoning: { effort: 'low' } };
  let price: { promptUsdPerToken: number; completionUsdPerToken: number } | undefined = { promptUsdPerToken: 0.01, completionUsdPerToken: 0.02 };
  let held: CadenceSnapshotRecord | undefined = record;
  const snapshots = {
    lookup: jest.fn((id: string) => id === held?.id ? held : undefined),
    isCurrentPronunciation: jest.fn((_id: string) => true),
    measureSuggestedLine: jest.fn(async (_id: string, _line: string) => undefined)
  };
  const manager = { ensureInitialized: jest.fn(async () => undefined), getEngine: jest.fn((): AgentRunEngine | undefined => engine),
    cachedRunPreferences: jest.fn(() => completion) };
  const prompts = { loadPrompts: jest.fn(async () => sys) };
  const prices = { facts: jest.fn(async () => ({ completion, pricing: price })) };
  const service = new CadenceListenService(snapshots, manager, prompts, prices, () => price);
  async function plan() {
    const estimate = await service.plan(record.id);
    if (estimate.status !== 'ready') { throw new Error('Expected a ready plan'); }
    return estimate.plan;
  }
  const press = async () => service.run(await plan(), new AbortController().signal, () => true);
  return { send, log, conversations, engine, manager, service, snapshots, prompts, prices, plan, press,
    hold: (next?: CadenceSnapshotRecord) => { held = next; }, setPrice: (value?: typeof price) => { price = value; },
    setOptions: (value: PassageSearchCompletion) => { completion = value; } };
}

/** An always-reasoning model whose own effort is high, or one that thinks only when asked. */
const factsOf = (mandatory: boolean): reasoningFacts.ModelReasoningFacts => ({
  supported: true, mandatory, efforts: ['low', 'high'], defaultEffort: 'high', takesBudget: false, ...(!mandatory && { defaultEnabled: false })
});

describe('Cadence Listen at the provider boundary', () => {
  it('prices the exact messages, then spends one approval once with the captured completion options', async () => {
    const h = setup();
    const plan = await h.plan();
    expect(h.send).not.toHaveBeenCalled();
    const messages = [{ role: 'system', content: sys }, { role: 'user', content: buildCadenceListenRequest(record) }] as const;
    expect(plan.usd).toBeCloseTo(estimateRequestTokens(messages) * 0.01 + (959 + 2_000) * 0.02);
    expect(Object.keys(plan).sort()).toEqual(['estimatedOutputTokens', 'model', 'planKey', 'snapshotId', 'usd']);
    const press = () => h.service.run(plan, new AbortController().signal, () => true);
    const reading = press();
    expect(await press()).toEqual({ status: 'priceChanged' });
    expect(await reading).toMatchObject({ status: 'read', reading: { model, textIdentity: record.textIdentity, measurementIdentity: record.measurementIdentity, cutoff: false,
      completeClaims: 1, dropped: 0, ignoredFields: 0, claims: [{ evidence: expect.any(String), sentences: ['F1:S1'] }] } });
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.send).toHaveBeenCalledWith(messages, expect.objectContaining({ model, maxTokens: 16_000, serviceTier: 'fast', reasoning: { effort: 'low' } }));
    expect(h.prompts.loadPrompts).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toMatch(/Quillaby|Private system|visitor waits|draft\.md|The ending/);
    expect(h.conversations.getActiveConversationCount()).toBe(0);
  });

  it.each([
    [undefined, false, 8_000, 959], [undefined, true, 48_000, 10_959],
    [{ effort: 'none' }, false, 8_000, 959], [{ effort: 'minimal' }, false, 16_000, 2_959],
    [{ effort: 'medium' }, false, 24_000, 4_959], [{ effort: 'xhigh' }, false, 72_000, 16_959],
    [{ effort: 'max' }, false, 72_000, 16_959], [{ maxTokens: 6144 }, false, 14_144, 2_495]
  ] as const)('prices the effective preference %j with mandatory=%s and preserves it at dispatch', async (reasoning, mandatory, ceiling, typical) => {
    const h = setup();
    jest.spyOn(reasoningFacts, 'getCachedReasoningFacts').mockReturnValue(factsOf(mandatory));
    h.setOptions({ reasoning });
    const plan = await h.plan();
    expect(plan.estimatedOutputTokens).toBe(typical);
    expect(h.send).not.toHaveBeenCalled();
    await h.service.run(plan, new AbortController().signal, () => true);
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.send.mock.calls[0][1]).toMatchObject({ maxTokens: ceiling, reasoning });
  });

  it('uses a mandatory reasoner’s default when stale preferences still request none', async () => {
    const h = setup();
    jest.spyOn(reasoningFacts, 'getCachedReasoningFacts').mockReturnValue(factsOf(true));
    h.setOptions({ reasoning: { effort: 'none' } });
    const plan = await h.plan();
    expect(plan.estimatedOutputTokens).toBe(10_959);
    await h.service.run(plan, new AbortController().signal, () => true);
    expect(h.send.mock.calls[0][1]).toMatchObject({ reasoning: undefined, maxTokens: 48_000 });
  });

  it('sends one non-streaming OpenRouter HTTP request with the selected high effort, tier and combined ceiling', async () => {
    const h = setup();
    h.send.mockRestore();
    h.setOptions({ serviceTier: 'standard', reasoning: { effort: 'high' } });
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter response JSON.
      id: 'test-response', model, choices: [{ message: { role: 'assistant', content: reply.content }, finish_reason: 'stop' }]
    }), { status: 200 }));
    const plan = await h.plan();
    expect(fetch).not.toHaveBeenCalled();
    expect(plan.estimatedOutputTokens).toBe(10_959);
    expect(await h.service.run(plan, new AbortController().signal, () => true)).toMatchObject({ status: 'read' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const wire = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(wire.max_tokens).toBe(48_000);
    expect(wire).toMatchObject({ model, reasoning: { effort: 'high' } });
    expect(wire.stream).toBeUndefined();
  });

  it('bounds request and price by the smaller of the routed output cap and the remaining context, without rejecting a shorter viable reply', async () => {
    const h = setup();
    h.setOptions({ reasoning: { effort: 'high' } });
    const limits = jest.spyOn(catalog, 'getModelRunTokenLimits').mockReturnValue({ output: 1024, context: 2000 });
    const messages = [{ role: 'system', content: sys }, { role: 'user', content: buildCadenceListenRequest(record) }] as const;
    const send = async (expected: number) => {
      const plan = await h.plan();
      expect(plan.estimatedOutputTokens).toBe(expected);
      expect(plan.usd).toBeCloseTo(estimateRequestTokens(messages) * .01 + expected * .02);
      expect(await h.service.run(plan, new AbortController().signal, () => true)).toMatchObject({ status: 'read' });
      expect(h.send.mock.calls.at(-1)?.[1]?.maxTokens).toBe(expected);
    };
    await send(1024);
    limits.mockReturnValue({ output: 1024, context: 700 });
    await send(measureContextWindow(messages, 700, 0).freeInputTokens);
    h.setOptions({ reasoning: { maxTokens: 1024 } });
    expect(await h.service.plan(record.id)).toEqual({ status: 'refused', reason: 'modelLimit' });
    h.setOptions({});
    limits.mockReturnValue({ context: 20 });
    expect(await h.service.plan(record.id)).toEqual({ status: 'refused', reason: 'modelLimit' });
    limits.mockReturnValue({ output: 127 });
    expect(await h.service.plan(record.id)).toEqual({ status: 'refused', reason: 'modelLimit' });
    expect(h.send).toHaveBeenCalledTimes(2);
  });

  it('fits the counted request in a selected Fast endpoint’s 8K context even when its catalog model has 128K', async () => {
    const h = setup();
    OpenRouterModels.clearCache();
    /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter model and endpoint fixtures. */
    const models = [{ id: model, context_length: 128000, top_provider: { max_completion_tokens: 32000 } }];
    const endpoints = [{ service_tier: 'priority', context_length: 8192, max_completion_tokens: 12000 }];
    /* eslint-enable @typescript-eslint/naming-convention */
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async url => new Response(JSON.stringify({
      data: String(url).endsWith('/endpoints') ? { endpoints } : models
    })));
    try {
      await catalog.ensureModelRunCapabilities(model);
      const messages = [{ role: 'system', content: sys }, { role: 'user', content: buildCadenceListenRequest(record) }] as const;
      const available = measureContextWindow(messages, 8192, 0).freeInputTokens;
      const plan = await h.plan();
      expect(h.send).not.toHaveBeenCalled();
      expect(plan.estimatedOutputTokens).toBeLessThanOrEqual(available);
      expect(await h.service.run(plan, new AbortController().signal, () => true)).toMatchObject({ status: 'read' });
      expect(h.send.mock.calls[0][1]).toMatchObject({ maxTokens: available, serviceTier: 'fast' });
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      OpenRouterModels.clearCache();
    }
  });

  it.each([['nitro', 2048], ['floor', 1024]] as const)(
    'bounds the Automatic :%s request, keeps its price unknown, and detects refreshed limits at dispatch', async (suffix, cap) => {
      const h = setup();
      h.send.mockRestore();
      const alias = model + ':' + suffix;
      h.engine.setModel(alias);
      h.setOptions({});
      const prices = liveCatalogFacts(h.log, async () => h.manager.cachedRunPreferences());
      const service = new CadenceListenService(h.snapshots, h.manager, h.prompts, prices);
      OpenRouterModels.clearCache();
      let standardLimit = 6000;
      /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter catalog, endpoint and completion JSON. */
      const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
        if (String(url).endsWith('/chat/completions')) {
          return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply.content }, finish_reason: 'stop' }] }));
        }
        const data = String(url).endsWith('/endpoints') ? { endpoints: [
          { service_tier: 'default', max_completion_tokens: standardLimit },
          { service_tier: 'priority', max_completion_tokens: 2048 },
          { service_tier: 'flex', max_completion_tokens: 1024, quantization: 'fp8' }
        ] } : [{ id: model, context_length: 128000, top_provider: { max_completion_tokens: 8000 }, pricing: { prompt: '.01', completion: '.02' } }];
        return new Response(JSON.stringify({ data }));
      });
      /* eslint-enable @typescript-eslint/naming-convention */
      const chatRequests = () => fetch.mock.calls.filter(([url]) => String(url).endsWith('/chat/completions'));
      try {
        await catalog.ensureModelRunCapabilities(alias);
        const estimate = await service.plan(record.id);
        if (estimate.status !== 'ready') { throw new Error('Expected an Automatic plan'); }
        expect(estimate.plan.usd).toBeUndefined();
        expect(chatRequests()).toHaveLength(0);
        expect(await service.run(estimate.plan, new AbortController().signal, () => true)).toMatchObject({ status: 'read' });
        expect(chatRequests()).toHaveLength(1);
        const request = JSON.parse(String(chatRequests()[0][1]?.body));
        expect(request.model).toBe(alias);
        expect(request.max_tokens).toBe(cap);
        expect(request.service_tier).toBeUndefined();

        const second = await service.plan(record.id);
        if (second.status !== 'ready') { throw new Error('Expected a second Automatic plan'); }
        const run = h.engine.runInitial.bind(h.engine);
        jest.spyOn(h.engine, 'runInitial').mockImplementationOnce(async input => {
          standardLimit = 512;
          OpenRouterModels.clearCache();
          await catalog.ensureModelRunCapabilities(alias);
          return run(input);
        });
        expect(await service.run(second.plan, new AbortController().signal, () => true)).toEqual({ status: 'priceChanged' });
        expect(chatRequests()).toHaveLength(1);
        expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/endpoints'))).toHaveLength(2);
      } finally {
        OpenRouterModels.clearCache();
      }
    }
  );

  it.each(['context', 'output'] as const)('requotes when the selected route’s %s limit changes between the quote and the press', async kind => {
    const h = setup();
    const limit = jest.spyOn(catalog, 'getModelRunTokenLimits').mockReturnValue({ output: 9000, context: 128000 });
    const plan = await h.plan();
    limit.mockReturnValue({ output: 9000, context: 128000, [kind]: 2048 });
    expect(await h.service.run(plan, new AbortController().signal, () => true)).toEqual({ status: 'priceChanged' });
    expect(h.send).not.toHaveBeenCalled();
  });

  it('delivers passage-level sections with the validated finding ordinals', async () => {
    const h = setup();
    const verdict = { kind: 'verdict', text: 'The firm ending holds the visitor in place.', claims: [2] };
    h.send.mockResolvedValueOnce({ content: frame([{ ...claim, sentences: ['absent'] }, claim], [verdict]), finishReason: 'stop' });
    expect(await h.press()).toMatchObject({ status: 'read', reading: {
      dropped: 1, claims: [expect.objectContaining({ sentences: ['F1:S1'] })], sections: [{ ...verdict, claims: [1] }]
    } });
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('returns omission reasons without echoing rejected prose (kept report: %s)', async keepVerdict => {
    const h = setup();
    const kept = { kind: 'verdict', sentences: ['F1:S1'], text: 'The visitor waits.' };
    const missing = { kind: 'weight', sentences: ['not-a-measured-id'], text: 'Unverified private prose.' };
    h.send.mockResolvedValueOnce({ content: frame([], keepVerdict ? [kept, missing] : [missing]), finishReason: 'stop' });
    const result = await h.press();
    const diagnostics = { droppedSections: 1, sectionOmissions: [{ kind: 'weight', reason: 'invalidSentence' }] };
    expect(result).toMatchObject(keepVerdict ? { status: 'read', reading: diagnostics } : { status: 'failed', reason: 'allInvalid', ...diagnostics });
    expect(JSON.stringify(result)).not.toMatch(/Unverified private prose|not-a-measured-id/);
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it('scales the quoted reply with the frozen passage and bounds the estimate independently of the generation limit', async () => {
    const h = setup();
    h.setOptions({ reasoning: { effort: 'none' } });
    const quote = async (words: number, sentenceCount: number) => {
      h.hold({ ...record, source: { ...record.source, words }, sentences: Array(sentenceCount).fill(record.sentences[0]) });
      return (await h.plan()).estimatedOutputTokens;
    };
    const short = await quote(30, 2);
    expect(await quote(300, 2)).toBeGreaterThan(short);
    expect(await quote(30, 6)).toBeGreaterThan(short);
    expect(await quote(1500, 150)).toBe(4200);
    expect(h.send).not.toHaveBeenCalled();
  });

  it('refuses missing credentials, expired or changed snapshots, and 1,501 words without any call; 1,500 can run with no listed price', async () => {
    const h = setup();
    h.hold(undefined);
    expect(await h.service.plan(record.id)).toMatchObject({ reason: 'expired' });
    const long = await measuredPassage(1501);
    h.hold(long);
    expect(await h.service.plan(long.id)).toMatchObject({ reason: 'tooLong' });
    expect(h.manager.ensureInitialized).not.toHaveBeenCalled();
    const atLimit = await measuredPassage(1500);
    h.hold(atLimit);
    h.snapshots.isCurrentPronunciation.mockReturnValueOnce(false);
    expect(await h.service.plan(atLimit.id)).toMatchObject({ reason: 'pronunciationsChanged' });
    h.manager.getEngine.mockReturnValueOnce(undefined);
    expect(await h.service.plan(atLimit.id)).toMatchObject({ reason: 'noKey' });
    expect(h.prompts.loadPrompts).not.toHaveBeenCalled();
    expect(h.send).not.toHaveBeenCalled();
    h.setPrice(undefined);
    const estimate = await h.service.plan(atLimit.id);
    if (estimate.status !== 'ready') { throw new Error('Expected a plan at the inclusive limit'); }
    const plan = estimate.plan;
    expect(plan.usd).toBeUndefined();
    expect(await h.service.run(plan, new AbortController().signal, () => true)).toMatchObject({ status: 'read' });
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it.each(['model', 'effective tier', 'reasoning', 'price', 'pronunciations', 'snapshot', 'credential', 'surface'] as const)(
    'rechecks %s before dispatch and sends nothing on drift', async change => {
      const h = setup();
      const plan = await h.plan();
      if (change === 'model') { h.engine.setModel('test/changed'); }
      if (change === 'effective tier') { h.setOptions({ serviceTier: 'standard', requestedServiceTier: 'fast', reasoning: { effort: 'low' } }); }
      if (change === 'reasoning') { h.setOptions({ serviceTier: 'fast', requestedServiceTier: 'fast', reasoning: { effort: 'high' } }); }
      if (change === 'price') { h.setPrice({ promptUsdPerToken: 0.02, completionUsdPerToken: 0.02 }); }
      if (change === 'pronunciations') { h.snapshots.isCurrentPronunciation.mockReturnValue(false); }
      if (change === 'snapshot') { h.hold(undefined); }
      if (change === 'credential') { h.engine.detachProvider(); }
      expect(await h.service.run(plan, new AbortController().signal, () => change !== 'surface')).toEqual({ status: 'priceChanged' });
      expect(h.send).not.toHaveBeenCalled();
    });

  it('rechecks the approved preferences at the true provider boundary after engine admission', async () => {
    const h = setup();
    const plan = await h.plan();
    const run = h.service.run(plan, new AbortController().signal, () => true);
    h.engine.setModel('test/replaced-before-send');
    expect(await run).toEqual({ status: 'priceChanged' });
    expect(h.send).not.toHaveBeenCalled();
  });

  it.each([
    ['fast', 'unsupported'], ['economy', 'capacity']
  ] as const)('reports a withheld Standard fallback after one priced %s request', async (tier, refusal) => {
    const h = setup();
    h.setOptions({ serviceTier: tier, requestedServiceTier: tier });
    h.send.mockRejectedValueOnce(new OpenRouterApiError('private rejected reply', 400, undefined, undefined, refusal));
    expect(await h.press()).toEqual({ status: 'failed', reason: 'tierFallback' });
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.send.mock.calls[0][1]?.serviceTier).toBe(tier);
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toContain('private rejected reply');
  });

  it.each([
    [600, 'reasoningCutoff'],
    [0, 'cutoffEmpty'],
    [undefined, 'cutoffEmpty']
  ] as const)('diagnoses an empty length stop using reported reasoning usage (%s)', async (reasoningTokens, reason) => {
    const h = setup();
    h.send.mockResolvedValueOnce({ content: '', finishReason: 'length', reasoningTokens });
    expect(await h.press()).toEqual({ status: 'failed', reason });
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it('reports a provider failure when no tier fallback was offered', async () => {
    const h = setup();
    h.send.mockRejectedValueOnce(new OpenRouterApiError('private server error', 503));
    expect(await h.press()).toEqual({ status: 'failed', reason: 'provider' });
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it.each(['stop', 'retire'] as const)('signals the actual provider on %s and withholds a late response', async action => {
    const h = setup();
    const accepted = deferred<AbortSignal>();
    const late = deferred<typeof reply>();
    h.send.mockImplementationOnce(async (_messages, options) => { accepted.resolve(options!.signal!); return late.promise; });
    const controller = new AbortController();
    const run = h.service.run(await h.plan(), controller.signal, () => true);
    const signal = await accepted.promise;
    if (action === 'stop') { controller.abort(); } else { h.engine.detachProvider(); }
    expect(signal.aborted).toBe(true);
    late.resolve(reply);
    expect(await run).toEqual(action === 'stop' ? { status: 'stopped' } : { status: 'failed', reason: 'keyChanged' });
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.snapshots.measureSuggestedLine).not.toHaveBeenCalled();
    expect(h.conversations.getActiveConversationCount()).toBe(0);
  });

  it('checks credential retirement again after the asynchronous host scan of a suggested line', async () => {
    const h = setup();
    h.send.mockResolvedValueOnce({ content: frame([{ ...claim, line: 'The visitor pauses.' }]), finishReason: 'stop' });
    const scanning = deferred<void>();
    const finish = deferred<undefined>();
    h.snapshots.measureSuggestedLine.mockImplementationOnce(async () => { scanning.resolve(); return finish.promise; });
    const run = h.press();
    await scanning.promise;
    h.engine.detachProvider();
    finish.resolve(undefined);
    expect(await run).toEqual({ status: 'failed', reason: 'keyChanged' });
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it('rechecks the measurement while loading prompt resources and prices', async () => {
    const h = setup();
    const prompted = deferred<void>();
    const late = deferred<string>();
    h.prompts.loadPrompts.mockImplementationOnce(async () => { prompted.resolve(); return late.promise; });
    const pending = h.service.plan(record.id);
    await prompted.promise;
    h.hold(undefined);
    late.resolve(sys);
    expect(await pending).toEqual({ status: 'refused', reason: 'expired' });
    expect(h.send).not.toHaveBeenCalled();
  });

  it('keeps only clean codec outcomes and host evidence; a provider cutoff preserves completed claims', async () => {
    const h = setup();
    h.send.mockResolvedValueOnce({ content: 'unreadable private rejection', finishReason: 'stop' });
    expect(await h.press()).toEqual({ status: 'failed', reason: 'unreadable' });
    h.send.mockResolvedValueOnce({ content: frame([{}]), finishReason: 'stop' });
    expect(await h.press()).toEqual({ status: 'failed', reason: 'allInvalid' });
    h.send.mockResolvedValueOnce({ content: frame([]), finishReason: 'length' });
    expect(await h.press()).toEqual({ status: 'failed', reason: 'cutoffEmpty' });
    const truncated = '===CADENCE_LISTEN_V1===\n{"version":1,"claims":[' +
      JSON.stringify({ ...claim, fabricated: 'Sensitive unknown' }) + ',{},{"reading":"unfinished';
    h.send.mockResolvedValueOnce({ content: truncated, finishReason: 'length' });
    const outcome = await h.press();
    expect(outcome).toMatchObject({ status: 'read', reading: { model, dropped: 1, completeClaims: 2, ignoredFields: 1, cutoff: true } });
    expect(JSON.stringify(outcome)).not.toMatch(/fabricated|Sensitive unknown|unfinished|droppedByReason/);
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toMatch(/unreadable private|Sensitive unknown|Quillaby|Private system/);
    expect(h.send).toHaveBeenCalledTimes(4);
    expect(h.conversations.getActiveConversationCount()).toBe(0);
  });
});
