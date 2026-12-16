import type { InferenceCharges } from '@messages';
import type { ExecutionResult } from '@orchestration/AgentRunContracts';
import { inferenceCallsFromError } from '@orchestration/AgentRunEngine';
import { addInferenceCharges, summarizeInferenceCharges, unknownInferenceCharges } from '@shared/utils/inferenceCharges';

/**
 * What a run's provider calls cost and who billed them (#88; ADR 2026-11-29
 * addendum D6e), from each answered result's per-call evidence and each
 * failure that carried some. An answer with no per-call evidence reads as
 * D6 read it: OpenRouter's reported cost, else one call of unknown charge,
 * never zero. Undefined when nothing was sent.
 */
export function executionCharges(
  results: ReadonlyArray<Pick<ExecutionResult, 'inferenceCalls' | 'usage'>>, failures: readonly unknown[] = []
): InferenceCharges | undefined {
  const parts: InferenceCharges[] = results.map(result => {
    if (result.inferenceCalls?.length) {
      return summarizeInferenceCharges(result.inferenceCalls);
    }
    const cost = result.usage?.isEstimate ? undefined : result.usage?.costUsd;
    return cost !== undefined && Number.isFinite(cost) && cost >= 0
      ? { calls: 1, openRouter: { usd: cost, unknownCalls: 0 } } : unknownInferenceCharges();
  });
  for (const failure of failures) {
    const calls = inferenceCallsFromError(failure);
    if (calls?.length) {
      parts.push(summarizeInferenceCharges(calls));
    }
  }
  return parts.length ? parts.reduce(addInferenceCharges) : undefined;
}
