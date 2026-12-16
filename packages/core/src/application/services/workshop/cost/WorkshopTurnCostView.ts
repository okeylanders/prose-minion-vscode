import type { InferenceCallEvidence, WorkshopTurnCostView } from '@messages';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges, type InferenceRatesOf } from '@shared/utils/inferenceCost';

/**
 * A reply's charges in words, derived when the turn is sent to the webview
 * and never stored (#88; ADR 2026-11-29 addendum D6c, D6d).
 */
export function workshopTurnCostView(
  calls: readonly InferenceCallEvidence[] | undefined, ratesOf: InferenceRatesOf = catalogInferenceRates
): WorkshopTurnCostView | undefined {
  if (!calls?.length) {
    return undefined;
  }
  return {
    total: describeInferenceCharges(summarizeInferenceCharges(calls), ratesOf),
    calls: calls.map(call => describeInferenceCharges(summarizeInferenceCharges([call]), ratesOf))
  };
}
