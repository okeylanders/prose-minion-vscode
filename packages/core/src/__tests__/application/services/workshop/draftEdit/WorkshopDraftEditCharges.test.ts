import { readFileSync } from 'fs';
import { join } from 'path';
import type { InferenceCallEvidence, WorkshopTurn } from '@messages';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import { draftEditReport } from '@/application/services/workshop/draftEdit/WorkshopDraftEditReport';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { HARNESS_ROOT, setupCoordinator } from '../session/WorkshopCoordinatorHarness';

// Captured from this branch before Draft Edit results had `charges` (#88): the Draft Edit route's real
// Run, then the coordinator's saveNamed and flushForClose wrote the named and rolling files.
const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-draft-edit-charges' + suffix + '.json'));
const draftTurn = (turns: readonly WorkshopTurn[]) => turns.find(turn => turn.draftEditRun?.claim?.result)!;
const calls: InferenceCallEvidence[] = [
  { purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', billedCostUsd: 0, promptTokens: 900, cachedPromptTokens: 0,
    cacheWriteTokens: 0, outputTokens: 120, byok: true, upstreamCostUsd: 0.0015, servedProvider: 'Anthropic' },
  { purpose: 'reply', requestedModelId: 'openai/gpt-4.1-mini', billedCostUsd: 0, promptTokens: 900, cachedPromptTokens: 0,
    cacheWriteTokens: 0, outputTokens: 120, byok: true, upstreamCostUsd: 0.0006, servedProvider: 'OpenAI' }
];
const charges = summarizeInferenceCharges(calls);

describe('a Draft Edit run keeps who billed its calls (ADR 2026-11-29 addendum D6e)', () => {
  it('reopens and re-saves the authentic pre-field named and rolling sessions unchanged', async () => {
    const { coordinator, session, store, fs } = setupCoordinator();
    const before = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const named = await store.saveNamed(before);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(draftTurn(session.getSnapshot().turns).draftEditRun?.claim?.result).not.toHaveProperty('charges');
    await coordinator.openNamed(before.sessionId);
    await coordinator.saveNamed(before.title, before.sessionId);
    for (const reopened of [await store.readCurrent(), await store.readNamed(before.sessionId)]) {
      expect(reopened?.workshop.turns).toEqual(before.workshop.turns);
    }
  });

  it('records the run’s charges, keeps them through save and reopen, and words each key', async () => {
    const result = draftEditReport({ kind: 'ran', outcome: {
      kind: 'cancelled', usage: { promptTokens: 1800, completionTokens: 240, totalTokens: 2040, costUsd: 0 }, charges
    } } as never, 0);
    expect(result).toEqual({ kind: 'cancelled', costUsd: 0, charges });
    const raw = JSON.parse(bytes().toString());
    const claim = draftTurn(raw.workshop.turns).draftEditRun!.claim!;
    Object.assign(claim, { result: { ...claim.result, charges } });
    const decoded = parseWorkshopPersistedSession(raw);
    const { coordinator, store } = setupCoordinator();
    await store.saveNamed(decoded);
    await coordinator.initialize();
    await coordinator.openNamed(decoded.sessionId);
    await coordinator.saveNamed(decoded.title, decoded.sessionId);
    const turn = draftTurn((await store.readNamed(decoded.sessionId))!.workshop.turns);
    expect(turn.draftEditRun?.claim?.result?.charges).toEqual(charges);
    const sent = workshopTurnForWebview(turn, { fileEditsOpen: false, runActive: false, ledger: () => [turn], authorPresent: () => true,
      ratesOf: () => undefined });
    expect(sent.draftEditRun?.claim?.result?.cost?.text)
      .toBe('$0.0021: $0.0015 billed to your Anthropic key; $0.0006 billed to your OpenAI key');
    expect(turn.draftEditRun?.claim?.result).not.toHaveProperty('cost');
  });

  it('refuses a stored cost view or a malformed summary', () => {
    for (const change of [{ cost: { text: '$1' } }, { charges: { calls: 1, openRouter: { usd: -1, unknownCalls: 0 } } }]) {
      const raw = JSON.parse(bytes().toString());
      Object.assign(draftTurn(raw.workshop.turns).draftEditRun!.claim!.result!, change);
      expect(() => parseWorkshopPersistedSession(raw)).toThrow(/draftEditRun/);
    }
  });
});
