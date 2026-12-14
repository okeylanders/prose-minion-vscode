/**
 * ConfigurationHandler Tests
 * Validates route registration plus the curated⨝live MODEL_DATA transform
 * (buildModelOption / modelPrice / getReleaseDate / isFallback / categoryOptions).
 */

import { ConfigurationHandler } from '@/application/handlers/domain/ConfigurationHandler';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { MessageType, ModelDataMessage } from '@/shared/types/messages';
import { ensureModelRunCapabilities } from '@providers/ModelRunCapabilities';
import { OpenRouterModels, OpenRouterModel } from '@providers/OpenRouterModels';

describe('ConfigurationHandler', () => {
  let handler: ConfigurationHandler;
  let router: MessageRouter;

  beforeEach(() => {
    handler = new ConfigurationHandler(
      {} as any, // aiResourceManager
      {} as any, // aiResourceRefresh
      {} as any, // assistantToolService
      {} as any, // dictionaryService
      {} as any, // contextAssistantService
      {} as any, // secretsService
      {} as any, // settings port
      {} as any, // shell port
      jest.fn().mockResolvedValue(undefined) as any, // postMessage
      {} as any // outputChannel
    );
    router = new MessageRouter();
  });

  describe('Route Registration', () => {
    it('should register configuration routes', () => {
      handler.registerRoutes(router);

      const expectedRoutes = [
        MessageType.REQUEST_MODEL_DATA,
        MessageType.SET_MODEL_SELECTION,
        MessageType.REQUEST_SETTINGS_DATA,
        MessageType.UPDATE_SETTING,
        MessageType.REQUEST_API_KEY,
        MessageType.UPDATE_API_KEY,
        MessageType.DELETE_API_KEY,
        MessageType.RESET_TOKEN_USAGE
      ];

      expectedRoutes.forEach(route => {
        expect(router.hasHandler(route)).toBe(true);
      });
    });

    it('should register at least 5 routes', () => {
      handler.registerRoutes(router);
      expect(router.handlerCount).toBeGreaterThanOrEqual(5);
    });
  });

  it.each([
    [MessageType.UPDATE_API_KEY, { apiKey: 'sk-placeholder-next' }],
    [MessageType.DELETE_API_KEY, {}]
  ])('%s refreshes through the extension-lifetime owner, never rebuilding the manager itself (PR #171 F-01)', async (type, payload) => {
    const manager = { refreshConfiguration: jest.fn(async () => undefined) };
    const owner = { refreshKey: jest.fn(async () => undefined) };
    const services = { refreshConfiguration: jest.fn(async () => undefined) };
    const secrets = { setApiKey: jest.fn(async () => undefined), deleteApiKey: jest.fn(async () => undefined) };
    const built = new ConfigurationHandler(
      manager as never, owner as never, services as never, services as never, services as never, secrets as never,
      {} as never, { showInformationMessage: jest.fn(async () => undefined) } as never,
      jest.fn().mockResolvedValue(undefined), { appendLine: jest.fn() } as never
    );
    const routes = new MessageRouter();
    built.registerRoutes(routes);
    await routes.route({ type, source: 'webview.settings', payload, timestamp: 0 } as never);

    expect(owner.refreshKey).toHaveBeenCalledTimes(1);
    expect(manager.refreshConfiguration).not.toHaveBeenCalled();
    expect(services.refreshConfiguration).toHaveBeenCalledTimes(3);
  });

  it.each(['5m', '1h', '24h', 60, null])('validates Claude cache duration before saving (%s)', async value => {
    const update = jest.fn().mockResolvedValue(undefined);
    const postMessage = jest.fn();
    const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
      { update } as never, {} as never, postMessage, { appendLine: jest.fn() } as never);
    await built.handleUpdateSetting({ type: MessageType.UPDATE_SETTING, source: 'webview', timestamp: 0,
      payload: { key: 'claudeCacheTtl', value } } as never);
    if (value === '5m' || value === '1h') {
      expect(update).toHaveBeenCalledWith('proseMinion', 'claudeCacheTtl', value);
    } else {
      expect(update).not.toHaveBeenCalled();
      expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ERROR }));
    }
  });

  it.each(['sparingly', 'readily', 'aggressively', 'always', '', true, null])(
    'saves the Workshop\'s "Suggest notes" level only from its closed list (%s)',
    async value => {
      const update = jest.fn().mockResolvedValue(undefined);
      const postMessage = jest.fn();
      const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
        { update } as never, {} as never, postMessage, { appendLine: jest.fn() } as never);
      await built.handleUpdateSetting({ type: MessageType.UPDATE_SETTING, source: 'webview', timestamp: 0,
        payload: { key: 'workshop.memory.suggestions', value } } as never);
      if (value === 'sparingly' || value === 'readily' || value === 'aggressively') {
        expect(update).toHaveBeenCalledWith('proseMinion', 'workshop.memory.suggestions', value);
        expect(postMessage).not.toHaveBeenCalled();
      } else {
        expect(update).not.toHaveBeenCalled();
        expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ERROR }));
      }
    }
  );

  it.each(['standard', 'larger', 'largest', 'Largest', 'huge', '', 3, true, null])(
    'saves the Workshop\'s memory list size only from its closed list (%s)',
    async value => {
      const update = jest.fn().mockResolvedValue(undefined);
      const postMessage = jest.fn();
      const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
        { update } as never, {} as never, postMessage, { appendLine: jest.fn() } as never);
      await built.handleUpdateSetting({ type: MessageType.UPDATE_SETTING, source: 'webview', timestamp: 0,
        payload: { key: 'workshop.memory.listSize', value } } as never);
      if (value === 'standard' || value === 'larger' || value === 'largest') {
        expect(update).toHaveBeenCalledWith('proseMinion', 'workshop.memory.listSize', value);
        expect(postMessage).not.toHaveBeenCalled();
      } else {
        expect(update).not.toHaveBeenCalled();
        expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ERROR }));
      }
    }
  );

  it.each([true, false, 'false', 0, null])(
    'saves the Workshop\'s Helper drafts switch only as a boolean (%s)',
    async value => {
      const update = jest.fn().mockResolvedValue(undefined);
      const postMessage = jest.fn();
      const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
        { update } as never, {} as never, postMessage, { appendLine: jest.fn() } as never);
      await built.handleUpdateSetting({ type: MessageType.UPDATE_SETTING, source: 'webview', timestamp: 0,
        payload: { key: 'workshop.helperDrafts', value } } as never);
      if (typeof value === 'boolean') {
        expect(update).toHaveBeenCalledWith('proseMinion', 'workshop.helperDrafts', value);
        expect(postMessage).not.toHaveBeenCalled();
      } else {
        expect(update).not.toHaveBeenCalled();
        expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ERROR }));
      }
    }
  );

  it('still refuses a Workshop setting it does not own', async () => {
    const update = jest.fn().mockResolvedValue(undefined);
    const postMessage = jest.fn();
    const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
      { update } as never, {} as never, postMessage, { appendLine: jest.fn() } as never);
    await built.handleUpdateSetting({ type: MessageType.UPDATE_SETTING, source: 'webview', timestamp: 0,
      payload: { key: 'workshop.projectMemory', value: 'auto' } } as never);
    expect(update).not.toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ERROR }));
  });

  it('projects the stored Claude duration through settings data', async () => {
    const postMessage = jest.fn();
    const built = new ConfigurationHandler({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
      { get: (_section: string, key: string) => key === 'claudeCacheTtl' ? '1h' : undefined } as never,
      {} as never, postMessage, { appendLine: jest.fn() } as never);
    await built.handleRequestSettingsData({} as never);
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.SETTINGS_DATA,
      payload: { settings: expect.objectContaining({ claudeCacheTtl: '1h' }) } }));
  });

  describe('sendModelData (curated⨝live transform)', () => {
    const CURATED_ID = 'anthropic/claude-opus-4.8';

    const recommended = [
      { id: CURATED_ID, name: 'Claude Opus 4.8', family: 'Claude Opus', description: 'curated blurb' }
    ];

    /**
     * Build a handler whose only real dependencies are the settings store,
     * output channel, and postMessage spy — everything sendModelData() touches.
     */
    const buildHandler = (
      settingValues: Record<string, unknown>
    ): { handler: ConfigurationHandler; postMessage: jest.Mock; appendLine: jest.Mock } => {
      const postMessage = jest.fn().mockResolvedValue(undefined);
      const appendLine = jest.fn();
      const settings = {
        get: jest.fn((_section: string, key: string, def?: unknown) =>
          key in settingValues ? settingValues[key] : def
        )
      };
      const aiResourceManager = { getResolvedModelSelections: () => ({}) };
      const built = new ConfigurationHandler(
        aiResourceManager as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        settings as any,
        {} as any,
        postMessage as any,
        { appendLine, show: jest.fn(), clear: jest.fn() } as any
      );
      return { handler: built, postMessage, appendLine };
    };

    const allCuratedSettings = {
      assistantModel: CURATED_ID,
      dictionaryModel: CURATED_ID,
      contextModel: CURATED_ID,
      categoryModel: CURATED_ID,
      'ui.showTokenWidget': true
    };

    const getPayload = (postMessage: jest.Mock): ModelDataMessage['payload'] => {
      const sent = postMessage.mock.calls.find(
        ([msg]) => msg?.type === MessageType.MODEL_DATA
      )?.[0] as ModelDataMessage | undefined;
      expect(sent).toBeDefined();
      return sent!.payload;
    };

    afterEach(() => jest.restoreAllMocks());

    it('joins live pricing/context/release onto the curated option when live data is present', async () => {
      const created = 1754352000; // 2025-08-05
      const live: OpenRouterModel[] = [{
        id: CURATED_ID,
        name: 'Claude Opus 4.8 (live)',
        created,
        pricing: { prompt: '0.000015', completion: '0.000075' },
        context_length: 200000
      }];
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue(live);

      const { handler: h, postMessage } = buildHandler(allCuratedSettings);
      await h.sendModelData();

      const option = getPayload(postMessage).options.find(o => o.id === CURATED_ID)!;
      expect(option.pricingAvailable).toBe(true);
      expect(option.liveDataAvailable).toBe(true);
      expect(option.pricing).toEqual({ prompt: '0.000015', completion: '0.000075' });
      expect(option.contextLength).toBe(200000);
      expect(option.releaseDate).toBe(new Date(created * 1000).toISOString().slice(0, 10));
      expect(option.parameterCount).toEqual({
        label: 'params undisclosed',
        confidence: 'undisclosed'
      });
      // Curated metadata still wins for label/description/family.
      expect(option.label).toBe('Claude Opus 4.8');
      expect(option.family).toBe('Claude Opus');
    });

    it('says which models see images, from the catalog, and nothing when the catalog cannot tell (ADR 2026-12-09 D9)', async () => {
      /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire fields. */
      const live = [
        { id: CURATED_ID, name: 'Sees', architecture: { input_modalities: ['text', 'image'] } },
        { id: 'custom/text-only', name: 'Text only', architecture: { input_modalities: ['text'] } }
      ] as unknown as OpenRouterModel[];
      /* eslint-enable @typescript-eslint/naming-convention */
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue(live);

      const { handler: h, postMessage } = buildHandler({ ...allCuratedSettings, assistantModel: 'custom/text-only' });
      await h.sendModelData();

      const options = getPayload(postMessage).options;
      expect(options.find(o => o.id === CURATED_ID)!.seesImages).toBe(true);
      expect(options.find(o => o.id === 'custom/text-only')!.seesImages).toBe(false);
      expect(options.filter(o => o.id !== CURATED_ID && o.id !== 'custom/text-only').every(o => !('seesImages' in o))).toBe(true);
    });

    it('refreshes the picker after endpoint discovery and keeps a free catalog variant independent of its paid sibling', async () => {
      const id = 'example/reader';
      const freeId = id + ':free';
      const recommended = [id, freeId].map(modelId => ({ id: modelId, name: modelId, family: 'Example', description: 'Test reader' }));
      const live = recommended.map(row => ({
        ...row, pricing: row.id === id ? { prompt: '.000003', completion: '.000015' } : { prompt: '0', completion: '0' }
      }));
      const original = global.fetch;
      global.fetch = (async (url: string) => {
        const prompts = url.includes('%3Afree/') ? ['0'] : ['.000003', '.000005'];
        const data = url.endsWith('/endpoints')
          ? { endpoints: prompts.map(prompt => ({ service_tier: 'default', pricing: { prompt, completion: prompt } })) }
          : live;
        return { ok: true, json: async () => ({ data }) };
      }) as typeof fetch;
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended);
      const { handler: h, postMessage } = buildHandler({ ...allCuratedSettings, assistantModel: id });
      try {
        await h.sendModelData({ refreshCatalog: true });
        expect(getPayload(postMessage).options.find(row => row.id === id)).toMatchObject({ pricingAvailable: true, pricingBasis: 'catalog' });
        await Promise.all([ensureModelRunCapabilities(id), ensureModelRunCapabilities(freeId)]);
        postMessage.mockClear();
        await h.refreshModelBrowserPrices();
        const options = getPayload(postMessage).options;
        expect(options.find(row => row.id === id)).toMatchObject({ pricingAvailable: false });
        expect(options.find(row => row.id === id)?.pricing).toBeUndefined();
        expect(options.find(row => row.id === freeId)).toMatchObject({
          pricingAvailable: true, pricingBasis: 'standard', pricing: { prompt: '0', completion: '0' }
        });
      } finally {
        global.fetch = original;
        OpenRouterModels.clearCache();
      }
    });

    it('joins routing aliases to base model metadata and withholds an unqualified base tariff', async () => {
      const variantId = 'openai/gpt-oss-120b:nitro';
      const baseId = 'openai/gpt-oss-120b';
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue([{
        id: variantId,
        name: 'GPT-OSS 120B Nitro',
        family: 'GPT-OSS',
        description: 'fast routed variant'
      }] as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue([{
        id: baseId,
        name: 'OpenAI: gpt-oss-120b',
        created: 1754414231,
        pricing: { prompt: '0.00000003', completion: '0.00000017' },
        context_length: 131072
      }]);

      const { handler: h, postMessage } = buildHandler({
        ...allCuratedSettings,
        categoryModel: variantId
      });
      await h.sendModelData();

      const option = getPayload(postMessage).options.find(o => o.id === variantId)!;
      expect(option.pricingAvailable).toBe(false);
      expect(option.liveDataAvailable).toBe(true);
      expect(option.contextLength).toBe(131072);
      expect(option.pricing).toBeUndefined();
      expect(option.parameterCount).toEqual({
        label: '117B params · 5.1B active',
        confidence: 'published'
      });
    });

    it('suppresses pricing and logs a degraded WARN when the catalog is all fallback', async () => {
      const fallback: OpenRouterModel[] = [{
        id: CURATED_ID,
        name: 'Claude Opus 4.8',
        isFallback: true,
        pricing: { prompt: '0', completion: '0' },
        context_length: 200000
      }];
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue(fallback);

      const { handler: h, postMessage, appendLine } = buildHandler(allCuratedSettings);
      await h.sendModelData();

      const option = getPayload(postMessage).options.find(o => o.id === CURATED_ID)!;
      expect(option.pricingAvailable).toBe(false);
      expect(option.pricing).toBeUndefined();         // never "$0.00"
      expect(option.contextLength).toBeUndefined();
      expect(option.releaseDate).toBeUndefined();
      expect(option.liveDataAvailable).toBe(false);
      // Degraded state must be visible in the Output channel, not a silent success.
      expect(appendLine.mock.calls.some(([line]) =>
        /offline fallback/i.test(String(line))
      )).toBe(true);
    });

    it('omits releaseDate when the live created timestamp is 0', async () => {
      const live: OpenRouterModel[] = [{
        id: CURATED_ID,
        name: 'Claude Opus 4.8',
        created: 0,
        pricing: { prompt: '0.000015', completion: '0.000075' },
        context_length: 200000
      }];
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue(live);

      const { handler: h, postMessage } = buildHandler(allCuratedSettings);
      await h.sendModelData();

      const option = getPayload(postMessage).options.find(o => o.id === CURATED_ID)!;
      expect(option.releaseDate).toBeUndefined();     // 0 is not 1970-01-01
      expect(option.pricingAvailable).toBe(true);      // pricing still resolves
    });

    it('injects a custom option for a selected model that is not in the curated list', async () => {
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue([]);

      const { handler: h, postMessage } = buildHandler({
        ...allCuratedSettings,
        assistantModel: 'custom/model-x'
      });
      await h.sendModelData();

      const payload = getPayload(postMessage);
      const custom = payload.options.find(o => o.id === 'custom/model-x');
      expect(custom).toBeDefined();
      expect(custom!.label).toBe('custom/model-x');
      expect(custom!.description).toBe('Custom model (from settings)');
      expect(custom!.parameterCount).toEqual({
        label: 'params undisclosed',
        confidence: 'undisclosed'
      });
      // categoryOptions is always sent alongside options.
      expect(Array.isArray(payload.categoryOptions)).toBe(true);
      expect(payload.categoryOptions!.length).toBeGreaterThan(0);
    });

    it('busts the cache only on explicit refresh (refresh point is browser-open)', async () => {
      jest.spyOn(OpenRouterModels, 'getRecommendedModels').mockReturnValue(recommended as any);
      jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue([]);
      const clearCache = jest.spyOn(OpenRouterModels, 'clearCache').mockImplementation(() => {});

      const { handler: h } = buildHandler(allCuratedSettings);

      await h.sendModelData();                       // selection / mount path
      expect(clearCache).not.toHaveBeenCalled();

      await h.sendModelData({ refreshCatalog: true }); // browser-open path
      expect(clearCache).toHaveBeenCalledTimes(1);
    });
  });
});
