/**
 * The To-dos screen's routes (ADR 2026-12-04 D3–D6) through the real router,
 * slice composition and session:
 * - a page is echoed by request id, superseded, cancelled, and refused once
 *   the room is another;
 * - Complete, Dismiss and Reopen change the open room through its gate, with
 *   Undo; a saved session through the write port; a session another tab has
 *   open through that tab's room, never the file;
 * - the saved-item screen's reveal shows a message (or part) in the tab that has
 *   the session open, or says none does.
 * Logs carry ids and outcomes, never a to-do's text. *Alice*, made-up ids.
 */

import { MessageType } from '@messages';
import { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import type { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import { FakeSavedSessionTodos, roomWithTodos, TODO_TEXT_SENTINEL } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

function pagerStub() {
  const pending: Array<{ request: { after?: string }; signal?: AbortSignal; resolve: (value: unknown) => void }> = [];
  const pager = {
    page: jest.fn((request: { after?: string }, _rows: unknown, signal?: AbortSignal) => new Promise((resolve) => pending.push({ request, signal, resolve })))
  } as unknown as WorkshopSavedScreenPager;
  return { pager, pending };
}

function screenRoom(options: { roomId?: string; openRooms?: WorkshopOpenRoomTodos; saved?: FakeSavedSessionTodos; revealWorkshopRoom?: (roomId: string) => boolean } = {}) {
  const { session, todos } = roomWithTodos(2);
  const { pager, pending } = pagerStub();
  const openRooms = options.openRooms ?? new WorkshopOpenRoomTodos();
  const harness = createWorkshopRouteTestHarness({
    session,
    savedScreens: { roomId: options.roomId ?? 'room-a', pager, openRooms },
    ...(options.saved ? { savedSessionTodos: options.saved } : {}),
    ...(options.revealWorkshopRoom ? { revealWorkshopRoom: options.revealWorkshopRoom } : {})
  });
  harness.postMessage.mockClear();
  return { ...harness, todos, pending, openRooms };
}

const results = (posted: (type: MessageType) => any[]) => posted(MessageType.WORKSHOP_TODO_SCREEN_RESULT).map((entry) => entry.payload);

describe('the To-dos screen’s pages', () => {
  it('answers the request by id, supersedes an older page, and refuses a room that changed', async () => {
    const room = screenRoom();
    const revision = room.session.readRoomRevision();
    const first = room.router.route(message(MessageType.WORKSHOP_REQUEST_TODO_PAGE, { requestId: 'p-1', roomRevision: revision }) as never);
    await Promise.resolve();
    const second = room.router.route(message(MessageType.WORKSHOP_REQUEST_TODO_PAGE, { requestId: 'p-2', roomRevision: revision, after: 'walk-1|x' }) as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(room.pending).toHaveLength(2);
    expect(room.pending[0].signal?.aborted).toBe(true);
    expect(room.pending[1].request).toEqual({ after: 'walk-1|x' });
    const page = { sessions: [], read: 1, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0 };
    room.pending[0].resolve({ kind: 'page', page });
    room.pending[1].resolve({ kind: 'page', page });
    await Promise.all([first, second]);
    // The superseded page answers nothing.
    expect(room.posted(MessageType.WORKSHOP_TODO_PAGE).map((entry) => entry.payload)).toEqual([{ requestId: 'p-2', roomRevision: revision, page }]);

    await room.router.route(message(MessageType.WORKSHOP_REQUEST_TODO_PAGE, { requestId: 'p-3', roomRevision: revision - 1 }) as never);
    expect(room.posted(MessageType.WORKSHOP_TODO_PAGE).at(-1).payload).toEqual({
      requestId: 'p-3', roomRevision: revision - 1, error: 'The room changed before the to-dos could be shown.'
    });
  });

  it('cancels the page being read, which then answers nothing', async () => {
    const room = screenRoom();
    const reading = room.router.route(message(MessageType.WORKSHOP_REQUEST_TODO_PAGE, { requestId: 'p-1', roomRevision: room.session.readRoomRevision() }) as never);
    await Promise.resolve();
    await Promise.resolve();
    await room.router.route(message(MessageType.WORKSHOP_CANCEL_TODO_PAGE, { requestId: 'p-1' }) as never);
    expect(room.pending[0].signal?.aborted).toBe(true);
    room.pending[0].resolve({ kind: 'walk-expired' });
    await reading;
    expect(room.posted(MessageType.WORKSHOP_TODO_PAGE)).toEqual([]);
  });
});

describe('the To-dos screen’s changes', () => {
  it('completes an open room’s to-do through the room, posts its state, and undoes it', async () => {
    const room = screenRoom();
    const roomRevision = room.session.readRoomRevision();
    const [todo] = room.todos;
    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-1', roomRevision, target: { kind: 'current' }, todoId: todo.id, from: 'open', to: 'completed'
    }) as never);
    expect(room.session.findTodo(todo.id)?.status).toBe('completed');
    expect(room.persistence.markDirty).toHaveBeenCalled();
    expect(room.posted(MessageType.WORKSHOP_SESSION_STATE).length).toBeGreaterThan(0);
    expect(results(room.posted)).toEqual([{ requestId: 'c-1', outcome: 'changed', message: 'Changed.', status: 'completed' }]);

    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_UNDO, { requestId: 'u-1', roomRevision, changeRequestId: 'c-1' }) as never);
    expect(room.session.findTodo(todo.id)?.status).toBe('open');
    expect(results(room.posted).at(-1)).toEqual({ requestId: 'u-1', outcome: 'undone', message: 'Undone.', status: 'open' });

    const lines = (room.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).toContain('change changed (requestId=c-1, current');
    expect(lines).not.toContain(TODO_TEXT_SENTINEL);
  });

  it('refuses a malformed change, a stale row and a room mid-save, changing nothing', async () => {
    const room = screenRoom();
    const roomRevision = room.session.readRoomRevision();
    const [todo] = room.todos;
    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-1', roomRevision, target: { kind: 'current' }, todoId: todo.id, from: 'open', to: 'open'
    }) as never);
    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-2', roomRevision, target: { kind: 'current' }, todoId: todo.id, from: 'dismissed', to: 'open'
    }) as never);
    room.persistence.isSessionOperationPending.mockReturnValue(true);
    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-3', roomRevision, target: { kind: 'current' }, todoId: todo.id, from: 'open', to: 'completed'
    }) as never);
    expect(results(room.posted).map(({ requestId, outcome }) => [requestId, outcome])).toEqual([
      ['c-1', 'invalid-request'], ['c-2', 'changed-elsewhere'], ['c-3', 'room-busy']
    ]);
    // The open room's answer carries the status the to-do holds now (PR #405 review F3).
    expect(results(room.posted)[1]).toMatchObject({ outcome: 'changed-elsewhere', status: 'open' });
    expect(room.session.findTodo(todo.id)?.status).toBe('open');
  });

  it('changes a saved session through the write port', async () => {
    const saved = new FakeSavedSessionTodos();
    saved.addSession('alice-1', [['todo-1', 'open']]);
    const room = screenRoom({ saved });
    await room.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-1', roomRevision: room.session.readRoomRevision(), target: { kind: 'saved', sessionId: 'alice-1' }, todoId: 'todo-1', from: 'open', to: 'dismissed'
    }) as never);
    expect(saved.writes).toEqual([{ sessionId: 'alice-1', changes: [{ todoId: 'todo-1', status: 'dismissed' }] }]);
    expect(results(room.posted)).toEqual([{ requestId: 'c-1', outcome: 'changed', message: 'Changed.', status: 'dismissed' }]);
  });

  it('changes a session another tab has open through that tab’s room, never the file', async () => {
    const openRooms = new WorkshopOpenRoomTodos();
    const saved = new FakeSavedSessionTodos();
    saved.addSession('alice-1', [['todo-1', 'open']]);
    const owner = screenRoom({ roomId: 'room-b', openRooms });
    owner.persistence.openRoomIdentity.mockReturnValue({ sessionId: 'live-b', title: 'Alice', namedSessionId: 'alice-1' });
    const asker = screenRoom({ roomId: 'room-a', openRooms, saved });
    (asker.persistence.otherNamedSessionOwner as jest.Mock).mockReturnValue('room-b');
    const [todo] = owner.todos;

    await asker.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId: 'c-1', roomRevision: asker.session.readRoomRevision(), target: { kind: 'saved', sessionId: 'alice-1' }, todoId: todo.id, from: 'open', to: 'completed'
    }) as never);
    expect(owner.session.findTodo(todo.id)?.status).toBe('completed');
    expect(owner.posted(MessageType.WORKSHOP_SESSION_STATE).length).toBeGreaterThan(0);
    expect(saved.writes).toEqual([]);
    expect(results(asker.posted)).toEqual([{ requestId: 'c-1', outcome: 'changed', message: 'Changed.', status: 'completed' }]);

    // The owner's room no longer holds that session: nothing changes there.
    owner.persistence.openRoomIdentity.mockReturnValue({ sessionId: 'live-b', title: 'Other', namedSessionId: undefined });
    await asker.router.route(message(MessageType.WORKSHOP_TODO_SCREEN_UNDO, { requestId: 'u-1', roomRevision: asker.session.readRoomRevision(), changeRequestId: 'c-1' }) as never);
    expect(owner.session.findTodo(todo.id)?.status).toBe('completed');
    expect(results(asker.posted).at(-1)).toMatchObject({ requestId: 'u-1', outcome: 'changed-elsewhere' });

    // A closed tab leaves the directory.
    owner.handler.dispose();
    expect(openRooms.actorFor('room-b')).toBeUndefined();
  });

  it('shows a saved session’s message, or a part of it, in the tab that has it open', async () => {
    const openRooms = new WorkshopOpenRoomTodos();
    const revealWorkshopRoom = jest.fn(() => true);
    const owner = screenRoom({ roomId: 'room-b', openRooms, revealWorkshopRoom });
    owner.persistence.openRoomIdentity.mockReturnValue({ sessionId: 'live-b', title: 'Alice', namedSessionId: 'alice-1' });
    const asker = screenRoom({ roomId: 'room-a', openRooms });
    (asker.persistence.otherNamedSessionOwner as jest.Mock).mockReturnValue('room-b');

    await asker.router.route(message(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT, { requestId: 'r-1', sessionId: 'alice-1', turnId: 'turn-1', part: 1 }) as never);
    expect(owner.posted(MessageType.WORKSHOP_REVEAL_TURN).map((entry) => entry.payload)).toEqual([{ turnId: 'turn-1', part: 1 }]);
    expect(revealWorkshopRoom).toHaveBeenCalledWith('room-b');
    expect(asker.posted(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT).map((entry) => entry.payload)).toEqual([{ requestId: 'r-1', revealed: true }]);
  });

  it('says no tab has a session open when none does, and refuses a malformed part', async () => {
    const room = screenRoom();
    await room.router.route(message(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT, { requestId: 'r-1', sessionId: 'alice-1', turnId: 'turn-1' }) as never);
    await room.router.route(message(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT, { requestId: 'r-2', sessionId: 'alice-1', turnId: 'turn-1', part: -1 }) as never);
    expect(room.posted(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT).map((entry) => entry.payload)).toEqual([
      { requestId: 'r-1', revealed: false },
      { requestId: 'r-2', revealed: false }
    ]);
    expect(room.posted(MessageType.WORKSHOP_REVEAL_TURN)).toEqual([]);
  });
});
