import type { InferenceCallEvidence } from '@messages';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
/**
 * How a Try again draws in the thread (ADR 2026-12-04 D6; #71's design,
 * frames 3 to 6). Pure, over the stored turns: the ledger keeps the ask and
 * the answer as their own turns, and only the drawing merges, as a split
 * reply's parts are drawn from one turn.
 *
 * - **Trailers only** (`trailerRetryAnswer.trailersOnly`): neither the ask
 *   nor the answer draws as a turn. The answer is merged into the bubble it
 *   retried, and a chain (a retry of a retry) folds to its root bubble.
 * - **Trailers and prose:** the ask draws as a request line and the answer
 *   as its own bubble, as any reply.
 * - **No answer yet:** the ask draws only once prose streams (the design's
 *   "if Jill starts writing prose"); before that nothing new draws.
 */

import type { WorkshopTurn } from '@messages';

export interface WorkshopTrailerRetryDrawing {
  /** Turns drawn as no bubble or line of their own. */
  readonly hidden: ReadonlySet<string>;
  /** A root bubble's merged trailer-only answers, oldest first. */
  readonly merged: ReadonlyMap<string, readonly WorkshopTurn[]>;
}

const NOTHING: WorkshopTrailerRetryDrawing = { hidden: new Set(), merged: new Map() };

export function workshopTrailerRetryDrawing(
  turns: readonly WorkshopTurn[],
  options: { readonly streamingProse: boolean }
): WorkshopTrailerRetryDrawing {
  if (!turns.some((turn) => turn.trailerRetryRequest)) {
    return NOTHING;
  }
  const hidden = new Set<string>();
  const merged = new Map<string, WorkshopTurn[]>();
  // Where a merged answer is drawn: its root bubble, so a retry of a retry folds there too.
  const rootOf = new Map<string, string>();
  turns.forEach((ask, index) => {
    const sourceTurnId = ask.trailerRetryRequest?.sourceTurnId;
    if (!sourceTurnId) {
      return;
    }
    const answer = turns.slice(index + 1).find((later) => later.trailerRetryAnswer?.sourceTurnId === sourceTurnId);
    if (!answer) {
      // Running: nothing draws until prose streams. A failed retry leaves no ask at all (it is rolled back).
      if (!options.streamingProse) {
        hidden.add(ask.id);
      }
      return;
    }
    if (!answer.trailerRetryAnswer?.trailersOnly) {
      return;
    }
    const root = rootOf.get(sourceTurnId) ?? sourceTurnId;
    hidden.add(ask.id);
    hidden.add(answer.id);
    rootOf.set(answer.id, root);
    merged.set(root, [...(merged.get(root) ?? []), answer]);
  });
  return { hidden, merged };
}

/**
 * The bubble a root draws (the design's frames 4 and 6): its usage line counts
 * the merged answers' usage (Q2), its warning is the latest merged answer's,
 * marked as a second try, or its own when nothing merged.
 */
export function workshopTrailerRetryDisplayTurn(root: WorkshopTurn, merged: readonly WorkshopTurn[] | undefined): WorkshopTurn {
  if (!merged || merged.length === 0) {
    return root;
  }
  const latest = merged[merged.length - 1];
  const usages = [root, ...merged].map((turn) => turn.usage).filter((usage): usage is NonNullable<WorkshopTurn['usage']> => usage !== undefined);
  const usage = usages.length === 0 ? undefined : usages.reduce(sumUsage);
  const calls = [root, ...merged].flatMap((turn) => turn.inferenceCalls ?? []);
  const { trailerWarning: _own, costView: _rootOnly, ...rest } = root;
  const costView = mergedCostView([root, ...merged], calls);
  return {
    ...rest,
    ...(usage ? { usage } : {}),
    ...(calls.length > 0 ? { inferenceCalls: calls } : {}),
    ...(costView ? { costView } : {}),
    // One link a reply: the root's own, else the latest answer's (a saved session's too, ADR 2026-12-04 D13).
    ...(root.goToTurn || root.goToSavedSession || root.goToOpenTab ? {}
      : latest.goToTurn ? { goToTurn: latest.goToTurn }
        : latest.goToSavedSession ? { goToSavedSession: latest.goToSavedSession }
          : latest.goToOpenTab ? { goToOpenTab: latest.goToOpenTab } : {}),
    ...(latest.trailerWarning ? { trailerWarning: { ...latest.trailerWarning, again: true } } : {})
  };
}

/**
 * The merged bubble's cost (#88): each call keeps the host's own words, in the
 * merged rows' order; the whole is the one helper's over every call. With no
 * rates on this side, a merged estimate reads unavailable rather than a sum of
 * the host's estimates: reported charges, the usual case, stay exact.
 */
function mergedCostView(turns: readonly WorkshopTurn[], calls: readonly InferenceCallEvidence[]): WorkshopTurn['costView'] {
  if (calls.length === 0) {
    return undefined;
  }
  const unpriced = () => undefined;
  return {
    total: describeInferenceCharges(summarizeInferenceCharges(calls), unpriced),
    calls: turns.flatMap((turn) => (turn.inferenceCalls ?? []).map((call, index) =>
      turn.costView?.calls[index] ?? describeInferenceCharges(summarizeInferenceCharges([call]), unpriced)))
  };
}

type Usage = NonNullable<WorkshopTurn['usage']>;
const OPTIONAL_COUNTS = ['requestCount', 'costUsd', 'cachedTokens', 'cacheWriteTokens'] as const;

/** Two usages added: every count summed; an optional one only when either side reported it, an estimate when either was. */
function sumUsage(sum: Usage, next: Usage): Usage {
  const added: Usage = {
    ...sum,
    promptTokens: sum.promptTokens + next.promptTokens,
    completionTokens: sum.completionTokens + next.completionTokens,
    totalTokens: sum.totalTokens + next.totalTokens,
    ...(sum.isEstimate || next.isEstimate ? { isEstimate: true } : {})
  };
  for (const key of OPTIONAL_COUNTS) {
    if (sum[key] !== undefined || next[key] !== undefined) {
      added[key] = (sum[key] ?? 0) + (next[key] ?? 0);
    }
  }
  return added;
}
