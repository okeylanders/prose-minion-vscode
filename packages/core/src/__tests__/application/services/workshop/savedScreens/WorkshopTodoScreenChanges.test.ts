/**
 * The To-dos screen's changes and Undo (ADR 2026-12-04 D4, D5):
 * - a saved session's to-do changes only through the write port, only while
 *   it still holds the status the row showed, and Undo reverses only the
 *   screen's own change, restoring a persona's `closedBy` it cleared;
 * - a session another tab has open changes through that tab's room, never
 *   the file; an owner with no actor is busy;
 * - the screen's own room answers in its own words (room-busy, room-changed);
 * - refusals change nothing. *Alice*, made-up ids.
 */

import { WorkshopTodoScreenChanges, UNDO_LEDGER_SIZE } from '@/application/services/workshop/savedScreens/WorkshopTodoScreenChanges';
import {
  WorkshopOpenRoomTodos,
  type WorkshopOpenRoomTodoActor,
  type WorkshopOpenRoomTodoChange
} from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import { FakeSavedSessionTodos, TODO_TEXT_SENTINEL, TITLE_SENTINEL } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import type { WorkshopTodoClosedBy } from '@messages';

const CLOSED_BY: WorkshopTodoClosedBy = {
  personaId: 'wren',
  personaLabel: 'Wren',
  sessionId: 'room-alice',
  sessionTitle: 'Polish',
  turnId: 'turn-9',
  at: 5,
  operationId: 'op-1'
};

function actor(answer: ReturnType<WorkshopOpenRoomTodoActor['changeTodo']> = { kind: 'changed' }) {
  const changes: WorkshopOpenRoomTodoChange[] = [];
  return {
    changes,
    actor: {
      changeTodo: jest.fn((change: WorkshopOpenRoomTodoChange) => { changes.push(change); return answer; }),
      revealTurn: jest.fn(() => true)
    } satisfies WorkshopOpenRoomTodoActor
  };
}

function setup(options: { owner?: string; revision?: number } = {}) {
  const saved = new FakeSavedSessionTodos();
  saved.addSession('alice-1', [['todo-1', 'open'], ['todo-2', 'completed']]);
  const own = actor();
  const openRooms = new WorkshopOpenRoomTodos();
  const log = jest.fn();
  let revision = options.revision ?? 7;
  const changes = new WorkshopTodoScreenChanges({
    ownRoom: own.actor,
    readRoomRevision: () => revision,
    ownerOf: () => options.owner,
    openRooms,
    saved,
    log
  });
  return { saved, own, openRooms, log, changes, setRevision: (next: number) => { revision = next; } };
}

const savedChange = (requestId: string, todoId = 'todo-1', from = 'open' as const, to = 'completed' as const) => ({
  requestId, roomRevision: 7, target: { kind: 'saved' as const, sessionId: 'alice-1' }, todoId, from, to
});

describe('WorkshopTodoScreenChanges: a saved session', () => {
  it('writes through the port only while the to-do still holds the status the row showed', async () => {
    const { saved, changes } = setup();
    await expect(changes.change(savedChange('c-1'))).resolves.toEqual({ outcome: 'changed', status: 'completed' });
    expect(saved.writes).toEqual([{ sessionId: 'alice-1', changes: [{ todoId: 'todo-1', status: 'completed' }] }]);
    expect(saved.sessions.get('alice-1')!.todos[0].status).toBe('completed');

    // The row still says "open", but the to-do is completed now: nothing more is written.
    await expect(changes.change(savedChange('c-2'))).resolves.toEqual({ outcome: 'changed-elsewhere', status: 'completed' });
    expect(saved.writes).toHaveLength(1);
  });

  it('undoes only its own change, and only while the to-do still holds it', async () => {
    const { saved, changes } = setup();
    await changes.change(savedChange('c-1'));
    await expect(changes.undo('u-1', 'c-1', 7)).resolves.toEqual({ outcome: 'undone', status: 'open' });
    expect(saved.sessions.get('alice-1')!.todos[0].status).toBe('open');
    // The change is spent: a second Undo has nothing to reverse.
    await expect(changes.undo('u-2', 'c-1', 7)).resolves.toEqual({ outcome: 'expired' });

    await changes.change(savedChange('c-3'));
    // Someone dismissed it elsewhere since: Undo refuses and writes nothing.
    saved.sessions.get('alice-1')!.todos[0].status = 'dismissed';
    const writes = saved.writes.length;
    await expect(changes.undo('u-3', 'c-3', 7)).resolves.toEqual({ outcome: 'changed-elsewhere', status: 'dismissed' });
    expect(saved.writes).toHaveLength(writes);
  });

  it('restores the persona’s closedBy its Reopen cleared', async () => {
    const { saved, changes } = setup();
    saved.sessions.get('alice-1')!.todos[1].closedBy = { ...CLOSED_BY };
    await changes.change(savedChange('c-1', 'todo-2', 'completed' as never, 'open' as never));
    expect(saved.sessions.get('alice-1')!.todos[1]).not.toHaveProperty('closedBy');
    await changes.undo('u-1', 'c-1', 7);
    expect(saved.sessions.get('alice-1')!.todos[1]).toMatchObject({ status: 'completed', closedBy: CLOSED_BY });
  });

  it('says why a session could not change, and writes nothing', async () => {
    const { saved, changes } = setup();
    saved.refusals.set('alice-1', 'session-needs-recovery');
    await expect(changes.change(savedChange('c-1'))).resolves.toEqual({ outcome: 'recovery-required' });
    saved.refusals.set('alice-1', 'store-unavailable');
    await expect(changes.change(savedChange('c-2'))).resolves.toEqual({ outcome: 'busy' });
    saved.refusals.set('alice-1', 'workspace-changed');
    await expect(changes.change(savedChange('c-3'))).resolves.toEqual({ outcome: 'unavailable' });
    saved.refusals.delete('alice-1');
    await expect(changes.change({ ...savedChange('c-4'), target: { kind: 'saved', sessionId: 'alice-gone' } }))
      .resolves.toEqual({ outcome: 'unknown-session' });
    await expect(changes.change(savedChange('c-5', 'todo-gone'))).resolves.toEqual({ outcome: 'unknown-todo' });
    expect(saved.writes).toEqual([]);
  });

  it('reports a file changed between the read and the write as changed elsewhere', async () => {
    const { saved, changes } = setup();
    const read = saved.read.bind(saved);
    jest.spyOn(saved, 'read').mockImplementation(async (sessionId) => {
      const result = await read(sessionId);
      saved.touch(sessionId);
      return result;
    });
    await expect(changes.change(savedChange('c-1'))).resolves.toEqual({ outcome: 'changed-elsewhere' });
    expect(saved.writes).toEqual([]);
  });

  it('logs ids, statuses and outcomes, never a to-do or a title', async () => {
    const { log, changes } = setup();
    await changes.change(savedChange('c-1'));
    await changes.undo('u-1', 'c-1', 7);
    const lines = log.mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).toContain('change changed (requestId=c-1, sessionId=alice-1, todoId=todo-1, open->completed)');
    expect(lines).not.toContain(TODO_TEXT_SENTINEL);
    expect(lines).not.toContain(TITLE_SENTINEL);
  });

  it('keeps only the newest changes for Undo', async () => {
    const { saved, changes } = setup();
    saved.addSession('alice-2', Array.from({ length: UNDO_LEDGER_SIZE + 1 }, (_, index) => [`t-${index}`, 'open'] as [string, 'open']));
    for (let index = 0; index <= UNDO_LEDGER_SIZE; index += 1) {
      await changes.change({ ...savedChange(`c-${index}`, `t-${index}`), target: { kind: 'saved', sessionId: 'alice-2' } });
    }
    await expect(changes.undo('u-old', 'c-0', 7)).resolves.toEqual({ outcome: 'expired' });
    await expect(changes.undo('u-new', `c-${UNDO_LEDGER_SIZE}`, 7)).resolves.toEqual({ outcome: 'undone', status: 'open' });
  });
});

describe('WorkshopTodoScreenChanges: a session open in another tab (D5)', () => {
  it('changes through that tab’s room, never the file', async () => {
    const { saved, openRooms, changes } = setup({ owner: 'room-b' });
    const other = actor({ kind: 'changed', cleared: CLOSED_BY });
    openRooms.register('room-b', other.actor);
    await expect(changes.change(savedChange('c-1'))).resolves.toEqual({ outcome: 'changed', status: 'completed' });
    expect(other.changes).toEqual([{ sessionId: 'alice-1', todoId: 'todo-1', from: 'open', to: 'completed' }]);
    expect(saved.writes).toEqual([]);

    await changes.undo('u-1', 'c-1', 7);
    expect(other.changes[1]).toEqual({
      sessionId: 'alice-1', todoId: 'todo-1', from: 'completed', to: 'open', closedBy: CLOSED_BY, requireUnclosed: true
    });
  });

  it('is busy while the owning tab has no actor, and reads afresh when the tab let the session go', async () => {
    const { openRooms, changes } = setup({ owner: 'room-b' });
    await expect(changes.change(savedChange('c-1'))).resolves.toEqual({ outcome: 'busy' });
    openRooms.register('room-b', actor({ kind: 'refused', reason: 'not-open' }).actor);
    await expect(changes.change(savedChange('c-2'))).resolves.toEqual({ outcome: 'changed-elsewhere' });
  });

  it('unregisters only the actor it registered', () => {
    const openRooms = new WorkshopOpenRoomTodos();
    const first = actor().actor;
    const second = actor().actor;
    const dropFirst = openRooms.register('room-b', first);
    openRooms.register('room-b', second);
    dropFirst();
    expect(openRooms.actorFor('room-b')).toBe(second);
  });
});

describe('WorkshopTodoScreenChanges: the screen’s own room', () => {
  const current = (requestId: string, roomRevision = 7) => ({
    requestId, roomRevision, target: { kind: 'current' as const }, todoId: 'todo-1', from: 'open' as const, to: 'dismissed' as const
  });

  it('lands in the room the screen showed, and an Undo only there', async () => {
    const { own, changes, setRevision } = setup();
    await expect(changes.change(current('c-1', 6))).resolves.toEqual({ outcome: 'room-changed' });
    expect(own.changes).toEqual([]);
    await expect(changes.change(current('c-2'))).resolves.toEqual({ outcome: 'changed', status: 'dismissed' });
    expect(own.changes).toEqual([{ todoId: 'todo-1', from: 'open', to: 'dismissed' }]);
    setRevision(8);
    await expect(changes.undo('u-1', 'c-2', 8)).resolves.toEqual({ outcome: 'room-changed' });
    expect(own.changes).toHaveLength(1);
  });

  it('answers a busy room in the room’s own words', async () => {
    const saved = new FakeSavedSessionTodos();
    const changes = new WorkshopTodoScreenChanges({
      ownRoom: actor({ kind: 'refused', reason: 'busy' }).actor,
      readRoomRevision: () => 7,
      ownerOf: () => undefined,
      saved,
      log: jest.fn()
    });
    await expect(changes.change(current('c-1'))).resolves.toEqual({ outcome: 'room-busy' });
  });
});
