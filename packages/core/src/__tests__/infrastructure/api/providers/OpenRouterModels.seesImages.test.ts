/**
 * ADR 2026-12-09 D9: whether the live catalog says a model takes images
 * (`architecture.input_modalities`). Only a live entry's list of text
 * modalities counts; everything else is unknown, and unknown means no to
 * the caller. The catalog is a stand-in; model ids are placeholders.
 */
import { OpenRouterModels } from '@providers/OpenRouterModels';

describe('live catalog image input', () => {
  const previousFetch = global.fetch;
  beforeEach(() => OpenRouterModels.clearCache());
  afterEach(() => { global.fetch = previousFetch; OpenRouterModels.clearCache(); });

  const catalog = (data: unknown[]) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data }) }) as never;
    return OpenRouterModels.fetchModels();
  };

  it('reads a live entry\'s input modalities, and nothing else', async () => {
    /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire fields. */
    await catalog([
      { id: 'test/vision', architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
      { id: 'test/vision-file', architecture: { input_modalities: ['file', 'Image', 'text'] } },
      { id: 'test/text', architecture: { input_modalities: ['text'] } },
      { id: 'test/no-architecture' },
      { id: 'test/null', architecture: null },
      { id: 'test/empty', architecture: { input_modalities: [] } },
      { id: 'test/not-a-list', architecture: { input_modalities: 'text+image' } },
      { id: 'test/mixed', architecture: { input_modalities: ['text', 3] } },
      { id: 'test/output-only', architecture: { output_modalities: ['image'] } },
      { id: 'test/fallback', isFallback: true, architecture: { input_modalities: ['text', 'image'] } }
    ]);
    /* eslint-enable @typescript-eslint/naming-convention */

    expect(OpenRouterModels.getCachedSeesImages('test/vision')).toBe(true);
    expect(OpenRouterModels.getCachedSeesImages('test/vision-file')).toBe(true);
    expect(OpenRouterModels.getCachedSeesImages('test/text')).toBe(false);
    for (const unknown of ['test/no-architecture', 'test/null', 'test/empty', 'test/not-a-list', 'test/mixed',
      'test/output-only', 'test/fallback', 'test/unlisted']) {
      expect(OpenRouterModels.getCachedSeesImages(unknown)).toBeUndefined();
    }
  });

  it('resolves routing variants as the context window does', async () => {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire field.
    await catalog([{ id: 'test/vision', architecture: { input_modalities: ['text', 'image'] } }]);
    expect(OpenRouterModels.getCachedSeesImages(' ~test/vision:nitro ')).toBe(true);
  });

  it('is unknown before the catalog is read', () => {
    expect(OpenRouterModels.getCachedSeesImages('anthropic/claude-haiku-5.5')).toBeUndefined();
  });
});
