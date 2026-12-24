import { readFileSync } from 'fs';
import { join } from 'path';
import type { InferenceCallEvidence, WorkshopTurn } from '@messages';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import type { InferenceTokenRates } from '@shared/utils/inferenceCost';
import { addInferenceCharges, summarizeInferenceCharges, unknownInferenceCharges } from '@shared/utils/inferenceCharges';
import { HARNESS_ROOT, setupCoordinator } from '../session/WorkshopCoordinatorHarness';

// Captured from this branch before receipts had `charges` (#88): the report-batch route's real Run,
// then the coordinator's saveNamed and flushForClose wrote the named and rolling files.
const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-batch-charges' + suffix + '.json'));
const HAIKU = { prompt: 1e-6, completion: 5e-6, cacheRead: 1e-7, cacheWrite: 1.25e-6, cacheWrite1h: 2e-6 };
const GPT = { prompt: 4e-7, completion: 1.6e-6, cacheRead: 1e-7 };
const RATES: Record<string, InferenceTokenRates> = { 'anthropic/claude-haiku-4.5': HAIKU, 'openai/gpt-4.1-mini': GPT };
const ratesOf = (modelId: string) => RATES[modelId];
const reported: InferenceCallEvidence = { purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', billedCostUsd: 0,
  promptTokens: 14, cachedPromptTokens: 0, cacheWriteTokens: 0, outputTokens: 4, byok: true, upstreamCostUsd: 0.000034, servedProvider: 'Anthropic', reportedServiceTier: 'standard' };
const unpriced: InferenceCallEvidence = { purpose: 'reply', requestedModelId: 'openai/gpt-4.1-mini', billedCostUsd: 0,
  promptTokens: 14, cachedPromptTokens: 0, cacheWriteTokens: 0, outputTokens: 2, byok: true, servedProvider: 'OpenAI', reportedServiceTier: 'standard' };
const charges = addInferenceCharges(summarizeInferenceCharges([reported, unpriced]), unknownInferenceCharges());
const batchTurn = (turns: readonly WorkshopTurn[]) => turns.find(turn => turn.reportBatch?.receipt)!;

describe('a report batch receipt keeps who billed its calls (ADR 2026-11-29 addendum D6e)', () => {
  it('reopens and re-saves the authentic pre-field named and rolling sessions unchanged', async () => {
    const { coordinator, session, store, fs } = setupCoordinator();
    const before = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const named = await store.saveNamed(before);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(batchTurn(session.getSnapshot().turns).reportBatch?.receipt).not.toHaveProperty('charges');
    await coordinator.openNamed(before.sessionId);
    await coordinator.saveNamed(before.title, before.sessionId);
    for (const reopened of [await store.readCurrent(), await store.readNamed(before.sessionId)]) {
      expect(reopened?.workshop.turns).toEqual(before.workshop.turns);
    }
  });

  it('saves and reopens a receipt mixing a reported charge, an estimate and an unknown call, and words each part', async () => {
    const raw = JSON.parse(bytes().toString());
    Object.assign(batchTurn(raw.workshop.turns).reportBatch!.receipt!, { charges });
    const decoded = parseWorkshopPersistedSession(raw);
    const { coordinator, store } = setupCoordinator();
    await store.saveNamed(decoded);
    await coordinator.initialize();
    await coordinator.openNamed(decoded.sessionId);
    await coordinator.saveNamed(decoded.title, decoded.sessionId);
    const reopened = (await store.readNamed(decoded.sessionId))!;
    const turn = batchTurn(reopened.workshop.turns);
    expect(turn.reportBatch?.receipt?.charges).toEqual(charges);
    const sent = workshopTurnForWebview(turn, { fileEditsOpen: false, runActive: false, ledger: () => [turn], authorPresent: () => true, ratesOf });
    expect(sent.reportBatch?.receipt?.cost).toMatchObject({
      complete: false,
      text: 'Cost unavailable: < $0.0001 billed to your Anthropic key; < $0.0001 estimated, billed to your OpenAI key; '
        + 'billed by OpenRouter: unavailable'
    });
    expect(turn.reportBatch?.receipt).not.toHaveProperty('cost');
  });

  it('refuses a stored cost view or a malformed summary', () => {
    for (const change of [{ cost: { text: '$1' } }, { charges: { calls: 1, openRouter: { usd: -1, unknownCalls: 0 } } }]) {
      const raw = JSON.parse(bytes().toString());
      Object.assign(batchTurn(raw.workshop.turns).reportBatch!.receipt!, change);
      expect(() => parseWorkshopPersistedSession(raw)).toThrow(/reportBatch/);
    }
  });
});
