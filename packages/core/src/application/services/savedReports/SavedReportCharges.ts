import type { InferenceCallEvidence, InferenceCharges } from '@messages';
import { addInferenceCharges, summarizeInferenceCharges, unknownInferenceCharges } from '@shared/utils/inferenceCharges';

/**
 * What a saved report's calls cost and who billed them, kept beside its
 * `costUsd` (ADR 2026-11-29 addendum D6e). A request the evidence doesn't
 * cover counts as an unknown call, never zero; a result with no per-call
 * evidence keeps only the number, as before.
 */
export function savedReportCharges(
  calls: readonly InferenceCallEvidence[] | undefined, requestCount: number | undefined
): { charges?: InferenceCharges } {
  if (!calls?.length) {
    return {};
  }
  const missing = (requestCount ?? calls.length) - calls.length;
  const summary = summarizeInferenceCharges(calls);
  return { charges: missing > 0 ? addInferenceCharges(summary, unknownInferenceCharges(missing)) : summary };
}
