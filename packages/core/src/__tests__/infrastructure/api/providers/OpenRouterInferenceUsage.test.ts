/* eslint-disable @typescript-eslint/naming-convention -- OpenRouter response wire fields. */
import { OpenRouterClient } from '@providers/OpenRouterClient';
import {
  mergeInferenceUsage, readInferenceUsage, requestCacheWriteTtl, withCacheWriteTtl
} from '@providers/OpenRouterInferenceUsage';

// Shapes recorded from live OpenRouter responses on 2026-12-16 (lane B slice 00):
// amounts and counts only.
const BYOK_CACHE_WRITE = {
  prompt_tokens: 4414, completion_tokens: 4, total_tokens: 4418, cost: 0, is_byok: true,
  prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 4401, audio_tokens: 0, video_tokens: 0 },
  cost_details: {
    upstream_inference_cost: 0.00553425, upstream_inference_prompt_cost: 0.00551425,
    upstream_inference_completions_cost: 0.00002
  },
  completion_tokens_details: { reasoning_tokens: 0, image_tokens: 0, audio_tokens: 0 }
};
// A call OpenRouter routed to a non-BYOK endpoint repeats `cost` as the upstream cost.
const OPENROUTER_BILLED = {
  prompt_tokens: 13, completion_tokens: 41, total_tokens: 54, cost: 0.00008525, is_byok: false,
  prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
  cost_details: { upstream_inference_cost: 0.00008525 },
  completion_tokens_details: { reasoning_tokens: 99 }
};

describe('readInferenceUsage: BYOK facts (ADR 2026-11-29 addendum D6a)', () => {
  it('reads a BYOK call with its provider charge, cache writes and provider', () => {
    expect(readInferenceUsage(BYOK_CACHE_WRITE, 'Anthropic')).toEqual({
      billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4,
      reasoningTokens: 0, byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic'
    });
  });

  it('never reads the upstream cost of a call OpenRouter billed itself', () => {
    const read = readInferenceUsage(OPENROUTER_BILLED, 'Azure');
    expect(read).toMatchObject({ byok: false, billedCostUsd: 0.00008525, servedProvider: 'Azure' });
    expect(read).not.toHaveProperty('upstreamCostUsd');
  });

  it('leaves a BYOK call with no upstream cost for the estimate', () => {
    const { cost_details: _omitted, ...withoutUpstream } = BYOK_CACHE_WRITE;
    const read = readInferenceUsage(withoutUpstream);
    expect(read).toMatchObject({ byok: true, cacheWriteTokens: 4401 });
    expect(read).not.toHaveProperty('upstreamCostUsd');
  });

  it('keeps a response from before the flag exactly as before', () => {
    expect(readInferenceUsage({ cost: 0, prompt_tokens: 18, completion_tokens: 9 })).toEqual({
      billedCostUsd: 0, promptTokens: 18, outputTokens: 9
    });
  });

  it.each([
    ['a string flag', { ...BYOK_CACHE_WRITE, is_byok: 'true' }, ['byok', 'upstreamCostUsd']],
    ['a negative upstream cost', { ...BYOK_CACHE_WRITE, cost_details: { upstream_inference_cost: -1 } }, ['upstreamCostUsd']],
    ['an infinite upstream cost', { ...BYOK_CACHE_WRITE, cost_details: { upstream_inference_cost: Infinity } }, ['upstreamCostUsd']],
    ['a fractional cache write', { ...BYOK_CACHE_WRITE, prompt_tokens_details: { cache_write_tokens: 2.5 } }, ['cacheWriteTokens']],
    ['a string cache write', { ...BYOK_CACHE_WRITE, prompt_tokens_details: { cache_write_tokens: '4401' } }, ['cacheWriteTokens']]
  ])('drops %s and keeps the rest', (_label, usage, dropped) => {
    const read = readInferenceUsage(usage, 'Anthropic');
    for (const key of dropped) expect(read).not.toHaveProperty(key);
    expect(read).toMatchObject({ promptTokens: 4414, servedProvider: 'Anthropic' });
  });

  it.each([
    ['  Anthropic  ', 'Anthropic'],
    ['', undefined],
    ['   ', undefined],
    [42, undefined],
    ['A'.repeat(65), undefined],
    ['Open\u0007Router', undefined]
  ])('reads the provider %j as %j', (provider, expected) => {
    expect(readInferenceUsage(undefined, provider).servedProvider).toBe(expected);
  });
});

describe('mergeInferenceUsage: stream frames', () => {
  it('keeps an upstream cost only while the call still reads as BYOK', () => {
    const byok = readInferenceUsage(BYOK_CACHE_WRITE);
    expect(mergeInferenceUsage(byok, readInferenceUsage({ is_byok: false })))
      .not.toHaveProperty('upstreamCostUsd');
    expect(mergeInferenceUsage(byok, readInferenceUsage({ cost: 0 }))).toMatchObject({ upstreamCostUsd: 0.00553425 });
  });

  it('does not let an invalid later frame erase a known field', () => {
    expect(mergeInferenceUsage(readInferenceUsage(BYOK_CACHE_WRITE), readInferenceUsage({ is_byok: 'yes' })))
      .toMatchObject({ byok: true, upstreamCostUsd: 0.00553425 });
  });
});

describe('the cache mark lifetime', () => {
  it('names the lifetime the request asked for, top level or per block', () => {
    expect(requestCacheWriteTtl({ messages: [], cache_control: { type: 'ephemeral' } })).toBe('5m');
    expect(requestCacheWriteTtl({ messages: [], cache_control: { type: 'ephemeral', ttl: '1h' } })).toBe('1h');
    expect(requestCacheWriteTtl({
      messages: [{ content: [{ type: 'text', text: 'Alice', cache_control: { type: 'ephemeral' } }] }]
    })).toBe('5m');
    expect(requestCacheWriteTtl({ messages: [{ content: 'Alice' }] })).toBeUndefined();
  });

  it('rides only beside a reported cache write', () => {
    expect(withCacheWriteTtl(readInferenceUsage(BYOK_CACHE_WRITE), '1h')).toMatchObject({ cacheWriteTtl: '1h' });
    expect(withCacheWriteTtl(readInferenceUsage(OPENROUTER_BILLED), '1h')).not.toHaveProperty('cacheWriteTtl');
    expect(withCacheWriteTtl(readInferenceUsage(BYOK_CACHE_WRITE), undefined)).not.toHaveProperty('cacheWriteTtl');
  });
});

describe('OpenRouterClient reads BYOK facts streamed and not', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  const streamingResponse = (...events: unknown[]): Response => {
    const encoded = events.map(event => new TextEncoder().encode(
      event === '[DONE]' ? 'data: [DONE]\n\n' : `data: ${JSON.stringify(event)}\n\n`));
    let index = 0;
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: jest.fn(async () => index < encoded.length
            ? { done: false, value: encoded[index++] } : { done: true, value: undefined }),
          releaseLock: jest.fn()
        }),
        cancel: jest.fn().mockResolvedValue(undefined)
      }
    } as unknown as Response;
  };

  const expected = {
    billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4,
    reasoningTokens: 0, byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic', cacheWriteTtl: '1h'
  };

  it('a plain call', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({
      id: 'gen-1', model: 'anthropic/claude-haiku-4.5', provider: 'Anthropic',
      choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }], usage: BYOK_CACHE_WRITE
    }) }) as Response) as typeof fetch;
    const client = new OpenRouterClient('key', 'anthropic/claude-haiku-4.5');
    const reply = await client.createChatCompletion([{ role: 'user', content: 'Alice' }], { claudeCacheTtl: '1h', routingKey: 'alice-room' });
    expect(reply.inferenceUsage).toEqual(expected);
  });

  it('a stream, with the provider on its first frame and usage on its last', async () => {
    global.fetch = jest.fn(async () => streamingResponse(
      { id: 'gen-2', model: 'anthropic/claude-haiku-4.5', provider: 'Anthropic', choices: [{ delta: { content: 'OK' } }] },
      { choices: [{ delta: {}, finish_reason: 'stop' }], usage: BYOK_CACHE_WRITE }, '[DONE]'
    ));
    const client = new OpenRouterClient('key', 'anthropic/claude-haiku-4.5');
    const receipts = [];
    for await (const chunk of client.createStreamingChatCompletion([{ role: 'user', content: 'Alice' }], { claudeCacheTtl: '1h', routingKey: 'alice-room' })) {
      if (chunk.done) receipts.push(chunk.inferenceUsage);
    }
    expect(receipts).toEqual([expected]);
  });
});
