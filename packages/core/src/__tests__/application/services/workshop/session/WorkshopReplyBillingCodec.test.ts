import { readFileSync } from 'fs';
import { join } from 'path';
import {
  decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import type { InferenceCallEvidence } from '@messages';
import { HARNESS_ROOT, setupCoordinator } from './WorkshopCoordinatorHarness';

// Captured by the Sprint 04 writer at 8e6a4036. The real coordinator pinned Economy/Low,
// completeWorkshopRun committed a tiered reply, saveNamed and flushForClose
// wrote the named and rolling files. Their original legacy usage is kept.
const bytes = (suffix = '') => readFileSync(join(__dirname,
  '../../../../fixtures/workshop-session-v2-before-reply-billing' + suffix + '.json'));
const saved = () => JSON.parse(bytes().toString());
const modelId = 'google/gemini-4-neon';
const calls: InferenceCallEvidence[] = [
  { purpose: 'reply', requestedModelId: modelId, calledServiceTier: 'economy', billedCostUsd: 0, promptTokens: 0 },
  { purpose: 'capability' },
  { purpose: 'capability-follow-up', requestedModelId: modelId, servedModelId: modelId,
    calledServiceTier: 'standard', reportedServiceTier: 'standard', standardFallback: 'capacity',
    promptTokens: 1000, cachedPromptTokens: 768, outputTokens: 15, reasoningTokens: 4, billedCostUsd: .00086 }
];

it('reopens and saves the genuine pre-billing named and rolling files without inventing per-call evidence', async () => {
  const { coordinator, session, store, fs } = setupCoordinator();
  const before = parseWorkshopPersistedSession(saved());
  const named = await store.saveNamed(before);
  const folder = HARNESS_ROOT + '/prose-minion/sessions/';
  await fs.writeFile(folder + named.fileName, bytes());
  await fs.writeFile(folder + 'current.json', bytes('-rolling'));
  expect((await coordinator.initialize()).restored).toBe(true);
  expect(session.getSnapshot().turns.at(-1)?.usage).toEqual(before.workshop.turns.at(-1)?.usage);
  await coordinator.openNamed(before.sessionId);
  await coordinator.saveNamed(before.title, before.sessionId);
  for (const reopened of [await store.readCurrent(), await store.readNamed(before.sessionId)]) {
    expect(reopened?.schemaVersion).toBe(2);
    expect(reopened?.workshop.pinnedModel).toEqual({ modelId, serviceTier: 'economy', reasoningEffort: 'low' });
    expect(reopened?.workshop.turns.at(-1)).toEqual(before.workshop.turns.at(-1));
    expect(reopened?.workshop.turns.at(-1)).not.toHaveProperty('inferenceCalls');
  }
});

it('preserves an observed zero, an unmeasured nested call and fallback evidence independently', async () => {
  const raw = saved();
  raw.workshop.turns.at(-1).inferenceCalls = calls;
  const decoded = decodeWorkshopPersistedSessionCheckpoint(raw).session;
  const { coordinator, store, session } = setupCoordinator();
  await store.saveNamed(decoded);
  await coordinator.initialize();
  await coordinator.openNamed(decoded.sessionId);
  const snapshot = session.getSnapshot();
  expect(snapshot.turns.at(-1)?.inferenceCalls).toEqual(calls);
  const meta = { title: 'Brass lamp', exportedAt: 0 };
  expect(projectWorkshopTranscript(snapshot.turns, meta)).toEqual(projectWorkshopTranscript(
    snapshot.turns.map(({ inferenceCalls: _privateBilling, ...turn }) => turn), meta));
  snapshot.turns.at(-1)!.inferenceCalls![0].billedCostUsd = 10;
  expect(session.getSnapshot().turns.at(-1)?.inferenceCalls).toEqual(calls);
  await coordinator.saveNamed(decoded.title, decoded.sessionId);
  expect((await store.readCurrent())?.workshop.turns.at(-1)?.inferenceCalls).toEqual(calls);
});

it('keeps a direct Automatic call without inventing a requested or served tier', () => {
  const raw = saved();
  const automaticCall = { purpose: 'reply', requestedModelId: modelId + ':nitro', billedCostUsd: 0 };
  raw.workshop.turns.at(-1).inferenceCalls = [automaticCall];
  const reopened = parseWorkshopPersistedSession(raw);
  const call = reopened.workshop.turns.at(-1)?.inferenceCalls?.[0];
  expect(call).toEqual(automaticCall);
  expect(call).not.toHaveProperty('calledServiceTier');
  expect(call).not.toHaveProperty('reportedServiceTier');
});

it.each([null, [], [{}], [{ purpose: 'unknown' }], [{ purpose: 'reply', content: 'text' }],
  [{ purpose: 'capability', requestedModelId: ' ' }], [{ purpose: 'reply', billedCostUsd: -1 }],
  [{ purpose: 'reply', billedCostUsd: Infinity }], [{ purpose: 'reply', promptTokens: 0.5 }],
  [{ purpose: 'reply', calledServiceTier: 'flex' }], [{ purpose: 'reply', standardFallback: 'network' }]
].map(value => [value]))('refuses malformed persisted inference evidence', evidence => {
  const raw = saved();
  raw.workshop.turns.at(-1).inferenceCalls = Array.isArray(evidence)
    ? evidence.map(row => ({ requestedModelId: modelId, calledServiceTier: 'standard', ...row })) : evidence;
  expect(() => decodeWorkshopPersistedSessionCheckpoint(raw)).toThrow(/inferenceCalls/);
  expect(() => parseWorkshopPersistedSession(raw)).toThrow(/inferenceCalls/);
});

it('refuses inference evidence attached to the writer', () => {
  const raw = saved();
  raw.workshop.turns.find((turn: {role: string}) => turn.role === 'user').inferenceCalls = calls;
  expect(() => parseWorkshopPersistedSession(raw)).toThrow(/assistant turn/);
});
