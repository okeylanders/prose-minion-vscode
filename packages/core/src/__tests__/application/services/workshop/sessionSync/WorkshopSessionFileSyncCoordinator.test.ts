/**
 * The coordinator's check of the file a tab follows (ADR 2026-12-09 D3, D4),
 * over the real store and an in-memory workspace. "Another window" is a
 * second store on the same files. Made-up *Alice* sessions.
 *
 * - A clean tab loads its named file, or its rolling slot, when another
 *   writer changed it; a fully autosaved unnamed tab is clean (Astra P2-1).
 * - The tab's own writes never read as a change, a write in flight included.
 * - Expected absence is unchanged: a fresh Branch's slot (Astra P2-3).
 * - A tab with unwritten work is dirty and loads nothing; a named file the
 *   tab had read and is now gone is removed.
 */

import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator, harnessNow } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';

const BRANCH_ROOM = '6c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

function savedAlice(): WorkshopPersistedSessionV2 {
  const scripted = new ScriptedWorkshopRoom().start();
  scripted.hostMessage('Who is late?');
  return scriptedCheckpoint('alice-session', scripted);
}

async function openedAlice() {
  const room = setupCoordinator();
  const saved = savedAlice();
  await room.store.saveNamed(saved);
  await room.coordinator.initialize();
  await room.coordinator.openNamed('alice-session');
  const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
  return { ...room, saved, otherWindow };
}

/** Another writer's edit of a checkpoint: its title moves, so the content is no longer the tab's. */
const editedElsewhere = (session: WorkshopPersistedSessionV2): WorkshopPersistedSessionV2 =>
  ({ ...session, title: 'Alice at the tea party', updatedAt: '2026-09-30T13:00:00.000Z' });

describe('the coordinator follows the file its tab follows (ADR 2026-12-09)', () => {
  it('names the named session\'s file for a named room and the rolling slot for an unnamed one', async () => {
    const { coordinator, store } = await openedAlice();
    const named = coordinator.followedSessionFileName();
    expect(named).toBe(store.namedFileNameOf('alice-session'));
    expect(named).toMatch(/\.json$/);
    const unnamed = setupCoordinator();
    await unnamed.coordinator.initialize();
    expect(unnamed.coordinator.followedSessionFileName()).toBe('current.json');
  });

  it('loads a named file another window changed into a clean tab', async () => {
    const { coordinator, session, otherWindow, saved } = await openedAlice();
    const onDisk = (await otherWindow.readNamed('alice-session'))!;
    await otherWindow.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);
    const revisionBefore = session.readRoomRevision();

    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
    expect(session.readRoomRevision()).not.toBe(revisionBefore);
    expect(saved.title).not.toBe('Alice at the tea party');
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('reads the tab\'s own autosave as unchanged, a write still in flight included', async () => {
    const { coordinator, session } = await openedAlice();
    session.setExcerpt({ text: 'Alice followed the rabbit.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    // Not flushed: the check waits for the write in flight before it reads.
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
    await coordinator.flush();
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('loads a rolling slot another window changed into a fully autosaved unnamed tab (Astra P2-1)', async () => {
    const room = setupCoordinator();
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');

    const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
    const slot = (await otherWindow.readCurrent())!;
    await otherWindow.writeCurrent(editedElsewhere(slot));

    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(room.coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
    // The reload adopted the slot's bytes: the tab's next write is no conflict.
    room.session.setExcerpt({ text: 'The rabbit ran on.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    expect((await otherWindow.forRoom('legacy').readCurrent())!.workshop.excerpt?.text).toBe('The rabbit ran on.');
  });

  it('reads a fresh Branch\'s absent slot as unchanged (Astra P2-3)', async () => {
    const source = await openedAlice();
    const branch = setupCoordinator({ fileSystem: source.fs, roomId: BRANCH_ROOM });
    await branch.coordinator.installBranch({ ...source.saved, sessionId: 'alice-branch', title: 'Alice (branch)' });
    expect(branch.coordinator.followedSessionFileName()).toBe(`current-${BRANCH_ROOM}.json`);
    await expect(branch.coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('loads nothing into a tab whose work its file doesn\'t hold', async () => {
    const { coordinator, session, otherWindow } = await openedAlice();
    const onDisk = (await otherWindow.readNamed('alice-session'))!;
    await otherWindow.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);
    // The tab's own edit meets the changed file: its save is refused, so its revision stays unwritten.
    session.setExcerpt({ text: 'Alice wrote a note.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    await coordinator.flush();
    const revisionBefore = session.readRoomRevision();

    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('dirty');
    expect(session.readRoomRevision()).toBe(revisionBefore);
    expect(session.getExcerpt()?.text).toBe('Alice wrote a note.');
  });

  it('reads a named file the tab had accepted and is now gone as removed, never recreating it', async () => {
    const { coordinator, fs, store } = await openedAlice();
    const fileName = store.namedFileNameOf('alice-session')!;
    const filePath = [...fs.files.keys()].find((key) => key.endsWith(`/${fileName}`))!;
    await fs.delete(filePath);

    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('removed');
    expect(fs.files.has(filePath)).toBe(false);
  });
});
