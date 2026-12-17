import {
  INFERENCE_CACHE_WRITE_TTLS,
  type InferenceCallEvidence, type InferenceChargeGroup, type InferenceChargeKey, type InferenceCharges, type TokenUsage
} from '@messages';
import { servedProviderName } from '@shared/utils/servedProviderName';

/**
 * Bounds on a stored charge summary (ADR 2026-11-29 addendum D6e). Calls on a
 * provider past the bound of named keys join the one neutral key; unpriced
 * groups past the bound, across every key, count as that key's unknown
 * calls. A summary never grows with its calls.
 */
export const INFERENCE_CHARGE_LIMITS = { providers: 4, unpricedGroups: 8 } as const;

const EMPTY: InferenceCharges = { calls: 0, openRouter: { usd: 0, unknownCalls: 0 } };

const isUsd = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** Money sums carry float dust; a summary keeps nine decimal places. */
function roundUsd(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/** A route whose endpoint can serve several tiers: the catalog's rate cannot say which one billed (as `getCachedInputPrice`). */
const MULTI_TIER_ROUTE = /:(?:nitro|floor)(?=:|$)/;

/**
 * Whether the catalog's base rates are the call's rates: a call with
 * affirmative Standard evidence on a route that names one tier. The
 * evidence is the tier the response reported, or, when it reported none,
 * an explicit Standard request, which OpenRouter keeps to the Standard
 * pool. Automatic sends no tier, so a call with neither field is not known
 * to be Standard (Astra review of #509). Economy and Fast bill at their own
 * rates, cache rates included, which the catalog's base pricing does not
 * give. Any of these reads unavailable, never Standard's figure.
 */
function atCatalogRates(call: InferenceCallEvidence): boolean {
  const tier = call.reportedServiceTier ?? call.calledServiceTier;
  return tier === 'standard'
    && ![call.requestedModelId, call.servedModelId].some(id => id !== undefined && MULTI_TIER_ROUTE.test(id.trim()));
}

/**
 * A BYOK call's counts, complete and consistent on their own, or nothing to
 * price it from. Each call is checked before it joins a group, so a sum can
 * never make a malformed call look sound.
 */
function unpricedGroup(call: InferenceCallEvidence): InferenceChargeGroup | undefined {
  const modelId = call.servedModelId ?? call.requestedModelId;
  const { promptTokens, cachedPromptTokens, cacheWriteTokens, outputTokens } = call;
  if (!modelId || !atCatalogRates(call) || !isCount(promptTokens) || !isCount(cachedPromptTokens) || !isCount(cacheWriteTokens)
    || !isCount(outputTokens) || cachedPromptTokens + cacheWriteTokens > promptTokens) {
    return undefined;
  }
  return {
    modelId, ...(cacheWriteTokens > 0 && call.cacheWriteTtl && { cacheWriteTtl: call.cacheWriteTtl }),
    calls: 1, promptTokens, cachedPromptTokens, cacheWriteTokens, outputTokens
  };
}

/** One call's charges. A call not marked BYOK is OpenRouter's, as D6 always read it. */
function chargesOfCall(call: InferenceCallEvidence): InferenceCharges {
  const openRouter = isUsd(call.billedCostUsd)
    ? { usd: call.billedCostUsd, unknownCalls: 0 } : { usd: 0, unknownCalls: 1 };
  if (call.byok !== true) {
    return { calls: 1, openRouter };
  }
  const provider = servedProviderName(call.servedProvider);
  const reported = isUsd(call.upstreamCostUsd);
  const group = reported ? undefined : unpricedGroup(call);
  return {
    calls: 1,
    openRouter,
    byok: { keys: [{
      ...(provider && { provider }),
      reportedUsd: reported ? call.upstreamCostUsd as number : 0,
      reportedCalls: reported ? 1 : 0,
      unpriced: group ? [group] : [],
      unknownCalls: reported || group ? 0 : 1
    }] }
  };
}

const sameGroup = (a: InferenceChargeGroup, b: InferenceChargeGroup) =>
  a.modelId === b.modelId && a.cacheWriteTtl === b.cacheWriteTtl;

const copyKey = (key: InferenceChargeKey): InferenceChargeKey => ({ ...key, unpriced: key.unpriced.map(group => ({ ...group })) });

/** Folds `from` into `into`, groups within the summary-wide bound. */
function addKey(into: InferenceChargeKey, from: InferenceChargeKey, groupsHeld: () => number): void {
  into.reportedUsd = roundUsd(into.reportedUsd + from.reportedUsd);
  into.reportedCalls += from.reportedCalls;
  into.unknownCalls += from.unknownCalls;
  for (const group of from.unpriced) {
    const held = into.unpriced.find(candidate => sameGroup(candidate, group));
    if (held) {
      held.calls += group.calls;
      held.promptTokens += group.promptTokens;
      held.cachedPromptTokens += group.cachedPromptTokens;
      held.cacheWriteTokens += group.cacheWriteTokens;
      held.outputTokens += group.outputTokens;
    } else if (groupsHeld() < INFERENCE_CHARGE_LIMITS.unpricedGroups) {
      into.unpriced.push({ ...group });
    } else {
      into.unknownCalls += group.calls;
    }
  }
}

/** Two summaries as one: sums add, each provider's key with its own, every bound kept. */
export function addInferenceCharges(a: InferenceCharges, b: InferenceCharges): InferenceCharges {
  const openRouter = {
    usd: roundUsd(a.openRouter.usd + b.openRouter.usd),
    unknownCalls: a.openRouter.unknownCalls + b.openRouter.unknownCalls
  };
  if (!a.byok && !b.byok) {
    return { calls: a.calls + b.calls, openRouter };
  }
  const named = new Map<string, InferenceChargeKey>();
  let neutral: InferenceChargeKey | undefined;
  const groupsHeld = () => [...named.values(), ...(neutral ? [neutral] : [])]
    .reduce((sum, key) => sum + key.unpriced.length, 0);

  // Named keys first, in provider order: a provider already holding a key keeps it, and a new one past the
  // bound joins the neutral key, which never names a provider it may not have used.
  const byName = (x: InferenceChargeKey, y: InferenceChargeKey) => (x.provider as string) < (y.provider as string) ? -1 : 1;
  const left = a.byok?.keys ?? [];
  const right = b.byok?.keys ?? [];
  const ordered = [
    ...left.filter(key => key.provider !== undefined),
    ...right.filter(key => key.provider !== undefined).sort(byName),
    ...left.filter(key => key.provider === undefined),
    ...right.filter(key => key.provider === undefined)
  ];
  for (const key of ordered) {
    const provider = key.provider;
    let into = provider === undefined ? undefined : named.get(provider);
    if (!into && provider !== undefined && named.size < INFERENCE_CHARGE_LIMITS.providers) {
      into = { provider, reportedUsd: 0, reportedCalls: 0, unpriced: [], unknownCalls: 0 };
      named.set(provider, into);
    }
    if (!into) {
      into = neutral ??= { reportedUsd: 0, reportedCalls: 0, unpriced: [], unknownCalls: 0 };
    }
    addKey(into, copyKey(key), groupsHeld);
  }
  const keys = [...named.values()].sort(byName);
  return {
    calls: a.calls + b.calls,
    openRouter,
    byok: { keys: neutral ? [...keys, neutral] : keys }
  };
}

/** The one way per-call rows become a summary. */
export function summarizeInferenceCharges(calls: readonly InferenceCallEvidence[]): InferenceCharges {
  return calls.reduce((sum, call) => addInferenceCharges(sum, chargesOfCall(call)), EMPTY);
}

/**
 * What a usage with no per-call evidence says, as D6 read it: OpenRouter's
 * reported cost over its calls, or that many calls of unknown charge. An
 * estimate is not a bill.
 */
export function inferenceChargesOfUsage(usage: TokenUsage): InferenceCharges {
  const calls = usage.requestCount ?? 1;
  return !usage.isEstimate && isUsd(usage.costUsd)
    ? { calls, openRouter: { usd: usage.costUsd, unknownCalls: 0 } } : unknownInferenceCharges(calls);
}

/** The charges an unmeasured call adds: it may have been billed, and nothing says by whom. */
export function unknownInferenceCharges(calls = 1): InferenceCharges {
  return { calls, openRouter: { usd: 0, unknownCalls: calls } };
}

/** Calls a key counts: reported, unpriced and unknown. */
export function inferenceChargeKeyCalls(key: InferenceChargeKey): number {
  return key.reportedCalls + key.unpriced.reduce((sum, group) => sum + group.calls, 0) + key.unknownCalls;
}

function exactKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  return required.every(key => Object.prototype.hasOwnProperty.call(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function groupFault(value: unknown): string | undefined {
  if (!isRecord(value) || !exactKeys(value,
    ['modelId', 'calls', 'promptTokens', 'cachedPromptTokens', 'cacheWriteTokens', 'outputTokens'], ['cacheWriteTtl'])) {
    return 'an exact unpriced group';
  }
  if (typeof value.modelId !== 'string' || !value.modelId.trim()) {return 'a model id';}
  if (!isCount(value.calls) || value.calls < 1) {return 'a positive call count';}
  for (const key of ['promptTokens', 'cachedPromptTokens', 'cacheWriteTokens', 'outputTokens'] as const) {
    if (!isCount(value[key])) {return 'nonnegative token counts';}
  }
  if ((value.cachedPromptTokens as number) + (value.cacheWriteTokens as number) > (value.promptTokens as number)) {
    return 'cache counts within the prompt';
  }
  if (value.cacheWriteTtl !== undefined && (!(INFERENCE_CACHE_WRITE_TTLS as readonly unknown[]).includes(value.cacheWriteTtl)
    || value.cacheWriteTokens === 0)) {
    return 'a cache lifetime beside cache writes';
  }
  return undefined;
}

function keyFault(value: unknown): string | undefined {
  if (!isRecord(value) || !exactKeys(value, ['reportedUsd', 'reportedCalls', 'unpriced', 'unknownCalls'], ['provider'])) {
    return 'an exact provider key';
  }
  if (value.provider !== undefined && servedProviderName(value.provider) !== value.provider) {return 'a provider name';}
  if (!isUsd(value.reportedUsd) || !isCount(value.reportedCalls) || !isCount(value.unknownCalls)) {return 'key sums';}
  if (!Array.isArray(value.unpriced)) {return 'unpriced groups';}
  const groups: unknown[] = value.unpriced;
  for (const group of groups) {
    const fault = groupFault(group);
    if (fault) {return fault;}
  }
  const sound = groups as InferenceChargeGroup[];
  if (sound.some((group, index) => sound.findIndex(other => sameGroup(other, group)) !== index)) {
    return 'distinct unpriced groups';
  }
  if (inferenceChargeKeyCalls(value as unknown as InferenceChargeKey) === 0) {return 'at least one call a key';}
  return undefined;
}

/**
 * Why a stored summary is malformed, or undefined when it is sound. Every
 * codec that stores `charges` asks this one rule (ADR 2026-11-29 D6e).
 */
export function inferenceChargesFault(value: unknown): string | undefined {
  if (!isRecord(value) || !exactKeys(value, ['calls', 'openRouter'], ['byok'])) {return 'an exact charge summary';}
  if (!isCount(value.calls)) {return 'a call count';}
  const openRouter = value.openRouter;
  if (!isRecord(openRouter) || !exactKeys(openRouter, ['usd', 'unknownCalls'])
    || !isUsd(openRouter.usd) || !isCount(openRouter.unknownCalls) || openRouter.unknownCalls > value.calls) {
    return "OpenRouter's part";
  }
  if (value.byok === undefined) {return undefined;}
  const byok = value.byok;
  if (!isRecord(byok) || !exactKeys(byok, ['keys']) || !Array.isArray(byok.keys) || byok.keys.length === 0) {
    return 'an exact BYOK part with keys';
  }
  for (const key of byok.keys) {
    const fault = keyFault(key);
    if (fault) {return fault;}
  }
  const keys = byok.keys as InferenceChargeKey[];
  const named = keys.filter(key => key.provider !== undefined);
  const neutral = keys.filter(key => key.provider === undefined);
  if (named.length > INFERENCE_CHARGE_LIMITS.providers || neutral.length > 1
    || (neutral.length === 1 && keys[keys.length - 1].provider !== undefined)) {
    return 'named keys within the bound, then at most one neutral key';
  }
  if (named.some((key, index) => index > 0 && (named[index - 1].provider as string) >= (key.provider as string))) {
    return 'named keys sorted and distinct';
  }
  if (keys.reduce((sum, key) => sum + key.unpriced.length, 0) > INFERENCE_CHARGE_LIMITS.unpricedGroups) {
    return 'unpriced groups within the bound';
  }
  if (keys.reduce((sum, key) => sum + inferenceChargeKeyCalls(key), 0) > value.calls) {
    return 'BYOK calls within the calls counted';
  }
  return undefined;
}
