import { savedReportWalkRow } from '@/application/services/savedReports/SavedReportWalk';
import type { ReportSummary } from '@/infrastructure/storage/SavedReportFiles';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import { savedReportCostWords } from '@utils/savedReportWords';

const noRates = () => undefined;
const byokCharges = summarizeInferenceCharges([
  { purpose: 'reply', billedCostUsd: 0, byok: true, upstreamCostUsd: 0.0042, servedProvider: 'Anthropic' }
]);

describe('savedReportCostWords: one formatter for a saved report’s cost (#88)', () => {
  it('reads a report billed to the writer’s key in the host’s words', () => {
    expect(savedReportCostWords({ costUsd: 0, cost: describeInferenceCharges(byokCharges, noRates) }))
      .toBe('$0.0042, billed to your Anthropic key');
  });

  it('reads a report OpenRouter billed from its figure, as D6 did, with or without charges', () => {
    const openRouter = describeInferenceCharges(summarizeInferenceCharges([{ purpose: 'reply', billedCostUsd: 0.004 }]), noRates);
    expect(savedReportCostWords({ costUsd: 0.004, cost: openRouter })).toBe('$0.004');
    expect(savedReportCostWords({ costUsd: 0.004 })).toBe('$0.004');
    expect(savedReportCostWords({ costUsd: 0.00004 })).toBe('< $0.0001');
    expect(savedReportCostWords({})).toBe('Cost unavailable');
  });

  it('gives the Reports tab’s row the host’s words from the stored charges, and none without them', () => {
    const summary: ReportSummary = {
      id: 'r1', revision: 'v1', toolId: 'fresh', origin: 'assistant', createdAt: '2026-12-16T12:00:00.000Z',
      model: { requestedModelId: 'anthropic/claude-haiku-4.5', servedModelIds: [] }, sha256: 'a'.repeat(64), costUsd: 0
    };
    expect(savedReportWalkRow(summary, 'key', 'current')).not.toHaveProperty('cost');
    const row = savedReportWalkRow({ ...summary, charges: byokCharges }, 'key', 'current');
    expect(savedReportCostWords(row)).toBe('$0.0042, billed to your Anthropic key');
  });
});
