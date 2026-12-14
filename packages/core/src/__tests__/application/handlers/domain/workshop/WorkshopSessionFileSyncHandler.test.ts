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
import {
  WORKSHOP_SESSION_FILE_CHANGED_REFUSAL,
  WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL,
  type WorkshopSessionFileBanner,
  type WorkshopSessionFileSyncOutcome
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';
import type { WorkshopSessionFileSyncChoiceOutcome } from '@messages';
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
  let banner: WorkshopSessionFileBanner | undefined;
  const room = {
    followedSessionFileName: () => options.followed ?? 'alice-tea-party.json',
    openRoomIdentity: () => ({ sessionId: 'alice-live' }),
    sessionFileBanner: jest.fn(() => banner),
    resolveSessionFileBanner: jest.fn(async (_choice: string, _beforeReload?: () => void): Promise<WorkshopSessionFileSyncChoiceOutcome> => 'done'),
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
  const postMessage = jest.fn(async (message: { type: MessageType; payload: { state: string; roomRevision: number; kind: string; syncId: string; outcome?: string } }) => {
    events.push(message.type === MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT
      ? `result:${message.payload.outcome}`
      : `${message.type === MessageType.WORKSHOP_SESSION_FILE_SYNC ? 'sync' : message.type}:${message.payload.state}`);
  });
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const postRecoveryNotices = jest.fn();
  const closeRoom = jest.fn(() => true);
  const handler = new WorkshopSessionFileSyncHandler({
    room, watch, session: { readRoomRevision: () => revision }, runActive: () => runActive,
    postSessionState: () => events.push('state'), postRecoveryNotices, closeRoom
  }, postMessage as never, log);
  const routes = new Map<MessageType, { run: (message: never) => Promise<void>; blocked?: (reason: string, message: never) => void }>();
  handler.registerRoutes((type, run, _action, blocked) => { routes.set(type, { run, ...(blocked ? { blocked } : {}) }); });
  const settle = async () => { for (let i = 0; i < 5; i += 1) { await Promise.resolve(); } };
  return {
    handler, room, events, postMessage, log, unregister, pending, postRecoveryNotices, closeRoom, routes,
    setBanner: (next: typeof banner) => { banner = next; },
    syncIds: () => postMessage.mock.calls.map(([message]) => message.payload.syncId).filter(Boolean),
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

  describe('the banner and its choices (ADR 2026-12-09 D5, D7)', () => {
    const KEPT = 'Alice at the tea party (local recovery)';
    const choice = (payload: Record<string, unknown>) => ({
      type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE, source: 'webview.workshop.sessionFileSync', payload, timestamp: 1
    }) as never;

    /** A dirty check raised the changed banner; its sync id is the one posted with it. */
    async function withChangedBanner() {
      const room = setup({ outcomes: ['dirty'] });
      room.setBanner({ state: 'changed', recoveryTitle: KEPT, evidence: 'rev-b' });
      room.fire();
      await room.settle();
      const posted = room.postMessage.mock.calls.map(([message]) => message.payload).at(-1)!;
      return { ...room, syncId: posted.syncId };
    }

    it('raises the changed banner with the recovery title once a dirty check kept the work, and settles it once', async () => {
      const room = await withChangedBanner();
      expect(room.events).toEqual(['check', 'sync:changed']);
      expect(room.postMessage.mock.calls.at(-1)![0].payload).toMatchObject({ state: 'changed', recoveryTitle: KEPT, roomRevision: 1 });

      room.setBanner(undefined);
      room.fire();
      await room.settle();
      room.fire();
      await room.settle();
      expect(room.events).toEqual(['check', 'sync:changed', 'check', 'sync:settled', 'check']);
    });

    it('raises the removed banner for a removed file', async () => {
      const room = setup({ outcomes: ['removed'] });
      room.setBanner({ state: 'removed', evidence: 'absent' });
      room.fire();
      await room.settle();
      expect(room.events).toEqual(['check', 'sync:removed']);
    });

    it('keeps an unchanged banner\'s sync id when a later check posts it again, and mints one for a changed banner', async () => {
      const room = await withChangedBanner();
      await room.handler.checkBeforeRun();
      expect(room.postMessage.mock.calls.at(-1)![0].payload).toMatchObject({ state: 'changed', syncId: room.syncId });
      room.setBanner({ state: 'changed', recoveryTitle: 'Alice at the tea party (local recovery 2)', evidence: 'rev-b' });
      await room.handler.checkBeforeRun();
      expect(room.postMessage.mock.calls.at(-1)![0].payload.syncId).not.toBe(room.syncId);
    });

    it('registers the choice behind the gate, and answers a blocked choice busy', async () => {
      const room = await withChangedBanner();
      const route = room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE);
      route?.blocked?.('session-operation', choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'reload' }));
      expect(room.events.at(-1)).toBe('result:busy');
    });

    it.each([
      ['a malformed choice', { requestId: 'r1', syncId: 'x', roomRevision: 1, choice: 'delete-everything' }, 'failed'],
      ['another room\'s choice', { requestId: 'r1', roomRevision: 9, choice: 'reload' }, 'room-changed']
    ])('answers %s without asking the room', async (_name, payload, outcome) => {
      const room = await withChangedBanner();
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ syncId: room.syncId, ...payload }));
      expect(room.events.at(-1)).toBe(`result:${outcome}`);
      expect(room.room.resolveSessionFileBanner).not.toHaveBeenCalled();
    });

    it('answers run-active while a reply runs', async () => {
      const room = await withChangedBanner();
      room.setRunActive(true);
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'reload' }));
      expect(room.events.at(-1)).toBe('result:run-active');
      expect(room.room.resolveSessionFileBanner).not.toHaveBeenCalled();
    });

    it('answers an earlier banner\'s choice stale and posts the banner shown now', async () => {
      const room = await withChangedBanner();
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: 'session-file-sync-0', roomRevision: 1, choice: 'reload' }));
      expect(room.events.slice(-2)).toEqual(['result:stale', 'sync:changed']);
      expect(room.room.resolveSessionFileBanner).not.toHaveBeenCalled();
    });

    it('logs a choice and a refused send by id, kind and closed outcome, never a title or a file name', async () => {
      const room = await withChangedBanner();
      await room.handler.checkBeforeRun();
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'keep-mine' }));
      const lines = (room.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line));
      expect(lines).toContain('[WorkshopSessionFileSync] Session file send (id=alice-live, kind=named): outcome=unchanged refused-send');
      expect(lines).toContain('[WorkshopSessionFileSync] Session file choice (id=alice-live, kind=named): choice=keep-mine:done');
      expect(lines.join('\n')).not.toMatch(/alice-tea-party|local recovery/);
    });

    it('answers a landed Save mine as a copy done, then posts the state and settles the banner', async () => {
      const room = await withChangedBanner();
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'keep-mine' }));
      expect(room.room.resolveSessionFileBanner).toHaveBeenCalledWith('keep-mine', expect.any(Function));
      expect(room.events.slice(-3)).toEqual(['result:done', 'state', 'sync:settled']);
      expect(room.closeRoom).not.toHaveBeenCalled();
    });

    it('tells a landed Reload as a reload: reloading before the replacement, then done, the state and reloaded', async () => {
      const room = await withChangedBanner();
      room.room.resolveSessionFileBanner.mockImplementationOnce(async (_choice, beforeReload) => { beforeReload?.(); return 'done'; });
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'reload' }));
      expect(room.events.slice(-4)).toEqual(['sync:reloading', 'result:done', 'state', 'sync:reloaded']);
      const reloading = room.postMessage.mock.calls.find(([message]) => message.payload.state === 'reloading')![0];
      expect(room.postMessage.mock.calls.at(-1)![0].payload.syncId).toBe(reloading.payload.syncId);
    });

    it('closes the tab after a landed Close of a removed file', async () => {
      const room = setup({ outcomes: ['removed'] });
      room.setBanner({ state: 'removed', evidence: 'absent' });
      room.fire();
      await room.settle();
      const syncId = room.postMessage.mock.calls.at(-1)![0].payload.syncId;
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId, roomRevision: 1, choice: 'close' }));
      expect(room.events.slice(-3)).toEqual(['result:done', 'state', 'sync:settled']);
      expect(room.closeRoom).toHaveBeenCalledTimes(1);
    });

    it('checks again after a stale answer from the room, and shows what is on disk now', async () => {
      const room = await withChangedBanner();
      room.room.resolveSessionFileBanner.mockResolvedValueOnce('stale');
      room.setBanner(undefined);
      await room.routes.get(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)!.run(choice({ requestId: 'r1', syncId: room.syncId, roomRevision: 1, choice: 'reload' }));
      await room.settle();
      expect(room.events.slice(-3)).toEqual(['result:stale', 'check', 'sync:settled']);
    });

    it('refuses a run while a banner shows, and lets one through once the file reads unchanged', async () => {
      const room = await withChangedBanner();
      await expect(room.handler.checkBeforeRun()).resolves.toBe(WORKSHOP_SESSION_FILE_CHANGED_REFUSAL);
      room.setBanner(undefined);
      await expect(room.handler.checkBeforeRun()).resolves.toBe(true);
    });

    it('refuses a run with retryable words when the check confirmed a change it could not settle (PR #444 Astra P2-1)', async () => {
      const room = setup({ outcomes: ['failed'] });
      await expect(room.handler.checkBeforeRun()).resolves.toBe(WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL);
      expect(WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL).not.toMatch(/kept|saved|copy/i);
    });

    it.each(['busy', 'unreadable', 'unavailable'] as const)('lets a run go when the check could not run (%s): its save is still guarded', async (outcome) => {
      const room = setup({ outcomes: [outcome] });
      await expect(room.handler.checkBeforeRun()).resolves.toBe(true);
    });

    it('refuses a run the check reloaded for, so the writer sees the new room before sending', async () => {
      const room = setup({ outcomes: ['reloaded'] });
      await expect(room.handler.checkBeforeRun()).resolves.toBe(WORKSHOP_SESSION_FILE_CHANGED_REFUSAL);
      expect(room.events).toEqual(['check', 'sync:reloading', 'replaced', 'state', 'sync:reloaded']);
    });

    it('lets every run through at once without a window watch', () => {
      const handler = new WorkshopSessionFileSyncHandler({
        room: { followedSessionFileName: () => undefined, openRoomIdentity: () => ({ sessionId: 'alice-live' }), syncFollowedSessionFile: jest.fn() },
        session: { readRoomRevision: () => 1 }, runActive: () => false, postSessionState: jest.fn(), postRecoveryNotices: jest.fn()
      }, jest.fn() as never, { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() });
      expect(handler.checkBeforeRun()).toBe(true);
    });
  });
});
