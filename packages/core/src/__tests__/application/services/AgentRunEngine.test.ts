import {
  AgentRunEngine,
  inferenceCallsFromError,
  AgentRunUnavailableError
} from '@orchestration/AgentRunEngine';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { AgentCapability, CapabilityContextWindow, RunPolicy } from '@orchestration/AgentRunContracts';
import { measureContextWindow } from '@orchestration/RequestContextPreflight';
import { wrapAgentFetchedArtifactEvidence } from '@/utils/workshopPromptFrames';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ConversationManager } from '@orchestration/ConversationManager';
import { ResourceRequestGate } from '@orchestration/capabilities/ResourceRequestGate';
import { ResourceReadRequest } from '@orchestration/ResourceReadXmlCodec';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { OpenRouterApiError, OpenRouterClient } from '@providers/OpenRouterClient';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { sanitizeWorkshopReplyForRetention } from '@/utils/workshopReplyControls';
import { WORKSHOP_REPLY_SPLIT_MARKER } from '@/utils/workshopReplyParts';

const stream = async function* (tokens: string[], usage = { promptTokens: 3, completionTokens: 2, totalTokens: 5 }) {
  for (const token of tokens) {
    yield { token, done: false };
  }
  yield { token: '', done: true, usage, finishReason: 'stop' };
};

/**
 * A non-streaming provider turn the test resolves by hand, so a run can be
 * held in flight while the between-run replacement guard is probed
 * (ADR 2026-07-20).
 */
const deferredTurn = () => {
  let resolve!: (value: { content: string; finishReason?: string }) => void;
  const promise = new Promise<{ content: string; finishReason?: string }>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

const GUIDE_REQUEST = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
const PERSONA_REQUEST = '<prose-minion-tool-call name="dictionary.lookup"><word>liminal</word><context>threshold</context><purpose>tone</purpose></prose-minion-tool-call>';

// The mock delegates inspection to the production gate with a one-guide
// allowlist, mirroring GuideCapability, so these engine tests exercise the
// real accept/reject contract instead of a simulated one.
const guideGate = new ResourceRequestGate({
  catalogLabel: 'craft-guide',
  nothingLoaded: 'No guides were loaded.',
  finalArtifactLabel: 'the final response',
  evidenceLabel: 'guide'
});
guideGate.setAllowedPaths(['dialogue.md']);

const capability = (): jest.Mocked<AgentCapability<ResourceReadRequest, any>> => ({
  catalog: 'guides',
  appendContract: jest.fn(async message => `${message}\n\nGuide catalog`),
  inspectRequest: jest.fn(candidate => guideGate.inspect(candidate)),
  fulfill: jest.fn(async request => ({
    evidence: `Evidence for ${request.paths.join(', ')}`,
    deliveredItems: [...request.paths],
    artifacts: [{ catalog: 'guides' as const, id: request.paths[0], label: 'Dialogue Tags', category: 'Dialogue', size: 22, reason: 'Requested craft guide' }]
  })),
  stripToolCalls: jest.fn(content => content.includes('<prose-minion-tool-call') ? '' : content.trim()),
  statusMessage: jest.fn(() => 'Loading requested craft guides...'),
  statusTicker: jest.fn(() => 'Dialogue'),
  requestLogSummary: jest.fn(request => `${request.paths.length} path(s): ${request.paths.join(', ')}`),
  invalidRequestInstruction: jest.fn(() => 'The resource request was invalid. Correct it or provide the final response.'),
  limitInstruction: jest.fn(() => 'Produce the response.')
} as unknown as jest.Mocked<AgentCapability<ResourceReadRequest, any>>);

const personaCapability = (fulfill = jest.fn().mockResolvedValue({
  evidence: 'Dictionary evidence',
  deliveredItems: ['dictionary.lookup:success'],
  artifacts: [],
  usage: { promptTokens: 4, completionTokens: 3, totalTokens: 7 }
})): jest.Mocked<AgentCapability<any, any>> => ({
  catalog: 'workshopPersona',
  appendContract: jest.fn(async message => `${message}\n\nWorkshop capability contract`),
  appendTurnContract: jest.fn(async message => `${message}\n\nFresh capability budget for this user turn.`),
  inspectRequest: jest.fn(candidate => candidate === PERSONA_REQUEST
    ? {
        kind: 'request',
        request: {
          capability: 'dictionary.lookup',
          word: 'liminal',
          context: 'threshold',
          purpose: 'tone'
        }
      }
    : { kind: 'none' }),
  fulfill,
  stripToolCalls: jest.fn(content => content.includes('<prose-minion-tool-call') ? '' : content.trim()),
  statusMessage: jest.fn(() => 'Jill is checking the dictionary…'),
  statusTicker: jest.fn(() => 'Dictionary · liminal'),
  requestLogSummary: jest.fn(() => 'word="liminal"'),
  inspectionLogContext: jest.fn(() => 'request=host-request persona=jill'),
  invalidRequestInstruction: jest.fn(() => 'Correct the call or answer without it.'),
  limitInstruction: jest.fn(() => 'Produce the final answer now.')
} as unknown as jest.Mocked<AgentCapability<any, any>>);

describe('AgentRunEngine', () => {
  let client: { createChatCompletion: jest.Mock; createStreamingChatCompletion: jest.Mock; setModel: jest.Mock };
  let conversations: ConversationManager;
  let engine: AgentRunEngine;
  let statusCallback: jest.Mock;

  beforeEach(() => {
    client = { createChatCompletion: jest.fn(), createStreamingChatCompletion: jest.fn(), setModel: jest.fn() };
    conversations = new ConversationManager();
    statusCallback = jest.fn();
    engine = new AgentRunEngine(client as never, conversations, statusCallback);
  });

  afterEach(() => { engine.dispose(); jest.restoreAllMocks(); });

  /** One persona request per allowed call, one more the limit turns away, then the forced final prose. */
  const queuePersonaRequestsPastTheLimit = (callsPerTurn: number, finalProse: string): void => {
    for (let call = 0; call <= callsPerTurn; call += 1) {
      client.createChatCompletion.mockResolvedValueOnce({ content: PERSONA_REQUEST });
    }
    client.createChatCompletion.mockResolvedValueOnce({ content: finalProse });
  };

  it.each([false, true])('refuses an oversized initial retained request before provider I/O (streaming=%s)', async streaming => {
    const onRequestUsage = jest.fn();
    engine.setTokenUsageCallback(onRequestUsage);
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(50_000);
    await expect(engine.runInitial({ toolName: 'host', systemMessage: 'System',
      userMessage: 'word '.repeat(40_000), policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { maxTokens: 10_000, ...(streaming ? { onToken: jest.fn() } : {}) }
    })).rejects.toMatchObject({
      name: 'AgentRunUnavailableError', reason: 'context-window-exceeded',
      message: expect.stringContaining('Reduce standing context'),
      providerDetails: expect.stringContaining('50,000-token window')
    });
    expect(client.createChatCompletion).not.toHaveBeenCalled();
    expect(client.createStreamingChatCompletion).not.toHaveBeenCalled();
    expect(onRequestUsage).not.toHaveBeenCalled();
  });

  it('preserves nested and correction evidence once in execution order alongside the legacy aggregate', async () => {
    const model = 'placeholder/model';
    const dictionary = { purpose: 'reply', requestedModelId: 'placeholder/dictionary', calledServiceTier: 'fast',
      billedCostUsd: 0.002, promptTokens: 12, outputTokens: 3 };
    const lookup = personaCapability(jest.fn(async () => ({
      evidence: 'Dictionary evidence', deliveredItems: ['dictionary.lookup:success'], artifacts: [],
      usage: { promptTokens: 17, completionTokens: 6, totalTokens: 23, costUsd: 0.002, requestCount: 2 },
      inferenceCalls: [dictionary]
    })));
    const legacyUsage = { promptTokens: 20, completionTokens: 5, totalTokens: 25, costUsd: 0.001 };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: PERSONA_REQUEST, usage: legacyUsage,
        inferenceUsage: { billedCostUsd: 0, promptTokens: 20, outputTokens: 5, reasoningTokens: 2 } })
      .mockResolvedValueOnce({ content: 'Answer that needs correction', usage: legacyUsage, inferenceUsage: { promptTokens: 24 } })
      .mockResolvedValueOnce({ content: 'Final', usage: legacyUsage, inferenceUsage: { billedCostUsd: 0.003, cachedPromptTokens: 0 } });
    const result = await engine.runInitial({
      toolName: 'test', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.workshopHost, capability: lookup,
      options: { model, serviceTier: 'standard', finalReplyCheck: content => content === 'Final' ? undefined : 'Correct the reply' }
    });
    expect(result.usage?.requestCount).toBe(5);
    expect(result.inferenceCalls).toEqual([
      { purpose: 'reply', requestedModelId: model, calledServiceTier: 'standard', billedCostUsd: 0,
        promptTokens: 20, outputTokens: 5, reasoningTokens: 2 },
      { ...dictionary, purpose: 'capability' },
      { purpose: 'capability' },
      { purpose: 'capability-follow-up', requestedModelId: model, calledServiceTier: 'standard', promptTokens: 24 },
      { purpose: 'correction', requestedModelId: model, calledServiceTier: 'standard', billedCostUsd: 0.003, cachedPromptTokens: 0 }
    ]);
  });

  it('records a BYOK call\'s provider charge, cache writes and provider beside OpenRouter\'s fee (#88)', async () => {
    const model = 'anthropic/claude-haiku-4.5';
    const byok = { billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4,
      byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic', cacheWriteTtl: '5m' as const };
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Final', inferenceUsage: byok });
    const result = await engine.runInitial({
      toolName: 'test', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { model, serviceTier: 'standard' }
    });
    expect(result.inferenceCalls).toEqual([{ purpose: 'reply', requestedModelId: model, calledServiceTier: 'standard', ...byok }]);
  });

  it('retains earlier paid evidence and marks an ambiguously failed request with unknown cost', async () => {
    const model = 'placeholder/model';
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, inferenceUsage: { billedCostUsd: 0.002 } })
      .mockRejectedValueOnce(new OpenRouterApiError('Connection failed', undefined, 'network'));
    await expect(engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: AGENT_RUN_POLICIES.assistant, capability: capability(), options: { model, serviceTier: 'standard' }
    }).catch(error => {
      expect(inferenceCallsFromError(error)).toEqual([
        { purpose: 'reply', calledServiceTier: 'standard', requestedModelId: model, billedCostUsd: 0.002 },
        { purpose: 'capability-follow-up', calledServiceTier: 'standard', requestedModelId: model }
      ]);
      throw error;
    })).rejects.toMatchObject({ reason: 'provider-unavailable' });
  });

  it('retains a split persona reply as one marker-free assistant message', async () => {
    const first = 'The first idea deserves a patient reading.';
    const second = 'The second idea needs a steadier rhythm.';
    const reply = `${first}\n${WORKSHOP_REPLY_SPLIT_MARKER}\n${second}`;
    client.createChatCompletion.mockResolvedValueOnce({ content: reply });
    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Two questions.',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability(),
      options: { retainedAssistantContentSanitizer: sanitizeWorkshopReplyForRetention }
    });
    expect(result.content).toBe(reply);
    expect(conversations.getMessages(result.conversationId!).filter(message => message.role === 'assistant')).toEqual([
      { role: 'assistant', content: `${first}\n\n${second}` }
    ]);
  });

  it('keeps an unpriced nested HTTP attempt in a successful Workshop reply receipt', async () => {
    const nestedModel = 'placeholder/dictionary';
    const nested = new AgentRunEngine(new OpenRouterClient('key', nestedModel), new ConversationManager());
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      error: { code: 429, message: 'Rate limited' },
      // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter response wire fields.
      choices: [{ finish_reason: 'error' }], usage: { prompt_tokens: 12 }
    }), { status: 429 }));
    const lookup = personaCapability(jest.fn(async () => {
      try {
        await nested.runInitial({
          toolName: 'dictionary', systemMessage: 'System', userMessage: 'Lookup',
          policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
          options: { model: nestedModel, serviceTier: 'standard' }
        });
        throw new Error('Expected the nested lookup to fail');
      } catch (error) {
        expect(error).toMatchObject({ reason: 'rate-limited' });
        return { evidence: 'No dictionary entry was available', deliveredItems: [], artifacts: [],
          inferenceCalls: inferenceCallsFromError(error)?.slice() };
      }
    }));
    const model = 'placeholder/model';
    client.createChatCompletion
      .mockResolvedValueOnce({ content: PERSONA_REQUEST, inferenceUsage: { billedCostUsd: 0.002 } })
      .mockResolvedValueOnce({ content: 'Final', inferenceUsage: { billedCostUsd: 0.003 } });
    try {
      const result = await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.workshopHost,
        capability: lookup, options: { model, serviceTier: 'standard' }
      });
      expect(result.content).toBe('Final');
      expect(result.inferenceCalls).toEqual([
        { purpose: 'reply', requestedModelId: model, calledServiceTier: 'standard', billedCostUsd: 0.002 },
        { purpose: 'capability', requestedModelId: nestedModel, calledServiceTier: 'standard', promptTokens: 12 },
        { purpose: 'capability-follow-up', requestedModelId: model, calledServiceTier: 'standard', billedCostUsd: 0.003 }
      ]);
    } finally {
      nested.dispose();
    }
  });

  it.each([false, true])('keeps an unreported Automatic alias attempt tierless in success and uncertainty (streaming=%s)', async streaming => {
    const model = '~example/model:nitro';
    const request = {
      toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { model, serviceTier: undefined, ...(streaming && { onToken: jest.fn() }) }
    };
    const unavailable = new OpenRouterApiError('Connection failed', undefined, 'network');
    if (streaming) {
      client.createStreamingChatCompletion
        .mockImplementationOnce(() => stream(['Reply']))
        .mockImplementationOnce(async function* () { throw unavailable; });
    } else {
      client.createChatCompletion.mockResolvedValueOnce({ content: 'Reply' }).mockRejectedValueOnce(unavailable);
    }
    const call = { purpose: 'reply', requestedModelId: model };
    const result = await engine.runInitial(request);
    expect(result.inferenceCalls).toEqual([call]);
    expect(result.inferenceCalls?.[0]).not.toHaveProperty('calledServiceTier');
    expect(result.inferenceCalls?.[0]).not.toHaveProperty('reportedServiceTier');
    await expect(engine.runInitial(request).catch(error => {
      expect(inferenceCallsFromError(error)).toEqual([call]);
      expect(inferenceCallsFromError(error)?.[0]).not.toHaveProperty('calledServiceTier');
      throw error;
    })).rejects.toMatchObject({ reason: 'provider-unavailable' });
  });

  it('reports a completed non-streaming request even when its price and usage are unknown', async () => {
    const onRequestUsage = jest.fn();
    engine.setTokenUsageCallback(onRequestUsage);
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Reply' });
    const result = await engine.runInitial({
      toolName: 'assistant', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.dictionary
    });
    expect(result.usage).toBeUndefined();
    expect(onRequestUsage.mock.calls).toEqual([[undefined]]);
  });

  it('sends a run naming its model to that model, and measures the preflight against it (PR #177 F-01)', async () => {
    const window = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(1_000_000);
    Object.assign(client, { getModel: () => 'placeholder/engine-model' });
    client.createChatCompletion.mockResolvedValue({ content: 'Reply' });
    await engine.runInitial({ toolName: 'craft-flags', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.craftFlags, options: { model: 'placeholder/approved-model' } });

    expect(client.createChatCompletion.mock.calls[0][1]).toMatchObject({ model: 'placeholder/approved-model' });
    expect(window).toHaveBeenCalledWith('placeholder/approved-model');
    expect(window).not.toHaveBeenCalledWith('placeholder/engine-model');
    await engine.runInitial({ toolName: 'dictionary', systemMessage: 'System', userMessage: 'Word', policy: AGENT_RUN_POLICIES.dictionary });
    expect(client.createChatCompletion.mock.calls[1][1].model).toBe('placeholder/engine-model');
  });

  it('sends a run\'s reasoning setting through, and returns the reasoning tokens its call reported (2026-10-27)', async () => {
    client.createChatCompletion.mockResolvedValue({ content: 'Reply', finishReason: 'length', reasoningTokens: 3_700 });
    const result = await engine.runInitial({ toolName: 'proofread', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.proofread, options: { maxTokens: 5_024, reasoning: { maxTokens: 1_024 } } });

    expect(client.createChatCompletion.mock.calls[0][1]).toMatchObject({ maxTokens: 5_024, reasoning: { maxTokens: 1_024 } });
    expect(result).toMatchObject({ finishReason: 'length', reasoningTokens: 3_700 });
    expect(result.usage).toBeUndefined();

    client.createChatCompletion.mockResolvedValue({ content: 'Reply' });
    expect(await engine.runInitial({ toolName: 'proofread', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.proofread }))
      .not.toHaveProperty('reasoningTokens');
  });

  it('returns the reasoning tokens a streamed call reported on its final chunk', async () => {
    client.createStreamingChatCompletion.mockImplementation(async function* () {
      yield { token: 'Reply', done: false };
      yield { token: '', done: true, usage: { promptTokens: 3, completionTokens: 290, totalTokens: 293 }, reasoningTokens: 280, finishReason: 'stop' };
    });
    const result = await engine.runInitial({ toolName: 'assistant', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.dictionary, options: { onToken: jest.fn() } });
    expect(result).toMatchObject({ content: 'Reply', reasoningTokens: 280 });
  });

  it('leaves retained history unchanged on a preflight refusal and allows retry with a larger window', async () => {
    const window = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(50_000);
    client.createChatCompletion.mockResolvedValue({ content: 'Reply' });
    const initial = await engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources });
    const prior = conversations.getMessages(initial.conversationId!);
    const request = { conversationId: initial.conversationId!, userMessage: 'word '.repeat(40_000),
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources };
    await expect(engine.continueConversation(request)).rejects.toThrow(/This inference was not sent/);
    expect(conversations.getMessages(initial.conversationId!)).toEqual(prior);
    expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
    window.mockReturnValue(1_000_000);
    await expect(engine.continueConversation(request)).resolves.toMatchObject({ content: 'Reply' });
    expect(client.createChatCompletion).toHaveBeenCalledTimes(2);
  });

  it.each([AGENT_RUN_POLICIES.assistant, AGENT_RUN_POLICIES.context, AGENT_RUN_POLICIES.workshopTool])(
    'withholds oversized evidence and its provenance, then accepts a narrower read under $id', async policy => {
      jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(18_000);
      const accepted = '<prose-minion-tool-call name="resource.read"><paths><path>one.md</path></paths></prose-minion-tool-call>';
      const reads = capability();
      const narrow = { operation: 'resource.read' as const, paths: ['one.md'] };
      reads.inspectRequest.mockImplementation(text => text === accepted ? { kind: 'request', request: narrow } : guideGate.inspect(text));
      const secret = 'WITHHELD_GUIDE_BODY '.repeat(11_000);
      reads.fulfill.mockResolvedValueOnce({ evidence: secret, artifacts: [{ catalog: 'guides', id: 'withheld', label: 'Oversized', category: 'test', reason: 'test', size: secret.length }],
        deliveredItems: ['withheld'], deliveredSources: [{ kind: 'resource', label: 'withheld', sizeChars: secret.length }],
        usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 } });
      client.createChatCompletion.mockResolvedValueOnce({ content: GUIDE_REQUEST }).mockResolvedValueOnce({ content: accepted })
        .mockResolvedValueOnce({ content: 'Final' });
      const result = await engine.runInitial({ toolName: 'assistant', systemMessage: 'System', userMessage: 'Hello', policy,
        capability: { ...reads, catalog: policy.capabilityCatalog as 'guides' | 'projectContext' | 'workshopToolContext' } });
      expect(reads.fulfill).toHaveBeenCalledTimes(2);
      expect(result.content).toBe('Final');
      expect(result.usage?.totalTokens).toBe(5);
      const sent = client.createChatCompletion.mock.calls.map(call => call[0]);
      expect(sent[1].at(-1)?.content).toMatch(/did not fit.*\d+ tokens.*characters.*narrower/);
      expect(sent[2].at(-1)?.content).toContain('Evidence for one.md');
      expect(JSON.stringify([sent, result, conversations.getContextSources(result.conversationId)])).not.toMatch(/WITHHELD_GUIDE_BODY|"withheld"/);
    }
  );

  it('retains the original preflight failure if the history and a short notice no longer fit', async () => {
    const window = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(50_000);
    client.createChatCompletion.mockResolvedValue({ content: PERSONA_REQUEST });
    const adapter = personaCapability(jest.fn(async () => {
      window.mockReturnValue(10_550);
      return { evidence: 'too large '.repeat(5000), artifacts: [], deliveredItems: [] };
    }));
    await expect(engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter
    })).rejects.toMatchObject({ name: 'AgentRunUnavailableError', reason: 'context-window-exceeded' });
    expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
  });

  it('tells a capability how much room its evidence has, by the preflight’s own measure', async () => {
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(50_000);
    client.createChatCompletion.mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValue({ content: 'Final' });
    let room = 0;
    const fulfill = jest.fn(async (_request: unknown, window?: CapabilityContextWindow) => {
      room = window!.freeInputTokens;
      // Evidence that fills the room, less a token for the artifact address's rounding.
      return { evidence: 'a'.repeat(4 * (room - 1)), artifacts: [], deliveredItems: [] };
    });
    const result = await engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability(fulfill),
      options: { maxTokens: 2_000 }
    });

    const [, window] = fulfill.mock.calls[0];
    const sent = conversations.getMessages(result.conversationId!);
    const expected = measureContextWindow(
      [...sent.slice(0, 3), { role: 'user', content: wrapAgentFetchedArtifactEvidence('art-1', '') }],
      50_000,
      2_000
    );
    expect(sent[2]).toEqual({ role: 'assistant', content: PERSONA_REQUEST });
    expect(window).toEqual(expected);
    expect(room).toBeGreaterThan(30_000);
    expect(result.content).toBe('Final');
    expect(client.createChatCompletion).toHaveBeenCalledTimes(2);
  });

  it('counts an oversized last round and sends the forced-final instruction if the persona asks again', async () => {
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(50_000);
    client.createChatCompletion.mockResolvedValueOnce({ content: PERSONA_REQUEST }).mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValueOnce({ content: 'Final' });
    const fulfill = jest.fn(async (_request: unknown, window?: CapabilityContextWindow) =>
      ({ evidence: 'a'.repeat(4 * (window!.freeInputTokens + 2)), artifacts: [], deliveredItems: [] }));
    const adapter = personaCapability(fulfill);
    const result = await engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: { ...AGENT_RUN_POLICIES.workshopHost, maxCapabilityRounds: 1 }, capability: adapter });
    expect(fulfill).toHaveBeenCalledTimes(1);
    expect(adapter.limitInstruction).toHaveBeenCalledTimes(1);
    expect(client.createChatCompletion.mock.calls[1][0].at(-1)?.content).toContain('did not fit');
    expect(result.content).toBe('Final');
  });

  it('gives a capability no window when the model’s live window is unknown', async () => {
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(undefined);
    client.createChatCompletion.mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValue({ content: 'Final' });
    const large = 'unknown-window evidence '.repeat(40_000);
    const capability = personaCapability(jest.fn().mockResolvedValue({ evidence: large, deliveredItems: [], artifacts: [] }));
    await engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability });

    expect(capability.fulfill.mock.calls[0]).toHaveLength(1);
    expect(client.createChatCompletion.mock.calls[1][0].at(-1).content).toContain(large);
  });

  it('keeps provider validation when live window metadata is unavailable', async () => {
    jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(undefined);
    client.createChatCompletion.mockResolvedValue({ content: 'Reply' });
    await expect(engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources })).resolves.toMatchObject({ content: 'Reply' });
    expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
  });

  it('logs missing metadata once across rounds and turns, then re-arms after recovery or a model change', async () => {
    const window = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(undefined);
    const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    engine.dispose();
    const getModel = jest.fn().mockReturnValue('custom/first');
    engine = new AgentRunEngine({ ...client, getModel } as never, conversations, undefined, log);
    client.createChatCompletion.mockResolvedValueOnce({ content: GUIDE_REQUEST })
      .mockResolvedValue({ content: 'Reply' });
    const initial = await engine.runInitial({ toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: capability() });
    const next = { conversationId: initial.conversationId!, userMessage: 'Continue',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' as const }, capability: capability() };
    const unavailableLogs = () => log.appendLine.mock.calls.filter(([line]) => line.includes('Context preflight unavailable'));
    await engine.continueConversation(next);
    expect(unavailableLogs()).toHaveLength(1);
    window.mockReturnValue(200_000);
    await engine.continueConversation(next);
    window.mockReturnValue(undefined);
    await engine.continueConversation(next);
    expect(unavailableLogs()).toHaveLength(2);
    getModel.mockReturnValue('custom/second');
    await engine.continueConversation(next);
    expect(unavailableLogs()).toHaveLength(3);
  });

  it('reads Claude duration per retained request and leaves discarded runs without cache options', async () => {
    engine.dispose();
    let ttl = '1h';
    engine = new AgentRunEngine(client as never, conversations, undefined, undefined, undefined,
      { get: () => ttl } as never);
    client.createChatCompletion.mockResolvedValue({ content: 'Reply' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    expect(client.createChatCompletion.mock.calls[0][1].claudeCacheTtl).toBe('1h');
    ttl = '5m';
    await engine.continueConversation({ conversationId: initial.conversationId!, userMessage: 'Continue',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources });
    expect(client.createChatCompletion.mock.calls[1][1].claudeCacheTtl).toBe('5m');
    await engine.runInitial({ toolName: 'dictionary', systemMessage: 'System', userMessage: 'Word',
      policy: AGENT_RUN_POLICIES.dictionary });
    expect(client.createChatCompletion.mock.calls[2][1]).not.toHaveProperty('claudeCacheTtl');
  });

  it('returns a restored cache estimate for only the matching request identity, even after expiry', () => {
    const time = jest.spyOn(Date, 'now').mockReturnValue(100_000);
    const restoredEngine = new AgentRunEngine(undefined, conversations);
    try {
      const clock = { estimatedCacheExpiresAt: 150_000, cacheRequestModelId: 'anthropic/claude-sonnet-5' };
      const [copy] = conversations.importConversations([{
        entry: { key: 'host', toolName: 'host', routingKey: 'b98257d1-1eb9-4ba5-9c73-a6ed737b4cf8',
          messages: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' }],
          contextSources: [], nextArtifactNumber: 0, lastActivity: 99_000, ...clock },
        systemMessage: 'Restored system'
      }]);
      if (copy.status !== 'imported') { throw new Error(copy.reason); }
      restoredEngine.setModel(clock.cacheRequestModelId);
      expect(restoredEngine.getConversationCacheEstimate(copy.conversationId)).toEqual(clock);
      expect(restoredEngine.getConversationContextBudget(copy.conversationId)).toBeUndefined();
      restoredEngine.setModel('openai/gpt-5.4');
      expect(restoredEngine.getConversationCacheEstimate(copy.conversationId)).toBeUndefined();
      expect(restoredEngine.getConversationCacheEstimate(copy.conversationId, clock.cacheRequestModelId)).toEqual(clock);
      restoredEngine.setModel(clock.cacheRequestModelId);
      time.mockReturnValue(clock.estimatedCacheExpiresAt);
      expect(restoredEngine.getConversationCacheEstimate(copy.conversationId)).toEqual(clock);
    } finally {
      restoredEngine.dispose(); time.mockRestore();
    }
  });

  it.each(['hit', 'cold', 'compressed', 'unreported'])('folds the first Neon hit across rounds with a %s finish', async final => {
    const model = 'google/gemini-4-neon';
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const observation = { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown', measuredAt: 0 };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, usage, servedServiceTier: 'standard',
        observation: { ...observation, estimatedCacheExpiresAt: 191_000, cacheRequestModelId: model } })
      .mockResolvedValueOnce({ content: 'Final reply', servedServiceTier: 'standard', usage: final === 'unreported' ? undefined : usage,
        observation: final === 'unreported' ? undefined : { ...observation, measuredAt: 20_000,
          ...(final === 'hit' && { estimatedCacheExpiresAt: 199_000, cacheRequestModelId: model }),
          ...(final === 'compressed' && { contextCompression: 'applied' }) } });
    const result = await engine.runInitial({ toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: capability(), options: { model } });
    const cache = engine.getConversationCacheEstimate(result.conversationId, model);
    expect(cache?.estimatedCacheExpiresAt).toBe(final === 'hit' || final === 'cold' ? 191_000 : undefined);
    expect(engine.getConversationContextBudget(result.conversationId, model)?.estimatedCacheExpiresAt)
      .toBe(cache?.estimatedCacheExpiresAt);
  });

  it('keeps a restored Neon interval until a newly dispatched hit can establish another', async () => {
    const model = 'google/gemini-4-neon';
    const roomKey = 'bc09ef62-a940-4458-8484-2fb5355ec954';
    const [restored] = conversations.importConversations([{
      entry: { key: 'neon', toolName: 'host', routingKey: roomKey,
        messages: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' }],
        contextSources: [], nextArtifactNumber: 0, lastActivity: Date.now(),
        estimatedCacheExpiresAt: 191_000, cacheRequestModelId: model },
      systemMessage: 'Restored system'
    }]);
    if (restored.status !== 'imported') { throw new Error(restored.reason); }

    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const continueAt = async (dispatch: number, expected: number, requestedModelId = model, effort: 'low' | 'high' = 'low'): Promise<void> => {
      client.createChatCompletion.mockResolvedValueOnce({ content: 'Reply', usage, servedServiceTier: 'standard',
        observation: { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown',
          measuredAt: dispatch + 120_000, estimatedCacheExpiresAt: dispatch + 180_000, cacheRequestModelId: requestedModelId } });
      await engine.continueConversation({
        conversationId: restored.conversationId, userMessage: 'Continue',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
        options: { model: requestedModelId, reasoning: { effort } }
      });
      expect(engine.getConversationCacheEstimate(restored.conversationId, requestedModelId)?.estimatedCacheExpiresAt).toBe(expected);
    };
    await continueAt(150_000, 191_000);
    await continueAt(165_000, 191_000, model, 'high');
    await continueAt(191_000, 371_000);
    await continueAt(200_000, 380_000, `~${model}:nitro`);
    expect(engine.getConversationCacheEstimate(restored.conversationId, model)).toBeUndefined();
    expect(client.createChatCompletion.mock.calls.every(([, options]) => options.routingKey === roomKey)).toBe(true);

    const alias = `~${model}:nitro`;
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Other reply', usage, servedServiceTier: 'standard',
      observation: { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown',
        measuredAt: 240_000, estimatedCacheExpiresAt: 420_000, cacheRequestModelId: alias } });
    const other = await engine.runInitial({
      toolName: 'guest', systemMessage: 'Other system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { model: alias }
    });
    expect(engine.getConversationCacheEstimate(other.conversationId, alias)?.estimatedCacheExpiresAt).toBe(420_000);
    expect(engine.getConversationCacheEstimate(restored.conversationId, alias)?.estimatedCacheExpiresAt).toBe(380_000);
    expect(client.createChatCompletion.mock.calls.at(-1)?.[1].routingKey).not.toBe(roomKey);
  });

  it('keeps the Neon cache identity when the scoped default changes during a capability round', async () => {
    const neon = 'google/gemini-4-neon';
    const alias = `~${neon}:nitro`;
    engine.setModel(neon);
    const lookup = capability();
    const originalFulfillment = lookup.fulfill.getMockImplementation()!;
    lookup.fulfill.mockImplementationOnce(async (...args) => {
      engine.setModel(alias);
      return originalFulfillment(...args);
    });
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const observation = { ...usage, modelId: neon, requestedMaxOutputTokens: 1000, contextCompression: 'unknown', measuredAt: 0 };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, usage, servedServiceTier: 'standard',
        observation: { ...observation, estimatedCacheExpiresAt: 191_000, cacheRequestModelId: neon } })
      .mockResolvedValueOnce({ content: 'Cold reply on new route', usage, observation, servedServiceTier: 'standard' });
    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: lookup
    });
    expect(engine.getConversationCacheEstimate(result.conversationId, neon)?.estimatedCacheExpiresAt).toBe(191_000);
    expect(engine.getConversationCacheEstimate(result.conversationId, alias)).toBeUndefined();
    expect(client.createChatCompletion.mock.calls.map(([, options]) => options.model)).toEqual([neon, neon]);
  });

  it('retries only the refused Economy round, retaining model, reasoning and announced tier facts', async () => {
    const model = 'google/gemini-4-neon';
    const reasoning = { effort: 'high' as const };
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const observation = { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown',
      measuredAt: 10_000, estimatedCacheExpiresAt: 190_000, cacheRequestModelId: model };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, usage, servedServiceTier: 'economy', observation })
      .mockRejectedValueOnce(new OpenRouterApiError('Flex capacity', 503, 'flex_capacity_exceeded', undefined, 'capacity'))
      .mockResolvedValueOnce({ content: 'Reply', usage, servedServiceTier: 'standard', observation });
    const result = await engine.runInitial({ toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: capability(),
      options: { model, serviceTier: 'economy', reasoning } });
    const calls = client.createChatCompletion.mock.calls;
    expect(calls.map(([, options]) => [options.model, options.serviceTier, options.reasoning]))
      .toEqual([[model, 'economy', reasoning], [model, 'economy', reasoning], [model, 'standard', reasoning]]);
    expect(calls[2][0]).toEqual(calls[1][0]);
    expect(calls[2][1].routingKey).toBe(calls[1][1].routingKey);
    expect(result.serviceTiers).toEqual({ requested: 'economy', served: ['economy', 'standard'], standardFallback: 'capacity' });
    expect(result.inferenceCalls).toEqual([
      { purpose: 'reply', requestedModelId: model, calledServiceTier: 'economy', reportedServiceTier: 'economy' },
      { purpose: 'capability-follow-up', requestedModelId: model, calledServiceTier: 'standard', reportedServiceTier: 'standard', standardFallback: 'capacity' }
    ]);
    expect(engine.getConversationContextBudget(result.conversationId, model, 'economy')?.estimatedCacheExpiresAt).toBeUndefined();
    expect(engine.getConversationCacheEstimate(result.conversationId, model, 'economy')).toBeUndefined();
    expect(engine.getConversationCacheEstimate(result.conversationId, model)?.estimatedCacheExpiresAt).toBe(190_000);
  });

  it.each([429, 503])('does not retry an ambiguous %s refusal', async status => {
    client.createChatCompletion.mockRejectedValueOnce(new OpenRouterApiError('Unavailable', status));
    await expect(engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { serviceTier: 'economy' } })).rejects.toBeDefined();
    expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
  });

  it('retries an explicitly refused stream once and attributes the completed Standard call', async () => {
    const model = 'google/gemini-4-neon';
    const onToken = jest.fn();
    client.createStreamingChatCompletion
      .mockImplementationOnce(async function* () {
        throw new OpenRouterApiError('Capacity', 503, 'flex_capacity_exceeded', undefined, 'capacity');
      })
      .mockImplementationOnce(async function* () {
        yield { token: 'Reply', done: false };
        yield { token: '', done: true, servedServiceTier: 'standard', finishReason: 'stop' };
      });
    const result = await engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { model, serviceTier: 'economy', onToken } });
    expect(client.createStreamingChatCompletion.mock.calls.map(([, options]) => options.serviceTier))
      .toEqual(['economy', 'standard']);
    expect(onToken).toHaveBeenCalledTimes(1);
    expect(result.serviceTiers).toEqual({ requested: 'economy', served: ['standard'], standardFallback: 'capacity' });
  });

  it('keeps the original requested tier when capability resolution downgrades to Standard', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Reply' });
    const result = await engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { serviceTier: 'standard', requestedServiceTier: 'fast' } });
    expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
    expect(result.serviceTiers).toEqual({ requested: 'fast', served: [], unreported: true, standardFallback: 'unsupported' });
  });

  it('returns a matching tier’s deadline in both clock readers', async () => {
    const model = 'google/gemini-4-neon';
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Reply', usage, servedServiceTier: 'economy',
      observation: { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown',
        measuredAt: 10_000, estimatedCacheExpiresAt: 190_000, cacheRequestModelId: model } });
    const result = await engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { model, serviceTier: 'economy' } });
    const budget = engine.getConversationContextBudget(result.conversationId, model, 'economy');
    expect(budget).toMatchObject({ estimatedCacheExpiresAt: 190_000, cacheRequestServiceTier: 'economy' });
    expect(engine.getConversationCacheEstimate(result.conversationId, model, 'economy')).toMatchObject({
      estimatedCacheExpiresAt: 190_000, cacheRequestServiceTier: 'economy'
    });
    expect(engine.getConversationContextBudget(result.conversationId, model)?.estimatedCacheExpiresAt).toBeUndefined();
    expect(engine.getConversationCacheEstimate(result.conversationId, model)).toBeUndefined();
  });

  it.each([
    ['google/gemini-4-neon', 190_000], ['z-ai/glm-5.4', 310_000]
  ])('preserves the first explicit-Standard cache hit for %s through a cold round', async (baseModel, expiresAt) => {
    const model = `~${baseModel}:nitro`;
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const observation = { ...usage, modelId: model, requestedMaxOutputTokens: 1000, contextCompression: 'unknown', measuredAt: 10_000 };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, usage, standardCacheRoute: true,
        observation: { ...observation, estimatedCacheExpiresAt: expiresAt, cacheRequestModelId: model } })
      .mockResolvedValueOnce({ content: 'Final reply', usage, standardCacheRoute: true, observation });
    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: capability(),
      options: { model, serviceTier: 'standard' }
    });
    expect(engine.getConversationCacheEstimate(result.conversationId, model)?.estimatedCacheExpiresAt).toBe(expiresAt);
    expect(engine.getConversationCacheEstimate(result.conversationId, model, 'economy')).toBeUndefined();
    expect(engine.getConversationCacheEstimate(result.conversationId, `~${baseModel}:floor`)).toBeUndefined();
    expect(result.serviceTiers?.served).toBeUndefined();
  });

  it.each([false, true])('never treats the requested Standard fallback as served when metadata is missing (streaming=%s)', async streaming => {
    const model = '~google/gemini-4-neon:floor';
    const capacity = new OpenRouterApiError('Capacity', 503, 'flex_capacity_exceeded', undefined, 'capacity');
    const controller = new AbortController();
    if (streaming) {
      client.createStreamingChatCompletion
        .mockImplementationOnce(async function* () { throw capacity; })
        .mockImplementationOnce(() => stream(['Reply']));
    } else {
      client.createChatCompletion.mockRejectedValueOnce(capacity).mockResolvedValueOnce({ content: 'Reply' });
    }
    const result = await engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: {
        model, serviceTier: 'economy', signal: controller.signal, ...(streaming && { onToken: jest.fn() })
      } });
    const calls = (streaming ? client.createStreamingChatCompletion : client.createChatCompletion).mock.calls;
    expect(calls.map(([, options]) => [options.model, options.serviceTier])).toEqual([[model, 'economy'], [model, 'standard']]);
    expect(result.serviceTiers).toEqual({ requested: 'economy', served: [], unreported: true, standardFallback: 'capacity' });
    expect(engine.getConversationCacheEstimate(result.conversationId, model)).toBeUndefined();
  });

  it.each([false, true])('does not retry generic 429 or a paid invocation cancelled at refusal (streaming=%s)', async streaming => {
    for (const cancel of [false, true]) {
      const controller = new AbortController();
      const refuse = () => {
        if (cancel) {
          controller.abort();
          throw new OpenRouterApiError('Capacity', 503, 'flex_capacity_exceeded', undefined, 'capacity');
        }
        throw new OpenRouterApiError('Rate limited', 429, 'rate_limit_exceeded');
      };
      const transport = streaming ? client.createStreamingChatCompletion : client.createChatCompletion;
      transport.mockClear().mockImplementationOnce(streaming ? async function* () { refuse(); } : async () => refuse());
      await expect(engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: {
          model: '~google/gemini-4-neon:nitro', serviceTier: 'economy', signal: controller.signal, ...(streaming && { onToken: jest.fn() })
        } })).rejects.toBeDefined();
      expect(transport).toHaveBeenCalledTimes(1);
    }
  });

  it('does not revive an intermediate served tier when the final stream report is unknown', async () => {
    const model = 'google/gemini-4-neon';
    client.createStreamingChatCompletion.mockImplementationOnce(async function* () {
      yield { token: 'Reply', done: false, servedServiceTier: 'standard' };
      yield { token: '', done: true, finishReason: 'stop' };
    });
    const result = await engine.runInitial({
      toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { model, serviceTier: 'fast', onToken: jest.fn() }
    });
    expect(result.serviceTiers).toEqual({ requested: 'fast', served: [], unreported: true });
    expect(engine.getConversationCacheEstimate(result.conversationId, model)).toBeUndefined();
  });

  it('does not replay a stream that has emitted output', async () => {
    client.createStreamingChatCompletion.mockImplementationOnce(async function* () {
      yield { token: 'Visible prose', done: false };
      throw new OpenRouterApiError('Refused', 503, 'flex_capacity_exceeded', undefined, 'capacity');
    });
    const onToken = jest.fn();
    const result = await engine.runInitial({ toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { serviceTier: 'economy', onToken } });
    expect(result.content).toContain('Visible prose');
    expect(onToken).toHaveBeenCalled();
    expect(client.createStreamingChatCompletion).toHaveBeenCalledTimes(1);
  });

  it.each(['hit', 'miss', 'unreported'])('uses only the final request cache window (%s)', async final => {
    const observation = { modelId: 'anthropic/claude-sonnet-5', promptTokens: 4096, completionTokens: 10,
      totalTokens: 4106, requestedMaxOutputTokens: 1000, contextCompression: 'unknown', measuredAt: 0 };
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, servedServiceTier: 'standard',
        usage: { promptTokens: 4096, completionTokens: 10, totalTokens: 4106, cachedTokens: 4096 },
        observation: { ...observation, estimatedCacheExpiresAt: 300_000, cacheRequestModelId: 'anthropic/claude-sonnet-5' } })
      .mockResolvedValueOnce({ content: 'Final reply', servedServiceTier: 'standard',
        usage: { promptTokens: 4096, completionTokens: 10, totalTokens: 4106, cachedTokens: final === 'hit' ? 4096 : 0 },
        observation: final === 'unreported' ? undefined : { ...observation,
          ...(final === 'hit' ? { estimatedCacheExpiresAt: 301_000, cacheRequestModelId: 'anthropic/claude-sonnet-5' } : {}) } });
    const result = await engine.runInitial({ toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: capability() });
    expect(conversations.getContextBudget(result.conversationId)?.estimatedCacheExpiresAt)
      .toBe(final === 'hit' ? 301_000 : undefined);
  });

  it.each([false, true])('carries retained conversation identity through every inference (streaming=%s)', async streaming => {
    const responses = [PERSONA_REQUEST, 'Initial reply', PERSONA_REQUEST, 'Follow-up reply', 'Guest reply', 'One-off reply'];
    if (streaming) {
      client.createStreamingChatCompletion.mockImplementation(() => stream([responses.shift()!]));
    } else {
      client.createChatCompletion.mockImplementation(async () => ({ content: responses.shift()!, finishReason: 'stop' }));
    }
    const options = streaming ? { onToken: jest.fn() } : undefined;
    const initial = await engine.runInitial({
      toolName: 'workshop-host', systemMessage: 'Stable instructions', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability(), options
    });
    await engine.continueConversation({
      conversationId: initial.conversationId!, userMessage: 'Continue',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability(), options
    });
    const guest = await engine.runInitial({
      toolName: 'workshop-guest', systemMessage: 'Guest instructions', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options
    });
    await engine.runInitial({
      toolName: 'dictionary', systemMessage: 'Dictionary instructions', userMessage: 'Define a word',
      policy: AGENT_RUN_POLICIES.dictionary, options
    });

    const calls = (streaming ? client.createStreamingChatCompletion : client.createChatCompletion).mock.calls;
    expect(calls).toHaveLength(6);
    for (const [_messages, providerOptions] of calls.slice(0, 4)) {
      expect(providerOptions.routingKey).toBe(conversations.getRoutingKey(initial.conversationId!));
      expect(providerOptions.routingKey).not.toBe(initial.conversationId);
    }
    expect(calls[4][1].routingKey).toBe(conversations.getRoutingKey(guest.conversationId!));
    expect(calls[4][1].routingKey).not.toBe(calls[0][1].routingKey);
    expect(guest.conversationId).not.toBe(initial.conversationId);
    expect(calls[5][1]).not.toHaveProperty('routingKey');
    expect(conversations.getMessages(initial.conversationId!)).toEqual(
      expect.arrayContaining([{ role: 'system', content: 'Stable instructions' }])
    );
    for (const message of conversations.getMessages(initial.conversationId!)) {
      expect(typeof message.content).toBe('string');
      expect(message).not.toHaveProperty('cache_control');
    }
  });

  it('hydrates while offline, rejects a send without mutation, then continues after provider attachment', async () => {
    const offlineConversations = new ConversationManager();
    const offlineEngine = new AgentRunEngine(
      undefined,
      offlineConversations,
      undefined,
      undefined,
      undefined,
      undefined,
      'model/a'
    );
    const [imported] = offlineEngine.importConversationsBetweenRuns([{
      entry: {
        key: 'host',
        toolName: 'workshop_persona_jill',
        messages: [
          { role: 'user', content: 'Earlier question' },
          { role: 'assistant', content: 'Earlier answer' }
        ],
        lastActivity: 1,
        contextSources: [],
        nextArtifactNumber: 1
      },
      systemMessage: 'Current Jill prompt'
    }]);
    if (imported.status !== 'imported') {
      throw new Error(imported.reason);
    }
    const before = offlineConversations.getMessages(imported.conversationId);

    await expect(offlineEngine.continueConversation({
      conversationId: imported.conversationId,
      userMessage: 'Are you there?',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources
    })).rejects.toMatchObject({
      name: 'AgentRunUnavailableError',
      reason: 'missing-credentials'
    });
    expect(offlineConversations.getMessages(imported.conversationId)).toEqual(before);

    const attachedClient = {
      getModel: jest.fn(() => 'model/a'),
      setModel: jest.fn(),
      createChatCompletion: jest.fn().mockResolvedValue({ content: 'I am back.' }),
      createStreamingChatCompletion: jest.fn()
    };
    offlineEngine.attachProvider(attachedClient as never, 'model/a');
    await offlineEngine.continueConversation({
      conversationId: imported.conversationId,
      userMessage: 'Are you there?',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources
    });

    expect(attachedClient.createChatCompletion).toHaveBeenCalledWith(
      [
        { role: 'system', content: 'Current Jill prompt' },
        { role: 'user', content: 'Earlier question' },
        { role: 'assistant', content: 'Earlier answer' },
        { role: 'user', content: 'Are you there?' }
      ],
      expect.any(Object)
    );
    expect(offlineConversations.getMessages(imported.conversationId).at(-1)).toEqual({
      role: 'assistant',
      content: 'I am back.'
    });
    offlineEngine.dispose();
  });

  it.each([
    [new OpenRouterApiError('unauthorized', 401, 'authentication'), 'authentication'],
    [new OpenRouterApiError('payment required', 402, 'payment_required'), 'insufficient-credits'],
    [new OpenRouterApiError('token cap reached', 400, 'token_limit_exceeded'), 'token-budget-exceeded'],
    [new OpenRouterApiError('slow down', 429, 'rate_limit_exceeded', 12), 'rate-limited'],
    [new OpenRouterApiError('provider down', 503, 'provider_overloaded'), 'provider-unavailable']
  ])('keeps retained history clean when the provider cannot answer', async (providerError, reason) => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Initial answer' });
    const initial = await engine.runInitial({
      toolName: 'host',
      systemMessage: 'System',
      userMessage: 'Initial question',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: personaCapability()
    });
    const before = conversations.getMessages(initial.conversationId!);
    client.createChatCompletion.mockRejectedValueOnce(providerError);

    await expect(engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: 'Failed follow-up',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources
    })).rejects.toEqual(expect.objectContaining<Partial<AgentRunUnavailableError>>({
      reason: reason as AgentRunUnavailableError['reason']
    }));

    expect(conversations.getMessages(initial.conversationId!)).toEqual(before);
  });

  it('passes a bounded reasoning effort through a capability-less run', async () => {
    client.createChatCompletion.mockResolvedValue({ content: 'Rewritten passage.' });

    await engine.runInitial({
      toolName: 'lexical-gravity-preview',
      systemMessage: 'Rewrite the passage.',
      userMessage: 'Source passage.',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: { reasoning: { effort: 'low' } }
    });

    expect(client.createChatCompletion).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({ reasoning: { effort: 'low' } })
    );
  });

  it('preserves the provider response id and actual model for recovery consumers', async () => {
    client.createChatCompletion.mockResolvedValue({
      id: 'gen-fable-123',
      content: 'Malformed structured response',
      observation: {
        modelId: 'anthropic/claude-fable-5',
        promptTokens: 1757,
        completionTokens: 10061,
        totalTokens: 11818,
        requestedMaxOutputTokens: 50_000,
        finishReason: 'stop',
        contextCompression: 'unknown',
        measuredAt: 1
      }
    });

    const result = await engine.runInitial({
      toolName: 'lexical-gravity-build',
      systemMessage: 'Return JSON.',
      userMessage: 'Build Fable lenses.',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources
    });

    expect(result.providerResponseId).toBe('gen-fable-123');
    expect(result.modelId).toBe('anthropic/claude-fable-5');
  });

  it('sanitizes only the assistant row committed to retained history', async () => {
    const raw = 'Visible advice.\n\n<private-widget-control>seed</private-widget-control>';
    client.createChatCompletion.mockResolvedValue({ content: raw });

    const result = await engine.runInitial({
      toolName: 'workshop-persona',
      systemMessage: 'Workshop system',
      userMessage: 'Prepare a widget.',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: personaCapability(),
      options: {
        retainedAssistantContentSanitizer: (content) =>
          content.replace(/\n\n<private-widget-control>[\s\S]*$/, '')
      }
    });

    expect(result.rawContent).toBe(raw);
    expect(result.content).toBe(raw);
    expect(conversations.getMessages(result.conversationId!).at(-1)).toEqual({
      role: 'assistant',
      content: 'Visible advice.'
    });
  });

  it('commits current retained context separately from multi-call processed traffic', async () => {
    const guides = capability();
    guides.fulfill.mockResolvedValueOnce({
      evidence: 'Evidence',
      deliveredItems: ['dialogue.md'],
      artifacts: [],
      usage: {
        promptTokens: 20, completionTokens: 5, totalTokens: 25, requestCount: 2,
        cachedTokens: 12, cacheWriteTokens: 0
      }
    });
    client.createChatCompletion
      .mockResolvedValueOnce({
        content: GUIDE_REQUEST,
        usage: { promptTokens: 38, completionTokens: 2, totalTokens: 40, cachedTokens: 0, cacheWriteTokens: 38 },
        observation: {
          modelId: 'model/a', promptTokens: 38, completionTokens: 2, totalTokens: 40,
          requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'unknown', measuredAt: 1
        }
      })
      .mockResolvedValueOnce({
        content: 'Final response.',
        usage: { promptTokens: 41, completionTokens: 3, totalTokens: 44, cachedTokens: 30, cacheWriteTokens: 0 },
        observation: {
          modelId: 'model/a', promptTokens: 41, completionTokens: 3, totalTokens: 44,
          requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'not-applied', measuredAt: 2
        }
      });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
    });
    expect(result.usage).toMatchObject({
      totalTokens: 109, requestCount: 4, cachedTokens: 42, cacheWriteTokens: 38
    });
    expect(conversations.getContextBudget(result.conversationId)).toMatchObject({
      contextTokens: 44,
      promptTokens: 41,
      completionTokens: 3,
      peakPromptTokensThisTurn: 41,
      callsThisTurn: 4,
      turnProcessedTokens: 109
    });
  });

  it('does not present a partial cache count as the total for a multi-call response', async () => {
    client.createChatCompletion
      .mockResolvedValueOnce({
        content: GUIDE_REQUEST,
        usage: { promptTokens: 38, completionTokens: 2, totalTokens: 40, cachedTokens: 0 }
      })
      .mockResolvedValueOnce({
        content: 'Final response.',
        usage: { promptTokens: 41, completionTokens: 3, totalTokens: 44 }
      });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' },
      capability: capability()
    });

    expect(result.usage).toMatchObject({ totalTokens: 84, requestCount: 2 });
    expect(result.usage?.cachedTokens).toBeUndefined();
  });

  it('retains citations gathered before a capability round produces the final response', async () => {
    const guides = capability();
    guides.fulfill.mockResolvedValueOnce({
      evidence: 'Evidence', deliveredItems: ['dialogue.md'], artifacts: []
    });
    client.createChatCompletion
      .mockResolvedValueOnce({
        content: GUIDE_REQUEST,
        citations: [{ url: 'https://one.example', title: 'First source' }]
      })
      .mockResolvedValueOnce({
        content: 'Final response.',
        citations: [{ url: 'https://two.example', title: 'Second source' }]
      });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
      policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
    });

    expect(result.citations).toEqual([
      { url: 'https://one.example', title: 'First source' },
      { url: 'https://two.example', title: 'Second source' }
    ]);
  });

  it('recovers an empty native tool call through the validated XML capability', async () => {
    const guides = capability();
    client.createStreamingChatCompletion
      .mockReturnValueOnce((async function* () {
        yield { token: '', done: true, finishReason: 'tool_calls', usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 } };
      })())
      .mockReturnValueOnce(stream([GUIDE_REQUEST]))
      .mockReturnValueOnce(stream(['The answer after reading the guide.']));
    const visible: string[] = [];
    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(client.createStreamingChatCompletion).toHaveBeenCalledTimes(3);
    expect(client.createStreamingChatCompletion.mock.calls[1][0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'user', content: expect.stringContaining('not a native tool call') })
    ]));
    expect(guides.fulfill).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('The answer after reading the guide.');
    expect(visible.join('')).toBe(result.content);
    expect(result.usage?.totalTokens).toBe(15);
  });

  it('bounds repeated empty native calls and reports a tool failure', async () => {
    client.createChatCompletion.mockResolvedValue({ content: '', finishReason: 'tool_calls' });
    const guides = capability();
    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });
    expect(client.createChatCompletion).toHaveBeenCalledTimes(2);
    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(result.content).toContain('could not complete its tool request');
  });

  it('keeps the XML reminder and allows a bounded recovery in the next capability round', async () => {
    const guides = capability();
    client.createChatCompletion
      .mockResolvedValueOnce({ content: '', finishReason: 'tool_calls' })
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, finishReason: 'stop' })
      .mockResolvedValueOnce({ content: '', finishReason: 'tool_calls' })
      .mockResolvedValueOnce({ content: GUIDE_REQUEST, finishReason: 'stop' })
      .mockResolvedValueOnce({ content: 'Answer after both reads.', finishReason: 'stop' });
    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });
    expect(result.content).toBe('Answer after both reads.');
    expect(guides.fulfill).toHaveBeenCalledTimes(2);
    expect(client.createChatCompletion.mock.calls[2][0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'user', content: expect.stringContaining('do not use native tool calls') })
    ]));
    expect(client.createChatCompletion).toHaveBeenCalledTimes(5);
  });

  it('delivers a room capability status only to the initiating run', async () => {
    const roomStatus = jest.fn();
    client.createChatCompletion
      .mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValueOnce({ content: 'Finished.' });
    await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Look this up.',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability(),
      options: { onCapabilityStatus: roomStatus }
    });
    expect(roomStatus).toHaveBeenCalledWith('Jill is checking the dictionary…', 'Dictionary · liminal');
    expect(statusCallback).not.toHaveBeenCalled();
  });

  it('buffers an exact XML request, then progressively streams the final answer', async () => {
    const guides = capability();
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream(['<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>']))
      .mockReturnValueOnce(stream([
        'Final answer begins with enough ordinary prose to clear the protocol guard. ',
        'It continues as a separate streamed chunk.'
      ]));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).toHaveBeenCalledWith({ operation: 'resource.read', paths: ['dialogue.md'] });
    expect(statusCallback).toHaveBeenCalledWith('Loading requested craft guides...', 'Dialogue');
    expect(visible.join('')).toBe('Final answer begins with enough ordinary prose to clear the protocol guard. It continues as a separate streamed chunk.');
    expect(visible.length).toBeGreaterThan(1);
    expect(result.content).toBe('Final answer begins with enough ordinary prose to clear the protocol guard. It continues as a separate streamed chunk.');
    expect(result.usedGuides).toEqual(['dialogue.md']);
    expect(result.usage?.totalTokens).toBe(10);
    expect(result.artifacts).toEqual([expect.objectContaining({ id: 'dialogue.md', reason: 'Requested craft guide' })]);
    expect(conversations.getActiveConversationCount()).toBe(0);
  });

  it('does not fulfill or leak a mixed candidate and recovers final prose', async () => {
    const guides = capability();
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([GUIDE_REQUEST, ' Here is the actual answer.']))
      .mockReturnValueOnce(stream(['Recovered complete answer.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(visible.join('')).toBe('Recovered complete answer.');
    expect(result.content).toBe('Recovered complete answer.');
  });

  it('continues streaming safe prose before a mixed tool call without leaking its markup', async () => {
    const guides = capability();
    const mixed = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([
        'The opening diagnosis is still useful and safely visible. ',
        mixed,
        'This prose is intentionally hidden because it followed invalid protocol markup.'
      ]))
      .mockReturnValueOnce(stream(['Recovered final answer.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(visible.join('')).toBe('The opening diagnosis is still useful and safely visible. Recovered final answer.');
    expect(visible.join('')).not.toContain('prose-minion-tool-call');
    expect(result.content).toBe('Recovered final answer.');
  });

  it('delivers an answer that quotes the protocol tag instead of trading it for a correction turn', async () => {
    const guides = capability();
    const quotingAnswer = 'The engine expects `<prose-minion-tool-call name="resource.read">` markup, ' +
      'but no guides were needed. The dialogue reads cleanly and the beats are well placed.';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([
        'The engine expects `<prose-minion-tool-call name="resource.read">` markup, ',
        'but no guides were needed. The dialogue reads cleanly and the beats are well placed.'
      ]));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(guides.invalidRequestInstruction).not.toHaveBeenCalled();
    expect(client.createStreamingChatCompletion).toHaveBeenCalledTimes(1);
    expect(visible.join('')).toBe(quotingAnswer);
    expect(result.content).toBe(quotingAnswer);
  });

  it('streams a long answer progressively even when it opens with narrated-sounding intent', async () => {
    const guides = capability();
    const opener = 'Let me check the pacing in this scene before giving feedback: ';
    const body = 'the paragraph rhythm holds steady and the dialogue beats are spaced well. '.repeat(8);
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([opener, ...body.match(/.{1,80}/g)!]));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(visible.length).toBeGreaterThan(2);
    expect(visible.join('').trim()).toBe(`${opener}${body}`.trim());
    expect(result.content).toBe(`${opener}${body}`.trim());
  });

  it('accepts a narrated request preamble on the first turn without burning the correction turn', async () => {
    const guides = capability();
    const narratedRequest = `I need to access several craft guides before answering.\n${GUIDE_REQUEST}`;
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([narratedRequest]))
      .mockReturnValueOnce(stream(['Guide-backed final response.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.invalidRequestInstruction).not.toHaveBeenCalled();
    expect(guides.fulfill).toHaveBeenCalledWith({ operation: 'resource.read', paths: ['dialogue.md'] });
    expect(visible.join('')).toBe('Guide-backed final response.');
    expect(result.content).toBe('Guide-backed final response.');
  });

  it('accepts a narrated Workshop resource search without burning its correction turn', async () => {
    const adapter = personaCapability();
    const codec = new WorkshopCapabilityXmlCodec();
    adapter.inspectRequest.mockImplementation(candidate => codec.inspect(candidate));
    const resourceSearch = [
      'I should search the character files before answering.',
      '<prose-minion-tool-call name="resource.search">',
      '<query>Micah</query>',
      '<group>characters</group>',
      '</prose-minion-tool-call>'
    ].join('\n');
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([resourceSearch]))
      .mockReturnValueOnce(stream(['Micah-backed final response.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Read Micah\'s guide.',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter,
      options: { onToken: token => visible.push(token) }
    });

    expect(adapter.invalidRequestInstruction).not.toHaveBeenCalled();
    expect(adapter.fulfill).toHaveBeenCalledWith({
      capability: 'resource.search', query: 'Micah', group: 'characters'
    });
    expect(visible.join('')).toBe('Micah-backed final response.');
    expect(result.content).toBe('Micah-backed final response.');
  });

  it('recovers from an invalid protocol-only response with a final answer instead of a blank result', async () => {
    const guides = capability();
    guides.handleInvalidRequest = jest.fn(() => [{
      catalog: 'guides', id: 'rejected-1', label: 'Rejected guide request',
      category: 'rejected', size: 0, reason: 'Invalid path'
    }]);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([invalid]))
      .mockReturnValueOnce(stream(['A final answer after the rejected request.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(guides.handleInvalidRequest).toHaveBeenCalledTimes(1);
    expect(guides.invalidRequestInstruction).toHaveBeenCalledTimes(1);
    expect(result.artifacts).toEqual([expect.objectContaining({ id: 'rejected-1' })]);
    expect(visible.join('')).toBe('A final answer after the rejected request.');
    expect(result.content).toBe('A final answer after the rejected request.');
  });

  it('logs the accepted request paths and the delivered evidence for diagnosis', async () => {
    const guides = capability();
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const diagnosticEngine = new AgentRunEngine(client as never, conversations, undefined, output);
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([GUIDE_REQUEST]))
      .mockReturnValueOnce(stream(['Guide-backed final response.']));

    try {
      await diagnosticEngine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
        policy: AGENT_RUN_POLICIES.assistant, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      diagnosticEngine.dispose();
    }

    const logs = output.appendLine.mock.calls.flat().join('\n');
    expect(logs).toContain('Accepted guides capability request: 1 path(s): dialogue.md');
    expect(logs).toContain('Fulfilled guides capability 1/2');
    expect(logs).toContain('delivered=1');
  });

  it('logs the full rejected assistant response only when debug logging is opted in', async () => {
    const guides = capability();
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const debugSettings = { get: jest.fn().mockReturnValue(true) };
    const diagnosticEngine = new AgentRunEngine(client as never, conversations, undefined, output, undefined, debugSettings as never);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([invalid]))
      .mockReturnValueOnce(stream(['Safe final prose.']));

    try {
      await diagnosticEngine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'PRIVATE PASSAGE',
        policy: AGENT_RUN_POLICIES.assistant, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      diagnosticEngine.dispose();
    }

    const logs = output.appendLine.mock.calls.flat().join('\n');
    expect(debugSettings.get).toHaveBeenCalledWith('proseMinion', 'debugLogging', false);
    expect(logs).toContain('reason=path-not-allowlisted');
    expect(logs).toContain('BEGIN REJECTED CAPABILITY RESPONSE');
    expect(logs).toContain(invalid);
    expect(logs).toContain('END REJECTED CAPABILITY RESPONSE');
    expect(logs).not.toContain('PRIVATE PASSAGE');
  });

  it('dumps a rejected response through the capability\'s redaction, so no memory proposal reaches the log (ADR 2026-11-04 D9)', async () => {
    const guides = { ...capability(), redactPrivateControls: (content: string) => extractWorkshopReplyControls(content, { memoryOpen: false }).redacted };
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const debugSettings = { get: jest.fn().mockReturnValue(true) };
    const diagnosticEngine = new AgentRunEngine(client as never, conversations, undefined, output, undefined, debugSettings as never);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    const trailer = '<prose-minion-memory-proposal><title>MEMORY-SENTINEL</title></prose-minion-memory-proposal>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([`${invalid}\n\n${trailer}`]))
      .mockReturnValueOnce(stream(['Safe final prose.']));

    try {
      await diagnosticEngine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
        policy: AGENT_RUN_POLICIES.assistant, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      diagnosticEngine.dispose();
    }

    const logs = output.appendLine.mock.calls.flat().join('\n');
    expect(logs).toContain('BEGIN REJECTED CAPABILITY RESPONSE');
    expect(logs).toContain('[project memory proposal removed]');
    expect(logs).not.toContain('MEMORY-SENTINEL');
  });

  it('never replays, retains or logs a memory proposal from an intermediate response (PR #200 F-01)', async () => {
    const redact = (content: string) => extractWorkshopReplyControls(content, { memoryOpen: false }).redacted;
    // A trailing proposal beside a call is accepted here, so both paths that
    // replay an intermediate response (correction and capability round) run.
    const guides = {
      ...capability(),
      catalog: 'workshopToolContext' as const,
      inspectRequest: jest.fn((candidate: string) => guideGate.inspect(extractWorkshopReplyControls(candidate, { memoryOpen: false }).rest)),
      redactPrivateControls: redact
    };
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const debugSettings = { get: jest.fn().mockReturnValue(true) };
    const retaining = new AgentRunEngine(client as never, conversations, undefined, output, undefined, debugSettings as never);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    const trailer = (n: number) => `<prose-minion-memory-proposal><title>MEMORY-SENTINEL-${n}</title></prose-minion-memory-proposal>`;
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([`${invalid}\n\n${trailer(1)}`]))
      .mockReturnValueOnce(stream([`${GUIDE_REQUEST}\n\n${trailer(2)}`]))
      .mockReturnValueOnce(stream(['Final prose.']));

    let result;
    try {
      result = await retaining.runInitial({
        toolName: 'workshop-tool', systemMessage: 'System', userMessage: 'Analyze this.',
        policy: AGENT_RUN_POLICIES.workshopTool, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      retaining.dispose();
    }

    expect(guides.fulfill).toHaveBeenCalledTimes(1);
    const replayed = JSON.stringify(client.createStreamingChatCompletion.mock.calls.slice(1));
    expect(replayed).toContain('[project memory proposal removed]');
    expect(replayed).toContain('outside-catalog.md');
    expect(replayed).toContain('dialogue.md');
    expect(replayed).not.toContain('MEMORY-SENTINEL');
    expect(JSON.stringify(conversations.getMessages(result.conversationId!))).not.toContain('MEMORY-SENTINEL');
    expect(output.appendLine.mock.calls.flat().join('\n')).not.toContain('MEMORY-SENTINEL');
  });

  it.each([true, false])('never replays, retains or logs an overlapping-tag proposal (PR #200 F-03 recheck; debug %s)', async (debug) => {
    const redact = (content: string) => extractWorkshopReplyControls(content, { memoryOpen: false }).redacted;
    const guides = {
      ...capability(),
      catalog: 'workshopToolContext' as const,
      inspectRequest: jest.fn((candidate: string) => guideGate.inspect(extractWorkshopReplyControls(candidate, { memoryOpen: false }).rest)),
      redactPrivateControls: redact
    };
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const debugSettings = { get: jest.fn().mockReturnValue(debug) };
    const retaining = new AgentRunEngine(client as never, conversations, undefined, output, undefined, debugSettings as never);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    const witness = '<prose-minion-memory-proposal data-x="</prose-minion-memory-proposal>">PRIVATE_MEMORY_SENTINEL_71bb</prose-minion-memory-proposal>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([`${invalid}\n\n${witness}`]))
      .mockReturnValueOnce(stream([`${GUIDE_REQUEST}\n\n${witness}`]))
      .mockReturnValueOnce(stream(['Final prose.']));

    let result;
    try {
      result = await retaining.runInitial({
        toolName: 'workshop-tool', systemMessage: 'System', userMessage: 'Analyze this.',
        policy: AGENT_RUN_POLICIES.workshopTool, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      retaining.dispose();
    }

    expect(guides.fulfill).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(client.createStreamingChatCompletion.mock.calls.slice(1))).not.toContain('PRIVATE_MEMORY_SENTINEL');
    expect(JSON.stringify(conversations.getMessages(result.conversationId!))).not.toContain('PRIVATE_MEMORY_SENTINEL');
    expect(output.appendLine.mock.calls.flat().join('\n')).not.toContain('PRIVATE_MEMORY_SENTINEL');
  });

  it('withholds the full rejected-response dump by default and says how to enable it', async () => {
    const guides = capability();
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const quietEngine = new AgentRunEngine(client as never, conversations, undefined, output);
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([invalid]))
      .mockReturnValueOnce(stream(['Safe final prose.']));

    try {
      await quietEngine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'PRIVATE PASSAGE',
        policy: AGENT_RUN_POLICIES.assistant, capability: guides,
        options: { onToken: jest.fn() }
      });
    } finally {
      quietEngine.dispose();
    }

    const logs = output.appendLine.mock.calls.flat().join('\n');
    expect(logs).toContain('reason=path-not-allowlisted');
    expect(logs).toContain('proseMinion.debugLogging');
    expect(logs).not.toContain('BEGIN REJECTED CAPABILITY RESPONSE');
  });

  it('appends the truncation notice when a run ends with finish_reason length', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Partial analysis', finishReason: 'length' });

    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { maxTokensIsSetting: true }
    });

    expect(result.content).toContain('Partial analysis');
    expect(result.content).toContain('⚠️ Response truncated. Increase Max Tokens in settings.');
    expect(result.rawContent).toBe('Partial analysis');
  });

  it('accepts a Markdown-fenced XML request instead of burning the correction turn', async () => {
    const guides = capability();
    const request = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream(['```xml\n', request, '\n```']))
      .mockReturnValueOnce(stream(['A guide-backed answer after the fenced request.']));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(guides.fulfill).toHaveBeenCalledWith({ operation: 'resource.read', paths: ['dialogue.md'] });
    expect(guides.invalidRequestInstruction).not.toHaveBeenCalled();
    expect(visible.join('')).toBe('A guide-backed answer after the fenced request.');
    expect(result.content).toBe('A guide-backed answer after the fenced request.');
  });

  it('recovers from a rejected request on a non-streaming route', async () => {
    const guides = capability();
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    client.createChatCompletion
      .mockResolvedValueOnce({ content: invalid, finishReason: 'stop' })
      .mockResolvedValueOnce({ content: 'Non-streaming recovery answer.', finishReason: 'stop' });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });

    expect(client.createChatCompletion).toHaveBeenCalledTimes(2);
    expect(guides.fulfill).not.toHaveBeenCalled();
    expect(result.content).toBe('Non-streaming recovery answer.');
  });

  it('bounds repeated invalid-request correction and returns explicit fallback prose', async () => {
    const guides = capability();
    const invalid = '<prose-minion-tool-call name="resource.read"><paths><path>outside-catalog.md</path></paths></prose-minion-tool-call>';
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([invalid]))
      .mockReturnValueOnce(stream([invalid]));
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides,
      options: { onToken: token => visible.push(token) }
    });

    expect(client.createStreamingChatCompletion).toHaveBeenCalledTimes(2);
    expect(result.content).toBe('The assistant could not complete its tool request. Please try again; if the problem continues, try another model.');
    expect(visible.join('')).toBe(result.content);
  });

  it('preserves partial cancellation but never retains an abandoned exchange', async () => {
    client.createStreamingChatCompletion.mockReturnValue((async function* () {
      yield { token: 'Partial', done: false };
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    })());

    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { onToken: jest.fn() }
    });

    expect(result).toMatchObject({ content: 'Partial', cancelled: true, conversationId: undefined });
    expect(conversations.getActiveConversationCount()).toBe(0);
  });

  it('retains visible partial content when a typed provider error interrupts the stream', async () => {
    client.createStreamingChatCompletion.mockReturnValue((async function* () {
      yield { token: 'A complete visible thought.', done: false };
      throw new OpenRouterApiError(
        'provider disconnected',
        502,
        'provider_unavailable'
      );
    })());
    const visible: string[] = [];

    const result = await engine.runInitial({
      toolName: 'host',
      systemMessage: 'System',
      userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: personaCapability(),
      options: { onToken: token => visible.push(token) }
    });

    expect(result).toMatchObject({
      finishReason: 'provider-interrupted',
      cancelled: false,
      conversationId: expect.any(String)
    });
    expect(result.content).toContain('A complete visible thought.');
    expect(result.content).toContain('provider interrupted this response');
    expect(visible.join('')).toBe('A complete visible thought.');
    expect(conversations.getMessages(result.conversationId!).at(-1)?.content)
      .toContain('provider interrupted this response');
  });

  it('still classifies an in-stream provider error when no visible prose arrived', async () => {
    client.createStreamingChatCompletion.mockReturnValue((async function* () {
      throw new OpenRouterApiError('slow down', 429, 'rate_limit_exceeded');
    })());

    await expect(engine.runInitial({
      toolName: 'host',
      systemMessage: 'System',
      userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.assistantWithoutResources,
      options: { onToken: jest.fn() }
    })).rejects.toMatchObject({
      name: 'AgentRunUnavailableError',
      reason: 'rate-limited'
    });
  });

  it('does not invent telemetry or retain history when transport fails before completion', async () => {
    client.createChatCompletion.mockRejectedValueOnce(new Error('network unavailable'));

    await expect(engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    })).rejects.toThrow('network unavailable');
    expect(conversations.getActiveConversationCount()).toBe(0);
  });

  it('keeps direct retained continuation as a history operation with no capability rounds', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello', finishReason: 'stop' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    client.createChatCompletion.mockResolvedValueOnce({ content: '<prose-minion-tool-call name="resource.read"><paths><path>secret.md</path></paths></prose-minion-tool-call> Continued reply', finishReason: 'stop' });

    const result = await engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: 'Follow up',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });

    expect(result.content).toContain('Continued reply');
    expect(conversations.getConversationInfo(initial.conversationId!)?.messageCount).toBe(5);
  });

  it('runs the same bounded capability loop on retained continuation and aggregates nested usage once', async () => {
    const initialCapability = personaCapability();
    client.createChatCompletion.mockResolvedValueOnce({
      content: 'Host hello', finishReason: 'stop',
      usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
    });
    const initial = await engine.runInitial({
      toolName: 'host',
      systemMessage: 'System',
      userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: initialCapability
    });

    const followUpCapability = personaCapability();
    client.createChatCompletion
      .mockResolvedValueOnce({
        content: PERSONA_REQUEST,
        usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
      })
      .mockResolvedValueOnce({
        content: 'Dictionary-backed follow-up.',
        usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
      });
    const result = await engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: 'Could this word work?',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: followUpCapability
    });

    expect(followUpCapability.fulfill).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('Dictionary-backed follow-up.');
    expect(result.usage?.totalTokens).toBe(17);
    expect(result.usage?.requestCount).toBe(3);
    expect(client.createChatCompletion.mock.calls.at(-2)?.[0]).toEqual(expect.arrayContaining([
      expect.objectContaining({
        role: 'user',
        content: expect.stringContaining('Fresh capability budget for this user turn.')
      })
    ]));
    expect(conversations.getConversationInfo(initial.conversationId!)?.messageCount).toBe(7);
  });

  it('runs rejected-request correction through retained continuation', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability()
    });
    const adapter = personaCapability();
    const invalid = '<prose-minion-tool-call name="secrets.read"></prose-minion-tool-call>';
    adapter.inspectRequest.mockImplementation(candidate => candidate === invalid
      ? { kind: 'invalid', reason: 'unknown-capability' }
      : { kind: 'none' });
    client.createChatCompletion
      .mockResolvedValueOnce({ content: invalid })
      .mockResolvedValueOnce({ content: 'Corrected continuation answer.' });

    const result = await engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: 'Try that again.',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: adapter
    });

    expect(adapter.invalidRequestInstruction).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('Corrected continuation answer.');
  });

  describe('an awaited correction (ADR 2026-12-04 D9)', () => {
    const INVALID = '<prose-minion-tool-call name="secrets.read"></prose-minion-tool-call>';
    const rejecting = () => {
      const adapter = personaCapability();
      adapter.inspectRequest.mockImplementation(candidate => candidate === INVALID
        ? { kind: 'invalid', reason: 'unknown-capability' }
        : candidate === PERSONA_REQUEST
          ? { kind: 'request', request: { capability: 'dictionary.lookup', word: 'liminal', context: 'threshold', purpose: 'tone' } }
          : { kind: 'none' });
      return adapter;
    };

    it('waits for the words, then sends them as the correction', async () => {
      const adapter = rejecting();
      adapter.invalidRequestInstruction.mockImplementation(async () => 'Awaited words: send it again.');
      client.createChatCompletion
        .mockResolvedValueOnce({ content: INVALID })
        .mockResolvedValueOnce({ content: 'Answered without it.' });
      const result = await engine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Look it up.',
        policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter
      });
      expect(result.content).toBe('Answered without it.');
      expect(client.createChatCompletion.mock.calls[1][0].at(-1)).toEqual({ role: 'user', content: 'Awaited words: send it again.' });
    });

    it('never runs a request the words quote: only the persona\'s own next reply is read (H3)', async () => {
      const adapter = rejecting();
      adapter.invalidRequestInstruction.mockImplementation(async () => `A corrected request, checked by the host:\n${PERSONA_REQUEST}`);
      client.createChatCompletion
        .mockResolvedValueOnce({ content: INVALID })
        .mockResolvedValueOnce({ content: 'I will answer without the dictionary.' });
      const result = await engine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Look it up.',
        policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter
      });
      expect(adapter.fulfill).not.toHaveBeenCalled();
      expect(result.content).toBe('I will answer without the dictionary.');
    });

    it('ends a run stopped while the words were awaited, with no correction sent', async () => {
      const adapter = rejecting();
      const controller = new AbortController();
      adapter.invalidRequestInstruction.mockImplementation(async () => {
        controller.abort();
        return 'Too late.';
      });
      client.createChatCompletion.mockResolvedValueOnce({ content: INVALID });
      const result = await engine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Look it up.',
        policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter, options: { signal: controller.signal }
      });
      expect(result.cancelled).toBe(true);
      expect(client.createChatCompletion).toHaveBeenCalledTimes(1);
    });

    describe('the correction budget (ADR 2026-07-10, addendum 2026-12-24)', () => {
      const answer = async (policy: RunPolicy, ...contents: string[]) => {
        const adapter = rejecting();
        adapter.invalidRequestInstruction.mockImplementation(async () => 'Try again.');
        contents.forEach((content) => client.createChatCompletion.mockResolvedValueOnce({ content }));
        const result = await engine.runInitial({
          toolName: 'host', systemMessage: 'System', userMessage: 'Look it up.', policy, capability: adapter
        });
        return { adapter, result };
      };

      it('starts again once a request is answered: a later slip is corrected too', async () => {
        const { adapter, result } = await answer(AGENT_RUN_POLICIES.workshopHost,
          INVALID, PERSONA_REQUEST, INVALID, PERSONA_REQUEST, 'Here is what I found.');
        expect(result.content).toBe('Here is what I found.');
        expect(adapter.invalidRequestInstruction).toHaveBeenCalledTimes(2);
        expect(adapter.fulfill).toHaveBeenCalledTimes(2);
      });

      it('ends at the run\'s total, however many requests were answered between', async () => {
        const total = AGENT_RUN_POLICIES.workshopHost.maxCorrectionTurnsPerRun!;
        const { adapter, result } = await answer(AGENT_RUN_POLICIES.workshopHost,
          ...Array.from({ length: total }, () => [INVALID, PERSONA_REQUEST]).flat(), INVALID, 'Never reached');
        expect(adapter.invalidRequestInstruction).toHaveBeenCalledTimes(total);
        expect(result.content).toContain('could not complete its tool request');
      });

      it('never starts again for a policy that names no run total', async () => {
        const { adapter, result } = await answer({ ...AGENT_RUN_POLICIES.workshopHost, maxCorrectionTurnsPerRun: undefined },
          INVALID, PERSONA_REQUEST, INVALID, 'Never reached');
        expect(adapter.invalidRequestInstruction).toHaveBeenCalledTimes(1);
        expect(result.content).toContain('could not complete its tool request');
      });
    });

    it('never asks for words once the correction budget is spent', async () => {
      const adapter = rejecting();
      adapter.invalidRequestInstruction.mockImplementation(async () => 'Try again.');
      for (let call = 0; call <= AGENT_RUN_POLICIES.workshopHost.maxCorrectionTurns; call += 1) {
        client.createChatCompletion.mockResolvedValueOnce({ content: INVALID });
      }
      await engine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Look it up.',
        policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter
      });
      expect(adapter.invalidRequestInstruction).toHaveBeenCalledTimes(AGENT_RUN_POLICIES.workshopHost.maxCorrectionTurns);
    });
  });

  it('forces final prose after the turn\'s capability calls on retained continuation', async () => {
    const { callsPerTurn } = PROMPT_BUDGETS.workshopCapability;
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability()
    });
    const adapter = personaCapability();
    adapter.handleCapabilityLimit = jest.fn(() => [{
      catalog: 'workshopPersona', id: 'limit-1', label: 'Rejected resource request',
      category: 'resource.read', size: 0, reason: 'Round cap'
    }]);
    queuePersonaRequestsPastTheLimit(callsPerTurn, 'Continuation final after the limit.');

    const result = await engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: 'Use whatever evidence you need.',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: adapter
    });

    expect(adapter.fulfill).toHaveBeenCalledTimes(callsPerTurn);
    expect(adapter.handleCapabilityLimit).toHaveBeenCalledTimes(1);
    expect(adapter.limitInstruction).toHaveBeenCalledTimes(1);
    expect(result.artifacts).toEqual([expect.objectContaining({ id: 'limit-1' })]);
    expect(result.content).toBe('Continuation final after the limit.');
  });

  it('withholds rejected Workshop lookup narration and attributes the rejection log', async () => {
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    const diagnosticEngine = new AgentRunEngine(client as never, conversations, undefined, output);
    const adapter = personaCapability();
    const narration = 'I want to look up that word first. ';
    const mixed = `${narration}${PERSONA_REQUEST}`;
    adapter.inspectRequest.mockImplementation(candidate => candidate === mixed
      ? {
          kind: 'invalid',
          reason: 'mixed-content',
          operation: 'analysis.run',
          field: 'excerptText'
        }
      : { kind: 'none' });
    client.createStreamingChatCompletion
      .mockReturnValueOnce(stream([narration, PERSONA_REQUEST]))
      .mockReturnValueOnce(stream(['Recovered Workshop answer.']));
    const visible: string[] = [];

    try {
      const result = await diagnosticEngine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Help.',
        policy: AGENT_RUN_POLICIES.workshopHost,
        capability: adapter,
        options: { onToken: token => visible.push(token) }
      });

      expect(visible.join('')).toBe('Recovered Workshop answer.');
      expect(result.content).toBe('Recovered Workshop answer.');
      expect(output.appendLine.mock.calls.flat().join('\n')).toContain(
        'Rejected workshopPersona capability request request=host-request persona=jill:' +
        ' operation=analysis.run field=excerptText reason=mixed-content.'
      );
    } finally {
      diagnosticEngine.dispose();
    }
  });

  it('delivers a pending host frame once within capability rounds and commits nothing when cancelled', async () => {
    client.createChatCompletion.mockResolvedValueOnce({
      content: 'Host hello',
      usage: { promptTokens: 10, completionTokens: 2, totalTokens: 12 },
      observation: {
        modelId: 'model/a', promptTokens: 10, completionTokens: 2, totalTokens: 12,
        requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'unknown', measuredAt: 1
      }
    });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: personaCapability()
    });
    const before = conversations.getConversationInfo(initial.conversationId!)?.messageCount;
    const contextBefore = conversations.getContextBudget(initial.conversationId!);
    const controller = new AbortController();
    const fulfill = jest.fn().mockImplementation(async () => {
      controller.abort(new Error('cancel after evidence'));
      return { evidence: 'Completed evidence', deliveredItems: ['dictionary.lookup:success'], artifacts: [] };
    });
    client.createChatCompletion
      .mockResolvedValueOnce({
        content: PERSONA_REQUEST,
        usage: { promptTokens: 20, completionTokens: 2, totalTokens: 22 },
        observation: {
          modelId: 'model/a', promptTokens: 20, completionTokens: 2, totalTokens: 22,
          requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'unknown', measuredAt: 2
        }
      })
      .mockResolvedValueOnce({
        content: 'This response is abandoned.',
        usage: { promptTokens: 30, completionTokens: 3, totalTokens: 33 },
        observation: {
          modelId: 'model/a', promptTokens: 30, completionTokens: 3, totalTokens: 33,
          requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'unknown', measuredAt: 3
        }
      });
    const pendingFrame = '<pinned-excerpt version="2">Revised once.</pinned-excerpt>\nWriter asks again.';

    const result = await engine.continueConversation({
      conversationId: initial.conversationId!,
      userMessage: pendingFrame,
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: personaCapability(fulfill),
      options: { signal: controller.signal }
    });

    const capabilityRoundMessages = client.createChatCompletion.mock.calls.at(-1)![0];
    expect(capabilityRoundMessages.filter((message: { content: string }) =>
      message.content.includes('<pinned-excerpt version="2">'))).toHaveLength(1);
    expect(result.cancelled).toBe(true);
    expect(conversations.getConversationInfo(initial.conversationId!)?.messageCount).toBe(before);
    expect(conversations.getContextBudget(initial.conversationId!)).toEqual(contextBefore);
  });

  it('resets the persona call budget per user turn and forces final prose at the boundary', async () => {
    const { callsPerTurn } = PROMPT_BUDGETS.workshopCapability;
    queuePersonaRequestsPastTheLimit(callsPerTurn, 'Final after the limit.');
    const adapter = personaCapability();

    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Help.',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: adapter
    });

    expect(adapter.fulfill).toHaveBeenCalledTimes(callsPerTurn);
    expect(adapter.limitInstruction).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('Final after the limit.');
  });

  it('bounds configured context-file capability rounds and forces a final response', async () => {
    const contextCapability = {
      ...capability(),
      catalog: 'projectContext' as const,
      inspectRequest: jest.fn((candidate: string) => candidate === '<prose-minion-tool-call name="resource.read"><paths><path>mara.md</path></paths></prose-minion-tool-call>'
        ? { kind: 'request', request: { operation: 'resource.read', paths: ['mara.md'] } }
        : { kind: 'none' }),
      fulfill: jest.fn().mockResolvedValue({ evidence: 'Mara evidence', deliveredItems: ['mara.md'], artifacts: [] }),
      limitInstruction: jest.fn(() => 'Produce the briefing now.')
    } as unknown as jest.Mocked<AgentCapability>;
    client.createChatCompletion
      .mockResolvedValueOnce({ content: '<prose-minion-tool-call name="resource.read"><paths><path>mara.md</path></paths></prose-minion-tool-call>' })
      .mockResolvedValueOnce({ content: '<prose-minion-tool-call name="resource.read"><paths><path>mara.md</path></paths></prose-minion-tool-call>' })
      .mockResolvedValueOnce({ content: '<prose-minion-tool-call name="resource.read"><paths><path>mara.md</path></paths></prose-minion-tool-call>' })
      .mockResolvedValueOnce({ content: 'Final briefing' });

    const result = await engine.runInitial({
      toolName: 'context', systemMessage: 'System', userMessage: 'Build a brief.',
      policy: AGENT_RUN_POLICIES.context, capability: contextCapability
    });

    expect(contextCapability.fulfill).toHaveBeenCalledTimes(2);
    expect(contextCapability.limitInstruction).toHaveBeenCalledTimes(1);
    expect(client.createChatCompletion).toHaveBeenCalledTimes(4);
    expect(result.content).toBe('Final briefing');
    expect(result.requestedResources).toEqual(['mara.md']);
  });

  it('forces a final answer when guide requests reach their configured round limit', async () => {
    const guides = capability();
    const request = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
    client.createChatCompletion
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: 'Final guide-backed answer' });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });

    expect(guides.fulfill).toHaveBeenCalledTimes(2);
    expect(guides.limitInstruction).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('Final guide-backed answer');
  });

  it('retries a forced final turn that returns another XML request instead of ending blank', async () => {
    const guides = capability();
    const request = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
    client.createChatCompletion
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: request })
      .mockResolvedValueOnce({ content: 'Recovered final guide-backed answer' });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });

    expect(guides.fulfill).toHaveBeenCalledTimes(2);
    expect(client.createChatCompletion).toHaveBeenCalledTimes(5);
    expect(result.content).toBe('Recovered final guide-backed answer');
  });

  it('returns an explicit failure instead of a blank panel when forced-final retries keep requesting resources', async () => {
    const guides = capability();
    const request = '<prose-minion-tool-call name="resource.read"><paths><path>dialogue.md</path></paths></prose-minion-tool-call>';
    client.createChatCompletion.mockResolvedValue({ content: request });

    const result = await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze this.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });

    expect(guides.fulfill).toHaveBeenCalledTimes(2);
    expect(result.content).toContain('exhausted its capability-call limit');
  });

  it('stamps stable art-N ids on retained capability evidence at injection (ADR 2026-07-18)', async () => {
    const persona = personaCapability();
    client.createChatCompletion
      .mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValueOnce({ content: 'Dictionary-backed answer.' });

    const result = await engine.runInitial({
      toolName: 'host', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopHost, capability: persona
    });

    const history = conversations.getMessages(result.conversationId!);
    const evidenceEntry = history.find(message => message.content.includes('Dictionary evidence'));
    expect(evidenceEntry).toMatchObject({
      role: 'user',
      content: '<agent-artifact id="art-1">\nDictionary evidence\n</agent-artifact>'
    });

    // A second capability round in the SAME conversation mints the next id.
    const followUp = personaCapability();
    client.createChatCompletion
      .mockResolvedValueOnce({ content: PERSONA_REQUEST })
      .mockResolvedValueOnce({ content: 'Second answer.' });
    await engine.continueConversation({
      conversationId: result.conversationId!,
      userMessage: 'Again?',
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: followUp
    });
    const artifactIds = conversations.getMessages(result.conversationId!)
      .flatMap(message => [...message.content.matchAll(/<agent-artifact id="(art-\d+)">/g)].map(m => m[1]));
    expect(artifactIds).toEqual(['art-1', 'art-2']);
  });

  it('leaves discard-run evidence unstamped — no address is needed for history that never persists', async () => {
    const guides = capability();
    client.createChatCompletion
      .mockResolvedValueOnce({ content: GUIDE_REQUEST })
      .mockResolvedValueOnce({ content: 'Guide-backed answer.' });

    await engine.runInitial({
      toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
      policy: AGENT_RUN_POLICIES.assistant, capability: guides
    });

    const evidenceTurnMessages = client.createChatCompletion.mock.calls[1][0] as Array<{ role: string; content: string }>;
    const evidenceEntry = evidenceTurnMessages.find(message => message.content.includes('Evidence for dialogue.md'));
    expect(evidenceEntry?.content).toBe('Evidence for dialogue.md');
    expect(evidenceEntry?.content).not.toContain('<agent-artifact');
  });

  it('replaces a settled retained system message between runs and the next turn runs against it (ADR 2026-07-20)', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello', finishReason: 'stop' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'Old system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const conversationId = initial.conversationId!;

    expect(engine.isConversationActive(conversationId)).toBe(false);
    engine.replaceSystemMessagesBetweenRuns([{ conversationId, systemMessage: 'New mode system' }]);

    expect(conversations.getMessages(conversationId)[0]).toEqual({ role: 'system', content: 'New mode system' });
    // The replacement governs the very next inference, not some later one.
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Mode-governed reply', finishReason: 'stop' });
    await engine.continueConversation({
      conversationId, userMessage: 'Again', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    expect(client.createChatCompletion.mock.calls.at(-1)?.[0][0]).toEqual({ role: 'system', content: 'New mode system' });
  });

  it('rejects replacement while the target run is in flight, then accepts it after settlement (ADR 2026-07-20)', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello', finishReason: 'stop' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'Old system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const conversationId = initial.conversationId!;

    const turn = deferredTurn();
    client.createChatCompletion.mockReturnValueOnce(turn.promise);
    const pending = engine.continueConversation({
      conversationId, userMessage: 'Follow up', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });

    // The id is marked synchronously, before the engine reads history.
    expect(engine.isConversationActive(conversationId)).toBe(true);
    expect(() => engine.replaceSystemMessagesBetweenRuns([
      { conversationId, systemMessage: 'Mid-flight replacement' }
    ])).toThrow(conversationId);
    expect(conversations.getMessages(conversationId)[0]).toEqual({ role: 'system', content: 'Old system' });

    turn.resolve({ content: 'Late reply', finishReason: 'stop' });
    await pending;

    expect(engine.isConversationActive(conversationId)).toBe(false);
    engine.replaceSystemMessagesBetweenRuns([{ conversationId, systemMessage: 'Between-run replacement' }]);
    expect(conversations.getMessages(conversationId)[0]).toEqual({ role: 'system', content: 'Between-run replacement' });
  });

  it('holds the initial run active from conversation creation until settlement (ADR 2026-07-20)', async () => {
    const startSpy = jest.spyOn(conversations, 'startConversation');
    const turn = deferredTurn();
    client.createChatCompletion.mockReturnValueOnce(turn.promise);
    const pending = engine.runInitial({
      toolName: 'host', systemMessage: 'Old system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const conversationId = startSpy.mock.results[0]!.value as string;

    // The first turn is committed to this conversation the moment it exists.
    expect(engine.isConversationActive(conversationId)).toBe(true);
    expect(() => engine.replaceSystemMessagesBetweenRuns([
      { conversationId, systemMessage: 'Too early' }
    ])).toThrow(conversationId);
    expect(conversations.getMessages(conversationId)[0]).toEqual({ role: 'system', content: 'Old system' });

    turn.resolve({ content: 'First reply', finishReason: 'stop' });
    const result = await pending;

    expect(result.conversationId).toBe(conversationId);
    expect(engine.isConversationActive(conversationId)).toBe(false);
  });

  it('rejects the whole batch when any target is active and leaves idle targets untouched (ADR 2026-07-20)', async () => {
    client.createChatCompletion
      .mockResolvedValueOnce({ content: 'Host hello', finishReason: 'stop' })
      .mockResolvedValueOnce({ content: 'Guest hello', finishReason: 'stop' });
    const host = await engine.runInitial({
      toolName: 'host', systemMessage: 'Host system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const guest = await engine.runInitial({
      toolName: 'guest', systemMessage: 'Guest system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const turn = deferredTurn();
    client.createChatCompletion.mockReturnValueOnce(turn.promise);
    const pending = engine.continueConversation({
      conversationId: guest.conversationId!, userMessage: 'Busy', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });

    let thrown: Error | undefined;
    try {
      engine.replaceSystemMessagesBetweenRuns([
        { conversationId: host.conversationId!, systemMessage: 'New host system' },
        { conversationId: guest.conversationId!, systemMessage: 'New guest system' }
      ]);
    } catch (error) {
      thrown = error as Error;
    }

    // The error names the offending id only, and the idle host is not
    // half-applied — a mode change is one batch or none.
    expect(thrown?.message).toContain(guest.conversationId!);
    expect(thrown?.message).not.toContain(host.conversationId!);
    expect(conversations.getMessages(host.conversationId!)[0]).toEqual({ role: 'system', content: 'Host system' });
    expect(conversations.getMessages(guest.conversationId!)[0]).toEqual({ role: 'system', content: 'Guest system' });

    turn.resolve({ content: 'Late guest reply', finishReason: 'stop' });
    await pending;

    engine.replaceSystemMessagesBetweenRuns([
      { conversationId: host.conversationId!, systemMessage: 'New host system' },
      { conversationId: guest.conversationId!, systemMessage: 'New guest system' }
    ]);
    expect(conversations.getMessages(host.conversationId!)[0]).toEqual({ role: 'system', content: 'New host system' });
    expect(conversations.getMessages(guest.conversationId!)[0]).toEqual({ role: 'system', content: 'New guest system' });
  });

  it('releases the active mark after cancellation and transport failure (ADR 2026-07-20)', async () => {
    client.createChatCompletion.mockResolvedValueOnce({ content: 'Host hello', finishReason: 'stop' });
    const initial = await engine.runInitial({
      toolName: 'host', systemMessage: 'Old system', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    const conversationId = initial.conversationId!;

    // Cancellation surfaces as a cancelled result, not a throw — and releases.
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    client.createChatCompletion.mockRejectedValueOnce(abortError);
    const cancelled = await engine.continueConversation({
      conversationId, userMessage: 'Cancelled turn', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    });
    expect(cancelled.cancelled).toBe(true);
    expect(engine.isConversationActive(conversationId)).toBe(false);

    // Transport failure propagates — and still releases.
    client.createChatCompletion.mockRejectedValueOnce(new Error('network unavailable'));
    await expect(engine.continueConversation({
      conversationId, userMessage: 'Failing turn', policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
    })).rejects.toThrow('network unavailable');
    expect(engine.isConversationActive(conversationId)).toBe(false);

    // A settled (even unhappy) conversation accepts between-run replacement.
    engine.replaceSystemMessagesBetweenRuns([{ conversationId, systemMessage: 'Post-failure replacement' }]);
    expect(conversations.getMessages(conversationId)[0]).toEqual({ role: 'system', content: 'Post-failure replacement' });
  });

  describe('context-source manifest collection (Phase 7)', () => {
    const observation = (promptTokens: number, measuredAt: number) => ({
      modelId: 'model/a', promptTokens, completionTokens: 2, totalTokens: promptTokens + 2,
      requestedMaxOutputTokens: 10_000, finishReason: 'stop', contextCompression: 'unknown' as const, measuredAt
    });

    it('commits a measured per-round delta for a single delivered source', async () => {
      const guides = capability();
      guides.fulfill.mockResolvedValueOnce({
        evidence: 'Evidence',
        deliveredItems: ['dialogue.md'],
        artifacts: [],
        deliveredSources: [{ kind: 'resource', label: 'Dialogue Tags', sizeChars: 480 }]
      });
      client.createChatCompletion
        .mockResolvedValueOnce({ content: GUIDE_REQUEST, observation: observation(38, 1) })
        .mockResolvedValueOnce({ content: 'Final response.', observation: observation(41, 2) });

      const result = await engine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
        policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
      });

      expect(conversations.getContextSources(result.conversationId)).toEqual([
        expect.objectContaining({
          kind: 'resource',
          origin: 'tool',
          label: 'Dialogue Tags',
          sizeChars: 480,
          promptTokensDelta: 3,
          isEstimate: false,
          artifactId: 'art-1'
        })
      ]);
    });

    it('stores a source\'s provenance only when the capability observed it, and keeps the fingerprint host-side (Wayfinding D4)', async () => {
      const fingerprint = 'c'.repeat(64);
      const guides = capability();
      guides.fulfill.mockResolvedValueOnce({
        evidence: 'Evidence',
        deliveredItems: ['characters/rabbit.md', 'Dialogue Tags'],
        artifacts: [],
        deliveredSources: [
          {
            kind: 'resource',
            label: 'characters/rabbit.md',
            configuredResource: { group: 'characters', path: 'characters/rabbit.md' },
            sizeChars: 300,
            turnId: 'turn-4-assistant-1',
            lineRange: { start: 2, end: 9 },
            sourceFingerprint: fingerprint
          },
          { kind: 'resource', label: 'Dialogue Tags', sizeChars: 100 }
        ]
      });
      client.createChatCompletion
        .mockResolvedValueOnce({ content: GUIDE_REQUEST, observation: observation(38, 1) })
        .mockResolvedValueOnce({ content: 'Final response.', observation: observation(41, 2) });

      const result = await engine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
        policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
      });

      const [read, guide] = conversations.getContextSources(result.conversationId);
      expect(read).toMatchObject({ turnId: 'turn-4-assistant-1', lineRange: { start: 2, end: 9 } });
      expect(read).not.toHaveProperty('sourceFingerprint');
      expect(guide).not.toHaveProperty('turnId');
      expect(guide).not.toHaveProperty('lineRange');
      expect(engine.findConversationContextSourceRead(result.conversationId, {
        group: 'characters', path: 'characters/rabbit.md', deliveredAt: read.deliveredAt
      })).toEqual({ lineRange: { start: 2, end: 9 }, sourceFingerprint: fingerprint });
    });

    it('apportions a multi-source round by size share and stays an estimate', async () => {
      const guides = capability();
      guides.fulfill.mockResolvedValueOnce({
        evidence: 'Evidence',
        deliveredItems: ['a', 'b'],
        artifacts: [],
        deliveredSources: [
          { kind: 'resource', label: 'ch-04.md', sizeChars: 300, configuredResource: { group: 'chapters', path: 'chapters/ch-04.md' } },
          { kind: 'resource', label: 'Pacing', sizeChars: 100 }
        ]
      });
      client.createChatCompletion
        .mockResolvedValueOnce({ content: GUIDE_REQUEST, observation: observation(100, 1) })
        .mockResolvedValueOnce({ content: 'Final.', observation: observation(140, 2) });

      const result = await engine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
        policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
      });

      expect(conversations.getContextSources(result.conversationId)).toEqual([
        expect.objectContaining({ label: 'ch-04.md', promptTokensDelta: 30, isEstimate: true, artifactId: 'art-1' }),
        expect.objectContaining({ label: 'Pacing', promptTokensDelta: 10, isEstimate: true, artifactId: 'art-1' })
      ]);
    });

    it('preserves the prior manifest when a later turn fails before committing', async () => {
      const guides = capability();
      guides.fulfill.mockResolvedValue({
        evidence: 'Evidence',
        deliveredItems: ['dialogue.md'],
        artifacts: [],
        deliveredSources: [{ kind: 'resource', label: 'Dialogue Tags', sizeChars: 480 }]
      });
      client.createChatCompletion
        .mockResolvedValueOnce({ content: GUIDE_REQUEST, observation: observation(38, 1) })
        .mockResolvedValueOnce({ content: 'First final.', observation: observation(41, 2) });
      const initial = await engine.runInitial({
        toolName: 'dialogue', systemMessage: 'System', userMessage: 'Analyze.',
        policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' }, capability: guides
      });
      const before = conversations.getContextSources(initial.conversationId);
      expect(before).toHaveLength(1);

      const followUp = capability();
      followUp.fulfill.mockResolvedValueOnce({
        evidence: 'More evidence',
        deliveredItems: ['dialogue.md'],
        artifacts: [],
        deliveredSources: [{ kind: 'resource', label: 'Second Guide', sizeChars: 100 }]
      });
      client.createChatCompletion
        .mockResolvedValueOnce({ content: GUIDE_REQUEST, observation: observation(50, 3) })
        .mockRejectedValueOnce(new Error('network unavailable'));
      await expect(engine.continueConversation({
        conversationId: initial.conversationId!,
        userMessage: 'Again.',
        policy: { ...AGENT_RUN_POLICIES.assistant, retention: 'retain' },
        capability: followUp
      })).rejects.toThrow('network unavailable');

      expect(conversations.getContextSources(initial.conversationId)).toEqual(before);
    });
  });

  describe('conversation archive boundary', () => {
    it('rejects export while a target run is active, then exports after settlement', async () => {
      client.createChatCompletion.mockResolvedValueOnce({ content: 'Initial reply' });
      const initial = await engine.runInitial({
        toolName: 'workshop_persona_jill',
        systemMessage: 'Old prompt',
        userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
      });
      const turn = deferredTurn();
      client.createChatCompletion.mockReturnValueOnce(turn.promise);
      const pending = engine.continueConversation({
        conversationId: initial.conversationId!,
        userMessage: 'Still there?',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
      });

      expect(() => engine.exportConversationsBetweenRuns([{
        key: 'host',
        conversationId: initial.conversationId!
      }])).toThrow('Cannot export conversations while a run is active');

      turn.resolve({ content: 'Still here.' });
      await pending;
      expect(engine.exportConversationsBetweenRuns([{
        key: 'host',
        conversationId: initial.conversationId!
      }])[0].messages).toHaveLength(4);
    });

    it('continues imported history under the rebuilt system prompt and fresh runtime id', async () => {
      client.createChatCompletion.mockResolvedValueOnce({ content: 'Initial reply' });
      const initial = await engine.runInitial({
        toolName: 'workshop_persona_jill',
        systemMessage: 'Archived prompt',
        userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
      });
      const entry = engine.exportConversationsBetweenRuns([{
        key: 'host' as const,
        conversationId: initial.conversationId!
      }])[0];

      const [outcome] = engine.importConversationsBetweenRuns([{
        entry,
        systemMessage: 'Rebuilt current prompt'
      }]);
      expect(outcome.status).toBe('imported');
      if (outcome.status !== 'imported') {
        throw new Error(outcome.reason);
      }
      expect(outcome.conversationId).not.toBe(initial.conversationId);

      client.createChatCompletion.mockResolvedValueOnce({ content: 'Resumed reply' });
      await engine.continueConversation({
        conversationId: outcome.conversationId,
        userMessage: 'Resume',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources
      });

      expect(client.createChatCompletion.mock.calls.at(-1)?.[0]).toEqual([
        { role: 'system', content: 'Rebuilt current prompt' },
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Initial reply' },
        { role: 'user', content: 'Resume' }
      ]);
    });
  });
});
