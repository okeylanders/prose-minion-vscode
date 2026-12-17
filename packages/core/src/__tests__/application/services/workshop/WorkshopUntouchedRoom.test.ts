/**
 * An untouched Workshop tab leaves nothing behind (2.21 lane D; ADR
 * 2026-11-25 D6d).
 *
 * A fresh slot starts with the project's pinned context (ADR 2026-11-04 D2).
 * The seed marks those files `seeded`: they are the host's, not the writer's
 * work. A room that holds only them is empty, so closing its tab removes its
 * slot and an in-tab Open replaces it. The host's rule and the webview's
 * agree. *Alice*, with made-up paths and text.
 */
import { decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { hasWorkshopRoomWork, workshopRoomHoldsWork } from '@/application/services/workshop/WorkshopUnsavedRoom';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { workshopPastedTextInput } from '@/application/services/workshop/WorkshopPastedText';
import { isWorkshopWriterContextAttachment } from '@shared/utils/workshopRoomWork';
import { workshopOpenReplacesRoom, workshopRoomWork, workshopRoomWorkFacts } from '@utils/workshop/workshopRoomWork';
import { setupCoordinator } from './session/WorkshopCoordinatorHarness';
import { FolderFileSystem, seedHost } from './pinnedContext/pinnedContextSeedHost';
import type { WorkshopSessionPersistenceCoordinator, WorkshopSessionRecallScope } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';

const ROOM = '6f1c2a4e-1b7d-4c55-9a3e-5d2b8c9e0f11';
const OTHER_ROOM = '0b9d3c2a-7e41-4f6a-8c1d-2e5f9a7b3c44';

const NOTES = {
  kind: 'file' as const, origin: 'writer' as const, label: 'notes.md', content: 'Notes on the hole.', words: 4,
  sourceUri: 'file:///workspace/novel/Research/notes.md', relativePath: 'Research/notes.md'
};

async function pinnedRoom(options: { fileSystem?: FolderFileSystem; roomId?: string } = {}) {
  const fileSystem = options.fileSystem ?? new FolderFileSystem();
  const live: { coordinator?: WorkshopSessionPersistenceCoordinator } = {};
  const pinned = seedHost({
    fileSystem,
    scope: (): WorkshopSessionRecallScope => live.coordinator?.recallScope() ?? { available: false, reason: 'not-ready' }
  });
  pinned.write('Project/brief.md', 'A girl, a hole, a garden.');
  pinned.write('Characters/alice.md', 'Alice is seven.');
  pinned.write('Research/notes.md', 'Notes on the hole.');
  pinned.pin('Project/brief.md', 'Characters/alice.md');
  const harness = setupCoordinator({ roomSeed: pinned.seed, fileSystem, roomId: options.roomId ?? ROOM });
  live.coordinator = harness.coordinator;
  await harness.coordinator.initialize();
  await harness.coordinator.flush();
  return { ...harness, pinned, fileSystem };
}

/** The webview's verdict, from the state the host sends it. */
function webviewWork(session: WorkshopSessionService) {
  const state = session.getSnapshot();
  return workshopRoomWork(workshopRoomWorkFacts({
    hasHostConversation: state.participants.host.hasConversation,
    turns: state.turns,
    hiddenTurns: state.truncatedTurns,
    todos: state.todos,
    personaGuests: state.participants.personaGuests,
    excerpt: state.excerpt,
    shelvedExcerpt: state.shelvedExcerpt,
    contextAttachments: state.contextAttachments,
    pendingMessageAttachments: state.pendingMessageAttachments
  }));
}

/** Both sides' verdicts for the room as it stands, held together (D6d). */
async function verdicts(harness: Awaited<ReturnType<typeof pinnedRoom>>) {
  // A handler marks the room dirty after each change; these tests change the aggregate directly.
  harness.coordinator.markDirty('test');
  await harness.coordinator.flush();
  const checkpoint = (await harness.store.readCurrent())!;
  const host = workshopRoomHoldsWork(checkpoint);
  const webview = webviewWork(harness.session).holdsWork;
  expect(webview).toBe(host);
  // Whatever an Open keeps lists under Unsaved Sessions.
  if (host) { expect(hasWorkshopRoomWork(checkpoint)).toBe(true); }
  return { host, listed: hasWorkshopRoomWork(checkpoint), checkpoint };
}

const slotFiles = (fileSystem: FolderFileSystem, roomId: string) => [...fileSystem.files.keys()].filter(file => file.includes(roomId));

describe('an untouched room seeded with pinned context', () => {
  it('holds the pinned files, each marked seeded, and no work on either side', async () => {
    const harness = await pinnedRoom();
    const { host, listed, checkpoint } = await verdicts(harness);

    expect(checkpoint.workshop.contextAttachments.map(attachment => [attachment.label, attachment.seeded])).toEqual([
      ['brief.md', true], ['alice.md', true]
    ]);
    expect(harness.session.getSnapshot().contextAttachments.every(attachment => attachment.seeded === true)).toBe(true);
    expect(host).toBe(false);
    expect(listed).toBe(false);
  });

  it('reads as empty when its tab closes, and the close removes its slot and index, nothing else', async () => {
    const fileSystem = new FolderFileSystem();
    const other = await pinnedRoom({ fileSystem, roomId: OTHER_ROOM });
    other.session.addContextAttachment(NOTES);
    other.coordinator.markDirty('test');
    await other.coordinator.flush();
    const { coordinator, store } = await pinnedRoom({ fileSystem });
    expect(slotFiles(fileSystem, ROOM).length).toBeGreaterThan(0);

    expect(await coordinator.unsavedRoomStatus()).toBe('empty');
    const status = await store.roomCheckpointStatus(ROOM);
    expect(status?.status).toBe('empty');
    await store.deleteUnsavedRoom(ROOM, status!.revision, () => true, 'empty');

    expect(slotFiles(fileSystem, ROOM)).toEqual([]);
    expect(slotFiles(fileSystem, OTHER_ROOM).length).toBeGreaterThan(0);
    expect((await store.listUnsavedRooms()).map(row => row.roomId)).toEqual([OTHER_ROOM]);
  });

  it('is never listed under Unsaved Sessions', async () => {
    const { store } = await pinnedRoom();

    expect(await store.listUnsavedRooms()).toEqual([]);
  });

  it('is replaced in place by an in-tab Open', async () => {
    const { session } = await pinnedRoom();

    expect(workshopOpenReplacesRoom(webviewWork(session), {})).toBe(true);
  });

  it('a room with nothing pinned was already empty (the control)', async () => {
    const { session, coordinator } = setupCoordinator({ roomId: ROOM });
    await coordinator.initialize();

    expect(await coordinator.unsavedRoomStatus()).toBe('empty');
    expect(webviewWork(session).holdsWork).toBe(false);
  });
});

describe('what the writer does is work, on both sides', () => {
  it('a context file the writer added', async () => {
    const harness = await pinnedRoom();
    harness.session.addContextAttachment(NOTES);

    const { host } = await verdicts(harness);
    expect(host).toBe(true);
    expect(await harness.coordinator.unsavedRoomStatus()).toBe('unsaved');
    expect((await harness.store.listUnsavedRooms()).map(row => row.roomId)).toEqual([ROOM]);
    expect(workshopOpenReplacesRoom(webviewWork(harness.session), {})).toBe(false);
  });

  it('a pinned file the writer removed and added back themselves', async () => {
    const harness = await pinnedRoom();
    const brief = harness.session.getContextAttachments().find(attachment => attachment.label === 'brief.md')!;
    harness.session.removeContextAttachment(brief.id);
    const { id: _id, addedAt: _addedAt, seeded: _seeded, ...input } = brief;
    expect(harness.session.addContextAttachment(input).ok).toBe(true);

    expect((await verdicts(harness)).host).toBe(true);
  });

  it('a staged message attachment, which an in-tab Open would drop', async () => {
    const harness = await pinnedRoom();
    expect(harness.session.addMessageAttachment(workshopPastedTextInput('Alice wondered about the hole.')).ok).toBe(true);

    expect((await verdicts(harness)).host).toBe(true);
  });

  it('a model pin is kept at close, and an Open keeps the room before replacing it (close rule only)', async () => {
    const harness = await pinnedRoom();
    harness.session.setPinnedModel({ modelId: 'alice/looking-glass' });

    const { host, listed } = await verdicts(harness);
    expect(host).toBe(false);
    expect(listed).toBe(true);
    expect(await harness.coordinator.unsavedRoomStatus()).toBe('unsaved');
  });

  it('an excerpt the writer chose', async () => {
    const harness = await pinnedRoom();
    harness.session.setExcerpt({ text: 'Down, down, down.', source: { kind: 'manual' } });

    expect((await verdicts(harness)).host).toBe(true);
  });
});

describe('the seed mark stays with its file', () => {
  it('through a re-read and a moved file', async () => {
    const harness = await pinnedRoom();
    const [brief, alice] = harness.session.getContextAttachments();
    const refreshed = harness.session.refreshContextFileAttachments([
      { id: brief.id, content: 'A girl, a hole, a garden, a key.', words: 8, sourceUri: brief.sourceUri!, relativePath: brief.relativePath! },
      { id: alice.id, content: 'Alice is seven.', words: 3, sourceUri: 'file:///workspace/novel/People/alice.md', relativePath: 'People/alice.md' }
    ]);
    expect(refreshed.ok).toBe(true);

    expect(harness.session.getContextAttachments().map(attachment => attachment.seeded)).toEqual([true, true]);
    expect((await verdicts(harness)).host).toBe(false);
  });

  it('when the writer tries to add a seeded file again: refused as a duplicate, still seeded', async () => {
    const harness = await pinnedRoom();
    const [brief] = harness.session.getContextAttachments();
    const { id: _id, addedAt: _addedAt, seeded: _seeded, ...input } = brief;

    expect(harness.session.addContextAttachment(input)).toMatchObject({ ok: false, reason: 'duplicate' });
    expect((await verdicts(harness)).host).toBe(false);
  });

  it('across a reload of the slot', async () => {
    const first = await pinnedRoom();
    const reopened = await pinnedRoom({ fileSystem: first.fileSystem });

    expect(reopened.pinned.seed.takeFirstRoomReport()).toBeUndefined();
    expect(reopened.session.getContextAttachments().map(attachment => attachment.seeded)).toEqual([true, true]);
    expect(await reopened.coordinator.unsavedRoomStatus()).toBe('empty');
  });

  it('through New’s top-up, while a carried writer file stays the writer’s', async () => {
    const harness = await pinnedRoom();
    await harness.coordinator.resetSession({ start: 'carry' });
    expect((await verdicts(harness)).host).toBe(false);

    harness.session.addContextAttachment(NOTES);
    await harness.coordinator.resetSession({ start: 'carry' });
    expect(harness.session.getContextAttachments().map(attachment => [attachment.label, attachment.seeded])).toEqual([
      ['brief.md', true], ['alice.md', true], ['notes.md', undefined]
    ]);
    expect((await verdicts(harness)).host).toBe(true);
  });
});

describe('New marks the carried files that are pinned', () => {
  it('a carried pinned file with no mark, as a pre-2.21 checkpoint holds, becomes seeded at New', async () => {
    const harness = await pinnedRoom();
    // A pre-2.21 room: the same pinned files, unmarked.
    for (const attachment of harness.session.getContextAttachments()) {
      harness.session.removeContextAttachment(attachment.id);
      const { id: _id, addedAt: _addedAt, seeded: _seeded, ...input } = attachment;
      harness.session.addContextAttachment(input);
    }
    expect((await verdicts(harness)).host).toBe(true);

    await harness.coordinator.resetSession({ start: 'carry' });

    expect(harness.session.getContextAttachments().map(attachment => attachment.seeded)).toEqual([true, true]);
    expect((await verdicts(harness)).host).toBe(false);
  });

  it('a writer file that is now pinned is the seed\u2019s after New; mid-room nothing re-marks it', async () => {
    const harness = await pinnedRoom();
    harness.session.addContextAttachment(NOTES);
    harness.pinned.pin('Project/brief.md', 'Characters/alice.md', 'Research/notes.md');
    expect((await verdicts(harness)).host).toBe(true);

    await harness.coordinator.resetSession({ start: 'carry' });

    expect(harness.session.getContextAttachments().map(attachment => [attachment.label, attachment.seeded])).toEqual([
      ['brief.md', true], ['alice.md', true], ['notes.md', true]
    ]);
    expect((await verdicts(harness)).host).toBe(false);
  });
});

describe('checkpoints from before 2.21 (the stated limit)', () => {
  const text = JSON.stringify(require('../../../fixtures/workshop-session-v2-before-context-tally.json'));

  it('read byte for byte, with no seeded key, and their context files still count as work', () => {
    expect(text).not.toContain('"seeded"');
    expect(JSON.stringify(parseWorkshopPersistedSession(JSON.parse(text)))).toBe(text);
    const session = decodeWorkshopPersistedSessionCheckpoint(JSON.parse(text)).session;
    expect(session.workshop.contextAttachments.length).toBeGreaterThan(0);
    expect(session.workshop.contextAttachments.every(isWorkshopWriterContextAttachment)).toBe(true);

    const contextOnly = { ...session, conversations: [], workshop: {
      ...session.workshop, turns: [], todos: [], excerpt: undefined, shelvedExcerpt: undefined,
      participants: { ...session.workshop.participants, host: { ...session.workshop.participants.host, conversationKey: undefined } }
    } };
    expect(workshopRoomHoldsWork(contextOnly as typeof session)).toBe(true);
  });

  it('refuses a seeded key that is not true', () => {
    const session = JSON.parse(text);
    session.workshop.contextAttachments[0].seeded = false;
    expect(() => parseWorkshopPersistedSession(session)).toThrow(/seeded/);
  });
});
