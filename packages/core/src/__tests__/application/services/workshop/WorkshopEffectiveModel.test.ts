import * as capabilities from '@providers/ModelRunCapabilities';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { resolveWorkshopEffectiveModel } from '@/application/services/workshop/WorkshopEffectiveModel';

describe('the model of a Workshop room', () => {
  const originalFetch = global.fetch;
  const setting = 'test/current';
  const pin = { modelId: 'test/saved' };
  const response = (data: unknown) => ({ ok: true, json: async () => ({ data }) });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
    OpenRouterModels.clearCache();
  });

  it('resolves a pin independently of the setting, retaining routing aliases in the requested id', async () => {
    global.fetch = jest.fn().mockResolvedValue(response([
      { id: setting, name: 'Current' }, { id: pin.modelId, name: 'Saved' }
    ]));
    await OpenRouterModels.fetchModels();
    expect(resolveWorkshopEffectiveModel(pin, setting)).toEqual({
      modelId: pin.modelId, label: 'Saved', settingModelId: setting, settingLabel: 'Current',
      pinned: true, available: true, serviceTier: 'standard', settingServiceTier: 'standard'
    });
    expect(resolveWorkshopEffectiveModel({ modelId: '~test/saved:nitro' }, setting)).toMatchObject({
      modelId: '~test/saved:nitro', available: true
    });
    expect(resolveWorkshopEffectiveModel(undefined, setting)).toMatchObject({
      modelId: setting, label: 'Current', pinned: false, available: true
    });
    expect(resolveWorkshopEffectiveModel({ modelId: 'test/removed' }, setting)).toMatchObject({
      label: 'test/removed', pinned: true, available: false
    });
  });

  it('says whether the room\'s model sees images only when the catalog can tell (ADR 2026-12-09 D9)', async () => {
    /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire fields. */
    global.fetch = jest.fn().mockResolvedValue(response([
      { id: setting, name: 'Current', architecture: { input_modalities: ['text', 'image'] } },
      { id: pin.modelId, name: 'Saved', architecture: { input_modalities: ['text'] } }
    ]));
    /* eslint-enable @typescript-eslint/naming-convention */
    await OpenRouterModels.fetchModels();
    expect(resolveWorkshopEffectiveModel(undefined, setting).seesImages).toBe(true);
    expect(resolveWorkshopEffectiveModel(pin, setting).seesImages).toBe(false);
    expect(resolveWorkshopEffectiveModel({ modelId: 'test/unlisted' }, setting)).not.toHaveProperty('seesImages');
  });

  it('resolves each side of the chip independently, including a model-only pin on a mandatory model', () => {
    jest.spyOn(capabilities, 'getCachedModelRunCapabilities').mockReturnValue({
      tiers: ['standard', 'economy', 'fast'], percentChange: {}, reducedPrecisionEconomy: false,
      mandatoryReasoning: true, reasoningEfforts: ['low', 'medium', 'high']
    });
    expect(resolveWorkshopEffectiveModel(pin, pin.modelId, { serviceTier: 'economy', reasoningEffort: 'high' }))
      .toMatchObject({ serviceTier: 'standard', reasoningEffort: 'low', settingServiceTier: 'economy', settingReasoningEffort: 'high' });
    expect(resolveWorkshopEffectiveModel({ ...pin, serviceTier: 'fast', reasoningEffort: 'medium' }, setting))
      .toMatchObject({ serviceTier: 'fast', reasoningEffort: 'medium', settingServiceTier: 'standard' });
  });

  it('distinguishes a successful empty catalog from a missing, invalid or offline one', async () => {
    expect(resolveWorkshopEffectiveModel(pin, setting).available).toBeUndefined();
    global.fetch = jest.fn()
      .mockResolvedValueOnce(response([{}]))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(response([]));
    for (let attempt = 0; attempt < 2; attempt++) {
      await OpenRouterModels.fetchModels();
      expect(resolveWorkshopEffectiveModel(pin, setting).available).toBeUndefined();
      OpenRouterModels.clearCache();
    }
    await OpenRouterModels.fetchModels();
    expect(resolveWorkshopEffectiveModel(pin, setting).available).toBe(false);
  });

  it('shares outstanding reads and discards an older response after a different tab refreshes', async () => {
    let finishOld!: (value: ReturnType<typeof response>) => void;
    global.fetch = jest.fn()
      .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce(response([{ id: pin.modelId }]));
    const first = OpenRouterModels.fetchModels();
    const second = OpenRouterModels.fetchModels();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const observe = jest.fn(() => resolveWorkshopEffectiveModel(pin, setting).available);
    const unsubscribe = OpenRouterModels.onCatalogChanged(observe);
    try {
      OpenRouterModels.clearCache();
      await OpenRouterModels.fetchModels();
      finishOld(response([]));
      for (const result of await Promise.all([first, second])) expect(result[0].id).toBe(pin.modelId);
      expect(observe.mock.results.map(({ value }) => value)).toEqual([true]);
      OpenRouterModels.clearCache();
      expect(observe.mock.results.map(({ value }) => value)).toEqual([true, undefined]);
    } finally {
      unsubscribe();
    }
    await OpenRouterModels.fetchModels();
    expect(observe).toHaveBeenCalledTimes(2);
  });
});
