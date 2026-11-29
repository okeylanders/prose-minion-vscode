import { OpenRouterModels } from '@providers/OpenRouterModels';
import { ensureModelRunCapabilities, getCachedModelRunCapabilities, getCachedTierInputPrice, getModelRunPricing } from '@providers/ModelRunCapabilities';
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

it('quotes paired endpoint prices for a selected tier and withholds Automatic alias prices', async () => {
  serve(regular);
  await ensureModelRunCapabilities(id);
  for (const suffix of [':nitro', ':floor']) {
    expect(getModelRunPricing(id + suffix, undefined)).toBeUndefined();
    expect(getModelRunPricing(id + suffix, 'standard')).toEqual({ promptUsdPerToken: .000002, completionUsdPerToken: .000002 });
    expect(getModelRunPricing(id + suffix, 'economy')).toEqual({ promptUsdPerToken: .000001, completionUsdPerToken: .000001 });
  }
});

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
