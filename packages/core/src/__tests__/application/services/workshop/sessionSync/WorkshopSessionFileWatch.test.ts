/**
 * The window's watch on the sessions folder (ADR 2026-12-09 D2): one
 * subscription, debounced per file name, fanned out to the room that follows
 * that exact file. Index files, lock and staging paths and other folders
 * never reach a room. Made-up *Alice* file names.
 */

import { FakeFileWatcher } from '@/__tests__/mocks/fakeFileWatcher';
import {
  WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS,
  WorkshopSessionFileWatch,
  isWorkshopSessionFileName
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import type { FileChangeKind, LogSink } from '@/platform';

const SESSIONS = '/workspace/novel/prose-minion/sessions';
const at = (name: string) => `${SESSIONS}/${name}`;

function setup(directory: string | null = SESSIONS) {
  jest.useFakeTimers();
  const watcher = new FakeFileWatcher();
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const watch = new WorkshopSessionFileWatch(watcher, () => directory ?? undefined, log);
  const room = (followed: () => string | undefined) => {
    const heard: FileChangeKind[] = [];
    const unregister = watch.register({ followedFileName: followed, fileChanged: (kind) => heard.push(kind) });
    return { heard, unregister };
  };
  return { watcher, watch, room, log };
}

afterEach(() => jest.useRealTimers());

describe('WorkshopSessionFileWatch', () => {
  it('matches its folder without case on Windows only, where a drive letter can come back either way (PR #445 P3-8)', () => {
    for (const [platform, heard] of [['win32', ['changed']], ['linux', []]] as const) {
      jest.useFakeTimers();
      // The host's watcher reports the path as it sees it: here, the drive's other case.
      let deliver!: (change: { kind: FileChangeKind; path: string }) => void;
      const watcher = { watch: (_directory: string, _pattern: string, listener: typeof deliver) => { deliver = listener; return { dispose: () => undefined }; } };
      const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
      const watch = new WorkshopSessionFileWatch(watcher, () => '/Workspace/Novel/prose-minion/sessions', log, undefined, undefined, platform);
      watch.start();
      const changes: FileChangeKind[] = [];
      watch.register({ followedFileName: () => 'alice-tea-party.json', fileChanged: (kind) => changes.push(kind) });
      deliver({ kind: 'changed', path: '/workspace/novel/prose-minion/sessions/alice-tea-party.json' });
      jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS);
      expect([platform, changes]).toEqual([platform, heard]);
      watch.dispose();
      jest.useRealTimers();
    }
  });

  it('tells only the room that follows the file, once the file is quiet for the debounce', () => {
    const { watcher, watch, room } = setup();
    watch.start();
    const alice = room(() => 'alice-tea-party.json');
    const slot = room(() => 'current-2b5e6f4a-1c2d-4e5f-8a9b-0c1d2e3f4a5b.json');

    watcher.fire('changed', at('alice-tea-party.json'));
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS - 1);
    expect(alice.heard).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(alice.heard).toEqual(['changed']);
    expect(slot.heard).toEqual([]);
  });

  it('coalesces a delete and recreate into one change of the last kind', () => {
    const { watcher, watch, room } = setup();
    watch.start();
    const alice = room(() => 'alice-tea-party.json');
    watcher.fire('deleted', at('alice-tea-party.json'));
    jest.advanceTimersByTime(200);
    watcher.fire('created', at('alice-tea-party.json'));
    jest.advanceTimersByTime(200);
    watcher.fire('changed', at('alice-tea-party.json'));
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS);
    expect(alice.heard).toEqual(['changed']);
  });

  it('asks each room for its file when the debounce ends, so a room that moved on is not told', () => {
    const { watcher, watch, room } = setup();
    watch.start();
    let followed: string | undefined = 'alice-tea-party.json';
    const alice = room(() => followed);
    watcher.fire('changed', at('alice-tea-party.json'));
    followed = 'alice-croquet.json';
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS);
    expect(alice.heard).toEqual([]);
  });

  it('never tells a room of an index file, a lock or staging path, an image under assets/, or another folder', () => {
    const { watcher, watch, room } = setup();
    watch.start();
    const alice = room(() => 'alice-tea-party.json');
    const primary = room(() => 'current.json');
    watcher.fire('changed', at('alice-tea-party.summary.json'));
    watcher.fire('changed', at('current.summary.json'));
    watcher.fire('created', `${SESSIONS}/.alice-tea-party.json.lock/owner-1.json`);
    // Lane E's content-addressed image files (ADR 2026-12-09, image attachments, D5), even one named like a slot.
    watcher.fire('created', `${SESSIONS}/assets/3f2a9c.png`);
    watcher.fire('changed', `${SESSIONS}/assets/current.json`);
    watcher.fire('changed', `${SESSIONS}/assets/alice-tea-party.json`);
    watcher.fire('changed', '/workspace/novel/prose-minion/alice-tea-party.json');
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS * 2);
    expect(alice.heard).toEqual([]);
    expect(primary.heard).toEqual([]);
    expect(isWorkshopSessionFileName('alice-tea-party.summary.json')).toBe(false);
    expect(isWorkshopSessionFileName('current.summary.json')).toBe(false);
    expect(isWorkshopSessionFileName('current.json')).toBe(true);
    expect(isWorkshopSessionFileName('alice-tea-party.json')).toBe(true);
  });

  it('stops telling a room once it unregisters, and stops everything on dispose', () => {
    const { watcher, watch, room } = setup();
    watch.start();
    const alice = room(() => 'alice-tea-party.json');
    const rabbit = room(() => 'rabbit.json');
    alice.unregister();
    watcher.fire('changed', at('alice-tea-party.json'));
    watcher.fire('changed', at('rabbit.json'));
    watch.dispose();
    jest.advanceTimersByTime(WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS);
    expect(alice.heard).toEqual([]);
    expect(rabbit.heard).toEqual([]);
    expect(watcher.liveWatches).toBe(0);
  });

  it('watches once, and nothing at all without a sessions folder', () => {
    const one = setup();
    one.watch.start();
    one.watch.start();
    expect(one.watcher.liveWatches).toBe(1);
    expect(one.log.appendLine).toHaveBeenCalledTimes(1);
    expect((one.log.appendLine as jest.Mock).mock.calls[0][0]).not.toContain('/');
    jest.useRealTimers();
    const none = setup(null);
    none.watch.start();
    expect(none.watcher.liveWatches).toBe(0);
  });
});
