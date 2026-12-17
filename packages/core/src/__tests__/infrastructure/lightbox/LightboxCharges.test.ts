import { sumUsage } from '@/infrastructure/lightbox/LightboxReadingRunContracts';
import { inferenceChargesOfUsage } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';

describe('a Lightbox group’s cost (#88)', () => {
  it('leaves a sum unknown when a call reported no cost, never a zero', () => {
    const reported = { promptTokens: 10, completionTokens: 2, totalTokens: 12, costUsd: 0.01 };
    const unreported = { promptTokens: 10, completionTokens: 2, totalTokens: 12 };
    expect(sumUsage([reported, reported])).toMatchObject({ costUsd: 0.02, requestCount: 2 });
    expect(sumUsage([reported, unreported])).not.toHaveProperty('costUsd');
  });

  it('reads a group saved before charges by its usage, as D6 read it', () => {
    expect(inferenceChargesOfUsage({ promptTokens: 10, completionTokens: 2, totalTokens: 12, costUsd: 0.07, requestCount: 3 }))
      .toEqual({ calls: 3, openRouter: { usd: 0.07, unknownCalls: 0 } });
    const unknown = inferenceChargesOfUsage({ promptTokens: 10, completionTokens: 2, totalTokens: 12, requestCount: 2 });
    expect(describeInferenceCharges(unknown, () => undefined)).toMatchObject({ complete: false, text: 'Cost unavailable' });
    expect(inferenceChargesOfUsage({ promptTokens: 1, completionTokens: 1, totalTokens: 2, costUsd: 0.5, isEstimate: true }))
      .toEqual({ calls: 1, openRouter: { usd: 0, unknownCalls: 1 } });
  });
});
