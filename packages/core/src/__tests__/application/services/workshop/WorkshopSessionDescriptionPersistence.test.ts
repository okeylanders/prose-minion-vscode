/**
 * The session description through the coordinator and the real store (ADR
 * 2026-12-04 D1, D2, D5): Save's topics and their provenance, the row's edit
 * of the open room's own session surviving the next autosave, another named
 * session's edit, the bound, and what New, Open, Rewind and Branch leave.
 */

import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WORKSHOP_NO_ROOM_SEED } from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import type { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import { DEFAULT_WORKSHOP_WRITER_PROFILE } from '@messages';
import type { LogSink, Workspace } from '@/platform';

const root = '/workspace/novel';
let clock = Date.parse('2026-11-05T12:00:00.000Z');
const now = () => new Date(clock);
const workspace: Workspace = {
  workspaceFolders: () => [{ name: 'novel', path: root }],
  extensionPath: '/extension',
  asRelativePath: (value) => value,
  findFiles: async () => []
};

function setup(fs = new MemoryFileSystem()) {
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const store = new WorkshopSessionStore(fs, workspace, log, now);
  const session = new WorkshopSessionService(() => now().getTime());
  let nextId = 0;
  const assistant = {
    exportWorkshopConversationArchive: jest.fn(() => []),
    importWorkshopConversationArchive: jest.fn(async () => []),
    discardConversation: jest.fn()
  } as unknown as AssistantToolService;
  const settings = { getWriterProfile: () => DEFAULT_WORKSHOP_WRITER_PROFILE } as WorkshopConversationSettingsService;
  const coordinator = new WorkshopSessionPersistenceCoordinator(
    session, assistant, settings, new WorkshopSessionTimeService({ now }), store, WORKSHOP_NO_ROOM_SEED, log,
    { now, idFactory: () => `alice-${++nextId}`, ensureAssistantReady: async () => undefined }
  );
  return { fs, store, session, coordinator, log };
}

async function exchange(session: WorkshopSessionService, id: string): Promise<void> {
  session.setExcerpt({ text: 'Alice was beginning to get very tired.', source: { kind: 'manual' } });
  session.beginPersonaMessage(id, 'Does the rabbit’s watch run backward?');
  session.completeRun(id, 'Only after the fall.', undefined, false, 'runtime-host');
}

describe('the session description through the coordinator', () => {
  it('Save’s topics are the writer’s, at the room’s turn count; saving them unchanged keeps that provenance', async () => {
    const { session, coordinator, store } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    const saved = await coordinator.saveNamed('alice-ch3.md - Jill - Nov 5, 2026', undefined, '  The watch, and the fall.  ');
    expect(saved.description).toEqual({ topics: { text: 'The watch, and the fall.', by: 'writer', turnCount: session.exportCommittedState().turns.length, writtenAt: now().toISOString() } });
    clock += 60_000;
    const again = await coordinator.saveNamed('alice-ch3.md - Jill - Nov 5, 2026', saved.sessionId, 'The watch, and the fall.');
    expect(again.description).toEqual(saved.description);
    expect((await store.readNamed(saved.sessionId))?.description).toEqual(saved.description);
  });

  it('Save without topics keeps what the room holds; Save with empty topics clears it', async () => {
    const { session, coordinator } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    const saved = await coordinator.saveNamed('Watch', undefined, 'The watch.');
    expect((await coordinator.saveNamed('Watch', saved.sessionId)).description?.topics.text).toBe('The watch.');
    expect((await coordinator.saveNamed('Watch', saved.sessionId, '')).description).toBeUndefined();
  });

  it('refuses topics over 600 characters, in the sheet’s words, writing nothing', async () => {
    const { session, coordinator, store } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    await expect(coordinator.saveNamed('Watch', undefined, 'a'.repeat(662)))
      .rejects.toThrow('Topics discussed holds at most 600 characters. This is 62 over.');
    expect((await store.list()).sessions).toEqual([]);
  });

  it('a row’s edit of the open room’s own session lands in its identity, so the next autosave keeps it', async () => {
    const { session, coordinator, store } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    const saved = await coordinator.saveNamed('Watch');
    const described = await coordinator.describeNamed(saved.sessionId, 'Decided: the watch turns at the fall.');
    expect(described.description?.topics).toMatchObject({ text: 'Decided: the watch turns at the fall.', by: 'writer' });
    await exchange(session, 'r2');
    coordinator.markDirty('persona turn committed');
    await coordinator.flush();
    expect((await store.readNamed(saved.sessionId))?.description?.topics.text).toBe('Decided: the watch turns at the fall.');
    expect((await store.readCurrent())?.description?.topics.text).toBe('Decided: the watch turns at the fall.');
  });

  it('a row’s edit of another named session goes through the store, never touching the open room', async () => {
    const { session, coordinator, store } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    const other = await coordinator.saveNamed('Croquet');
    await coordinator.resetSession({ start: 'carry' });
    await coordinator.flush();
    const described = await coordinator.describeNamed(other.sessionId, 'The Queen’s croquet game.');
    expect(described.description?.topics.text).toBe('The Queen’s croquet game.');
    expect((await store.readNamed(other.sessionId))?.description?.topics.text).toBe('The Queen’s croquet game.');
    expect((await store.readCurrent())?.description).toBeUndefined();
  });

  it('New starts with no description, and Open reads it back from the file', async () => {
    const { session, coordinator, store } = setup();
    await coordinator.initialize();
    await exchange(session, 'r1');
    const saved = await coordinator.saveNamed('Watch', undefined, 'The watch.');
    await coordinator.resetSession({ start: 'carry' });
    await coordinator.flush();
    expect((await store.readCurrent())?.description).toBeUndefined();
    await coordinator.openNamed(saved.sessionId);
    await coordinator.flush();
    expect((await store.readCurrent())?.description?.topics.text).toBe('The watch.');
  });

  it('Rewind keeps the room\'s description; Branch opens its cut without one and leaves the source\'s (ADR 2026-12-04 D1; release review P3-10)', async () => {
    // A room with Rewind marks: the scripted room, saved and opened as a named session.
    const scripted = new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister.');
    scripted.hostMessage('Does the watch run backward?');
    scripted.hostMessage('And how much does Alice notice?');
    const writerTurns = scripted.session.readRoomLedger().filter((turn) => turn.participant === 'writer' && turn.role === 'user');
    const real = setupCoordinator();
    await real.store.saveNamed(scriptedCheckpoint('watch', scripted));
    await real.coordinator.initialize();
    await real.coordinator.openNamed('watch');
    await real.coordinator.describeNamed('watch', 'The watch, and the fall.');

    const branch = await real.coordinator.branchFrom({ kind: 'beforeTurn', turnId: writerTurns[1].id });
    expect(branch.branch.description).toBeUndefined();
    expect((await real.store.readNamed('watch'))?.description?.topics.text).toBe('The watch, and the fall.');

    await real.coordinator.rewindTo({ kind: 'beforeTurn', turnId: writerTurns[1].id }, { origin: 'writer' });
    await real.coordinator.flush();
    expect((await real.store.readNamed('watch'))?.description?.topics.text).toBe('The watch, and the fall.');
    expect((await real.store.readCurrent())?.description?.topics.text).toBe('The watch, and the fall.');
  });
});
