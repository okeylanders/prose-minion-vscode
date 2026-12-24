import { readFileSync } from 'fs';
import { join } from 'path';
import {
  decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import type { InferenceCallEvidence } from '@messages';
import { HARNESS_ROOT, setupCoordinator } from './WorkshopCoordinatorHarness';

// Captured from release/v2.21.0 at 9725fab with the real coordinator and store:
// ScriptedWorkshopRoom committed two host replies through completeWorkshopRun
// with recorded per-call evidence (a zero-cost Anthropic call and a billed
// OpenAI follow-up, as a BYOK writer's room records them before the BYOK
// fields), then saveNamed('Alice at the tea table') and flushForClose wrote
// the named and rolling files.
const bytes = (suffix = '') => readFileSync(join(__dirname,
  '../../../../fixtures/workshop-session-v2-before-byok-cost' + suffix + '.json'));
const saved = () => JSON.parse(bytes().toString());

const byokCalls: InferenceCallEvidence[] = [
  { purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', servedModelId: 'anthropic/claude-haiku-4.5',
    calledServiceTier: 'standard', billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0, cacheWriteTokens: 4401,
    outputTokens: 4, reasoningTokens: 0, byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic',
    cacheWriteTtl: '5m' },
  { purpose: 'capability-follow-up', requestedModelId: 'openai/gpt-5-mini', servedModelId: 'openai/gpt-5-mini',
    calledServiceTier: 'standard', billedCostUsd: 0.00008525, promptTokens: 13, outputTokens: 41, reasoningTokens: 99,
    byok: false, servedProvider: 'Azure' },
  { purpose: 'reply', requestedModelId: 'openai/gpt-4.1-mini', byok: true, promptTokens: 14, outputTokens: 2 }
];

describe('BYOK evidence on a turn (ADR 2026-11-29 addendum D6b)', () => {
  it('reopens and re-saves the authentic pre-field named and rolling files unchanged', async () => {
    const { coordinator, session, store, fs } = setupCoordinator();
    const before = parseWorkshopPersistedSession(saved());
    const named = await store.saveNamed(before);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    const rollingTurns = parseWorkshopPersistedSession(JSON.parse(bytes('-rolling').toString())).workshop.turns;
    expect(session.getSnapshot().turns.map(turn => turn.inferenceCalls)).toEqual(rollingTurns.map(turn => turn.inferenceCalls));
    await coordinator.openNamed(before.sessionId);
    await coordinator.saveNamed(before.title, before.sessionId);
    for (const reopened of [await store.readCurrent(), await store.readNamed(before.sessionId)]) {
      expect(reopened?.schemaVersion).toBe(2);
      expect(reopened?.workshop.turns).toEqual(before.workshop.turns);
      for (const call of reopened!.workshop.turns.flatMap(turn => turn.inferenceCalls ?? [])) {
        for (const key of ['byok', 'upstreamCostUsd', 'cacheWriteTokens', 'servedProvider', 'cacheWriteTtl']) {
          expect(call).not.toHaveProperty(key);
        }
      }
    }
  });

  it('keeps every BYOK field through save, reopen and re-save', async () => {
    const raw = saved();
    raw.workshop.turns.at(-1).inferenceCalls = byokCalls;
    const decoded = decodeWorkshopPersistedSessionCheckpoint(raw).session;
    const { coordinator, store, session } = setupCoordinator();
    await store.saveNamed(decoded);
    await coordinator.initialize();
    await coordinator.openNamed(decoded.sessionId);
    expect(session.getSnapshot().turns.at(-1)?.inferenceCalls).toEqual(byokCalls);
    await coordinator.saveNamed(decoded.title, decoded.sessionId);
    expect((await store.readCurrent())?.workshop.turns.at(-1)?.inferenceCalls).toEqual(byokCalls);
    expect((await store.readNamed(decoded.sessionId))?.workshop.turns.at(-1)?.inferenceCalls).toEqual(byokCalls);
  });

  it.each([
    ['a string flag', { byok: 'true' }],
    ['a provider cost without the flag', { upstreamCostUsd: 0.01 }],
    ['a provider cost on a call OpenRouter billed', { byok: false, upstreamCostUsd: 0.01 }],
    ['a negative provider cost', { byok: true, upstreamCostUsd: -0.01 }],
    ['an infinite provider cost', { byok: true, upstreamCostUsd: Infinity }],
    ['a fractional cache write', { cacheWriteTokens: 1.5 }],
    ['an untrimmed provider', { servedProvider: ' Anthropic' }],
    ['an empty provider', { servedProvider: '' }],
    ['an overlong provider', { servedProvider: 'A'.repeat(65) }],
    ['a provider with a control character', { servedProvider: 'Anth\u0000ropic' }],
    ['an unknown lifetime', { cacheWriteTokens: 10, cacheWriteTtl: '24h' }],
    ['a lifetime with no cache write', { cacheWriteTtl: '5m' }]
  ])('refuses %s', (_label, fields) => {
    const raw = saved();
    raw.workshop.turns.at(-1).inferenceCalls = [{ purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', ...fields }];
    expect(() => decodeWorkshopPersistedSessionCheckpoint(raw)).toThrow(/inferenceCalls/);
    expect(() => parseWorkshopPersistedSession(raw)).toThrow(/inferenceCalls/);
  });
});
