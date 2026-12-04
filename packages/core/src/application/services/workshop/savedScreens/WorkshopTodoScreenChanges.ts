/**
 * The To-dos screen's changes and their Undo (ADR 2026-12-04 D4, D5).
 *
 * - **Three ways a change lands,** by where the to-do lives:
 *   - the screen's own open room: through that room (`ownRoom`);
 *   - a saved session another tab has open: through that tab's room, found
 *     in the window's directory (D5);
 *   - any other saved session: through `WorkshopSavedSessionTodos`, a
 *     compare-and-swap under the named-session lock (ADR 2026-11-19 D6).
 * - **Nothing is written unless the to-do still holds `from`.** A to-do that
 *   moved is `changed-elsewhere`, and nothing changes.
 * - **Undo reverses only the screen's own change.** Each landed change is
 *   kept (newest `UNDO_LEDGER_SIZE`), keyed by its request id, with the
 *   `closedBy` it cleared. Undo restores `from` and that `closedBy` only while
 *   the to-do still holds `to` with no `closedBy`.
 * - **Logs** carry ids, statuses and outcomes, never a to-do's text or a title.
 */

import type {
  WorkshopTodoClosedBy,
  WorkshopTodoScreenOutcome,
  WorkshopTodoScreenTarget,
  WorkshopTodoStatus
} from '@messages';
import type { WorkshopSavedSessionTodos } from '@/application/services/workshop/todos/WorkshopSavedSessionTodos';
import type {
  WorkshopOpenRoomTodoActor,
  WorkshopOpenRoomTodoChange,
  WorkshopOpenRoomTodoOutcome,
  WorkshopOpenRoomTodos
} from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';

/** Landed changes an Undo can still name, per handler. */
export const UNDO_LEDGER_SIZE = 64;

export interface WorkshopTodoScreenChangeRequest {
  readonly requestId: string;
  /** The open room the screen showed: a change to it, or its Undo, lands only in that room. */
  readonly roomRevision: number;
  readonly target: WorkshopTodoScreenTarget;
  readonly todoId: string;
  readonly from: WorkshopTodoStatus;
  readonly to: WorkshopTodoStatus;
}

/** Why a change or an Undo landed nothing. */
export type WorkshopTodoScreenRefusal = Exclude<WorkshopTodoScreenOutcome, 'changed' | 'undone'>;

export type WorkshopTodoScreenChangeResult =
  | { readonly outcome: 'changed' | 'undone'; readonly status: WorkshopTodoStatus }
  /** `status`: on `changed-elsewhere`, the status the to-do holds now, when it was read. */
  | { readonly outcome: WorkshopTodoScreenRefusal; readonly status?: WorkshopTodoStatus };

type Applied =
  | { readonly kind: 'changed'; readonly cleared?: WorkshopTodoClosedBy }
  | { readonly kind: 'refused'; readonly reason: WorkshopTodoScreenRefusal; readonly current?: WorkshopTodoStatus };

/** What a change needs of its room and window. */
export interface WorkshopTodoScreenChangePorts {
  /** The screen's own open room. */
  readonly ownRoom: WorkshopOpenRoomTodoActor;
  /** Which room generation is open now. */
  readonly readRoomRevision: () => number;
  /** The room id of the other tab that has a named session open, if any. */
  readonly ownerOf: (sessionId: string) => string | undefined;
  readonly openRooms?: WorkshopOpenRoomTodos;
  readonly saved?: WorkshopSavedSessionTodos;
  readonly log: (line: string) => void;
}

interface LandedChange {
  readonly roomRevision: number;
  readonly target: WorkshopTodoScreenTarget;
  readonly todoId: string;
  readonly from: WorkshopTodoStatus;
  readonly to: WorkshopTodoStatus;
  readonly cleared?: WorkshopTodoClosedBy;
}

export class WorkshopTodoScreenChanges {
  private readonly landed = new Map<string, LandedChange>();

  constructor(private readonly ports: WorkshopTodoScreenChangePorts) {}

  async change(request: WorkshopTodoScreenChangeRequest): Promise<WorkshopTodoScreenChangeResult> {
    if (request.target.kind === 'current' && request.roomRevision !== this.ports.readRoomRevision()) {
      this.log('change', request.requestId, request, 'room-changed');
      return { outcome: 'room-changed' };
    }
    const outcome = await this.apply(request.target, { todoId: request.todoId, from: request.from, to: request.to });
    if (outcome.kind !== 'changed') {
      this.log('change', request.requestId, request, outcome.reason);
      return { outcome: outcome.reason, ...(outcome.current ? { status: outcome.current } : {}) };
    }
    this.remember(request.requestId, { ...request, ...(outcome.cleared ? { cleared: outcome.cleared } : {}) });
    this.log('change', request.requestId, request, 'changed');
    return { outcome: 'changed', status: request.to };
  }

  async undo(requestId: string, changeRequestId: string, roomRevision: number): Promise<WorkshopTodoScreenChangeResult> {
    const landed = this.landed.get(changeRequestId);
    if (!landed) {
      this.ports.log(`undo refused (requestId=${requestId}, reason=expired)`);
      return { outcome: 'expired' };
    }
    if (landed.target.kind === 'current' && (landed.roomRevision !== roomRevision || roomRevision !== this.ports.readRoomRevision())) {
      this.log('undo', requestId, landed, 'room-changed');
      return { outcome: 'room-changed' };
    }
    const outcome = await this.apply(landed.target, {
      todoId: landed.todoId,
      from: landed.to,
      to: landed.from,
      ...(landed.cleared ? { closedBy: landed.cleared } : {}),
      requireUnclosed: true
    });
    if (outcome.kind !== 'changed') {
      this.log('undo', requestId, landed, outcome.reason);
      return { outcome: outcome.reason, ...(outcome.current ? { status: outcome.current } : {}) };
    }
    this.landed.delete(changeRequestId);
    this.log('undo', requestId, landed, 'undone');
    return { outcome: 'undone', status: landed.from };
  }

  private async apply(
    target: WorkshopTodoScreenTarget,
    change: Omit<WorkshopOpenRoomTodoChange, 'sessionId'>
  ): Promise<Applied> {
    if (target.kind === 'current') {
      const outcome = this.ports.ownRoom.changeTodo(change);
      // The screen's own room: busy means a save or replacement of this room is in flight.
      return fromRoom(outcome, { busy: 'room-busy', notOpen: 'room-changed' });
    }
    const owner = this.ports.ownerOf(target.sessionId);
    if (owner !== undefined) {
      const actor = this.ports.openRooms?.actorFor(owner);
      if (!actor) {
        return { kind: 'refused', reason: 'busy' };
      }
      // The tab let the session go meanwhile: its file may be mid-flush, so the row reads afresh.
      return fromRoom(actor.changeTodo({ ...change, sessionId: target.sessionId }), { busy: 'busy', notOpen: 'changed-elsewhere' });
    }
    return this.applySaved(target.sessionId, change);
  }

  private async applySaved(
    sessionId: string,
    change: Omit<WorkshopOpenRoomTodoChange, 'sessionId'>
  ): Promise<Applied> {
    const saved = this.ports.saved;
    if (!saved) {
      return { kind: 'refused', reason: 'unavailable' };
    }
    const read = await saved.read(sessionId);
    if (read.kind === 'refused') {
      switch (read.reason) {
        case 'unknown-session':
          return { kind: 'refused', reason: 'unknown-session' };
        case 'session-needs-recovery':
          return { kind: 'refused', reason: 'recovery-required' };
        case 'store-unavailable':
          return { kind: 'refused', reason: 'busy' };
        case 'workspace-changed':
          return { kind: 'refused', reason: 'unavailable' };
        case 'unreadable-session':
          return { kind: 'refused', reason: 'failed' };
        default: {
          const unreachable: never = read.reason;
          return unreachable;
        }
      }
    }
    const todo = read.todos.find((candidate) => candidate.id === change.todoId);
    if (!todo) {
      return { kind: 'refused', reason: 'unknown-todo' };
    }
    if (todo.status !== change.from || (change.requireUnclosed && todo.closedBy)) {
      return { kind: 'refused', reason: 'changed-elsewhere', current: todo.status };
    }
    const written = await saved.write(read, [{
      todoId: change.todoId,
      status: change.to,
      ...(change.closedBy ? { closedBy: change.closedBy } : {})
    }]);
    if (written.kind === 'written') {
      return { kind: 'changed', ...(todo.closedBy ? { cleared: todo.closedBy } : {}) };
    }
    switch (written.reason) {
      case 'session-changed':
      case 'room-changed':
        return { kind: 'refused', reason: 'changed-elsewhere' };
      case 'session-not-found':
        return { kind: 'refused', reason: 'unknown-session' };
      case 'session-busy':
        return { kind: 'refused', reason: 'busy' };
      case 'sessions-unavailable':
        return { kind: 'refused', reason: 'unavailable' };
      case 'write-failed':
      case 'receipt-not-saved': // The port never answers it; a room checkpoint does.
        return { kind: 'refused', reason: 'failed' };
      default: {
        const unreachable: never = written.reason;
        return unreachable;
      }
    }
  }

  private remember(requestId: string, change: LandedChange): void {
    this.landed.delete(requestId);
    this.landed.set(requestId, change);
    while (this.landed.size > UNDO_LEDGER_SIZE) {
      const oldest = this.landed.keys().next().value as string;
      this.landed.delete(oldest);
    }
  }

  private log(kind: 'change' | 'undo', requestId: string, change: { target: WorkshopTodoScreenTarget; todoId: string; from: WorkshopTodoStatus; to: WorkshopTodoStatus }, outcome: string): void {
    const where = change.target.kind === 'current' ? 'current' : `sessionId=${change.target.sessionId}`;
    this.ports.log(`${kind} ${outcome} (requestId=${requestId}, ${where}, todoId=${change.todoId}, ${change.from}->${change.to})`);
  }
}

/** A room's answer in the screen's words: what `busy` and `not-open` mean depends on whose room it was. */
function fromRoom(
  outcome: WorkshopOpenRoomTodoOutcome,
  words: { busy: WorkshopTodoScreenRefusal; notOpen: WorkshopTodoScreenRefusal }
): Applied {
  if (outcome.kind === 'changed') {
    return outcome;
  }
  switch (outcome.reason) {
    case 'busy':
      return { kind: 'refused', reason: words.busy };
    case 'not-open':
      return { kind: 'refused', reason: words.notOpen };
    case 'changed-elsewhere':
      return { kind: 'refused', reason: 'changed-elsewhere', ...(outcome.current ? { current: outcome.current } : {}) };
    case 'unknown-todo':
      return { kind: 'refused', reason: 'unknown-todo' };
    default: {
      const unreachable: never = outcome.reason;
      return unreachable;
    }
  }
}
