import { OpenRouterModels } from '@providers/OpenRouterModels';

describe('live model context windows', () => {
  const previousFetch = global.fetch;
  beforeEach(() => OpenRouterModels.clearCache());
  afterEach(() => { global.fetch = previousFetch; OpenRouterModels.clearCache(); });

  it('resolves aliases and routing variants from live catalog evidence', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [
      { id: 'anthropic/claude-sonnet-5', context_length: 1_000_000 },
      { id: 'fake/fallback', context_length: 200_000, isFallback: true },
      { id: 'fake/invalid', context_length: 0 }
    ] }) }) as never;
    await OpenRouterModels.fetchModels();
    expect(OpenRouterModels.getCachedContextLength(' ~anthropic/claude-sonnet-5:floor ')).toBe(1_000_000);
    expect(OpenRouterModels.getCachedContextLength('~anthropic/claude-sonnet-5:extended')).toBeUndefined();
    expect(OpenRouterModels.getCachedContextLength('fake/fallback')).toBeUndefined();
    expect(OpenRouterModels.getCachedContextLength('fake/invalid')).toBeUndefined();
    expect(OpenRouterModels.getCachedContextLength('fake/unknown')).toBeUndefined();
  });

  it('leaves an unpopulated catalog unknown rather than assuming a 200K window', () => {
    expect(OpenRouterModels.getCachedContextLength('anthropic/claude-sonnet-5')).toBeUndefined();
  });

  it('requires exact availability for variants while retaining genuine routing aliases', async () => {
    const paid = 'inclusionai/ling-3.2-flash';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: [{ id: paid }, { id: '~custom/prose' }] })
    }) as never;
    expect(OpenRouterModels.getCachedAvailability(paid + ':free')).toBeUndefined();
    await OpenRouterModels.fetchModels();
    expect(OpenRouterModels.getCachedAvailability(paid + ':free')).toBe(false);
    for (const suffix of [':nitro', ':floor', ':exacto']) {
      expect(OpenRouterModels.getCachedAvailability('~' + paid + suffix)).toBe(true);
    }
    expect(OpenRouterModels.getCachedAvailability('~custom/prose:nitro')).toBe(true);
    OpenRouterModels.clearCache();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: [{ id: paid + ':free' }] })
    }) as never;
    await OpenRouterModels.fetchModels();
    expect(OpenRouterModels.getCachedAvailability(paid + ':free')).toBe(true);
  });

  it('prefers literal alias and variant ids over conflicting normalized catalog entries', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [
      { id: 'anthropic/claude-sonnet-5', context_length: 1_000_000 },
      { id: 'anthropic/claude-sonnet-5:extended', context_length: 750_000 },
      { id: '~anthropic/claude-sonnet-5', context_length: 200_000 },
      { id: '~anthropic/claude-sonnet-5:extended', context_length: 300_000 },
      { id: '~custom/prose', context_length: 500_000 }
    ] }) }) as never;
    await OpenRouterModels.fetchModels();

    expect(OpenRouterModels.getCachedContextLength(' ~anthropic/claude-sonnet-5 ')).toBe(200_000);
    expect(OpenRouterModels.getCachedContextLength('~anthropic/claude-sonnet-5:extended')).toBe(300_000);
    expect(OpenRouterModels.getCachedContextLength('~anthropic/claude-sonnet-5:nitro')).toBe(200_000);
    expect(OpenRouterModels.getCachedContextLength('~custom/prose')).toBe(500_000);
    expect(OpenRouterModels.getCachedContextLength('~custom/prose:nitro')).toBe(500_000);
  });

  it('does not borrow a normalized window when the matching alias evidence is invalid or fallback', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [
      { id: '~custom/fallback', context_length: 200_000, isFallback: true },
      { id: 'custom/fallback', context_length: 1_000_000 },
      { id: '~custom/invalid', context_length: 0 },
      { id: 'custom/invalid', context_length: 1_000_000 }
    ] }) }) as never;
    await OpenRouterModels.fetchModels();

    expect(OpenRouterModels.getCachedContextLength('~custom/fallback')).toBeUndefined();
    expect(OpenRouterModels.getCachedContextLength('~custom/fallback:nitro')).toBeUndefined();
    expect(OpenRouterModels.getCachedContextLength('~custom/invalid')).toBeUndefined();
  });
});
