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
 * - A check queued behind a held write, with an autosave queued behind it,
 *   lets both settle (PR #438 Astra P2-1).
 * - A slot naming a saved session keeps its own newer work as a recovery
 *   session before the mirror replaces it, and loads nothing when that keep
 *   fails (PR #438 Astra P2-2).
 */

import * as path from 'path';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator, harnessNow } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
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

/** Writes wait while held, as a slow disk's would. */
class HeldWriteFileSystem extends MemoryFileSystem {
  private gate?: Promise<void>;
  private open?: () => void;
  hold(): void { this.gate = new Promise((resolve) => { this.open = resolve; }); }
  release(): void { this.open?.(); this.gate = undefined; }
  override async writeFile(filePath: string, data: Uint8Array): Promise<void> {
    await this.gate;
    return super.writeFile(filePath, data);
  }
}

function settlesWithin<T>(work: Promise<T>, milliseconds = 1000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stalled = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('stalled')), milliseconds); });
  return Promise.race([work, stalled]).finally(() => clearTimeout(timer));
}

/** Alice's saved session, and the same session with a turn more, as another window's slot would hold it. */
function aliceAndALaterSlot() {
  const saved = savedAlice();
  const scripted = new ScriptedWorkshopRoom().start();
  scripted.hostMessage('Who is late?');
  scripted.hostMessage('Why the watch?');
  const later = { ...scriptedCheckpoint('alice-session', scripted), title: saved.title };
  return { saved, later };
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

  it('holds a clean reload while a hold stands, the load check\'s too, and loads once it lets go (D6)', async () => {
    const { coordinator, session, otherWindow } = await openedAlice();
    let held = true;
    coordinator.addReloadHold(() => held);
    const onDisk = (await otherWindow.readNamed('alice-session'))!;
    await otherWindow.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);
    const revisionBefore = session.readRoomRevision();

    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('held');
    await expect(coordinator.refreshNamedSession()).resolves.toBe(false);
    expect(session.readRoomRevision()).toBe(revisionBefore);
    expect(coordinator.openRoomIdentity().title).not.toBe('Alice at the tea party');
    expect(coordinator.sessionFileWaiting()).toBe(true);
    expect(coordinator.sessionFileBanner()).toBeUndefined();

    held = false;
    await expect(coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
    expect(coordinator.sessionFileWaiting()).toBe(false);
  });

  it('holds a clean rolling slot\'s reload too, and lets it go when the hold is released (D6)', async () => {
    const room = setupCoordinator();
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    const release = room.coordinator.addReloadHold(() => true);
    const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
    await otherWindow.writeCurrent(editedElsewhere((await otherWindow.readCurrent())!));

    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('held');
    expect(room.coordinator.sessionFileWaiting()).toBe(true);
    release();
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(room.coordinator.sessionFileWaiting()).toBe(false);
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

  it('accepts as its own only the bytes its own write landed, never another writer\'s in this window (PR #445 P3-3)', async () => {
    /** While the tab's autosave writes its search index, another writer on the same store rewrites the session file. */
    class IndexWriteHook extends MemoryFileSystem {
      during?: () => Promise<void>;
      override async writeFile(filePath: string, data: Uint8Array): Promise<void> {
        const during = filePath.includes('.summary.json') ? this.during : undefined;
        if (during) {
          this.during = undefined;
          await during();
        }
        return super.writeFile(filePath, data);
      }
    }
    const fs = new IndexWriteHook();
    const room = setupCoordinator({ fileSystem: fs });
    await room.store.saveNamed(savedAlice());
    await room.coordinator.initialize();
    await room.coordinator.openNamed('alice-session');
    await room.coordinator.flush();

    fs.during = async () => {
      const onDisk = (await room.store.readNamed('alice-session'))!;
      await room.store.updateNamed('alice-session', editedElsewhere(onDisk), onDisk);
    };
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    expect(fs.during).toBeUndefined();

    // The other writer's bytes are a change: the clean tab loads them, never reads them as its own.
    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(room.coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
  });

  it('reads a slot another writer moved aside between its two reads as busy, never removed (PR #445 P3-4)', async () => {
    /** On the second read of the slot (the decode read), another writer has claimed it: moved aside under its lock. */
    class ClaimedBetweenReads extends MemoryFileSystem {
      slot?: string;
      private reads = 0;
      override async readFile(filePath: string): Promise<Uint8Array> {
        if (filePath === this.slot && ++this.reads === 2) {
          const lock = path.join(path.dirname(filePath), `.${path.basename(filePath)}.lock`);
          this.files.set(path.join(lock, 'owner-other.json'), new TextEncoder().encode(JSON.stringify({ token: 'other', at: harnessNow().getTime() })));
          this.files.delete(filePath);
        }
        return super.readFile(filePath);
      }
    }
    const fs = new ClaimedBetweenReads();
    const room = setupCoordinator({ fileSystem: fs });
    await room.coordinator.initialize();
    room.session.setExcerpt({ text: 'The rabbit checked its watch.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    await room.coordinator.flush();
    const otherWindow = new WorkshopSessionStore(fs, room.workspace, room.log, harnessNow);
    await otherWindow.writeCurrent(editedElsewhere((await otherWindow.readCurrent())!));

    fs.slot = [...fs.files.keys()].find((key) => key.endsWith('/current.json'));
    await expect(room.store.readRollingForSync()).resolves.toEqual({ state: 'busy' });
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

  it('lets a check queued behind a held write, and an autosave queued behind the check, both settle (Astra P2-1)', async () => {
    const fs = new HeldWriteFileSystem();
    const room = setupCoordinator({ fileSystem: fs });
    await room.coordinator.initialize();
    fs.hold();
    room.session.setExcerpt({ text: 'Alice followed the rabbit.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    const check = room.coordinator.syncFollowedSessionFile();
    room.session.setExcerpt({ text: 'Alice fell a long way.', source: { kind: 'manual' } });
    room.coordinator.markDirty('writer excerpt');
    fs.release();

    await expect(settlesWithin(check)).resolves.toBe('unchanged');
    await settlesWithin(room.coordinator.flush());
    expect((await room.store.readCurrent())!.workshop.excerpt?.text).toBe('Alice fell a long way.');
  });

  it('keeps a slot\'s newer work as a recovery session before mirroring its saved session over it (Astra P2-2)', async () => {
    const room = setupCoordinator();
    const { saved, later } = aliceAndALaterSlot();
    await room.store.saveNamed(saved);
    await room.coordinator.initialize();
    await room.coordinator.flush();
    const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
    await otherWindow.readCurrent();
    await otherWindow.writeCurrent(later);

    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('reloaded');
    expect(room.coordinator.openRoomIdentity().sessionId).toBe('alice-session');
    expect(room.session.exportCommittedState().turns).toHaveLength(saved.workshop.turns.length);
    const kept = (await room.store.list()).sessions.find((row) => row.title === `${saved.title} (local recovery)`);
    expect(kept).toBeDefined();
    expect((await room.store.readNamed(kept!.sessionId))!.workshop.turns).toHaveLength(later.workshop.turns.length);
    expect(room.coordinator.consumeRecoveryNotices().map((notice) => notice.code)).toEqual(['local-session-preserved']);
  });

  it('loads nothing, and leaves the slot as written, when that keep fails (Astra P2-2)', async () => {
    const room = setupCoordinator();
    const { saved, later } = aliceAndALaterSlot();
    await room.store.saveNamed(saved);
    await room.coordinator.initialize();
    await room.coordinator.flush();
    const before = room.coordinator.openRoomIdentity().sessionId;
    const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
    await otherWindow.readCurrent();
    await otherWindow.writeCurrent(later);
    jest.spyOn(room.store, 'saveNamed').mockRejectedValueOnce(new Error('EIO'));

    await expect(room.coordinator.syncFollowedSessionFile()).resolves.toBe('failed');
    expect(room.coordinator.openRoomIdentity().sessionId).toBe(before);
    expect((await otherWindow.readCurrent())!.workshop.turns).toHaveLength(later.workshop.turns.length);
  });
});
