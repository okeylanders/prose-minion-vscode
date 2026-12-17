import type { InferenceChargeGroup, InferenceChargeKey, InferenceCharges } from '@messages';
import { inferenceChargeKeyCalls } from '@shared/utils/inferenceCharges';
import { INFERENCE_COST_WORDS as WORDS } from '@shared/constants/inferenceCostWords';

/** A model's catalog rates, in US dollars per token. A rate the catalog doesn't list is absent, never zero. */
export interface InferenceTokenRates {
  prompt: number;
  completion: number;
  cacheRead?: number;
  cacheWrite?: number;
  cacheWrite1h?: number;
}

/** The live catalog's rates for a model, or undefined when it has none (offline, unlisted, unparseable). */
export type InferenceRatesOf = (modelId: string) => InferenceTokenRates | undefined;

/** One part of a cost: who billed it and its figure, if there is one. */
export interface InferenceCostPart {
  payer: 'openrouter' | 'byok';
  /** Absent when the part is unavailable. */
  usd?: number;
  /** The figure is an estimate from tokens and catalog rates. */
  approximate: boolean;
  /** OpenRouter's part of a set of BYOK calls only: its fee. */
  fee?: true;
  /** A key's part: the provider it names; absent for OpenRouter's part and the neutral key. */
  provider?: string;
  text: string;
}

/** How a set of calls is shown: the only cost rendering every surface uses (ADR 2026-11-29 D6c, D6d). */
export interface InferenceCostView {
  /** One line for a summary, a receipt, a row or a label. */
  text: string;
  /** The figure alone, where room is tight: "$0.0055", "≈ $0.0056", "unavailable". */
  figure: string;
  /** Who paid, short: "OpenRouter", "your Anthropic key", "your keys + OpenRouter". */
  payer: string;
  /** Present only when every part has a figure. */
  totalUsd?: number;
  approximate: boolean;
  complete: boolean;
  /** Any call ran on the writer's own provider key. */
  byok: boolean;
  parts: InferenceCostPart[];
  /** Counts for logs: unpriced BYOK calls estimated, and those whose estimate was unavailable. */
  estimatedCalls: number;
  unavailableCalls: number;
}

/** The one way an exact charge is written: "$0.0055", "$0.04", "$1.20", "< $0.0001". */
export function formatUsd(usd: number): string {
  if (usd > 0 && usd < 0.0001) {
    return '< $0.0001';
  }
  if (usd >= 1) {
    return `$${usd.toFixed(2)}`;
  }
  const fixed = usd.toFixed(4).replace(/0{1,2}$/, '');
  return `$${fixed}`;
}

/** An estimate's figure: "≈ $0.0055"; one below the smallest figure is "< $0.0001", already a bound. */
function formatEstimate(usd: number): string {
  return usd > 0 && usd < 0.0001 ? formatUsd(usd) : `≈ ${formatUsd(usd)}`;
}

/**
 * A group's charge from its tokens at the model's rates (B4): uncached prompt
 * at the prompt rate, cache reads and writes at theirs (a 1-hour write at its
 * own), output at the completion rate. Reasoning is inside output and never
 * added again. A missing rate, or an unknown lifetime beside cache writes,
 * leaves it undefined: unavailable, never a guess.
 */
export function estimateInferenceGroup(group: InferenceChargeGroup, rates: InferenceTokenRates | undefined): number | undefined {
  if (!rates) {
    return undefined;
  }
  const uncached = group.promptTokens - group.cachedPromptTokens - group.cacheWriteTokens;
  if (uncached < 0) {
    return undefined;
  }
  let usd = uncached * rates.prompt + group.outputTokens * rates.completion;
  if (group.cachedPromptTokens > 0) {
    if (rates.cacheRead === undefined) {
      return undefined;
    }
    usd += group.cachedPromptTokens * rates.cacheRead;
  }
  if (group.cacheWriteTokens > 0) {
    const writeRate = group.cacheWriteTtl === '1h' ? rates.cacheWrite1h
      : group.cacheWriteTtl === '5m' ? rates.cacheWrite : undefined;
    if (writeRate === undefined) {
      return undefined;
    }
    usd += group.cacheWriteTokens * writeRate;
  }
  return Number.isFinite(usd) && usd >= 0 ? usd : undefined;
}

interface KeyFigure {
  readonly provider?: string;
  readonly usd?: number;
  readonly approximate: boolean;
  readonly estimatedCalls: number;
  readonly unavailableCalls: number;
}

/** One key's figure: its reported charges plus its unpriced groups' estimates, or none when any part has none. */
function keyFigure(key: InferenceChargeKey, ratesOf: InferenceRatesOf): KeyFigure {
  let estimate = 0;
  let estimatedCalls = 0;
  let unavailableCalls = key.unknownCalls;
  for (const group of key.unpriced) {
    const usd = estimateInferenceGroup(group, ratesOf(group.modelId));
    if (usd === undefined) {
      unavailableCalls += group.calls;
    } else {
      estimate += usd;
      estimatedCalls += group.calls;
    }
  }
  return {
    ...(key.provider !== undefined && { provider: key.provider }),
    ...(unavailableCalls === 0 && { usd: key.reportedUsd + estimate }),
    approximate: estimatedCalls > 0,
    estimatedCalls,
    unavailableCalls
  };
}

/**
 * A set of calls' charges in words. With no BYOK call this is D6's reading,
 * unchanged: OpenRouter's reported total, or unavailable when a call
 * reported none. With one, each of the writer's keys is a part of its own,
 * its figure reported, estimated (≈) or unavailable, and OpenRouter's part
 * follows; a total is given only when every part has a figure (D6d).
 */
export function describeInferenceCharges(charges: InferenceCharges, ratesOf: InferenceRatesOf): InferenceCostView {
  const openRouterKnown = charges.openRouter.unknownCalls === 0;
  if (!charges.byok) {
    return {
      text: openRouterKnown ? formatUsd(charges.openRouter.usd) : WORDS.costUnavailable,
      figure: openRouterKnown ? formatUsd(charges.openRouter.usd) : WORDS.unavailableFigure,
      payer: WORDS.openRouter,
      ...(openRouterKnown && { totalUsd: charges.openRouter.usd }),
      approximate: false,
      complete: openRouterKnown,
      byok: false,
      parts: [{
        payer: 'openrouter', approximate: false,
        ...(openRouterKnown && { usd: charges.openRouter.usd }),
        text: openRouterKnown ? `${formatUsd(charges.openRouter.usd)} ${WORDS.billedByOpenRouter}`
          : `${WORDS.billedByOpenRouter}: ${WORDS.unavailable}`
      }],
      estimatedCalls: 0,
      unavailableCalls: 0
    };
  }

  const keys = charges.byok.keys;
  const besideNamed = keys.some(key => key.provider !== undefined);
  const figures = keys.map(key => keyFigure(key, ratesOf));
  const parts: InferenceCostPart[] = figures.map(figure => {
    const who = WORDS.billedToKey(figure.provider, besideNamed);
    return {
      payer: 'byok', approximate: figure.approximate,
      ...(figure.provider !== undefined && { provider: figure.provider }),
      ...(figure.usd !== undefined && { usd: figure.usd }),
      text: figure.usd === undefined ? `${who}: ${WORDS.unavailable}`
        : figure.approximate ? `${formatEstimate(figure.usd)} ${WORDS.estimated}, ${who}`
          : `${formatUsd(figure.usd)} ${who}`
    };
  });
  const byokCalls = keys.reduce((sum, key) => sum + inferenceChargeKeyCalls(key), 0);
  const fee = byokCalls === charges.calls;
  // A BYOK call's own fee shows only when OpenRouter charged one (B5); a
  // call OpenRouter billed itself always shows its part.
  if (!fee || !openRouterKnown || charges.openRouter.usd > 0) {
    const label = fee ? WORDS.openRouterFee : WORDS.billedByOpenRouter;
    parts.push({
      payer: 'openrouter', approximate: false, ...(fee && { fee: true as const }),
      ...(openRouterKnown && { usd: charges.openRouter.usd }),
      text: openRouterKnown ? `${formatUsd(charges.openRouter.usd)} ${label}` : `${label}: ${WORDS.unavailable}`
    });
  }

  const complete = parts.every(part => part.usd !== undefined);
  const totalUsd = complete ? parts.reduce((sum, part) => sum + (part.usd ?? 0), 0) : undefined;
  const approximate = figures.some(figure => figure.approximate);
  let text: string;
  if (parts.length === 1) {
    const [only] = figures;
    const who = WORDS.billedToKey(only.provider, besideNamed);
    text = only.usd === undefined ? `${WORDS.costUnavailable}, ${who}`
      : only.approximate ? `${formatEstimate(only.usd)}, ${WORDS.estimated}, ${who}`
        : `${formatUsd(only.usd)}, ${who}`;
  } else if (totalUsd !== undefined) {
    text = `${approximate ? formatEstimate(totalUsd) : formatUsd(totalUsd)}: ${parts.map(part => part.text).join('; ')}`;
  } else {
    text = `${WORDS.costUnavailable}: ${parts.map(part => part.text).join('; ')}`;
  }
  const figure = totalUsd === undefined ? WORDS.unavailableFigure
    : approximate ? formatEstimate(totalUsd) : formatUsd(totalUsd);
  const payer = WORDS.payerShort(keys.map(key => key.provider), !fee);
  return {
    text, figure, payer, ...(totalUsd !== undefined && { totalUsd }), approximate, complete, byok: true, parts,
    estimatedCalls: figures.reduce((sum, key) => sum + key.estimatedCalls, 0),
    unavailableCalls: figures.reduce((sum, key) => sum + key.unavailableCalls, 0)
  };
}
