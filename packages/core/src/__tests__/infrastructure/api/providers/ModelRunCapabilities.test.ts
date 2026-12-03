import { OpenRouterModels } from '@providers/OpenRouterModels';
import { ensureModelRunCapabilities, getCachedModelRunCapabilities, getCachedTierInputPrice, getModelRunInputPrice, getModelRunTokenLimits, getModelRunPricing } from '@providers/ModelRunCapabilities';
import { effectiveModelRunPreferences, readModelRunPreferences, writeModelRunPreferences } from '@orchestration/ModelRunPreferences';
import { createFakeSettings } from '@/__tests__/mocks/platform';

const id = 'reader/model';
const model = { id, reasoning: { mandatory: true, supported_efforts: ['xhigh', 'none', 'low', 'unknown', 'high'] } };
const endpoint = (service_tier: string | null, price: string, quantization = 'unknown') => ({
  service_tier, pricing: { prompt: price, completion: price }, quantization
});
const regular = [endpoint(null, '0.000002'), endpoint('flex', '0.000001'), endpoint('priority', '0.0000036')];
const response = (data: unknown) => ({ ok: true, json: async () => ({ data }) });
function serve(endpoints: unknown[], models: unknown[] = [model]) {
  const wire = jest.fn(async (url: string) => url.endsWith('/endpoints') ? response({ endpoints }) : response(models));
  global.fetch = wire as unknown as typeof fetch;
  return wire;
}
const original = global.fetch;
beforeEach(() => OpenRouterModels.clearCache());
afterEach(() => { global.fetch = original; OpenRouterModels.clearCache(); });

it('deduplicates lookup, normalizes aliases and joins endpoint prices with the actual catalog effort list', async () => {
  const fetch = serve([...regular, endpoint('ultrafast', '0.001')]);
  const [first, second] = await Promise.all([ensureModelRunCapabilities('~reader/model:nitro'), ensureModelRunCapabilities(id)]);
  expect(first).toBe(second);
  expect(first).toMatchObject({ tiers: ['economy', 'standard', 'fast'], reasoningEfforts: ['low', 'high', 'xhigh'],
    mandatoryReasoning: true, percentChange: { economy: -50, fast: 80 } });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(getCachedTierInputPrice('reader/model:nitro', 'economy')).toBe(.000001);
  expect(effectiveModelRunPreferences({}, first)).toEqual({ serviceTier: 'standard', reasoningEffort: 'low' });
});

it('reads live catalog and selected endpoint context and completion caps without fetching on the dispatch path', async () => {
  /* eslint-disable @typescript-eslint/naming-convention -- fixture keys follow OpenRouter's catalog and endpoint JSON. */
  const fetch = serve([
    { ...regular[0], max_completion_tokens: 12000, context_length: 128000 },
    { ...regular[1], max_completion_tokens: 4096, context_length: 16384 },
    { ...regular[2], max_completion_tokens: 4000, context_length: 8192 },
    { ...regular[2], max_completion_tokens: 2048, context_length: 16384 }
  ], [{ ...model, context_length: 128000, top_provider: { max_completion_tokens: 8000, context_length: 64000 } },
    { id: 'reader/invalid', top_provider: { max_completion_tokens: -1 } },
    { id: 'reader/unknown', top_provider: { max_completion_tokens: null } },
    { id: 'reader/fallback', isFallback: true, top_provider: { max_completion_tokens: 32000 } }]);
  /* eslint-enable @typescript-eslint/naming-convention */
  await OpenRouterModels.fetchModels();
  expect(getModelRunTokenLimits(id, 'fast')).toEqual({ output: 8000, context: 64000 });
  await ensureModelRunCapabilities(id);
  expect(getModelRunTokenLimits(id, 'standard')).toEqual({ output: 8000, context: 64000 });
  expect(getModelRunTokenLimits(id, 'economy')).toEqual({ output: 4096, context: 16384 });
  expect(getModelRunTokenLimits('~reader/model:nitro', 'fast')).toEqual({ output: 2048, context: 8192 });
  expect(getModelRunTokenLimits('~reader/model:nitro', undefined)).toEqual({ output: 2048, context: 8192 });
  expect(getModelRunTokenLimits('reader/model:floor', undefined)).toEqual({ output: 4096, context: 16384 });
  expect(getModelRunTokenLimits('reader/model:floor', 'standard')).toEqual({ output: 8000, context: 64000 });
  expect(getModelRunTokenLimits(id, undefined)).toEqual({ output: 8000, context: 64000 });
  for (const missing of ['reader/invalid', 'reader/unknown', 'reader/fallback', 'other/model']) {
    expect(getModelRunTokenLimits(missing, undefined)).toEqual({ output: undefined, context: undefined });
  }
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('quotes paired endpoint prices for a selected tier and withholds Automatic alias prices', async () => {
  serve(regular);
  await ensureModelRunCapabilities(id);
  for (const suffix of [':nitro', ':floor']) {
    expect(getModelRunPricing(id + suffix, undefined)).toBeUndefined();
    expect(getModelRunPricing(id + suffix, 'standard')).toEqual({ promptUsdPerToken: .000002, completionUsdPerToken: .000002 });
    expect(getModelRunPricing(id + suffix, 'economy')).toEqual({ promptUsdPerToken: .000001, completionUsdPerToken: .000001 });
  }
});

it.each([false, true])('uses the exact free variant for endpoint discovery and picker facts (paid sibling listed: %s)', async paidListed => {
  const freeId = id + ':free';
  const free = { id: freeId, reasoning: { mandatory: false, supported_efforts: ['none'] }, pricing: { prompt: '0', completion: '0' } };
  const urls: string[] = [];
  global.fetch = (async (url: string) => {
    urls.push(url);
    if (url.endsWith('/model%3Afree/endpoints')) {
      return response({ endpoints: [endpoint('default', '0')] });
    }
    if (url.endsWith('/model/endpoints')) {
      return response({ endpoints: regular });
    }
    return response(paidListed ? [model, free] : [free]);
  }) as typeof fetch;
  const [paid, freeCaps] = await Promise.all([ensureModelRunCapabilities(id), ensureModelRunCapabilities(freeId)]);
  expect(freeCaps).toMatchObject({ tiers: ['standard'], mandatoryReasoning: false, reasoningEfforts: ['none'] });
  expect(urls.some(url => url.endsWith('/reader/model%3Afree/endpoints'))).toBe(true);
  expect(await ensureModelRunCapabilities(freeId + ':nitro')).toBe(freeCaps);
  expect(getModelRunPricing(freeId, 'standard')).toEqual({ promptUsdPerToken: 0, completionUsdPerToken: 0 });
  if (paidListed) {
    expect(paid).toMatchObject({ tiers: ['economy', 'standard', 'fast'], mandatoryReasoning: true });
    expect(getModelRunPricing(id, 'standard')?.promptUsdPerToken).toBe(.000002);
  } else {
    expect(paid).toBeUndefined();
  }
});

it('keeps a missing catalog variant unknown when its paid sibling has a live price', async () => {
  serve(regular, [{ ...model, pricing: { prompt: '.1', completion: '.2' } }]);
  await OpenRouterModels.fetchModels();
  for (const variant of [id + ':free', id + ':unlisted']) {
    expect(OpenRouterModels.getCachedAvailability(variant)).toBe(false);
    expect(getModelRunPricing(variant, 'standard')).toBeUndefined();
    expect(getModelRunInputPrice(variant, 'standard')).toBeUndefined();
    expect(await ensureModelRunCapabilities(variant)).toBeUndefined();
  }
});

it.each([['.004', '.018', undefined], ['.002', '.018', .002]] as const)(
  'prices no full request with conflicting endpoint rates (second input %s, output %s)', async (input, output, commonInput) => {
    const catalog = [{ ...model, pricing: { prompt: '.8', completion: '.9' } }];
    serve([endpoint('default', '.002'), { service_tier: 'default', pricing: { prompt: input, completion: output } }, endpoint('flex', '.001')], catalog);
    await OpenRouterModels.fetchModels();
    expect(getModelRunPricing(id, 'standard')).toEqual({ promptUsdPerToken: .8, completionUsdPerToken: .9 });
    expect(getModelRunInputPrice(id + ':floor', 'standard')).toBeUndefined();
    const caps = await ensureModelRunCapabilities(id);
    expect(caps?.percentChange.economy).toBeUndefined();
    expect(getModelRunPricing(id, 'standard')).toBeUndefined();
    expect(getModelRunPricing(id, undefined)).toBeUndefined();
    expect(getModelRunPricing(id + ':nitro', 'standard')).toBeUndefined();
    expect(getModelRunInputPrice(id, 'standard')).toBe(commonInput);
    expect(getModelRunInputPrice(id + ':nitro', 'standard')).toBe(commonInput);
    expect(getModelRunPricing(id, 'economy')).toEqual({ promptUsdPerToken: .001, completionUsdPerToken: .001 });
  }
);

it('withholds reduced-precision Economy, keeps Fast and omits unreported prices or efforts', async () => {
  serve([regular[0], endpoint('flex', '0.000001', 'fp8'), { tag: 'provider/fast', pricing: {} }], [{ id }]);
  const caps = await ensureModelRunCapabilities(id);
  expect(caps).toMatchObject({ tiers: ['standard', 'fast'], reducedPrecisionEconomy: true, reasoningEfforts: [] });
  expect(caps?.percentChange.fast).toBeUndefined();
  expect(getCachedTierInputPrice(id, 'fast')).toBeUndefined();
  expect(effectiveModelRunPreferences({ serviceTier: 'economy', reasoningEffort: 'high' }, caps)).toEqual({ serviceTier: 'standard' });
});

it('retries a failed endpoint check and invalidates capabilities on an explicit catalog refresh', async () => {
  serve([]);
  await expect(ensureModelRunCapabilities(id)).resolves.toBeUndefined();
  serve(regular);
  await expect(ensureModelRunCapabilities(id, true)).resolves.toBeDefined();
  OpenRouterModels.clearCache();
  expect(getCachedModelRunCapabilities(id)).toBeUndefined();
});

it('keeps a late endpoint answer from replacing a refreshed catalog', async () => {
  let release!: (result: ReturnType<typeof response>) => void;
  let started!: () => void;
  const pending = new Promise<void>(resolve => { started = resolve; });
  global.fetch = jest.fn(async (url: string) => {
    if (!url.endsWith('/endpoints')) return response([model]);
    started();
    return new Promise(resolve => { release = resolve; });
  }) as unknown as typeof fetch;
  const old = ensureModelRunCapabilities(id);
  await pending;
  OpenRouterModels.clearCache();
  serve([regular[0]]);
  await ensureModelRunCapabilities(id);
  release(response({ endpoints: regular }));
  expect(await old).toBeUndefined();
  expect(getCachedModelRunCapabilities(id)?.tiers).toEqual(['standard']);
});

it('merges concurrent panel edits through fresh settings and refuses stale and unsupported writes', async () => {
  serve(regular);
  const caps = (await ensureModelRunCapabilities(id))!;
  const values: Record<string, unknown> = { assistantModel: id, proofreadModel: id };
  const settings = createFakeSettings(values);
  settings.update = async (_section, key, value) => { await Promise.resolve(); values[key] = value; };
  await Promise.all([
    writeModelRunPreferences(settings, 'assistant', id, { serviceTier: 'economy' }, caps),
    writeModelRunPreferences(settings, 'assistant', id, { reasoningEffort: 'high' }, caps),
    writeModelRunPreferences(settings, 'proofread', id, { serviceTier: 'fast' }, caps)
  ]);
  expect(readModelRunPreferences(settings, 'assistant', id)).toEqual({ serviceTier: 'economy', reasoningEffort: 'high' });
  expect(readModelRunPreferences(settings, 'proofread', id)).toEqual({ serviceTier: 'fast' });
  expect(await writeModelRunPreferences(settings, 'assistant', id, { reasoningEffort: 'none' }, caps)).toBe(false);
  expect(await writeModelRunPreferences(settings, 'assistant', id, { typo: true } as never, caps)).toBe(false);
  values.assistantModel = 'reader/another';
  expect(await writeModelRunPreferences(settings, 'assistant', id, { serviceTier: 'standard' }, caps)).toBe(false);
  values.assistantModel = id;
  expect(readModelRunPreferences(settings, 'assistant', id).serviceTier).toBe('economy');
});
