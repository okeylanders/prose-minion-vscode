import * as fs from 'fs';
import * as path from 'path';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { readAloudEvent } from '@/application/services/workshop/readAloud/WorkshopReadAloudRecords';
import { HARNESS_ROOT, setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import type { WorkshopReadAloudAudio, WorkshopReadAloudRequest, WorkshopTurn } from '@messages';

const bytes = (kind = '') => fs.readFileSync(path.resolve(__dirname, `../../../../fixtures/workshop-session-v2-before-read-aloud${kind}.json`));
const request: WorkshopReadAloudRequest = { place: { kind: 'file', group: 'chapters', path: 'alice/03.md', startLine: 12, endLine: 18 }, words: 58, sentences: 7, textSha256: 'a'.repeat(64) };
const audio: WorkshopReadAloudAudio = { audioId: '0f0e0d0c-0000-4000-8000-000000000000', format: 'mp3', seconds: 18, expectedSeconds: 19, model: 'elevenlabs/eleven-v4-turbo',
  modelName: 'Eleven v4 Turbo', voice: 'george', rhythm: 'measured', charges: { calls: 1, openRouter: { usd: 0.0129, unknownCalls: 0 } } };
type Raw = { workshop: { turns: WorkshopTurn[] } };
const withCard = (change: object = {}) => {
  const raw = JSON.parse(bytes().toString()) as Raw;
  const turn = raw.workshop.turns.find(({ personaId, artifact }) => personaId && artifact === 'persona_message')!;
  Object.assign(turn, { readAloudRequest: request, readAloudAudio: audio, trailerOutcomes: { readAloud: { cards: 1, dropped: [] } } }, change);
  return { raw, id: turn.id };
};
const held = (turns: readonly WorkshopTurn[], id: string) => turns.find(turn => turn.id === id);

it('reopens and saves again a named and a rolling session from before the fields, unchanged', async () => {
  const { coordinator, store, fs: files } = setupCoordinator();
  const before = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
  const named = await store.saveNamed(before);
  const folder = `${HARNESS_ROOT}/prose-minion/sessions/`;
  await files.writeFile(folder + named.fileName, bytes());
  await files.writeFile(`${folder}current.json`, bytes('-rolling'));
  expect((await coordinator.initialize()).restored).toBe(true);
  await coordinator.openNamed(before.sessionId);
  await coordinator.saveNamed(before.title, before.sessionId);
  for (const reopened of [await store.readCurrent(), await store.readNamed(before.sessionId)]) { expect(reopened?.workshop.turns).toEqual(before.workshop.turns); }
});

it('saves and reopens a card with its audio', async () => {
  const { raw, id } = withCard();
  const decoded = parseWorkshopPersistedSession(raw);
  const { coordinator, store } = setupCoordinator();
  await store.saveNamed(decoded);
  await coordinator.initialize();
  await coordinator.openNamed(decoded.sessionId);
  await coordinator.saveNamed(decoded.title, decoded.sessionId);
  expect(held((await store.readNamed(decoded.sessionId))!.workshop.turns, id)).toMatchObject({ readAloudRequest: request, readAloudAudio: audio });
});

it.each([
  ['an address', { readAloudAudio: { ...audio, url: 'webview://a.mp3' } }], ['the passage', { readAloudRequest: { ...request, text: 'Alice sat.' } }],
  ['the drawn card', { readAloudCard: { words: 58 } }], ['another name for the file', { readAloudAudio: { ...audio, audioId: '../secret' } }],
  ['a path outside the project', { readAloudRequest: { ...request, place: { kind: 'file', group: 'chapters', path: '../secret.md' } } }],
  ['one line of two', { readAloudRequest: { ...request, place: { kind: 'file', group: 'chapters', path: 'a.md', startLine: 2 } } }],
  ['an empty stretch', { readAloudRequest: { ...request, place: { kind: 'excerpt', start: 4, end: 4 } } }],
  ['audio with no request', { readAloudRequest: undefined, trailerOutcomes: undefined }], ['a card its outcomes don’t count', { trailerOutcomes: undefined }],
  ['a cancelled request with audio', { readAloudRequest: { ...request, cancelled: true } }], ['a charge below zero', { readAloudAudio: { ...audio, charges: { calls: 1, openRouter: { usd: -1, unknownCalls: 0 } } } }]
])('refuses a session holding %s', (_what, change) => {
  const { raw } = withCard(change);
  expect(() => parseWorkshopPersistedSession(JSON.parse(JSON.stringify(raw)))).toThrow();
});

it('says in the transcript that a passage was asked for or read, by its counts', () => {
  expect(readAloudEvent(request, undefined)).toBe('Asked to have a passage read aloud · 58 words.');
  expect(readAloudEvent({ ...request, cancelled: true }, undefined)).toBe('Read aloud request cancelled · 58 words.');
  expect(readAloudEvent(request, audio)).toBe('Passage read aloud · 58 words · 18 seconds of audio.');
});
