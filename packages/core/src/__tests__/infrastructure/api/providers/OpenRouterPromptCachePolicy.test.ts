import type { OpenRouterMessage, OpenRouterWireMessage } from '@providers/OpenRouterChatContracts';
import {
  prepareOpenRouterPromptCacheRequest,
  getNonRenewingPromptCacheWindowMs,
  getOpenRouterPromptCacheTtlSeconds,
  shouldStartOpenRouterPromptCacheEstimate
} from '@providers/OpenRouterPromptCachePolicy';

describe('selected cache duration', () => {
  it.each([
    'openai/gpt-5.6-terra', 'openai/gpt-5.6-luna', 'openai/gpt-5.6-sol',
    'openai/gpt-6-sol', 'openai/gpt-6-luna-pro', 'openai/gpt-6-astra',
    'openai/gpt-6.1-sol', '~openai/gpt-5.6-terra:nitro',
    'openai/gpt-6.1-terra', 'openai/gpt-6.1-terra-pro',
    'openai/gpt-6.2-sol', 'openai/gpt-6.2-sol-pro',
    'openai/gpt-6.2-astra', 'openai/gpt-6.2-astra-pro', 'openai/gpt-6.3-astra'
  ])('recognizes %s native 30-minute window without changing its request', model => {
    const messages: OpenRouterMessage[] = [{ role: 'user', content: 'Hello' }];
    expect(getOpenRouterPromptCacheTtlSeconds(model, '1h')).toBe(1800);
    const request = prepareOpenRouterPromptCacheRequest(model, messages, 'room', '1h');
    expect(request.messages).toBe(messages);
    expect(request).not.toHaveProperty('cache_control');
    expect(request).not.toHaveProperty('prompt_cache_options');
  });

  it.each(['openai/gpt-5.5', 'openai/gpt-5.4', 'openai/gpt-5.2', 'openai/gpt-4.1',
    'openai/gpt-oss-120b', 'openai/gpt-chat-latest', 'openrouter/auto', 'other/gpt-5.6-terra',
    'moonshotai/kimi-k3.1-pro', 'minimax/minimax-m3.1-flash',
    'deepseek/deepseek-v4.1-flash-1017', 'meta/muse-ember', 'google/gemini-4-carbon', 'tencent/hy4',
    'google/gemini-4-hydrogen', 'google/gemini-4-neon-unverified', 'tencent/hy4-flash', 'qwen/qwen4-max',
    'inclusionai/ling-3.2-flash:free', 'minimax/minimax-m4', 'amazon/ergo-1.0',
    'openai/gpt-5.60invalid', 'openai/gpt-60invalid'])('keeps %s lifetime unknown', model => {
    expect(getOpenRouterPromptCacheTtlSeconds(model)).toBeUndefined();
  });

  it.each([
    ['google/gemini-4-neon', 180], ['~google/gemini-4-neon:nitro', 180],
    ['z-ai/glm-5.4', 300], ['~z-ai/glm-5.4:nitro', 300]
  ])('estimates from the first reported cache read for %s', (model, seconds) => {
    const usage = { promptTokens: 17_000, completionTokens: 10, totalTokens: 17_010 };
    const messages: OpenRouterMessage[] = [{ role: 'user', content: 'Hello' }];
    expect(getOpenRouterPromptCacheTtlSeconds(model, '1h')).toBe(seconds);
    expect(getNonRenewingPromptCacheWindowMs(model)).toBe(seconds * 1000);
    expect(shouldStartOpenRouterPromptCacheEstimate(model, { ...usage, cachedTokens: 16_225 })).toBe(true);
    expect(shouldStartOpenRouterPromptCacheEstimate(model, { ...usage, cacheWriteTokens: 16_225 })).toBe(false);
    expect(shouldStartOpenRouterPromptCacheEstimate(model, usage)).toBe(false);
    expect(prepareOpenRouterPromptCacheRequest(model, messages, 'room')).toEqual({
      messages, session_id: expect.stringMatching(/^prose-minion:[a-f0-9]{64}$/)
    });
  });

  it.each([
    'meta/muse-spark-1.1', 'meta/muse-spark-1.2', 'meta/muse-spark-1.3',
    'meta/muse-wonder', '~meta/muse-wonder:nitro'
  ])('uses the five-minute display guideline for a completed %s prompt', model => {
    const messages: OpenRouterMessage[] = [{ role: 'user', content: 'Hello' }];
    expect(getOpenRouterPromptCacheTtlSeconds(model, '1h')).toBe(300);
    expect(shouldStartOpenRouterPromptCacheEstimate(model, {
      promptTokens: 100, completionTokens: 10, totalTokens: 110, cachedTokens: 40
    })).toBe(true);
    const request = prepareOpenRouterPromptCacheRequest(model, messages, 'room', '1h');
    expect(request.messages).toBe(messages);
    expect(request).not.toHaveProperty('cache_control');
    expect(request).not.toHaveProperty('prompt_cache_key');
    expect(request).not.toHaveProperty('prompt_cache_retention');
  });

  it.each([undefined, 0])('starts the Muse estimate on a cold prompt without reported cache reads (%s)', cachedTokens => {
    expect(shouldStartOpenRouterPromptCacheEstimate('meta/muse-wonder', {
      promptTokens: 100, completionTokens: 10, totalTokens: 110, cachedTokens
    })).toBe(true);
  });

  it('keeps the Muse estimate hidden when no input tokens were processed', () => {
    expect(shouldStartOpenRouterPromptCacheEstimate('meta/muse-wonder', {
      promptTokens: 0, completionTokens: 0, totalTokens: 0
    })).toBe(false);
  });

  it.each(['meta/llama-4-maverick', 'meta/muse-spark-open', 'meta/muse-wonder-future', 'other/muse-wonder'])
  ('keeps %s outside the Muse estimate policy', model => {
    expect(getOpenRouterPromptCacheTtlSeconds(model)).toBeUndefined();
  });

  it('selects one hour only for retained Claude requests, including aliases', () => {
    expect(prepareOpenRouterPromptCacheRequest('~anthropic/claude-sonnet-latest', [], 'room', '1h').cache_control)
      .toEqual({ type: 'ephemeral', ttl: '1h' });
    expect(prepareOpenRouterPromptCacheRequest('anthropic/claude-sonnet-5', [], undefined, '1h'))
      .toEqual({ messages: [] });
    const qwen = prepareOpenRouterPromptCacheRequest('qwen/qwen-plus', [{ role: 'user', content: 'Hello' }], 'room', '1h');
    expect(qwen.messages).toEqual([cachedMessage('user', 'Hello')]);
    expect(getOpenRouterPromptCacheTtlSeconds('qwen/qwen-plus', '1h')).toBe(300);
    expect(getOpenRouterPromptCacheTtlSeconds('anthropic/claude-sonnet-5', '1h')).toBe(3600);
    expect(prepareOpenRouterPromptCacheRequest('anthropic/claude-fable-5.2', [], 'room', '1h').cache_control)
      .toEqual({ type: 'ephemeral', ttl: '1h' });
    expect(getOpenRouterPromptCacheTtlSeconds('google/gemini-2.5-pro', '1h')).toBeUndefined();
  });
});

const cachedMessage = (role: OpenRouterMessage['role'], text: string): OpenRouterWireMessage => ({
  role,
  content: [{ type: 'text', text, cache_control: { type: 'ephemeral' } }]
});

const removeCacheMarkers = (messages: readonly OpenRouterWireMessage[]) => messages.map(message => ({
  role: message.role,
  content: typeof message.content === 'string' ? message.content : message.content.map(({ type, text }) => ({ type, text }))
}));

describe('OpenRouter prompt cache request policies', () => {
  const messages: OpenRouterMessage[] = [
    { role: 'system', content: 'Stable instructions' },
    { role: 'user', content: 'Opening request' }
  ];

  it.each([
    'deepseek/deepseek-v3.2',
    'qwen/qwen-plus',
    'qwen/qwen3-coder-flash',
    'qwen/qwen3.6-plus',
    'qwen/qwen3.6-flash',
    'qwen/qwen3.7-max',
    'qwen/qwen3.7-plus',
    'qwen/qwen3.7-flash',
    'qwen/qwen3.8-max',
    'qwen/qwen3.8-max-0902',
    'qwen/qwen3.8-flash',
    '~qwen/qwen3.7-max',
    'qwen/qwen3.8-max-0902:nitro',
    '~deepseek/deepseek-v3.2:floor'
  ])('prepares supported %s with content-level caching instead of a request-level hint', model => {
    const request = prepareOpenRouterPromptCacheRequest(model, messages, 'participant-1');
    expect(request.messages).toEqual([
      cachedMessage('system', 'Stable instructions'),
      cachedMessage('user', 'Opening request')
    ]);
    expect(request.session_id).toMatch(/^prose-minion:[a-f0-9]{64}$/);
    expect(request).not.toHaveProperty('cache_control');
    expect(request).not.toHaveProperty('provider');
  });

  it.each([
    'qwen/qwen3.8-max-prime',
    'qwen/qwen3.5-plus-02-15',
    'qwen/qwen3.5-flash-02-23',
    'qwen/qwen3.8-max-future',
    'deepseek/deepseek-v3.2-exp',
    'deepseek/deepseek-v4-pro',
    'deepseek/deepseek-v4.1-flash-1017',
    'moonshotai/kimi-k3.1-pro',
    'minimax/minimax-m3.1-flash',
    'minimax/minimax-m4',
    'amazon/ergo-1.0',
    'meta/muse-ember',
    'google/gemini-4-carbon',
    'google/gemini-4-neon',
    'tencent/hy4',
    'google/gemini-3.8-flash',
    'meta/muse-spark-1.3',
    'meta/muse-wonder',
    'stepfun/step-5-preview',
    'openrouter/auto',
    'unknown/model'
  ])('keeps unverified or native %s on its existing content shape', model => {
    const request = prepareOpenRouterPromptCacheRequest(model, messages, 'participant-1');
    expect(request.messages).toEqual(messages);
    expect(request).not.toHaveProperty('cache_control');
  });

  it.each(['anthropic/claude-opus-4.6', '~anthropic/claude-sonnet-latest:nitro', 'qwen/qwen3.8-max-0902'])
  ('preserves one-off %s without explicit cache-write intent', model => {
    expect(prepareOpenRouterPromptCacheRequest(model, messages)).toEqual({ messages });
  });

  it('advances the tail breakpoint while preserving the system marker, content, roles, and routing identity', () => {
    const frozenInitial = Object.freeze(messages.map(message => Object.freeze({ ...message })));
    const frozenFollowUp = Object.freeze([
      ...frozenInitial,
      Object.freeze({ role: 'assistant' as const, content: 'Reply' }),
      Object.freeze({ role: 'user' as const, content: 'Follow-up' })
    ]);
    const initial = prepareOpenRouterPromptCacheRequest('qwen/qwen3.8-max-0902', frozenInitial, 'participant-1');
    const followUp = prepareOpenRouterPromptCacheRequest('qwen/qwen3.8-max-0902', frozenFollowUp, 'participant-1');
    expect(followUp.session_id).toBe(initial.session_id);
    expect(followUp.messages).toEqual([
      cachedMessage('system', 'Stable instructions'),
      { role: 'user', content: [{ type: 'text', text: 'Opening request' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'Reply' }] },
      cachedMessage('user', 'Follow-up')
    ]);
    expect(removeCacheMarkers(followUp.messages).slice(0, initial.messages.length))
      .toEqual(removeCacheMarkers(initial.messages));
    expect(frozenFollowUp).toEqual([
      ...messages, { role: 'assistant', content: 'Reply' }, { role: 'user', content: 'Follow-up' }
    ]);
  });

  it('keeps only two breakpoints on long histories so the stable system prefix remains reusable', () => {
    const history: OpenRouterMessage[] = [
      messages[0],
      ...Array.from({ length: 41 }, (_, index): OpenRouterMessage => ({
        role: index % 2 === 0 ? 'user' : 'assistant', content: `Message ${index}`
      }))
    ];
    const request = prepareOpenRouterPromptCacheRequest('qwen/qwen3.8-max', history, 'participant-1');
    const marked = request.messages.flatMap((message, index) => typeof message.content === 'string'
      ? [] : message.content.filter(block => block.cache_control).map(() => index));
    expect(marked).toEqual([0, history.length - 1]);
    expect(removeCacheMarkers(request.messages).map(message => ({
      role: message.role, content: typeof message.content === 'string' ? message.content : message.content.map(block => block.text).join('')
    }))).toEqual(history);
  });

  it.each([
    [[], []],
    [[{ role: 'user', content: '' }], [{ role: 'user', content: '' }]],
    [[{ role: 'system', content: 'System only' }], [cachedMessage('system', 'System only')]],
    [[{ role: 'user', content: 'No system' }], [cachedMessage('user', 'No system')]],
    [[{ role: 'system', content: 'System' }, { role: 'user', content: '' }],
      [cachedMessage('system', 'System'), { role: 'user', content: '' }]],
    [[{ role: 'user', content: 'Question' }, { role: 'assistant', content: 'Assistant tail' }],
      [{ role: 'user', content: [{ type: 'text', text: 'Question' }] }, cachedMessage('assistant', 'Assistant tail')]]
  ])('handles short/empty transcripts without duplicate or empty cache markers (%j)', (input, expected) => {
    const request = prepareOpenRouterPromptCacheRequest('qwen/qwen3.8-max-0902', input as OpenRouterMessage[], 'participant-1');
    expect(request.messages).toEqual(expected);
  });
});
