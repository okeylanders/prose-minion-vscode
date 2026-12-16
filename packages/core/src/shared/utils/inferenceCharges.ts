import {
  INFERENCE_CACHE_WRITE_TTLS,
  type InferenceCallEvidence, type InferenceChargeGroup, type InferenceCharges
} from '@messages';
import { servedProviderName } from '@shared/utils/servedProviderName';

/**
 * Bounds on a stored charge summary (ADR 2026-11-29 addendum D6e). Provider
 * names past the bound read as "other provider keys"; unpriced groups past
 * the bound count as unknown, so a summary never grows with its calls.
 */
export const INFERENCE_CHARGE_LIMITS = { providers: 4, unpricedGroups: 8 } as const;

const EMPTY: InferenceCharges = { calls: 0, openRouter: { usd: 0, unknownCalls: 0 } };

const isUsd = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** Money sums carry float dust; a summary keeps whole micro-dollars below a cent's thousandth. */
function roundUsd(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/** A BYOK call's counts, complete and consistent, or nothing to price it from. */
function unpricedGroup(call: InferenceCallEvidence): InferenceChargeGroup | undefined {
  const modelId = call.servedModelId ?? call.requestedModelId;
  const { promptTokens, cachedPromptTokens, cacheWriteTokens, outputTokens } = call;
  if (!modelId || !isCount(promptTokens) || !isCount(cachedPromptTokens) || !isCount(cacheWriteTokens)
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
  const group = isUsd(call.upstreamCostUsd) ? undefined : unpricedGroup(call);
  return {
    calls: 1,
    openRouter,
    byok: {
      providers: provider ? [provider] : [],
      ...(!provider && { otherProviders: true as const }),
      reportedUsd: isUsd(call.upstreamCostUsd) ? call.upstreamCostUsd : 0,
      reportedCalls: isUsd(call.upstreamCostUsd) ? 1 : 0,
      unpriced: group ? [group] : [],
      unknownCalls: isUsd(call.upstreamCostUsd) || group ? 0 : 1
    }
  };
}

const sameGroup = (a: InferenceChargeGroup, b: InferenceChargeGroup) =>
  a.modelId === b.modelId && a.cacheWriteTtl === b.cacheWriteTtl;

/** Two summaries as one: sums add, providers and groups join within their bounds. */
export function addInferenceCharges(a: InferenceCharges, b: InferenceCharges): InferenceCharges {
  const openRouter = {
    usd: roundUsd(a.openRouter.usd + b.openRouter.usd),
    unknownCalls: a.openRouter.unknownCalls + b.openRouter.unknownCalls
  };
  if (!a.byok && !b.byok) {
    return { calls: a.calls + b.calls, openRouter };
  }
  const left = a.byok ?? { providers: [], reportedUsd: 0, reportedCalls: 0, unpriced: [], unknownCalls: 0 };
  const right = b.byok ?? { providers: [], reportedUsd: 0, reportedCalls: 0, unpriced: [], unknownCalls: 0 };
  const names = [...new Set([...left.providers, ...right.providers])].sort();
  const providers = names.slice(0, INFERENCE_CHARGE_LIMITS.providers);
  const otherProviders = Boolean(left.otherProviders || right.otherProviders || names.length > providers.length);
  const unpriced = left.unpriced.map(group => ({ ...group }));
  let unknownCalls = left.unknownCalls + right.unknownCalls;
  for (const group of right.unpriced) {
    const held = unpriced.find(candidate => sameGroup(candidate, group));
    if (held) {
      held.calls += group.calls;
      held.promptTokens += group.promptTokens;
      held.cachedPromptTokens += group.cachedPromptTokens;
      held.cacheWriteTokens += group.cacheWriteTokens;
      held.outputTokens += group.outputTokens;
    } else if (unpriced.length < INFERENCE_CHARGE_LIMITS.unpricedGroups) {
      unpriced.push({ ...group });
    } else {
      unknownCalls += group.calls;
    }
  }
  return {
    calls: a.calls + b.calls,
    openRouter,
    byok: {
      providers,
      ...(otherProviders && { otherProviders: true as const }),
      reportedUsd: roundUsd(left.reportedUsd + right.reportedUsd),
      reportedCalls: left.reportedCalls + right.reportedCalls,
      unpriced,
      unknownCalls
    }
  };
}

/** The one way per-call rows become a summary. */
export function summarizeInferenceCharges(calls: readonly InferenceCallEvidence[]): InferenceCharges {
  return calls.reduce((sum, call) => addInferenceCharges(sum, chargesOfCall(call)), EMPTY);
}

/** The charges an unmeasured call adds: it may have been billed, and nothing says by whom. */
export function unknownInferenceCharges(calls = 1): InferenceCharges {
  return { calls, openRouter: { usd: 0, unknownCalls: calls } };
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
  if (!isRecord(byok) || !exactKeys(byok,
    ['providers', 'reportedUsd', 'reportedCalls', 'unpriced', 'unknownCalls'], ['otherProviders'])) {
    return 'an exact BYOK part';
  }
  if (!Array.isArray(byok.providers) || byok.providers.length > INFERENCE_CHARGE_LIMITS.providers
    || byok.providers.some(name => servedProviderName(name) !== name)
    || byok.providers.some((name, index, all) => index > 0 && (all[index - 1] as string) >= (name as string))) {
    return 'sorted, distinct provider names within the bound';
  }
  if (byok.otherProviders !== undefined && byok.otherProviders !== true) {return 'an other-providers mark';}
  if (!isUsd(byok.reportedUsd) || !isCount(byok.reportedCalls) || !isCount(byok.unknownCalls)) {return 'BYOK sums';}
  if (!Array.isArray(byok.unpriced) || byok.unpriced.length > INFERENCE_CHARGE_LIMITS.unpricedGroups) {
    return 'unpriced groups within the bound';
  }
  for (const group of byok.unpriced) {
    const fault = groupFault(group);
    if (fault) {return fault;}
  }
  const unpricedCalls = (byok.unpriced as InferenceChargeGroup[]).reduce((sum, group) => sum + group.calls, 0);
  if (byok.reportedCalls + unpricedCalls + byok.unknownCalls > value.calls) {return 'BYOK calls within the calls counted';}
  if (byok.reportedCalls + unpricedCalls + byok.unknownCalls === 0) {return 'at least one BYOK call';}
  return undefined;
}
