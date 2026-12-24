/**
 * #74 U3: the safety net under every in-tab Open. Before a named session
 * loads over a room with another identity and work in it, the room is kept
 * as a closed room in a fresh rolling slot, through the store's claimed
 * rolling write, so it lists under Unsaved Sessions and reopens whole. A room
 * with nothing to lose keeps nothing; a failed write stops the Open and the
 * room stays. Real store over an in-memory file system. *Alice*, made-up ids.
 */

import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { workshopPromptSettingsFake } from '@/__tests__/mocks/workshopPromptSettings';
import { WORKSHOP_NO_ROOM_SEED } from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import { WorkshopNamedSessionOwners } from '@/application/services/workshop/WorkshopNamedSessionOwners';
import { PRIMARY_WORKSHOP_ROOM_ID } from '@/application/services/workshop/WorkshopRoomSlot';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import {
  WorkshopDisplacedRoomNotKeptError,
  WorkshopSessionPersistenceCoordinator
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { workshopRoomHoldsWork } from '@/application/services/workshop/WorkshopUnsavedRoom';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { LogSink, Workspace } from '@/platform';

const root = '/workspace/wonderland';
const now = () => new Date('2026-12-08T12:00:00.000Z');
const workspace: Workspace = {
  workspaceFolders: () => [{ name: 'wonderland', path: root }],
  extensionPath: '/extension',
  asRelativePath: (value) => value,
  findFiles: async () => []
};

function savedCheckpoint(id: string, text: string): WorkshopPersistedSessionV2 {
  const source = new WorkshopSessionService(() => now().getTime());
  source.setExcerpt({ text, source: { kind: 'manual' } });
  source.recordSessionMarker('start', 'Session started December 8, 2026.');
  return {
    schemaVersion: 2, sessionId: id, title: id,
    createdAt: now().toISOString(), updatedAt: now().toISOString(),
    temporal: new WorkshopSessionTimeService({ now }).exportState(),
    summary: { hostPersonaId: 'jill', participantPersonaIds: ['jill'], turnCount: 1, excerptWordCount: 1 },
    workshop: source.exportCommittedState(), conversations: []
  };
}

function rooms() {
  const fs = new MemoryFileSystem();
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const store = new WorkshopSessionStore(fs, workspace, log, now);
  const namedOwners = new WorkshopNamedSessionOwners();
  let nextId = 0;
  const mount = (roomId: string) => {
    const session = new WorkshopSessionService(() => now().getTime());
    const assistant = {
      exportWorkshopConversationArchive: jest.fn(() => []),
      importWorkshopConversationArchive: jest.fn(async () => []),
      discardConversation: jest.fn()
    } as unknown as AssistantToolService;
    const settings = workshopPromptSettingsFake();
    const roomStore = store.forRoom(roomId);
    const coordinator = new WorkshopSessionPersistenceCoordinator(
      session, assistant, settings, new WorkshopSessionTimeService({ now }), roomStore, WORKSHOP_NO_ROOM_SEED, log,
      { now, idFactory: () => `id-${++nextId}`, ensureAssistantReady: async () => undefined, roomId, namedOwners }
    );
    return { session, coordinator, store: roomStore };
  };
  return { fs, log, store, mount };
}

/** A room with a conversation, a to-do, an excerpt and a context file, never saved. */
function fillRoom(session: WorkshopSessionService): void {
  session.setExcerpt({ text: 'Alice was beginning to get very tired of sitting by her sister.', source: { kind: 'manual' } });
  session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'rabbit.md',
    content: 'The White Rabbit is late.', words: 5, sourceUri: 'file:///workspace/wonderland/rabbit.md', relativePath: 'rabbit.md' });
  session.beginPersonaMessage('seed', 'What should I fix?');
  const reply = session.completeRun('seed', 'Let the Rabbit enter sooner.', undefined, false, undefined,
    [{ key: 'finding-1', text: 'Let the White Rabbit enter sooner.', ordinal: 1 }])!;
  session.addTodoFromFinding(reply.id, 'finding-1');
}

describe('an Open keeps a displaced room with work under Unsaved Sessions (#74 U3)', () => {
  it('keeps an unsaved room in a fresh slot no tab owns, and reopening it there brings it back whole', async () => {
    const { store, mount, log } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    fillRoom(tab.session);
    tab.coordinator.markDirty('writer work');
    await tab.coordinator.flush();
    const before = tab.session.exportCommittedState();
    const identityBefore = tab.coordinator.openRoomIdentity().sessionId;
    expect(await store.listUnsavedRooms()).toEqual([]);

    await tab.coordinator.openNamed(saved.sessionId);
    expect(tab.session.getExcerpt()?.text).toBe('The Queen shouts.');

    const rows = await store.listUnsavedRooms();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ preview: 'Alice was beginning to get very tired of sitting by her sister.' });
    expect(rows[0].roomId).not.toBe(PRIMARY_WORKSHOP_ROOM_ID);

    const reopened = mount(rows[0].roomId);
    await reopened.coordinator.initialize();
    const after = reopened.session.exportCommittedState();
    expect(reopened.coordinator.openRoomIdentity().sessionId).toBe(identityBefore);
    expect(after.excerpt).toEqual(before.excerpt);
    expect(after.contextAttachments).toEqual(before.contextAttachments);
    expect(after.todos).toEqual(before.todos);
    // Every turn comes back; reopening may add its own "Session resumed" marker after them.
    expect(after.turns.slice(0, before.turns.length)).toEqual(before.turns);

    const lines = (log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line));
    expect(lines.some((line) => line.includes('Displaced room kept under Unsaved Sessions'))).toBe(true);
  });

  it('counts only an excerpt and context files as work, and keeps them', async () => {
    const { store, mount } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    tab.session.setExcerpt({ text: 'Down the rabbit hole.', source: { kind: 'manual' } });
    tab.session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'hole.md',
      content: 'It was very deep.', words: 4, sourceUri: 'file:///workspace/wonderland/hole.md', relativePath: 'hole.md' });
    tab.coordinator.markDirty('working set');
    await tab.coordinator.openNamed(saved.sessionId);
    expect((await store.listUnsavedRooms()).map((row) => row.preview)).toEqual(['Down the rabbit hole.']);
  });

  it('keeps a room whose only writer state is one the Open rule doesn\u2019t count, such as a persona switch (D6d)', async () => {
    const { store, mount } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    tab.session.selectPersona('agnes');
    tab.coordinator.markDirty('persona');
    await tab.coordinator.openNamed(saved.sessionId);
    expect(await store.listUnsavedRooms()).toHaveLength(1);
    expect(tab.session.getExcerpt()?.text).toBe('The Queen shouts.');
  });

  it('keeps nothing from a room that holds only the pinned files its seed installed (D6d)', async () => {
    const { store, mount } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    tab.session.addContextAttachment({ kind: 'file', origin: 'writer', label: 'alice.md', seeded: true,
      content: 'Alice is seven.', words: 3, sourceUri: 'file:///workspace/wonderland/alice.md', relativePath: 'alice.md' });
    tab.coordinator.markDirty('seeded');
    await tab.coordinator.openNamed(saved.sessionId);
    expect(await store.listUnsavedRooms()).toEqual([]);
  });

  it('keeps nothing from an empty room or a named session with nothing unsaved', async () => {
    const { store, mount } = rooms();
    const first = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const second = await store.saveNamed(savedCheckpoint('tea', 'The Hatter pours.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    await tab.coordinator.openNamed(first.sessionId);
    await tab.coordinator.openNamed(second.sessionId);
    expect(await store.listUnsavedRooms()).toEqual([]);
    expect(tab.session.getExcerpt()?.text).toBe('The Hatter pours.');
  });

  it('keeps no copy of a named room whose edits its autosave already wrote: the saved file holds them', async () => {
    const { store, mount } = rooms();
    const first = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const second = await store.saveNamed(savedCheckpoint('tea', 'The Hatter pours.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    await tab.coordinator.openNamed(first.sessionId);
    tab.session.setExcerpt({ text: 'The Queen shouts louder.', source: { kind: 'manual' } });
    tab.coordinator.markDirty('writer excerpt');
    await tab.coordinator.openNamed(second.sessionId);
    expect(await store.listUnsavedRooms()).toEqual([]);
    expect((await store.readNamed(first.sessionId))?.workshop.excerpt?.text).toBe('The Queen shouts louder.');
  });

  it('stops the Open, in words, when the room cannot be kept, and the room stays', async () => {
    const { store, mount, log } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    fillRoom(tab.session);
    tab.coordinator.markDirty('writer work');
    const identityBefore = tab.coordinator.openRoomIdentity();
    jest.spyOn(tab.store, 'keepClosedRoom').mockRejectedValue(new Error('disk full'));

    await expect(tab.coordinator.openNamed(saved.sessionId)).rejects.toBeInstanceOf(WorkshopDisplacedRoomNotKeptError);
    expect(tab.session.getExcerpt()?.text).toBe('Alice was beginning to get very tired of sitting by her sister.');
    expect(tab.session.getSnapshot().todos).toHaveLength(1);
    expect(tab.coordinator.openRoomIdentity()).toEqual(identityBefore);
    expect(await store.listUnsavedRooms()).toEqual([]);
    const lines = (log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line));
    expect(lines.some((line) => line.includes('Open stopped: the displaced room could not be kept (Error)'))).toBe(true);
    expect(lines.join('\n')).not.toContain('disk full');
  });

  it('logs ids and counts, never the room’s title or text', async () => {
    const { store, mount, log } = rooms();
    const saved = await store.saveNamed(savedCheckpoint('croquet', 'The Queen shouts.'));
    const tab = mount(PRIMARY_WORKSHOP_ROOM_ID);
    await tab.coordinator.initialize();
    fillRoom(tab.session);
    tab.coordinator.markDirty('writer work');
    await tab.coordinator.openNamed(saved.sessionId);
    const lines = (log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line))
      .filter((line) => line.includes('Displaced room'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/\(room=[0-9a-f-]{36}, turns=\d+, conversations=\d+\)$/);
    expect(lines[0]).not.toContain('Alice');
  });
});

describe('workshopRoomHoldsWork (#74 U4, on the host)', () => {
  it('is New’s rule: an untouched room holds none; an excerpt, context, to-dos or a conversation do', () => {
    const blank = savedCheckpoint('blank', 'x');
    const untouched: WorkshopPersistedSessionV2 = { ...blank, workshop: { ...blank.workshop, excerpt: undefined } };
    expect(workshopRoomHoldsWork(untouched)).toBe(false);
    expect(workshopRoomHoldsWork(blank)).toBe(true);
    const session = new WorkshopSessionService(() => now().getTime());
    session.recordSessionMarker('start', 'Session started December 8, 2026.');
    fillRoom(session);
    expect(workshopRoomHoldsWork({ ...blank, workshop: session.exportCommittedState() })).toBe(true);
  });
});
