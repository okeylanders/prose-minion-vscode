/**
 * A tab following its session file (ADR 2026-12-09 D4, D6, D8): the handler
 * and its per-room sync over a fake watch and a fake coordinator port.
 *
 * - A clean reload is told in order: `reloading` before the room is
 *   replaced, the session state, then `reloaded`.
 * - Any other outcome tells the tab nothing in this slice.
 * - A change during a run is checked only once the run settles.
 * - Changes during a check run one more check after it, never two at once.
 * - Dispose unregisters from the window watch. Logs name no file or title.
 */

import { MessageType } from '@messages';
import { WorkshopSessionFileSyncHandler } from '@handlers/domain/workshop/WorkshopSessionFileSyncHandler';
import type { WorkshopSessionFileWatchRoom } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import type { WorkshopSessionFileSyncOutcome } from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';
import type { LogSink } from '@/platform';

function setup(options: { followed?: string; outcomes?: WorkshopSessionFileSyncOutcome[] } = {}) {
  const events: string[] = [];
  let registered: WorkshopSessionFileWatchRoom | undefined;
  const unregister = jest.fn(() => { registered = undefined; });
  const watch = { register: jest.fn((room: WorkshopSessionFileWatchRoom) => { registered = room; return unregister; }) };
  let revision = 1;
  let runActive = false;
  const outcomes = [...(options.outcomes ?? ['reloaded'])];
  const pending: Array<() => void> = [];
  let banner: { state: 'changed'; recoveryTitle: string } | { state: 'removed' } | undefined;
  const room = {
    followedSessionFileName: () => options.followed ?? 'alice-tea-party.json',
    openRoomIdentity: () => ({ sessionId: 'alice-live' }),
    sessionFileBanner: jest.fn(() => banner),
    resolveSessionFileBanner: jest.fn(async () => 'done' as const),
    addSessionFileSuspectListener: jest.fn(() => () => undefined),
    syncFollowedSessionFile: jest.fn(async (beforeReload?: () => void) => {
      events.push('check');
      const outcome = outcomes.shift() ?? 'unchanged';
      if (outcome === 'reloaded') {
        beforeReload?.();
        revision += 1;
        events.push('replaced');
      }
      return outcome;
    })
  };
  const postMessage = jest.fn(async (message: { type: MessageType; payload: { state: string; roomRevision: number; kind: string; syncId: string } }) => {
    events.push(`${message.type === MessageType.WORKSHOP_SESSION_FILE_SYNC ? 'sync' : message.type}:${message.payload.state}`);
  });
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const postRecoveryNotices = jest.fn();
  const handler = new WorkshopSessionFileSyncHandler({
    room, watch, session: { readRoomRevision: () => revision }, runActive: () => runActive,
    postSessionState: () => events.push('state'), postRecoveryNotices
  }, postMessage as never, log);
  const settle = async () => { for (let i = 0; i < 5; i += 1) { await Promise.resolve(); } };
  return {
    handler, room, events, postMessage, log, unregister, pending, postRecoveryNotices,
    fire: () => registered?.fileChanged('changed'),
    registered: () => registered,
    setRunActive: (value: boolean) => { runActive = value; },
    settle
  };
}

describe('WorkshopSessionFileSyncHandler', () => {
  it('tells a clean reload in order: reloading before the replacement, then the state, then reloaded', async () => {
    const room = setup();
    expect(room.registered()?.followedFileName()).toBe('alice-tea-party.json');
    room.fire();
    await room.settle();
    expect(room.events).toEqual(['check', 'sync:reloading', 'replaced', 'state', 'sync:reloaded']);
    const payloads = room.postMessage.mock.calls.map(([message]) => message.payload);
    expect(payloads[0]).toMatchObject({ state: 'reloading', roomRevision: 1, kind: 'named' });
    expect(payloads[1]).toMatchObject({ state: 'reloaded', roomRevision: 2, kind: 'named', syncId: payloads[0].syncId });
  });

  it.each(['reloaded', 'failed', 'unchanged'] as const)(
    'posts the room\'s recovery notices after %s, so a kept copy is told even when the reload rolled back (PR #438 P2-2)',
    async (outcome) => {
      const room = setup({ outcomes: [outcome] });
      room.fire();
      await room.settle();
      expect(room.postRecoveryNotices).toHaveBeenCalledTimes(1);
    }
  );

  it('names a rolling slot\'s kind', async () => {
    const room = setup({ followed: 'current.json' });
    room.fire();
    await room.settle();
    expect(room.postMessage.mock.calls.map(([message]) => message.payload.kind)).toEqual(['rolling', 'rolling']);
  });

  it.each(['unchanged', 'dirty', 'removed', 'busy', 'unreadable', 'owned-elsewhere', 'unavailable', 'failed'] as const)(
    'tells the tab nothing for %s', async (outcome) => {
      const room = setup({ outcomes: [outcome] });
      room.fire();
      await room.settle();
      expect(room.events).toEqual(['check']);
    });

  it('checks a change made during a run only once the run settles, and never mid-run', async () => {
    const room = setup();
    room.setRunActive(true);
    room.fire();
    room.fire();
    await room.settle();
    expect(room.room.syncFollowedSessionFile).not.toHaveBeenCalled();
    room.handler.afterRoomRunSettled();
    await room.settle();
    expect(room.room.syncFollowedSessionFile).not.toHaveBeenCalled();
    room.setRunActive(false);
    room.handler.afterRoomRunSettled();
    await room.settle();
    expect(room.room.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
    room.handler.afterRoomRunSettled();
    await room.settle();
    expect(room.room.syncFollowedSessionFile).toHaveBeenCalledTimes(1);
  });

  it('runs one more check after one in flight, never two at once', async () => {
    const room = setup({ outcomes: ['unchanged', 'unchanged'] });
    let release!: () => void;
    let inFlight = 0;
    let most = 0;
    room.room.syncFollowedSessionFile.mockImplementation(async () => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      if (room.room.syncFollowedSessionFile.mock.calls.length === 1) { await new Promise<void>((resolve) => { release = resolve; }); }
      inFlight -= 1;
      return 'unchanged';
    });
    room.fire();
    room.fire();
    room.fire();
    release();
    await room.settle();
    expect(room.room.syncFollowedSessionFile).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });

  it('unregisters from the window watch on dispose, and checks nothing after', async () => {
    const room = setup();
    const heard = room.registered()!;
    room.handler.dispose();
    expect(room.unregister).toHaveBeenCalledTimes(1);
    heard.fileChanged('changed');
    await room.settle();
    expect(room.room.syncFollowedSessionFile).not.toHaveBeenCalled();
  });

  it('logs ids, kinds and outcomes, never a file name', async () => {
    const room = setup({ outcomes: ['dirty'] });
    room.fire();
    await room.settle();
    const lines = (room.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line));
    expect(lines).toEqual([expect.stringContaining('id=alice-live, kind=named, trigger=watch): outcome=dirty')]);
    expect(lines.join('\n')).not.toContain('alice-tea-party');
  });

  it('subscribes to nothing without a window watch', () => {
    const postMessage = jest.fn();
    const handler = new WorkshopSessionFileSyncHandler({
      room: { followedSessionFileName: () => undefined, openRoomIdentity: () => ({ sessionId: 'x' }), syncFollowedSessionFile: jest.fn() },
      session: { readRoomRevision: () => 1 }, runActive: () => false, postSessionState: jest.fn(), postRecoveryNotices: jest.fn()
    }, postMessage, { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() });
    handler.afterRoomRunSettled();
    handler.dispose();
    expect(postMessage).not.toHaveBeenCalled();
  });
});
