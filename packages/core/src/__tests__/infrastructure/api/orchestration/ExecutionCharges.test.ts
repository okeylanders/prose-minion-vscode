import type { InferenceCallEvidence } from '@messages';
import { executionCharges } from '@orchestration/ExecutionCharges';
import { recordInferenceCallsOnError } from '@orchestration/AgentRunEngine';
import { costOf } from '@/application/services/draftEdit/draftEditSummary';

const byok: InferenceCallEvidence = {
  purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', billedCostUsd: 0, promptTokens: 14, cachedPromptTokens: 0,
  cacheWriteTokens: 0, outputTokens: 4, byok: true, upstreamCostUsd: 0.000034, servedProvider: 'Anthropic', reportedServiceTier: 'standard'
};
const HAIKU = { prompt: 1e-6, completion: 5e-6 };

describe('a run’s charges from its calls (#88)', () => {
  it('sums every answer’s evidence and a billed failure’s, and says whose key paid', () => {
    const failure = new Error('stopped after billing');
    recordInferenceCallsOnError(failure, [{ ...byok, upstreamCostUsd: undefined }]);
    const charges = executionCharges([{ inferenceCalls: [byok] }, { inferenceCalls: [byok] }], [failure, new Error('never sent')])!;
    expect(charges).toMatchObject({ calls: 3, byok: { keys: [{ provider: 'Anthropic', reportedCalls: 2, unpriced: [expect.objectContaining({ calls: 1 })] }] } });
    expect(costOf({ charges }, () => HAIKU)).toBe('≈ $0.0001, estimated, billed to your Anthropic key');
  });

  it('reads an answer with no per-call evidence as D6 did, and nothing sent as nothing', () => {
    expect(executionCharges([{ usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2, costUsd: 0.004 } }]))
      .toEqual({ calls: 1, openRouter: { usd: 0.004, unknownCalls: 0 } });
    expect(executionCharges([{}])).toEqual({ calls: 1, openRouter: { usd: 0, unknownCalls: 1 } });
    expect(executionCharges([])).toBeUndefined();
    expect(costOf({ charges: executionCharges([{}]) })).toBe('');
  });
});
