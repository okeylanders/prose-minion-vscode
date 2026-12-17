import { readFileSync } from 'fs';
import { join } from 'path';
import type { InferenceCallEvidence } from '@messages';
import { SavedReportFileSystem as ReportsDisk } from '@/__tests__/mocks/SavedReportFileSystem';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { decodeSavedReport, encodeSavedReport, reportDigest, type SavedReportDraft } from '@/infrastructure/storage/SavedReportCodec';
import { savedReportCharges } from '@/application/services/savedReports/SavedReportCharges';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';

// Written by encodeSavedReport before saved reports had `charges` (#88).
const FIXTURE = readFileSync(join(__dirname, '../../fixtures/saved-report-v1-before-charges.json'));
const FIXTURE_ID = '33333333-3333-4333-8333-333333333333';
const HAIKU = { prompt: 1e-6, completion: 5e-6, cacheRead: 1e-7, cacheWrite: 1.25e-6, cacheWrite1h: 2e-6 };
const rates = (modelId: string) => (modelId === 'anthropic/claude-haiku-4.5' ? HAIKU : undefined);

const anthropic = (fields: Partial<InferenceCallEvidence> = {}): InferenceCallEvidence => ({
  purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0,
  cacheWriteTokens: 4401, outputTokens: 4, byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic', reportedServiceTier: 'standard', cacheWriteTtl: '5m',
  ...fields
});
const openai: InferenceCallEvidence = {
  purpose: 'capability', requestedModelId: 'openai/gpt-4.1-mini', billedCostUsd: 0, promptTokens: 14, cachedPromptTokens: 0,
  cacheWriteTokens: 0, outputTokens: 2, byok: true, upstreamCostUsd: 0.0000088, servedProvider: 'OpenAI', reportedServiceTier: 'standard'
};

function draft(fields: Partial<SavedReportDraft> = {}): SavedReportDraft {
  return {
    toolId: 'fresh', origin: 'assistant', model: { requestedModelId: 'anthropic/claude-haiku-4.5', servedModelIds: ['anthropic/claude-haiku-4.5'] },
    createdAt: '2026-12-16T21:30:00.000Z', sha256: reportDigest('Alice'), markdown: 'Alice counts the cups twice.',
    usage: { promptTokens: 4428, completionTokens: 6, totalTokens: 4434, requestCount: 3 }, costUsd: 0, ...fields
  };
}

describe('saved reports keep who billed each call (ADR 2026-11-29 addendum D6e)', () => {
  it('reads a report saved before the field exactly as before', () => {
    const report = decodeSavedReport(FIXTURE, 'chapters/alice.md', FIXTURE_ID);
    expect(report).toMatchObject({ costUsd: 0 });
    expect(report).not.toHaveProperty('charges');
    expect(encodeSavedReport(report!, 'chapters/alice.md')).toEqual(new Uint8Array(FIXTURE));
  });

  it('saves and reopens a two-provider report with each key’s own amount, an estimate and an unknown call', async () => {
    const calls = [anthropic(), { ...anthropic({ upstreamCostUsd: undefined }), cachedPromptTokens: 4401, cacheWriteTokens: 0 }, openai];
    const { charges } = savedReportCharges(calls, 4);
    const store = new SavedReportStore(new ReportsDisk(), { workspaceFolders: () => [{ path: '/novel', name: 'novel' }] },
      { appendLine: jest.fn() }, () => '44444444-4444-4444-8444-444444444444');
    const target = store.address('/novel/chapters/alice.md')!;
    expect(await store.save(target, draft({ charges }))).toMatchObject({ kind: 'saved' });
    const [row] = (await store.list(target))!.entries;
    expect(row.charges).toEqual(charges);
    const view = describeInferenceCharges(row.charges!, rates);
    expect(view.parts.map(part => [part.provider, part.usd])).toEqual([
      ['Anthropic', expect.closeTo(0.00553425 + 0.0004731, 10)], ['OpenAI', 0.0000088], [undefined, undefined]
    ]);
    expect(view).toMatchObject({ complete: false, approximate: true, text: 'Cost unavailable: ≈ $0.006 estimated, billed to your '
      + 'Anthropic key; < $0.0001 billed to your OpenAI key; billed by OpenRouter: unavailable' });
  });

  it('keeps a result with no per-call evidence to its number alone', () => {
    expect(savedReportCharges(undefined, 1)).toEqual({});
    expect(savedReportCharges([openai], undefined)).toEqual({ charges: expect.objectContaining({ calls: 1 }) });
  });

  it('refuses a malformed stored summary, as every other field', () => {
    const bad = encodeSavedReport({ ...draft(), id: FIXTURE_ID, charges: { calls: 1, openRouter: { usd: -1, unknownCalls: 0 } } }, 'chapters/alice.md');
    expect(bad === undefined || decodeSavedReport(bad, 'chapters/alice.md', FIXTURE_ID) === undefined).toBe(true);
  });
});
