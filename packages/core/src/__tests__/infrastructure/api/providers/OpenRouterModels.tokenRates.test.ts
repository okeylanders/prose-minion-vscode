import { OpenRouterModels } from '@providers/OpenRouterModels';

describe('catalog token rates for a call priced after the fact (#88)', () => {
  const previousFetch = global.fetch;
  beforeEach(() => OpenRouterModels.clearCache());
  afterEach(() => { global.fetch = previousFetch; OpenRouterModels.clearCache(); });

  it('reads prompt, completion and every cache rate the catalog lists, and leaves the rest absent', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [
      // Prices as the live catalog listed them on 2026-12-16.
      { id: 'anthropic/claude-haiku-4.5', context_length: 200_000, pricing: {
        prompt: '0.000001', completion: '0.000005', input_cache_read: '0.0000001',
        input_cache_write: '0.00000125', input_cache_write_1h: '0.000002' } },
      { id: 'openai/gpt-4.1-mini', context_length: 1_000_000, pricing: {
        prompt: '0.0000004', completion: '0.0000016', input_cache_read: '0.0000001' } },
      { id: 'alice/unpriced', context_length: 8_000, pricing: { prompt: 'n/a', completion: '0.000001' } },
      { id: 'alice/fallback', context_length: 8_000, isFallback: true, pricing: { prompt: '0', completion: '0' } }
    ] }) }) as never;
    await OpenRouterModels.fetchModels();
    expect(OpenRouterModels.getCachedTokenRates('anthropic/claude-haiku-4.5')).toEqual({
      prompt: 0.000001, completion: 0.000005, cacheRead: 0.0000001, cacheWrite: 0.00000125, cacheWrite1h: 0.000002
    });
    expect(OpenRouterModels.getCachedTokenRates('openai/gpt-4.1-mini')).toEqual({
      prompt: 0.0000004, completion: 0.0000016, cacheRead: 0.0000001
    });
    expect(OpenRouterModels.getCachedTokenRates('alice/unpriced')).toBeUndefined();
    expect(OpenRouterModels.getCachedTokenRates('alice/fallback')).toBeUndefined();
    expect(OpenRouterModels.getCachedTokenRates('alice/unknown')).toBeUndefined();
  });
});
