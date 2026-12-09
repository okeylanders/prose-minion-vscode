/**
 * A tab follows its session file, end to end (ADR 2026-12-09 D2–D4; #72's
 * criteria "a changed file reloads a clean tab" and "own writes never reload"),
 * with a fake watcher and fake timers over the real store, coordinator, window
 * watch and handler. "Another window" is a second store on the same files.
 * Made-up *Alice* sessions.
 */

import { FakeFileWatcher } from '@/__tests__/mocks/fakeFileWatcher';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { HARNESS_ROOT, harnessNow, scriptedCheckpoint, setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS, WorkshopSessionFileWatch } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import { WorkshopSessionFileSyncHandler } from '@handlers/domain/workshop/WorkshopSessionFileSyncHandler';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { MessageType } from '@messages';

const SESSIONS = `${HARNESS_ROOT}/prose-minion/sessions`;

async function tabFollowingAlice() {
  const room = setupCoordinator();
  const scripted = new ScriptedWorkshopRoom().start();
  scripted.hostMessage('Who is late?');
  await room.store.saveNamed(scriptedCheckpoint('alice-session', scripted));
  await room.coordinator.initialize();
  await room.coordinator.openNamed('alice-session');

  const watcher = new FakeFileWatcher();
  const watch = new WorkshopSessionFileWatch(watcher, () => SESSIONS, room.log);
  watch.start();
  const posted: Array<{ type: MessageType; payload?: { state?: string } }> = [];
  const postSessionState = jest.fn(() => posted.push({ type: MessageType.WORKSHOP_SESSION_STATE }));
  const handler = new WorkshopSessionFileSyncHandler({
    room: room.coordinator, watch, session: room.session, runActive: () => false, postSessionState, postRecoveryNotices: jest.fn()
  }, (async (message: never) => { posted.push(message); }) as never, room.log);
  const fileName = room.coordinator.followedSessionFileName()!;
  const otherWindow = new WorkshopSessionStore(room.fs, room.workspace, room.log, harnessNow);
  const settle = async () => {
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS);
    for (let i = 0; i < 40; i += 1) { await Promise.resolve(); }
    await room.coordinator.waitForSessionOperations();
    for (let i = 0; i < 10; i += 1) { await Promise.resolve(); }
  };
  return { ...room, watcher, watch, handler, posted, fileName, otherWindow, settle };
}

describe('a tab follows its session file on disk, end to end', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
  afterEach(() => jest.useRealTimers());

  it('reloads a clean tab when another window changes its file, telling it reloading, state, reloaded', async () => {
    const tab = await tabFollowingAlice();
    const onDisk = (await tab.otherWindow.readNamed('alice-session'))!;
    await tab.otherWindow.updateNamed('alice-session', { ...onDisk, title: 'Alice at the tea party', updatedAt: '2026-09-30T13:00:00.000Z' }, onDisk);
    tab.watcher.fire('changed', `${SESSIONS}/${tab.fileName}`);
    await tab.settle();

    expect(tab.posted.map((message) => message.payload?.state ?? message.type)).toEqual(['reloading', MessageType.WORKSHOP_SESSION_STATE, 'reloaded']);
    expect(tab.coordinator.openRoomIdentity().title).toBe('Alice at the tea party');
    tab.handler.dispose();
    tab.watch.dispose();
  });

  it('reloads nothing when the change is the tab\'s own autosave', async () => {
    const tab = await tabFollowingAlice();
    tab.session.setExcerpt({ text: 'Alice followed the rabbit.', source: { kind: 'manual' } });
    tab.coordinator.markDirty('writer excerpt');
    // The watcher fires while the tab's own write is still in flight, and again after it lands.
    tab.watcher.fire('changed', `${SESSIONS}/${tab.fileName}`);
    await tab.coordinator.flush();
    tab.watcher.fire('changed', `${SESSIONS}/${tab.fileName}`);
    await tab.settle();

    expect(tab.posted).toEqual([]);
    expect(tab.session.getExcerpt()?.text).toBe('Alice followed the rabbit.');
    tab.handler.dispose();
    tab.watch.dispose();
  });

  it('reloads nothing for another session\'s file or an index beside it', async () => {
    const tab = await tabFollowingAlice();
    tab.watcher.fire('changed', `${SESSIONS}/rabbit-hole.json`);
    tab.watcher.fire('changed', `${SESSIONS}/${tab.fileName.replace(/\.json$/, '.summary.json')}`);
    await tab.settle();
    expect(tab.posted).toEqual([]);
    tab.handler.dispose();
    tab.watch.dispose();
  });
});
