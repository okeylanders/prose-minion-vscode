import {
  normalizeContextCompression,
  OpenRouterApiError,
  OpenRouterClient,
  OpenRouterMessage
} from '@providers/OpenRouterClient';
import { AgentRunEngine, inferenceCallsFromError } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';

const streamingResponse = (...events: unknown[]): Response => {
  const encoded = events.map(event => new TextEncoder().encode(
    event === '[DONE]' ? 'data: [DONE]\n\n' : `data: ${JSON.stringify(event)}\n\n`
  ));
  return streamingBytes(...encoded);
};

const streamingBytes = (...encoded: Uint8Array[]): Response => {
  let index = 0;
  return {
    ok: true,
    body: {
      getReader: () => ({
        read: jest.fn(async () => index < encoded.length
          ? { done: false, value: encoded[index++] }
          : { done: true, value: undefined }),
        releaseLock: jest.fn()
      }),
      cancel: jest.fn().mockResolvedValue(undefined)
    }
  } as unknown as Response;
};

describe('a request that names its model (PR #177 F-01)', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it.each([false, true])('goes to that model, not the client\'s, and the client\'s otherwise (streaming=%s)', async streaming => {
    const models: string[] = [];
    global.fetch = jest.fn(async (_url, init) => {
      models.push(JSON.parse(init!.body as string).model);
      /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire names. */
      return streaming
        ? streamingResponse({ model: models[models.length - 1], choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ model: models[models.length - 1], choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
      /* eslint-enable @typescript-eslint/naming-convention */
    }) as typeof fetch;
    const client = new OpenRouterClient('key', 'placeholder/client-model');
    for (const options of [{ model: 'placeholder/approved-model' }, {}]) {
      if (streaming) {
        for await (const _chunk of client.createStreamingChatCompletion([], options)) { /* drain */ }
      } else {
        await client.createChatCompletion([], options);
      }
    }
    expect(models).toEqual(['placeholder/approved-model', 'placeholder/client-model']);
  });
});

describe('OpenRouter service tiers', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it.each([false, true])('sends top-level service tiers and reports the served tier (streaming=%s)', async streaming => {
    const client = new OpenRouterClient('key', 'google/gemini-4-neon');
    for (const [picked, wire] of [['economy', 'flex'], ['fast', 'priority'], ['standard', 'default'], [undefined, undefined]] as const) {
      const opts = { model: '~google/gemini-4-neon:nitro', serviceTier: picked, routingKey: 'room', reasoning: { effort: 'high' as const } };
      global.fetch = jest.fn(async (_url, init) => {
        const body = JSON.parse(init!.body as string);
        expect(body).toMatchObject({ model: opts.model, reasoning: { effort: 'high' }, session_id: expect.any(String) });
        expect(body.service_tier).toBe(wire);
        expect(body.provider).toBeUndefined();
        return streaming
          ? streamingResponse({ service_tier: 'default', choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
          : { ok: true, json: async () => ({ service_tier: 'default',
            choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
      }) as typeof fetch;
      let served;
      if (streaming) {
        for await (const part of client.createStreamingChatCompletion([], opts)) {
          served = part.servedServiceTier ?? served;
        }
      } else {
        served = (await client.createChatCompletion([], opts)).servedServiceTier;
      }
      expect(served).toBe('standard');
    }
  });

  it.each([
    [false, ':floor'], [true, ':floor'], [false, ':nitro'], [true, ':nitro']
  ])('preserves alias sorting, distinguishes explicit Standard and leaves missing served metadata unknown (streaming=%s, %s)', async (streaming, suffix) => {
    const model = `~example/model${suffix}`;
    const client = new OpenRouterClient('key', 'placeholder/model');
    const requests: Array<{ model: string; service_tier?: string }> = [];
    global.fetch = jest.fn(async (_url, init) => {
      requests.push(JSON.parse(init!.body as string));
      return streaming
        ? streamingResponse({ choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({
          choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }]
        }) } as Response;
    }) as typeof fetch;
    for (const serviceTier of [undefined, 'standard'] as const) {
      const options = { model, serviceTier };
      if (streaming) {
        for await (const chunk of client.createStreamingChatCompletion([], options)) {
          expect(chunk.servedServiceTier).toBeUndefined();
        }
      } else {
        expect((await client.createChatCompletion([], options)).servedServiceTier).toBeUndefined();
      }
    }
    expect(requests[0]).not.toHaveProperty('service_tier');
    expect(requests[1].service_tier).toBe('default');
    expect(requests.map(request => request.model)).toEqual([model, model]);
  });

  it.each([false, true])('retries a definitive Economy rejection at explicit Standard on the same alias (streaming=%s)', async streaming => {
    const model = '~google/gemini-4-neon:floor';
    const client = new OpenRouterClient('key', model);
    const usage = { prompt_tokens: 17_000, completion_tokens: 10, total_tokens: 17_010,
      prompt_tokens_details: { cached_tokens: 16_225 } };
    const engine = new AgentRunEngine(client, new ConversationManager());
    const bodies: Array<{ model: string; service_tier: string; session_id: string }> = [];
    global.fetch = jest.fn(async (_url, init) => {
      bodies.push(JSON.parse(init!.body as string));
      if (bodies.length === 1) {
        return new Response(JSON.stringify({
          error: { code: 503, message: 'Capacity', metadata: { error_type: 'provider_overloaded' } }
        }), { status: 503 });
      }
      return streaming ? streamingResponse({ usage, choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ usage, choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
    }) as typeof fetch;
    try {
      const result = await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: {
          model, serviceTier: 'economy', ...(streaming && { onToken: jest.fn() })
        }
      });
      expect(bodies.map(body => [body.model, body.service_tier])).toEqual([[model, 'flex'], [model, 'default']]);
      expect(bodies[0].session_id).toBe(bodies[1].session_id);
      expect(result.serviceTiers).toEqual({ requested: 'economy', served: [], unreported: true, standardFallback: 'capacity' });
      expect(result.inferenceCalls).toEqual([{
        purpose: 'reply', requestedModelId: model, calledServiceTier: 'standard',
        standardFallback: 'capacity', promptTokens: 17_000, cachedPromptTokens: 16_225, outputTokens: 10
      }]);
      expect(engine.getConversationCacheEstimate(result.conversationId, model)).toMatchObject({
        estimatedCacheExpiresAt: expect.any(Number), cacheRequestModelId: model
      });
      expect(engine.getConversationCacheEstimate(result.conversationId, model, 'economy')).toBeUndefined();
    } finally {
      engine.dispose();
    }
  });

  const tierRefusal = { error: { code: 503, message: 'Capacity', metadata: { error_type: 'provider_overloaded' } } };
  const dataLine = (value: unknown): string => `data: ${JSON.stringify(value)}\n\n`;
  const runEconomyStream = async (before: Array<string | Uint8Array>) => {
    const bytes = before.map(piece => typeof piece === 'string' ? new TextEncoder().encode(piece) : piece);
    const refusal = new TextEncoder().encode(dataLine(tierRefusal));
    const fetch = jest.fn()
      .mockResolvedValueOnce(streamingBytes(...bytes, refusal))
      .mockResolvedValueOnce(streamingResponse({ choices: [{ delta: { content: 'Retried reply' }, finish_reason: 'stop' }] }, '[DONE]'));
    global.fetch = fetch;
    const model = '~google/gemini-4-neon:floor';
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    try {
      await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
        options: { model, serviceTier: 'economy', onToken: jest.fn() }
      }).catch(() => undefined);
      return fetch.mock.calls.map(([, init]) => JSON.parse(init.body).service_tier);
    } finally {
      engine.dispose();
    }
  };

  it.each([
    ['no-space data field', ['data:{"choices":[{"delta":{"content":"Work already emitted"}}]}\n\n']],
    ['multiline event split over byte chunks', [
      'data: {"choices":[\r', '\ndata: {"delta":{"annotations":[{"type":"url_citation"}]}}]}\r', '\n\r', '\n'
    ]],
    ['annotation-only event', [dataLine({ choices: [{ delta: { annotations: [{ type: 'url_citation' }] } }] })]],
    ['substantive second choice', [dataLine({ choices: [{ delta: { role: 'assistant' } }, { delta: { content: 'Used output' } }] })]],
    ['refusal delta', [dataLine({ choices: [{ delta: { refusal: 'Cannot comply' } }] })]],
    ['reasoning delta', [dataLine({ choices: [{ delta: { reasoning: 'Thinking' } }] })]],
    ['unknown delta', [dataLine({ choices: [{ delta: { new_generation_field: 'unknown' } }] })]],
    ['usage-only event', [dataLine({ usage: { prompt_tokens: 0 } })]],
    ['unreadable JSON', ['data: {"choices": [\n\n']],
    ['invalid UTF-8', [new Uint8Array([0xC3, 0x28])]]
  ] as const)('never dispatches Standard after %s', async (_kind, before) => {
    expect(await runEconomyStream([...before])).toEqual(['flex']);
  });

  it('can retry after heartbeat and role-only events without generation', async () => {
    expect(await runEconomyStream([
      ': OpenRouter processing\r\r',
      'data: {"id":"prelude","choices":[\n',
      'data: {"index":0,"delta":{"role":"assistant","content":null,"annotations":[]},"finish_reason":null}]}\n\n'
    ])).toEqual(['flex', 'default']);
  });

  it.each([503, 200])('does not authorize retry when an error response contains work or unreadable facts (status=%s)', async status => {
    const engine = new AgentRunEngine(new OpenRouterClient('key', 'example/model'), new ConversationManager());
    try {
      for (const extra of [
        { choices: [{ message: { annotations: [{ type: 'url_citation' }] } }] },
        { choices: { delta: null } },
        { usage: { prompt_tokens: 0 } },
        { new_generation_field: 'unrecognized' }
      ]) {
        const fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ ...tierRefusal, ...extra }), { status }));
        global.fetch = fetch;
        await expect(engine.runInitial({
          toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
          policy: AGENT_RUN_POLICIES.workshopToolWithoutResources, options: { serviceTier: 'economy' }
        })).rejects.toBeDefined();
        expect(fetch).toHaveBeenCalledTimes(1);
      }
    } finally {
      engine.dispose();
    }
  });

  it('does not turn contradictory streamed tier reports into a served tier or cache clock', async () => {
    const model = '~google/gemini-4-neon:nitro';
    global.fetch = jest.fn(async () => streamingResponse(
      { service_tier: 'default', choices: [{ delta: { content: 'Reply' } }] },
      { service_tier: 'ultrafast', choices: [{ delta: {}, finish_reason: 'stop' }],
        usage: { prompt_tokens: 17_000, completion_tokens: 10, total_tokens: 17_010,
          prompt_tokens_details: { cached_tokens: 16_225 } } },
      '[DONE]'
    ));
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    try {
      const result = await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
        options: { model, serviceTier: 'fast', onToken: jest.fn() }
      });
      expect(result.serviceTiers).toEqual({ requested: 'fast', served: [], unreported: true });
      expect(engine.getConversationCacheEstimate(result.conversationId, model)).toBeUndefined();
    } finally {
      engine.dispose();
    }
  });

  it('classifies documented pre-generation provider overload without inspecting error copy', async () => {
    const client = new OpenRouterClient('key', 'google/gemini-4-neon');
    const response = (status: number, errorType: string) => new Response(JSON.stringify({
      error: { code: status, message: 'Unavailable', metadata: { error_type: errorType } }
    }), { status });
    global.fetch = jest.fn().mockResolvedValueOnce(response(503, 'provider_overloaded'))
      .mockResolvedValueOnce(response(429, 'rate_limit_exceeded'));
    await expect(client.createChatCompletion([], { serviceTier: 'economy' }))
      .rejects.toMatchObject({ standardFallback: 'capacity' });
    await expect(client.createChatCompletion([], { serviceTier: 'economy' }))
      .rejects.toMatchObject({ standardFallback: undefined });
  });

  it('classifies a structured stream refusal only before the inference starts', async () => {
    const refusal = { error: { code: 503, message: 'Capacity', metadata: { error_type: 'flex_capacity_exceeded' } } };
    const client = new OpenRouterClient('key', 'google/gemini-4-neon');
    const streamWith = async (...events: unknown[]) => {
      global.fetch = jest.fn(async () => streamingResponse(...events));
      for await (const _part of client.createStreamingChatCompletion([], { serviceTier: 'economy' })) { /* drain */ }
    };
    await expect(streamWith(refusal)).rejects.toMatchObject({ standardFallback: 'capacity' });
    await expect(streamWith({ choices: [{ delta: { reasoning: 'Partial reasoning' } }] }, refusal))
      .rejects.toMatchObject({ standardFallback: undefined });
  });
});

describe('exact inference usage evidence', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it.each([false, true])('preserves zero and omits unreported or malformed facts (streaming=%s)', async streaming => {
    const client = new OpenRouterClient('key', 'placeholder/model');
    const usage = {
      cost: 0, prompt_tokens: 18, completion_tokens: 9, total_tokens: 27,
      prompt_tokens_details: { cached_tokens: 0 },
      completion_tokens_details: { reasoning_tokens: 4 }
    };
    const invalid = { cost: '0.2', costUsd: 0.3, prompt_tokens: '18', completion_tokens: -1,
      prompt_tokens_details: { cached_tokens: null }, completion_tokens_details: { reasoning_tokens: 1.25 } };
    for (const raw of [usage, invalid, undefined]) {
      global.fetch = jest.fn(async () => streaming
        ? streamingResponse({ choices: [{ delta: { content: 'Reply' } }], usage: raw },
          { choices: [{ delta: {}, finish_reason: 'stop' }], usage: raw }, '[DONE]')
        : { ok: true, json: async () => ({
          choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }], usage: raw
        }) } as Response) as typeof fetch;
      const observations = [];
      if (streaming) {
        for await (const chunk of client.createStreamingChatCompletion([])) {
          if (chunk.inferenceUsage !== undefined) {
            observations.push(chunk.inferenceUsage);
          }
        }
      } else {
        observations.push((await client.createChatCompletion([])).inferenceUsage);
      }
      expect(observations).toEqual([raw === usage ? {
        billedCostUsd: 0, promptTokens: 18, outputTokens: 9, cachedPromptTokens: 0, reasoningTokens: 4
      } : {}]);
    }
  });
  /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter response wire fields. */
  it.each([false, true])('combines complementary SSE accounting fields once (cost first=%s)', async costFirst => {
    const client = new OpenRouterClient('key', 'placeholder/model');
    const cost = { cost: 0 };
    const counts = {
      prompt_tokens: 20, prompt_tokens_details: { cached_tokens: 12 },
      completion_tokens: 10, completion_tokens_details: { reasoning_tokens: 4 }
    };
    const frames = costFirst ? [cost, { ...counts, cost: null }] : [counts, { ...cost, prompt_tokens: -1 }];
    global.fetch = jest.fn(async () => streamingResponse(
      { choices: [{ delta: { content: 'Reply' } }] },
      ...frames.map(usage => ({ usage })), '[DONE]'
    ));
    const receipts = [];
    for await (const chunk of client.createStreamingChatCompletion([])) {
      if (chunk.inferenceUsage !== undefined) {
        expect(chunk.done).toBe(true);
        receipts.push(chunk.inferenceUsage);
      }
    }
    expect(receipts).toEqual([{
      billedCostUsd: 0, promptTokens: 20, cachedPromptTokens: 12, outputTokens: 10, reasoningTokens: 4
    }]);
  });

  it.each([false, true])('retains a started HTTP rejection in failed run evidence (streaming=%s)', async streaming => {
    const model = 'placeholder/model';
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    const request = {
      toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      options: { model, serviceTier: 'economy' as const, ...(streaming && { onToken: jest.fn() }) }
    };
    const errorResponse = (facts?: Record<string, unknown>) => new Response(JSON.stringify({
      error: { code: 429, message: 'Rate limited' }, ...facts
    }), { status: 429 });
    global.fetch = jest.fn()
      .mockResolvedValueOnce(errorResponse({
        model: 'placeholder/actual-model', service_tier: 'flex',
        usage: { cost: 0, prompt_tokens: 40, prompt_tokens_details: { cached_tokens: 13 } }
      }))
      .mockResolvedValueOnce(errorResponse({ choices: [{ finish_reason: 'error' }] }))
      .mockResolvedValueOnce(errorResponse())
      .mockResolvedValueOnce(new Response('<html>Unreadable gateway failure</html>', { status: 429 }));
    const attempted = { purpose: 'reply', requestedModelId: model, calledServiceTier: 'economy' };
    try {
      for (const evidence of [[{
        ...attempted, servedModelId: 'placeholder/actual-model', reportedServiceTier: 'economy',
        billedCostUsd: 0, promptTokens: 40, cachedPromptTokens: 13
      }], [attempted], undefined, [attempted]]) {
        await expect(engine.runInitial(request).catch(error => {
          expect(inferenceCallsFromError(error)).toEqual(evidence);
          throw error;
        })).rejects.toMatchObject({ reason: 'rate-limited' });
      }
      expect(global.fetch).toHaveBeenCalledTimes(4);
    } finally {
      engine.dispose();
    }
  });

  it.each([
    [false, false], [false, true], [true, false], [true, true]
  ])('records one interrupted call (abort=%s, usage reported=%s)', async (abort, reported) => {
    const model = 'placeholder/model';
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    const controller = new AbortController();
    const frames = reported ? [
      { usage: { cost: 0, prompt_tokens: 42, prompt_tokens_details: { cached_tokens: 0 } } },
      { usage: { cost: null, completion_tokens_details: { reasoning_tokens: 3 } } }
    ] : [];
    const body = new ReadableStream<Uint8Array>({
      pull(stream) {
        const frame = frames.shift();
        if (frame) {
          stream.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(frame)}\n\n`));
        } else if (abort) {
          controller.abort();
          stream.error(controller.signal.reason);
        } else {
          stream.error(new TypeError('Stream disconnected'));
        }
      }
    }, { highWaterMark: 0 });
    global.fetch = jest.fn(async () => new Response(body));
    const onToken = jest.fn();
    const evidence = [{
      purpose: 'reply', requestedModelId: model, calledServiceTier: 'economy',
      ...(reported && { billedCostUsd: 0, promptTokens: 42, cachedPromptTokens: 0, reasoningTokens: 3 })
    }];
    try {
      const run = engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
        options: { model, serviceTier: 'economy', onToken, signal: controller.signal }
      });
      if (abort) {
        const result = await run;
        expect(result.cancelled).toBe(true);
        expect(result.inferenceCalls).toEqual(evidence);
      } else {
        await expect(run.catch(error => {
          expect(inferenceCallsFromError(error)).toEqual(evidence);
          throw error;
        })).rejects.toThrow('Stream disconnected');
      }
      expect(onToken).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledTimes(1);
    } finally {
      engine.dispose();
    }
  });

  it('retains a single receipt when a visible stream ends with an accounting error frame', async () => {
    const model = 'placeholder/model';
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    global.fetch = jest.fn(async () => streamingResponse(
      { choices: [{ delta: { content: 'Partial reply' } }], usage: { cost: 0.002 } },
      { error: { code: 429, message: 'Rate limited' }, usage: { prompt_tokens: 42 }, service_tier: 'flex' }
    ));
    try {
      const result = await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
        options: { model, serviceTier: 'economy', onToken: jest.fn() }
      });
      expect(result.inferenceCalls).toEqual([{
        purpose: 'reply', requestedModelId: model, calledServiceTier: 'economy',
        billedCostUsd: 0.002, promptTokens: 42, reportedServiceTier: 'economy'
      }]);
    } finally {
      engine.dispose();
    }
  });
});

/* eslint-enable @typescript-eslint/naming-convention */

describe('estimated cache window', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });

  it.each([false, true])('uses request start and selected TTL after confirmed activity (streaming=%s)', async streaming => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const usage = { prompt_tokens: 4096, completion_tokens: 10, total_tokens: 4106,
      prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 4096 } };
    global.fetch = jest.fn(async (_url, init) => {
      expect(JSON.parse(init!.body as string).cache_control).toEqual({ type: 'ephemeral', ttl: '1h' });
      now += 120_000; // A long response must not add generation time to the cache window.
      return streaming ? streamingResponse({ service_tier: 'default', model: 'anthropic/claude-sonnet-5', usage,
        choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ service_tier: 'default', model: 'anthropic/claude-sonnet-5', usage,
          choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
    }) as typeof fetch;
    const client = new OpenRouterClient('key', 'anthropic/claude-sonnet-5');
    const options = { routingKey: 'room', claudeCacheTtl: '1h' as const };
    let observation;
    if (streaming) {
      for await (const chunk of client.createStreamingChatCompletion([], options)) {
        if (chunk.done) observation = chunk.observation;
      }
    } else observation = (await client.createChatCompletion([], options)).observation;
    expect(observation).toMatchObject({ estimatedCacheExpiresAt: 4_600_000,
      cacheRequestModelId: 'anthropic/claude-sonnet-5', measuredAt: 1_120_000 });
  });

  it.each([false, true])('reports Terra 5.6 window after a cache hit (streaming=%s)', async streaming => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const usage = { prompt_tokens: 159_000, completion_tokens: 1000, total_tokens: 160_000,
      prompt_tokens_details: { cached_tokens: 157_711, cache_write_tokens: 0 } };
    global.fetch = jest.fn(async (_url, init) => {
      const body = JSON.parse(init!.body as string);
      expect(body.model).toBe('~openai/gpt-5.6-terra:nitro');
      expect(body.cache_control).toBeUndefined();
      expect(body.prompt_cache_options).toBeUndefined();
      now += 60_000;
      return streaming ? streamingResponse({ service_tier: 'default', model: 'openai/gpt-5.6-terra', usage,
        choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ service_tier: 'default', model: 'openai/gpt-5.6-terra', usage,
          choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
    }) as typeof fetch;
    const client = new OpenRouterClient('key', '~openai/gpt-5.6-terra:nitro');
    const options = { routingKey: 'room', claudeCacheTtl: '1h' as const };
    let observation;
    if (streaming) {
      for await (const chunk of client.createStreamingChatCompletion([], options)) {
        if (chunk.done) observation = chunk.observation;
      }
    } else observation = (await client.createChatCompletion([], options)).observation;
    expect(observation).toMatchObject({ estimatedCacheExpiresAt: 2_800_000,
      cacheRequestModelId: '~openai/gpt-5.6-terra:nitro', measuredAt: 1_060_000 });
  });

  it.each([
    ['google/gemini-4-neon', 'google/gemini-4-neon', 180_000, false],
    ['google/gemini-4-neon', 'google/gemini-4-neon', 180_000, true],
    ['z-ai/glm-5.4', 'z-ai/glm-5.4', 300_000, false],
    ['z-ai/glm-5.4', 'z-ai/glm-5.4-20261202', 300_000, true]
  ])('keeps %s implicit for response model %s with a %d ms estimate (streaming=%s)', async (baseModel, servedModel, windowMs, streaming) => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const model = `~${baseModel}:nitro`;
    const messages = [{ role: 'system' as const, content: 'Retained system' }, { role: 'user' as const, content: 'Read.' }];
    const options = { routingKey: 'room' };
    const client = new OpenRouterClient('key', model);
    for (const kind of ['hit', 'write', 'cold', 'missing', 'compressed', 'missing-tier'] as const) {
      const dispatch = now;
      const usage = kind === 'missing' ? undefined : {
        prompt_tokens: 17_000, completion_tokens: 10, total_tokens: 17_010,
        prompt_tokens_details: { cached_tokens: kind === 'hit' || kind === 'compressed' || kind === 'missing-tier' ? 16_225 : 0,
          cache_write_tokens: kind === 'write' ? 16_225 : 0 }
      };
      const facts = { service_tier: kind === 'missing-tier' ? undefined : 'default', model: servedModel, usage,
        openrouter_metadata: kind === 'compressed' ? { pipeline: [{ type: 'context_compression' }] } : undefined };
      global.fetch = jest.fn(async (_url, init) => {
        const body = JSON.parse(init!.body as string);
        expect(body).toMatchObject({ model, messages, session_id: expect.stringMatching(/^prose-minion:[a-f0-9]{64}$/) });
        expect(body.cache_control).toBeUndefined();
        now += 20_000;
        return streaming ? streamingResponse({ ...facts,
          choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
          : { ok: true, json: async () => ({ ...facts,
            choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
      }) as typeof fetch;
      let observation;
      if (streaming) {
        for await (const chunk of client.createStreamingChatCompletion(messages, options)) {
          if (chunk.done) {
            observation = chunk.observation;
          }
        }
      } else {
        observation = (await client.createChatCompletion(messages, options)).observation;
      }
      if (kind === 'hit') {
        expect(observation).toMatchObject({
          estimatedCacheExpiresAt: dispatch + windowMs,
          cacheRequestModelId: model,
          measuredAt: dispatch + 20_000
        });
      } else {
        expect(observation?.estimatedCacheExpiresAt).toBeUndefined();
      }
    }
  });

  it.each([false, true])('uses explicit Standard for cache identity but not receipt attribution (streaming=%s)', async streaming => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const model = '~google/gemini-4-neon:floor';
    const client = new OpenRouterClient('key', model);
    const usage = { prompt_tokens: 17_000, completion_tokens: 10, total_tokens: 17_010,
      prompt_tokens_details: { cached_tokens: 16_225 } };
    for (const [serviceTier, reported, eligible] of [
      ['standard', undefined, true], ['standard', 'ultrafast', false], ['standard', null, false],
      ['economy', undefined, false], ['fast', undefined, false], [undefined, undefined, false]
    ] as const) {
      global.fetch = jest.fn(async (_url, init) => {
        const wire = JSON.parse(init!.body as string);
        expect(wire.model).toBe(model);
        expect(wire.service_tier).toBe(serviceTier === 'standard' ? 'default'
          : serviceTier === 'economy' ? 'flex' : serviceTier === 'fast' ? 'priority' : undefined);
        const facts = { model: 'google/gemini-4-neon', ...(reported !== undefined && { service_tier: reported }) };
        return streaming ? streamingResponse(
          { ...facts, choices: [{ delta: { content: 'Reply' } }] },
          { usage, choices: [{ delta: {}, finish_reason: 'stop' }] }, '[DONE]')
          : { ok: true, json: async () => ({ ...facts, usage,
            choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
      }) as typeof fetch;
      const options = { model, serviceTier, routingKey: 'room' };
      let result;
      if (streaming) {
        for await (const chunk of client.createStreamingChatCompletion([], options)) {
          if (chunk.done) result = chunk;
        }
      } else {
        result = await client.createChatCompletion([], options);
      }
      expect(result?.servedServiceTier).toBeUndefined();
      expect(result?.standardCacheRoute).toBe(eligible ? true : undefined);
      expect(result?.observation?.estimatedCacheExpiresAt).toBe(eligible ? 1_180_000 : undefined);
      expect(result?.observation?.cacheRequestModelId).toBe(eligible ? model : undefined);
    }
  });

  it.each([
    [false, undefined], [true, undefined], [false, 0], [true, 0], [false, 97_000], [true, 97_000]
  ])('starts the Muse guideline after a completed prompt (streaming=%s, reads=%s)', async (streaming, cachedTokens) => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const usage = { prompt_tokens: 98_749, completion_tokens: 633, total_tokens: 99_382,
      prompt_tokens_details: { cached_tokens: cachedTokens } };
    global.fetch = jest.fn(async (_url, init) => {
      const body = JSON.parse(init!.body as string);
      expect(body.model).toBe('~meta/muse-wonder:nitro');
      expect(body.cache_control).toBeUndefined();
      now += 60_000;
      return streaming ? streamingResponse({ service_tier: 'default', model: 'meta/muse-wonder', usage,
        choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ service_tier: 'default', model: 'meta/muse-wonder', usage,
          choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) } as Response;
    }) as typeof fetch;
    const client = new OpenRouterClient('key', '~meta/muse-wonder:nitro');
    const options = { routingKey: 'room', claudeCacheTtl: '1h' as const };
    let observation;
    let reportedUsage;
    if (streaming) {
      for await (const chunk of client.createStreamingChatCompletion([], options)) {
        if (chunk.done) {
          observation = chunk.observation;
          reportedUsage = chunk.usage;
        }
      }
    } else {
      const response = await client.createChatCompletion([], options);
      observation = response.observation;
      reportedUsage = response.usage;
    }
    expect(observation).toMatchObject({ estimatedCacheExpiresAt: 1_300_000,
      cacheRequestModelId: '~meta/muse-wonder:nitro', measuredAt: 1_060_000 });
    expect(reportedUsage?.cachedTokens).toBe(cachedTokens);
    expect(reportedUsage?.cacheWriteTokens).toBeUndefined();
  });

  it.each([
    ['anthropic/claude-sonnet-5', 'room', 40, 0, 300_000],
    ['anthropic/claude-sonnet-5', 'room', 0, 40, 300_000],
    ['anthropic/claude-sonnet-5', 'room', 0, 0, undefined],
    ['anthropic/claude-sonnet-5', undefined, 40, 0, undefined],
    ['google/gemini-2.5-pro', 'room', 40, 0, undefined],
    ['meta/muse-spark-1.3', 'room', 40, 0, 300_000],
    ['meta/muse-wonder', 'room', 0, 0, 300_000],
    ['meta/muse-wonder', 'room', 0, 40, 300_000],
    ['meta/muse-wonder', 'room', undefined, undefined, 300_000],
    ['meta/muse-wonder', undefined, 40, 0, undefined],
    ['qwen/qwen-plus', 'room', 40, 0, undefined],
    ['qwen/qwen-plus', 'room', 40, 10, 300_000],
    ['openai/gpt-5.6-terra', 'room', 40, 0, 1_800_000],
    ['openai/gpt-5.6-terra', 'room', 0, 40, 1_800_000],
    ['openai/gpt-5.6-terra', 'room', 0, 0, undefined],
    ['openai/gpt-5.6-terra', undefined, 40, 0, undefined],
    ['openai/gpt-5.4', 'room', 40, 0, undefined]
  ])('gates estimates by known policy and evidence (%s, %s, %s, %s)', async (model, routingKey, reads, writes, expiresAt) => {
    jest.spyOn(Date, 'now').mockReturnValue(0);
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ model, service_tier: 'default',
      choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110,
        prompt_tokens_details: { cached_tokens: reads, cache_write_tokens: writes } }
    }) })) as unknown as typeof fetch;
    const result = await new OpenRouterClient('key', model).createChatCompletion([], { routingKey });
    expect(result.observation?.estimatedCacheExpiresAt).toBe(expiresAt);
  });
});

describe('OpenRouter context-compression metadata', () => {
  it.each([
    ['missing metadata', undefined, 'unknown'],
    ['unrelated pipeline stage', { pipeline: [{ type: 'guardrail' }] }, 'not-applied'],
    ['material compression stage', { pipeline: [{ type: 'context_compression' }] }, 'applied'],
    ['metadata without a readable pipeline', {}, 'unknown'],
    ['unparseable pipeline', { pipeline: 'changed' }, 'unknown']
  ])('normalizes %s', (_label, metadata, expected) => {
    expect(normalizeContextCompression(metadata)).toBe(expected);
  });
});

describe('OpenRouterClient conversation prompt caching', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(init.body);
      return body.stream
        ? streamingResponse({ choices: [{ delta: { content: 'Reply' }, finish_reason: 'stop' }] }, '[DONE]')
        : { ok: true, json: async () => ({ choices: [{ message: { content: 'Reply' }, finish_reason: 'stop' }] }) };
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => { global.fetch = originalFetch; });

  const send = async (
    client: OpenRouterClient,
    streaming: boolean,
    routingKey?: string,
    messages: OpenRouterMessage[] = [{ role: 'user', content: 'Hello' }]
  ) => {
    const options = {
      routingKey,
      maxTokens: 512,
      reasoning: { effort: 'low' as const },
      signal: new AbortController().signal
    };
    if (streaming) {
      for await (const _chunk of client.createStreamingChatCompletion(messages, options)) {
        // Dispatch and consume the full response.
      }
    } else {
      await client.createChatCompletion(messages, options);
    }
    return JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string);
  };

  describe.each([false, true])('streaming=%s', streaming => {
    it.each([
      ['anthropic/claude-sonnet-4.6', true],
      ['anthropic/claude-opus-4.6', true],
      ['anthropic/claude-opus-4.8:nitro', true],
      ['~anthropic/claude-sonnet-latest', true],
      ['openai/gpt-5.4', false],
      ['google/gemini-2.5-pro', false],
      ['z-ai/glm-4.6', false],
      ['meta/muse-spark-1.3', false],
      ['meta/muse-wonder', false],
      ['stepfun/step-5-preview', false],
      ['openrouter/auto', false]
    ])('applies only the documented conversation policy for %s', async (model, explicitCaching) => {
      const body = await send(new OpenRouterClient('key', model), streaming, 'participant-1');
      expect(body).toMatchObject({
        model,
        max_tokens: 512,
        reasoning: { effort: 'low' },
        messages: [{ role: 'user', content: 'Hello' }],
        session_id: expect.stringMatching(/^prose-minion:[a-f0-9]{64}$/)
      });
      expect(body.cache_control).toEqual(explicitCaching ? { type: 'ephemeral' } : undefined);
      expect(body).not.toHaveProperty('routingKey');
      expect(body).not.toHaveProperty('conversationId');
      expect(body).not.toHaveProperty('provider');
      expect(fetchMock.mock.calls.at(-1)![1].signal).toBeInstanceOf(AbortSignal);
      if (streaming) {
        expect(body).toMatchObject({ stream: true, stream_options: { include_usage: true } });
      } else {
        expect(body.usage).toEqual({ include: true });
      }
    });

    it.each(['qwen/qwen3.7-max', 'qwen/qwen3.8-max-0902', '~deepseek/deepseek-v3.2:nitro'])
    ('serializes %s with content-block cache hints on the system and advancing tail', async model => {
      const client = new OpenRouterClient('key', model);
      const messages: OpenRouterMessage[] = [
        { role: 'system', content: 'Stable instructions' },
        { role: 'user', content: 'Hello' }
      ];
      const frozenMessages = messages.map(message => Object.freeze({ ...message }));
      const initial = await send(client, streaming, 'participant-1', frozenMessages);
      const followUp = await send(client, streaming, 'participant-1', [
        ...frozenMessages,
        { role: 'assistant', content: 'Reply' },
        { role: 'user', content: 'Continue' }
      ]);
      expect(followUp).toMatchObject({
        model, max_tokens: 512, reasoning: { effort: 'low' }, session_id: initial.session_id
      });
      expect(followUp.messages).toEqual([
        { role: 'system', content: [{ type: 'text', text: 'Stable instructions', cache_control: { type: 'ephemeral' } }] },
        { role: 'user', content: [{ type: 'text', text: 'Hello' }] },
        { role: 'assistant', content: [{ type: 'text', text: 'Reply' }] },
        { role: 'user', content: [{ type: 'text', text: 'Continue', cache_control: { type: 'ephemeral' } }] }
      ]);
      expect(initial.messages[1].content[0].cache_control).toEqual({ type: 'ephemeral' });
      expect(followUp).not.toHaveProperty('cache_control');
      expect(followUp).not.toHaveProperty('provider');
      expect(frozenMessages).toEqual(messages);

      client.setModel('anthropic/claude-opus-4.6');
      const claude = await send(client, streaming, 'participant-1', frozenMessages);
      expect(claude.messages).toEqual(messages);
      expect(claude.cache_control).toEqual({ type: 'ephemeral' });
      expect(claude.session_id).toBe(initial.session_id);
      client.setModel('google/gemini-3.8-flash');
      const gemini = await send(client, streaming, 'participant-1', frozenMessages);
      expect(gemini.messages).toEqual(messages);
      expect(gemini).not.toHaveProperty('cache_control');
    });

    it.each(['anthropic/claude-opus-4.6', 'qwen/qwen3.8-max-0902'])
    ('leaves discarded one-off %s requests without cache-write opt-in or session affinity', async model => {
      const body = await send(new OpenRouterClient('key', model), streaming);
      expect(body).not.toHaveProperty('cache_control');
      expect(body).not.toHaveProperty('session_id');
      expect(body.messages).toEqual([{ role: 'user', content: 'Hello' }]);
    });

    it('keeps affinity on continuation, isolates participants, and recalculates hints after a model swap', async () => {
      const client = new OpenRouterClient('key', 'anthropic/claude-opus-4.6');
      const messages: OpenRouterMessage[] = [
        { role: 'system', content: 'Stable instructions' },
        { role: 'user', content: 'Opening request' }
      ];
      const frozenMessages = messages.map(message => Object.freeze({ ...message }));
      const first = await send(client, streaming, 'participant-1', frozenMessages);
      const second = await send(client, streaming, 'participant-1', [
        ...frozenMessages,
        { role: 'assistant', content: 'Reply' },
        { role: 'user', content: 'Follow-up' }
      ]);
      expect(second.session_id).toBe(first.session_id);
      expect(second.messages.slice(0, first.messages.length)).toEqual(first.messages);
      expect(frozenMessages).toEqual(messages);
      expect(await send(client, streaming, 'participant-2')).not.toMatchObject({ session_id: first.session_id });

      client.setModel('openai/gpt-5.4');
      const openai = await send(client, streaming, 'participant-1');
      expect(openai.session_id).toBe(first.session_id);
      expect(openai).not.toHaveProperty('cache_control');
      client.setModel('anthropic/claude-sonnet-4.6');
      expect(await send(client, streaming, 'participant-1')).toMatchObject({
        session_id: first.session_id, cache_control: { type: 'ephemeral' }
      });
    });

    it('hashes the routing key without transmitting its raw value', async () => {
      const body = await send(new OpenRouterClient('key', 'anthropic/claude-sonnet-4.6'), streaming, 'tool-name'.repeat(100));
      expect(body.session_id.length).toBeLessThanOrEqual(256);
      expect(body.session_id).not.toContain('tool-name');
    });
  });
});

describe('OpenRouterClient model hot-swap', () => {
  it('preserves structured insufficient-credit failures', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 402,
      headers: { get: jest.fn(() => null) },
      text: jest.fn().mockResolvedValue(JSON.stringify({
        error: {
          code: 402,
          message: 'Insufficient credits',
          metadata: { error_type: 'payment_required' }
        }
      }))
    }) as unknown as typeof fetch;

    try {
      await expect(new OpenRouterClient('key').createChatCompletion([
        { role: 'user', content: 'Hello' }
      ])).rejects.toEqual(expect.objectContaining<Partial<OpenRouterApiError>>({
        status: 402,
        errorType: 'payment_required'
      }));
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('surfaces a typed mid-stream provider error instead of treating it as empty prose', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue(streamingResponse({
      error: {
        code: 429,
        message: 'Rate limit exceeded',
        metadata: { error_type: 'rate_limit_exceeded' }
      },
      choices: [{ delta: { content: '' }, finish_reason: 'error' }]
    })) as unknown as typeof fetch;

    try {
      const consume = async () => {
        for await (const _chunk of new OpenRouterClient('key').createStreamingChatCompletion([
          { role: 'user', content: 'Hello' }
        ])) {
          // Consume the stream so the terminal error is observed.
        }
      };
      await expect(consume()).rejects.toEqual(expect.objectContaining<Partial<OpenRouterApiError>>({
        status: 429,
        errorType: 'rate_limit_exceeded'
      }));
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('bounds and labels unstructured provider error bodies at the network boundary', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      headers: { get: jest.fn(() => null) },
      text: jest.fn().mockResolvedValue(`<html>${'gateway failure '.repeat(200)}</html>`)
    }) as unknown as typeof fetch;

    try {
      const promise = new OpenRouterClient('key').createChatCompletion([
        { role: 'user', content: 'Hello' }
      ]);
      await expect(promise).rejects.toEqual(
        expect.objectContaining<Partial<OpenRouterApiError>>({ status: 502 })
      );
      await promise.catch((error: OpenRouterApiError) => {
        expect(error.message).toContain('Unstructured provider response:');
        expect(error.message).toContain('…');
        expect(error.message.length).toBeLessThan(1_100);
        expect(error.message).not.toContain('\n');
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('keeps the model captured when an in-flight request was dispatched', async () => {
    const originalFetch = global.fetch;
    let resolveFetch!: (response: Response) => void;
    const fetchMock = jest.fn().mockImplementation(
      async () => new Promise<Response>((resolve) => { resolveFetch = resolve; })
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const client = new OpenRouterClient('key', 'model/a');

    try {
      const request = client.createChatCompletion([{ role: 'user', content: 'Hello' }]);
      const dispatchedBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
        'X-OpenRouter-Metadata': 'enabled'
      });

      client.setModel('model/b');
      expect(dispatchedBody.model).toBe('model/a');

      resolveFetch({
        ok: true,
        json: jest.fn().mockResolvedValue(JSON.parse(
          '{"id":"response-1","choices":[{"message":{"role":"assistant","content":"Hi"},"finish_reason":"stop"}]}'
        ))
      } as unknown as Response);
      await request;
      expect(client.getModel()).toBe('model/b');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('returns one normalized non-streaming request observation', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1',
        model: 'model/resolved',
        choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
        usage: {
          prompt_tokens: 38, completion_tokens: 4, total_tokens: 42, cost: 0.002,
          prompt_tokens_details: { cached_tokens: 24, cache_write_tokens: 0 }
        },
        openrouter_metadata: { pipeline: [{ type: 'context_compression', name: 'context-compression' }] }
      })
    }) as unknown as typeof fetch;

    try {
      const result = await new OpenRouterClient('key', 'model/requested').createChatCompletion(
        [{ role: 'user', content: 'Hello' }],
        { maxTokens: 9000 }
      );
      expect(result.observation).toMatchObject({
        modelId: 'model/resolved',
        promptTokens: 38,
        totalTokens: 42,
        requestedMaxOutputTokens: 9000,
        finishReason: 'stop',
        contextCompression: 'applied'
      });
      expect(result.usage).toMatchObject({ cachedTokens: 24, cacheWriteTokens: 0 });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('normalizes provider-null assistant content at the API boundary', async () => {
    const originalFetch = global.fetch;
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1',
        choices: [{ message: { role: 'assistant', content: null }, finish_reason: 'stop' }]
      })
    }) as unknown as typeof fetch;

    try {
      const result = await new OpenRouterClient('key', 'model/requested', output)
        .createChatCompletion([{ role: 'user', content: 'Hello' }]);
      expect(result.content).toBe('');
      expect(output.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Provider returned null assistant content')
      );
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('sends an explicitly enabled web-search server tool unchanged', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1', choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }]
      })
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      await new OpenRouterClient('key', 'model/requested').createChatCompletion(
        [{ role: 'user', content: 'Hello' }],
        { tools: [{ type: 'openrouter:web_search', parameters: { engine: 'auto', max_uses: 2, max_total_results: 10 } }] }
      );
      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).tools).toEqual([
        { type: 'openrouter:web_search', parameters: { engine: 'auto', max_uses: 2, max_total_results: 10 } }
      ]);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('sends an explicitly bounded reasoning effort unchanged', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1', choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }]
      })
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      await new OpenRouterClient('key', 'model/requested').createChatCompletion(
        [{ role: 'user', content: 'Hello' }],
        { reasoning: { effort: 'low' } }
      );
      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).reasoning).toEqual({
        effort: 'low'
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire fields. */
  it('sends a reasoning token budget as reasoning.max_tokens, and reads the reasoning tokens the usage reports (2026-10-27)', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1',
        choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'length' }],
        usage: { prompt_tokens: 50, completion_tokens: 5_024, total_tokens: 5_074, completion_tokens_details: { reasoning_tokens: 4_700 } }
      })
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const response = await new OpenRouterClient('key', 'model/requested').createChatCompletion(
        [{ role: 'user', content: 'Hello' }],
        { maxTokens: 5_024, reasoning: { maxTokens: 1_024 } }
      );
      const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(body.reasoning).toEqual({ max_tokens: 1_024 });
      expect(body.max_tokens).toBe(5_024);
      expect(response.reasoningTokens).toBe(4_700);
      // Never part of the usage the persisted shapes list exactly.
      expect(response.usage).not.toHaveProperty('reasoningTokens');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('reports no reasoning tokens when the usage gives none, or gives something other than a whole number', async () => {
    const originalFetch = global.fetch;
    try {
      for (const details of [undefined, {}, { reasoning_tokens: -1 }, { reasoning_tokens: 2.5 }, { reasoning_tokens: '9' }]) {
        global.fetch = jest.fn().mockResolvedValue({
          ok: true,
          json: jest.fn().mockResolvedValue({
            id: 'response-1',
            choices: [{ message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10, ...(details ? { completion_tokens_details: details } : {}) }
          })
        }) as unknown as typeof fetch;
        const response = await new OpenRouterClient('key', 'model/requested').createChatCompletion([{ role: 'user', content: 'Hello' }]);
        expect(response).not.toHaveProperty('reasoningTokens');
      }
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('streams a reasoning budget the same way, and carries the reported reasoning tokens on the final chunk', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue(streamingResponse(
      { id: 'gen-1', choices: [{ delta: { content: 'Hi' } }] },
      { id: 'gen-1', choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 300, total_tokens: 305, completion_tokens_details: { reasoning_tokens: 280 } } },
      '[DONE]'
    ));
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const chunks = [];
      for await (const chunk of new OpenRouterClient('key', 'model/requested').createStreamingChatCompletion(
        [{ role: 'user', content: 'Hello' }],
        { reasoning: { maxTokens: 4_000, exclude: true } }
      )) {
        chunks.push(chunk);
      }
      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).reasoning).toEqual({ max_tokens: 4_000, exclude: true });
      expect(chunks.at(-1)).toMatchObject({ done: true, reasoningTokens: 280 });
    } finally {
      global.fetch = originalFetch;
    }
  });
  /* eslint-enable @typescript-eslint/naming-convention */

  it('preserves structured web citations outside the model-authored response text', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1',
        choices: [{
          message: {
            role: 'assistant', content: 'Grounded answer [1]',
            annotations: [{ type: 'url_citation', url_citation: {
              url: 'https://www.anthropic.com/news/example', title: 'Primary source', start_index: 16, end_index: 19
            } }]
          },
          finish_reason: 'stop'
        }]
      })
    }) as unknown as typeof fetch;
    try {
      const result = await new OpenRouterClient('key').createChatCompletion([{ role: 'user', content: 'Hello' }]);
      expect(result).toMatchObject({
        content: 'Grounded answer [1]',
        citations: [{ url: 'https://www.anthropic.com/news/example', title: 'Primary source', startIndex: 16, endIndex: 19 }]
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('counts malformed citations without logging provider text and retains valid sources', async () => {
    const originalFetch = global.fetch;
    const output = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        id: 'response-1',
        choices: [{
          message: {
            role: 'assistant', content: 'Grounded answer.',
            annotations: [
              { type: 'private manuscript phrase from provider annotation' },
              { type: 'url_citation', url_citation: { url: 'https://', title: 'Broken' } },
              { type: 'url_citation', url_citation: { url: 'file:///private/draft', title: 'Unsafe' } },
              { type: 'url_citation', url_citation: { url: 'https://www.anthropic.com/news/example', title: 'Primary source' } }
            ]
          },
          finish_reason: 'stop'
        }]
      })
    }) as unknown as typeof fetch;
    try {
      const result = await new OpenRouterClient('key', undefined, output).createChatCompletion(
        [{ role: 'user', content: 'Hello' }]
      );
      expect(result.citations).toEqual([
        { url: 'https://www.anthropic.com/news/example', title: 'Primary source', startIndex: undefined, endIndex: undefined }
      ]);
      expect(output.appendLine).toHaveBeenCalledWith(
        '[OpenRouterClient] Dropped 3/4 unparseable citation annotation(s)'
      );
      expect(output.appendLine.mock.calls.flat().join(' ')).not.toMatch(/private manuscript|private\/draft/);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('emits streaming terminal usage and metadata exactly once when they arrive after finish reason', async () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue(streamingResponse(
      { id: 'gen-stream-123', model: 'model/resolved', choices: [{ delta: { content: 'Hi' }, finish_reason: null }] },
      { model: 'model/resolved', choices: [{ delta: {}, finish_reason: 'stop' }] },
      {
        choices: [],
        usage: {
          prompt_tokens: 12, completion_tokens: 2, total_tokens: 14,
          prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 12 }
        },
        openrouter_metadata: { pipeline: [{ type: 'guardrail' }] }
      },
      '[DONE]'
    ));
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      const chunks = [];
      for await (const chunk of new OpenRouterClient('key', 'model/requested')
        .createStreamingChatCompletion([{ role: 'user', content: 'Hello' }], { maxTokens: 5000 })) {
        chunks.push(chunk);
      }
      expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
        'X-OpenRouter-Metadata': 'enabled'
      });
      expect(chunks.filter(chunk => chunk.done)).toHaveLength(1);
      expect(chunks.at(-1)).toMatchObject({
        done: true,
        id: 'gen-stream-123',
        finishReason: 'stop',
        usage: { promptTokens: 12, completionTokens: 2, totalTokens: 14, cachedTokens: 0, cacheWriteTokens: 12 },
        observation: {
          modelId: 'model/resolved',
          promptTokens: 12,
          requestedMaxOutputTokens: 5000,
          contextCompression: 'not-applied'
        }
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('accumulates citations reported across streaming frames', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue(streamingResponse(
      { choices: [{ delta: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://one.example', title: 'One' } }] } }] },
      { choices: [{ delta: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://two.example', title: 'Two' } }] }, finish_reason: 'stop' }] },
      '[DONE]'
    )) as unknown as typeof fetch;
    try {
      const chunks = [];
      for await (const chunk of new OpenRouterClient('key').createStreamingChatCompletion([{ role: 'user', content: 'Hello' }])) {
        chunks.push(chunk);
      }
      expect(chunks.at(-1)).toMatchObject({
        citations: [
          { url: 'https://one.example', title: 'One' },
          { url: 'https://two.example', title: 'Two' }
        ]
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('backfills a duplicate citation title from a later streaming annotation', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue(streamingResponse(
      { choices: [{ delta: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://one.example' } }] } }] },
      { choices: [{ delta: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://one.example', title: 'One' } }] }, finish_reason: 'stop' }] },
      '[DONE]'
    )) as unknown as typeof fetch;
    try {
      const chunks = [];
      for await (const chunk of new OpenRouterClient('key').createStreamingChatCompletion([{ role: 'user', content: 'Hello' }])) {
        chunks.push(chunk);
      }
      expect(chunks.at(-1)).toMatchObject({
        citations: [{ url: 'https://one.example', title: 'One' }]
      });
    } finally {
      global.fetch = originalFetch;
    }
  });
});

describe('malformed successful provider responses with billed evidence', () => {
  const original = global.fetch;
  afterEach(() => { global.fetch = original; });
  it.each([
    { choices: [], cost: 0.12 },
    { choices: [{ 'finish_reason': 'error' }], cost: 0.13 },
    { choices: [], cost: 0 },
    { choices: [{}], cost: undefined }
  ])('fails once and retains reported cost $cost without inventing an answer', async ({ choices, cost }) => {
    const model = 'placeholder/model';
    const engine = new AgentRunEngine(new OpenRouterClient('key', model), new ConversationManager());
    global.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({
      choices, model, usage: { cost }, privateText: 'Alice hidden'
    }), { status: 200 }));
    try {
      const outcome = await engine.runInitial({
        toolName: 'test', systemMessage: 'System', userMessage: 'Hello',
        policy: AGENT_RUN_POLICIES.assistantWithoutResources, options: { model }
      }).catch(error => ({ error, calls: inferenceCallsFromError(error) }));
      if (!('error' in outcome)) { throw new Error('Expected a failed provider response.'); }
      expect(outcome.calls).toHaveLength(1);
      expect(outcome.calls?.[0].billedCostUsd).toBe(cost);
      expect(JSON.stringify(outcome)).not.toContain('Alice hidden');
      expect(global.fetch).toHaveBeenCalledTimes(1);
    } finally { engine.dispose(); }
  });
});
