/**
 * A dirty tab's banner and a removed file's banner (ADR 2026-12-09 D5, D7),
 * over the real store and an in-memory workspace. "Another window" is a
 * second store, or a second coordinator, on the same files. Made-up *Alice*
 * sessions.
 *
 * - A dirty tab keeps its work in its recovery session before the banner
 *   shows; the file on disk is untouched.
 * - Reload loads the file; the recovery session stays.
 * - Save mine as a copy goes on as the recovery session and never writes the
 *   synced file. A rolling slot's synced version is first kept whole in a
 *   fresh slot.
 * - Save again writes the session back at its own file, and two windows
 *   choosing it at once leave one file for the id.
 * - Close ends the link to the gone file and writes nothing in its place.
 * - A choice the banner doesn't offer, or with no banner up, is stale.
 */

import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator, harnessNow } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import type { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';

const SECOND_ROOM = '7d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f5a';
const SESSIONS = '/workspace/novel/prose-minion/sessions';

function savedAlice(): WorkshopPersistedSessionV2 {
  const scripted = new ScriptedWorkshopRoom().start();
  scripted.hostMessage('Who is late?');
  return scriptedCheckpoint('alice-session', scripted);
}

const editedElsewhere = (session: WorkshopPersistedSessionV2): WorkshopPersistedSessionV2 =>
  ({ ...session, title: 'Alice at the tea party', updatedAt: '2026-09-30T13:00:00.000Z' });

/** Every session file on disk, decoded, by file name: index files, locks and staging aside. */
function sessionFiles(fs: MemoryFileSystem): Array<{ name: string; session: WorkshopPersistedSessionV2 }> {
  return [...fs.files.entries()]
    .filter(([path]) => path.startsWith(`${SESSIONS}/`) && path.endsWith('.json') && !path.endsWith('.summary.json')
      && !path.slice(SESSIONS.length + 1).includes('/') && !path.slice(SESSIONS.length + 1).startsWith('.'))
    .map(([path, bytes]) => ({ name: path.slice(SESSIONS.length + 1), session: JSON.parse(new TextDecoder().decode(bytes)) }));
}

/** The named session files (rolling slots aside) that hold a session id. */
const namedFilesOf = (fs: MemoryFileSystem, sessionId: string): string[] => sessionFiles(fs)
  .filter((file) => file.session.sessionId === sessionId && !file.name.startsWith('current')).map((file) => file.name);

async function openedAlice() {
  const room = setupCoordinator();
  const saved = savedAlice();
  await room.store.saveNamed(saved);
  await room.coordinator.initialize();
  await room.coordinator.openNamed('alice-session');
  const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
  return { ...room, saved, otherWindow };
}

/** Alice open in a tab whose own edit met another window's save of the same file. */
async function dirtyAlice() {
  const room = await openedAlice();
  const onDisk = (await room.otherWindow.readNamed('alice-session'))!;
  await room.otherWindow.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);
  room.session.setExcerpt({ text: 'Alice wrote a note.', source: { kind: 'manual' } });
  room.coordinator.markDirty('writer excerpt');
  await room.coordinator.flush();
  await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('dirty');
  return room;
}

/** An unnamed tab whose own edit met another window's write of its rolling slot. */
async function dirtySlot() {
  const room = setupCoordinator();
  await room.coordinator.initialize();
  room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
  room.coordinator.markDirty('writer excerpt');
  await room.coordinator.flush();
  const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
  const slot = (await otherWindow.readCurrent())!;
  await otherWindow.writeCurrent(editedElsewhere(slot));
  room.session.setExcerpt({ text: 'Alice wrote a note.', source: { kind: 'manual' } });
  room.coordinator.markDirty('writer excerpt');
  await room.coordinator.flush();
  await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('dirty');
  return { ...room, otherWindow };
}

/** The recovery title a changed banner names. */
function keptTitle(coordinator: { sessionFileBanner(): { state: 'changed'; recoveryTitle: string } | { state: 'removed' } | undefined }): string | undefined {
  const banner = coordinator.sessionFileBanner();
  return banner?.state === 'changed' ? banner.recoveryTitle : undefined;
}

async function removedAlice() {
  const room = await openedAlice();
  const fileName = room.store.namedFileNameOf('alice-session')!;
  const filePath = `${SESSIONS}/${fileName}`;
  await room.fs.delete(filePath);
  await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('removed');
  return { ...room, fileName, filePath };
}

describe('a dirty tab asks, and its work is already safe (ADR 2026-12-09 D5)', () => {
  it('keeps the tab\'s work in its recovery session before the banner shows, and leaves the file on disk as written', async () => {
    const { coordinator, store, otherWindow } = await dirtyAlice();
    const banner = coordinator.sessionFileBanner();
    expect(banner).toEqual({ state: 'changed', recoveryTitle: expect.stringContaining('(local recovery)') });
    const kept = (await store.list()).sessions.find((row) => row.title === keptTitle(coordinator));
    expect((await store.readNamed(kept!.sessionId))!.workshop.excerpt?.text).toBe('Alice wrote a note.');
    expect((await otherWindow.readNamed('alice-session'))!.title).toBe('Alice at the tea party');
  });

  it('Reload loads the file on disk; the recovery session stays in Sessions', async () => {
    const { coordinator, session, store } = await dirtyAlice();
    const recoveryTitle = keptTitle(coordinator);

    await expect(coordinator.resolveSessionFileBanner('reload')).resolves.toBe('done');
    expect(coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
    expect(session.getExcerpt()?.text).not.toBe('Alice wrote a note.');
    expect(coordinator.sessionFileBanner()).toBeUndefined();
    expect((await store.list()).sessions.some((row) => row.title === recoveryTitle)).toBe(true);
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('Save mine as a copy goes on as the recovery session and never writes the synced file', async () => {
    const { coordinator, session, store, otherWindow } = await dirtyAlice();
    const recoveryTitle = keptTitle(coordinator);
    const syncedBefore = await otherWindow.readNamed('alice-session');

    await expect(coordinator.resolveSessionFileBanner('keep-mine')).resolves.toBe('done');
    const identity = coordinator.openRoomIdentity();
    expect(identity.title).toBe(recoveryTitle);
    expect(identity.sessionId).not.toBe('alice-session');
    expect(coordinator.sessionFileBanner()).toBeUndefined();
    expect(coordinator.followedSessionFileName()).toBe(store.namedFileNameOf(identity.sessionId));

    session.setExcerpt({ text: 'Alice wrote a second note.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    await coordinator.flush();
    expect((await store.readNamed(identity.sessionId))!.workshop.excerpt?.text).toBe('Alice wrote a second note.');
    expect(await otherWindow.readNamed('alice-session')).toEqual(syncedBefore);
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('Save mine as a copy keeps a rolling slot\'s synced version whole in a fresh slot first', async () => {
    const { coordinator, fs } = await dirtySlot();
    const recoveryTitle = keptTitle(coordinator);

    await expect(coordinator.resolveSessionFileBanner('keep-mine')).resolves.toBe('done');
    await coordinator.flush();
    const files = sessionFiles(fs);
    // The other window's version, whole, in an Unsaved Session of its own.
    const fresh = files.find((file) => /^current-.+\.json$/.test(file.name) && file.session.title === 'Alice at the tea party');
    expect(fresh?.session.workshop.excerpt?.text).toBe('The rabbit checked its watch.');
    // The tab's version, as its named session, mirrored into its own slot.
    expect(files.find((file) => file.session.title === recoveryTitle && !file.name.startsWith('current'))
      ?.session.workshop.excerpt?.text).toBe('Alice wrote a note.');
    expect(files.find((file) => file.name === 'current.json')?.session.workshop.excerpt?.text).toBe('Alice wrote a note.');
  });

  it('starts a check on a refused save, and reads the save status as unsaved, not an error, while the banner shows', async () => {
    const { coordinator, session, otherWindow } = await openedAlice();
    const suspect = jest.fn();
    coordinator.addSessionFileSuspectListener(suspect);
    const statuses: string[] = [];
    coordinator.addSessionSaveStatusListener((event) => statuses.push(event.status));
    const onDisk = (await otherWindow.readNamed('alice-session'))!;
    await otherWindow.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);

    session.setExcerpt({ text: 'Alice wrote a note.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    await coordinator.flush();
    // Each refusal tells the sync, which runs one check for however many it hears.
    expect(suspect).toHaveBeenCalled();
    expect(statuses.at(-1)).toBe('error');
    const heard = suspect.mock.calls.length;

    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('dirty');
    session.setExcerpt({ text: 'Alice wrote a second note.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    await coordinator.flush();
    expect(suspect.mock.calls.length).toBeGreaterThan(heard);
    expect(statuses.at(-1)).toBe('unsaved');
  });

  it('answers stale for a choice the banner does not offer, or with no banner up', async () => {
    const { coordinator } = await dirtyAlice();
    await expect(coordinator.resolveSessionFileBanner('save-again')).resolves.toBe('stale');
    await expect(coordinator.resolveSessionFileBanner('close')).resolves.toBe('stale');
    const clean = await openedAlice();
    await expect(clean.coordinator.resolveSessionFileBanner('reload')).resolves.toBe('stale');
  });
});

describe('a removed file asks (ADR 2026-12-09 D7)', () => {
  it('Save again writes the session back at its own file', async () => {
    const { coordinator, fs, fileName, filePath } = await removedAlice();
    expect(coordinator.sessionFileBanner()).toEqual({ state: 'removed' });

    await expect(coordinator.resolveSessionFileBanner('save-again')).resolves.toBe('done');
    expect(fs.files.has(filePath)).toBe(true);
    // One named file for the id, at its own name; the rolling slot holds its mirror.
    expect(namedFilesOf(fs, 'alice-session')).toEqual([fileName]);
    expect(coordinator.sessionFileBanner()).toBeUndefined();
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });

  it('leaves one file for the session when two windows choose Save again at once', async () => {
    const left = await openedAlice();
    const right = setupCoordinator({ fileSystem: left.fs, roomId: SECOND_ROOM });
    await right.coordinator.initialize();
    await right.coordinator.openNamed('alice-session');
    const filePath = `${SESSIONS}/${left.store.namedFileNameOf('alice-session')}`;
    await left.fs.delete(filePath);
    await expect(left.coordinator.syncFollowedSessionFile()).resolves.toBe('removed');
    await expect(right.coordinator.syncFollowedSessionFile()).resolves.toBe('removed');

    const outcomes = await Promise.all([
      left.coordinator.resolveSessionFileBanner('save-again'),
      right.coordinator.resolveSessionFileBanner('save-again')
    ]);
    expect(outcomes.filter((outcome) => outcome === 'done')).toHaveLength(1);
    // The loser met the winner's lock, or the file it published: never a second copy.
    const loser = outcomes[0] === 'done' ? right : left;
    expect(['busy', 'stale']).toContain(outcomes[0] === 'done' ? outcomes[1] : outcomes[0]);
    expect(namedFilesOf(left.fs, 'alice-session')).toEqual([left.store.namedFileNameOf('alice-session')]);
    // Pressed again, it finds the file present, and reads it as present.
    await expect(loser.coordinator.resolveSessionFileBanner('save-again')).resolves.toBe('stale');
    expect(namedFilesOf(left.fs, 'alice-session')).toHaveLength(1);
    await expect(loser.coordinator.syncFollowedSessionFile()).resolves.not.toBe('removed');
  });

  it('Close ends the link to the gone file and writes nothing in its place', async () => {
    const { coordinator, fs, filePath } = await removedAlice();

    await expect(coordinator.resolveSessionFileBanner('close')).resolves.toBe('done');
    expect(coordinator.sessionFileBanner()).toBeUndefined();
    expect(coordinator.followedSessionFileName()).toBe('current.json');
    await coordinator.flush();
    expect(fs.files.has(filePath)).toBe(false);
    expect(sessionFiles(fs).filter((file) => file.session.sessionId === 'alice-session').map((file) => file.name)).toEqual(['current.json']);
  });

  it('Close keeps an unnamed room with work as an Unsaved Session in a fresh slot, never writing the gone slot back', async () => {
    const room = setupCoordinator();
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    await room.fs.delete(`${SESSIONS}/current.json`);
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('removed');

    await expect(room.coordinator.resolveSessionFileBanner('close')).resolves.toBe('done');
    await room.coordinator.flushForClose();
    const files = sessionFiles(room.fs);
    expect(files.some((file) => file.name === 'current.json')).toBe(false);
    expect(files.filter((file) => /^current-.+\.json$/.test(file.name)).map((file) => file.session.workshop.excerpt?.text))
      .toEqual(['The rabbit checked its watch.']);
  });

  it('Save again writes a removed rolling slot back expecting it absent', async () => {
    const room = setupCoordinator();
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    await room.fs.delete(`${SESSIONS}/current.json`);
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('removed');

    await expect(room.coordinator.resolveSessionFileBanner('save-again')).resolves.toBe('done');
    expect(sessionFiles(room.fs).find((file) => file.name === 'current.json')?.session.workshop.excerpt?.text)
      .toBe('The rabbit checked its watch.');
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('unchanged');
  });
});

describe('the load check (ADR 2026-12-09 D6)', () => {
  it('reloads a clean unnamed tab whose slot changed while no watch reached it, and raises the banner for a dirty one', async () => {
    const room = setupCoordinator();
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
    await otherWindow.writeCurrent(editedElsewhere((await otherWindow.readCurrent())!));

    await expect(room.coordinator.refreshNamedSession()).resolves.toBe(true);
    expect(room.coordinator.openRoomIdentity().title).toBe('Alice at the tea party');

    const dirty = await dirtySlot();
    await dirty.otherWindow.writeCurrent(editedElsewhere((await dirty.otherWindow.readCurrent())!));
    await dirty.coordinator.refreshNamedSession();
    expect(dirty.coordinator.sessionFileBanner()?.state).toBe('changed');
  });
});
