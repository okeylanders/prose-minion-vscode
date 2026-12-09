import { MODEL_REASONING_EFFORTS, MODEL_SERVICE_TIERS, type ModelRunCapabilities, type ModelServiceTier } from '@messages';
import { OpenRouterModels, parseOpenRouterTokenPrice, withoutOpenRouterRoutingSuffix, type OpenRouterModel } from './OpenRouterModels';

interface Endpoint {
  service_tier?: unknown;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter endpoint metadata.
  max_completion_tokens?: unknown;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter endpoint metadata.
  context_length?: unknown;
  tag?: string;
  quantization?: string;
  pricing?: { prompt?: unknown; completion?: unknown };
}

interface TokenLimits {
  readonly context?: number;
  readonly output?: number;
}

interface EndpointReading {
  capabilities: ModelRunCapabilities;
  inputPrices: Partial<Record<ModelServiceTier, number>>;
  outputPrices: Partial<Record<ModelServiceTier, number>>;
  tokenLimits: Partial<Record<ModelServiceTier, TokenLimits>>;
}

const readings = new Map<string, EndpointReading>();
const pending = new Map<string, Promise<ModelRunCapabilities | undefined>>();
const unavailableUntil = new Map<string, number>();
const listeners = new Set<() => void>();
let currentGeneration = -1;

function baseId(modelId: string): string {
  return withoutOpenRouterRoutingSuffix(modelId.trim().replace(/^~/, ''));
}

function generation(): number {
  const next = OpenRouterModels.getCatalogGeneration();
  if (currentGeneration !== next) {
    readings.clear();
    pending.clear();
    unavailableUntil.clear();
    currentGeneration = next;
  }
  return next;
}

export function onModelRunCapabilitiesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getCachedModelRunCapabilities(modelId: string): ModelRunCapabilities | undefined {
  generation();
  return readings.get(baseId(modelId))?.capabilities;
}

export function getCachedTierInputPrice(modelId: string, tier: ModelServiceTier): number | undefined {
  generation();
  return readings.get(baseId(modelId))?.inputPrices[tier];
}

export function getCachedTierPricing(modelId: string, tier: ModelServiceTier): {
  promptUsdPerToken: number; completionUsdPerToken: number
} | undefined {
  generation();
  const facts = readings.get(baseId(modelId));
  const promptUsdPerToken = facts?.inputPrices[tier];
  const completionUsdPerToken = facts?.outputPrices[tier];
  return promptUsdPerToken !== undefined && completionUsdPerToken !== undefined
    ? { promptUsdPerToken, completionUsdPerToken } : undefined;
}

/** A known endpoint pool can quote only its own common rates, including zero. */
function pricingSource(modelId: string, tier: ModelServiceTier | undefined): ModelServiceTier | 'catalog' | undefined {
  const id = modelId.trim();
  const routed = withoutOpenRouterRoutingSuffix(id) !== id;
  if (routed && !tier) {
    return undefined;
  }
  if (routed || getCachedModelRunCapabilities(id) || (tier && tier !== 'standard')) {
    return tier ?? 'standard';
  }
  return 'catalog';
}

/** A read-only estimate can use a common input price even when output rates differ. */
export function getModelRunInputPrice(modelId: string, tier: ModelServiceTier): number | undefined {
  const source = pricingSource(modelId, tier);
  if (source === 'catalog') {
    return OpenRouterModels.getCachedInputPrice(modelId);
  }
  return source && getCachedTierInputPrice(modelId, source);
}

/** A paid estimate needs both rates from the same selected route. */
export function getModelRunPricing(modelId: string, tier: ModelServiceTier | undefined): ReturnType<typeof getCachedTierPricing> {
  const source = pricingSource(modelId, tier);
  if (source === 'catalog') {
    return OpenRouterModels.getCachedPricing(modelId);
  }
  return source && getCachedTierPricing(modelId, source);
}

function smallestLimit(values: readonly unknown[]): number | undefined {
  let smallest: number | undefined;
  for (const n of values) {
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && (smallest === undefined || n < smallest)) {
      smallest = n;
    }
  }
  return smallest;
}

/** Both the full request window and output alone must fit every known limit on this route. */
export function getModelRunTokenLimits(modelId: string, tier: ModelServiceTier | undefined): TokenLimits {
  generation();
  const top = OpenRouterModels.getCachedTopProviderLimits(modelId);
  const caps = readings.get(baseId(modelId))?.tokenLimits;
  const selected = caps?.[tier ?? 'standard'];
  // Automatic keeps Standard eligible. The routing suffix admits one additional pool,
  // even when (as with reduced-precision Flex) the picker omits an explicit tier.
  let alternate: TokenLimits | undefined;
  if (tier === undefined) {
    const id = modelId.trim().toLowerCase();
    if (id.endsWith(':floor')) { alternate = caps?.economy; }
    if (id.endsWith(':nitro')) { alternate = caps?.fast; }
  }
  return {
    context: smallestLimit([OpenRouterModels.getCachedContextLength(modelId), top?.context_length, selected?.context, alternate?.context]),
    output: smallestLimit([top?.max_completion_tokens, selected?.output, alternate?.output])
  };
}

function tierOf(row: Endpoint): ModelServiceTier | undefined {
  if (row.service_tier === 'flex') return 'economy';
  if (row.service_tier === 'priority') return 'fast';
  if (row.service_tier === 'default' || row.service_tier === 'standard') return 'standard';
  if (row.service_tier != null) return undefined;
  // Older endpoint records can name their tier only in the provider tag.
  const suffix = row.tag?.split('/').at(-1);
  if (suffix === 'flex') return 'economy';
  if (suffix === 'fast' || suffix === 'priority') return 'fast';
  if (suffix === 'ultrafast') return undefined;
  return 'standard';
}

function commonPrice(rows: Endpoint[], part: 'prompt' | 'completion'): number | undefined {
  const prices = rows.map(row => parseOpenRouterTokenPrice(row.pricing?.[part]));
  return prices.every(price => price === prices[0]) ? prices[0] : undefined;
}

function readEndpoints(rows: Endpoint[], model: OpenRouterModel): EndpointReading {
  const economyRows = rows.filter(row => tierOf(row) === 'economy');
  const reducedPrecisionEconomy = economyRows.some(row => /^(?:fp[48]|int[48])$/i.test(row.quantization ?? ''));
  const tiers = MODEL_SERVICE_TIERS.filter(tier => tier === 'standard' ||
    (!(tier === 'economy' && reducedPrecisionEconomy) && rows.some(row => tierOf(row) === tier)));
  const standardRows = rows.filter(row => tierOf(row) === 'standard');
  const standardInput = commonPrice(standardRows, 'prompt');
  const standardOutput = commonPrice(standardRows, 'completion');
  const percentChange: Partial<Record<ModelServiceTier, number>> = {};
  const inputPrices: Partial<Record<ModelServiceTier, number>> = {};
  const outputPrices: Partial<Record<ModelServiceTier, number>> = {};
  const tokenLimits: Partial<Record<ModelServiceTier, TokenLimits>> = {};
  for (const tier of MODEL_SERVICE_TIERS) {
    const selected = rows.filter(row => tierOf(row) === tier);
    tokenLimits[tier] = {
      context: smallestLimit(selected.map(row => row.context_length)),
      output: smallestLimit(selected.map(row => row.max_completion_tokens))
    };
    if (!tiers.includes(tier)) { continue; }
    const input = commonPrice(selected, 'prompt');
    const output = commonPrice(selected, 'completion');
    if (input !== undefined) inputPrices[tier] = input;
    if (output !== undefined) outputPrices[tier] = output;
    if (!standardInput || !standardOutput || input === undefined || output === undefined) continue;
    const inputChange = Math.round((input / standardInput - 1) * 100);
    if (inputChange === Math.round((output / standardOutput - 1) * 100)) percentChange[tier] = inputChange;
  }
  const reasoning = model.reasoning as { mandatory?: unknown; supported_efforts?: unknown } | undefined;
  const mandatoryReasoning = reasoning?.mandatory === true;
  const efforts = reasoning?.supported_efforts;
  const reasoningEfforts = MODEL_REASONING_EFFORTS.filter(effort => Array.isArray(efforts) &&
    efforts.includes(effort) && !(effort === 'none' && mandatoryReasoning));
  const supportsReasoning = reasoningEfforts.length || mandatoryReasoning ? true : OpenRouterModels.getCachedSupportsReasoning(model.id);
  return { capabilities: { tiers, percentChange, reducedPrecisionEconomy, reasoningEfforts, mandatoryReasoning, supportsReasoning }, inputPrices, outputPrices, tokenLimits };
}

/** Public metadata, one in-flight request per selected model in this window. A failed read can be retried. */
export function ensureModelRunCapabilities(modelId: string, retry = false): Promise<ModelRunCapabilities | undefined> {
  if (retry) OpenRouterModels.retryOfflineCatalog();
  const id = baseId(modelId);
  const started = generation();
  const cached = readings.get(id);
  if (cached) return Promise.resolve(cached.capabilities);
  const inFlight = pending.get(id);
  if (inFlight) return inFlight;
  if (!retry && (unavailableUntil.get(id) ?? 0) > Date.now()) return Promise.resolve(undefined);
  const parts = id.split('/');
  if (parts.length !== 2 || parts.some(part => !part || part === '.' || part === '..')) return Promise.resolve(undefined);
  const read = (async () => {
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const models = await OpenRouterModels.fetchModels();
      const model = models.find(row => row.id === id && !row.isFallback);
      if (!model || generation() !== started) return undefined;
      timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch('https://openrouter.ai/api/v1/models/' + parts.map(encodeURIComponent).join('/') + '/endpoints',
        { signal: controller.signal });
      if (!response.ok) return undefined;
      const body = await response.json();
      const rows: unknown = body?.data?.endpoints;
      if (!Array.isArray(rows) || !rows.length || rows.some(row => !row || typeof row !== 'object') || generation() !== started) return undefined;
      const reading = readEndpoints(rows, model);
      readings.set(id, reading);
      for (const listener of listeners) listener();
      return reading.capabilities;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timeout);
      if (started === generation()) {
        pending.delete(id);
        if (!readings.has(id)) unavailableUntil.set(id, Date.now() + 30_000);
        else unavailableUntil.delete(id);
      }
    }
  })();
  pending.set(id, read);
  return read;
}
