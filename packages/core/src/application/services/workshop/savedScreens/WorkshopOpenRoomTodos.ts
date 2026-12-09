/**
 * The window's open rooms, as the To-dos screen reaches them (ADR 2026-12-04
 * D5, D6). A saved session open in a Workshop tab has one live writer, its
 * room (ADR 2026-11-25 D4), so a change the screen makes to it goes through
 * that room, never the file: the room's next autosave then writes it.
 *
 * - **Built once,** in `extension.ts`, and placed in `CoreServices`. Each
 *   room's `WorkshopTodoBrowserHandler` registers its actor under its room id
 *   and unregisters when it is disposed.
 * - **Scoped:** an actor changes one to-do's status, or reveals a turn.
 *   Nothing else crosses from one tab's handler into another's room.
 * - The owner of a named session is the named-session owners registry's
 *   (`otherNamedSessionOwner`); this directory only finds its actor.
 */

import type { WorkshopTodoClosedBy, WorkshopTodoStatus } from '@messages';

/** One change an open room is asked to make to its own to-do. */
export interface WorkshopOpenRoomTodoChange {
  /** The named session the asker believes the room holds; absent for the asker's own room. */
  readonly sessionId?: string;
  readonly todoId: string;
  /** The status the to-do must still hold. */
  readonly from: WorkshopTodoStatus;
  readonly to: WorkshopTodoStatus;
  /** Set on the to-do (an Undo restoring a persona's close); absent clears it, as the writer's change does. */
  readonly closedBy?: WorkshopTodoClosedBy;
  /** Refuse when the to-do carries a `closedBy` (an Undo: the screen's change left none). */
  readonly requireUnclosed?: boolean;
}

export type WorkshopOpenRoomTodoOutcome =
  /** `cleared`: the `closedBy` the change replaced, which an Undo restores. */
  | { readonly kind: 'changed'; readonly cleared?: WorkshopTodoClosedBy }
  | { readonly kind: 'refused'; readonly reason: 'changed-elsewhere' | 'unknown-todo' | 'busy' | 'not-open'; readonly current?: WorkshopTodoStatus };

export interface WorkshopOpenRoomTodoActor {
  /** Change one of this room's to-dos, synchronously, behind its own room's gate. */
  changeTodo(change: WorkshopOpenRoomTodoChange): WorkshopOpenRoomTodoOutcome;
  /** Reveal this room's tab at a turn (or one part of a split reply), when the room holds `sessionId`; false otherwise. */
  revealTurn(sessionId: string, turnId: string, part?: number): boolean;
}

export class WorkshopOpenRoomTodos {
  private readonly actors = new Map<string, WorkshopOpenRoomTodoActor>();

  /** Register a room's actor; the returned function unregisters it, and only it. */
  register(roomId: string, actor: WorkshopOpenRoomTodoActor): () => void {
    this.actors.set(roomId, actor);
    return () => {
      if (this.actors.get(roomId) === actor) {
        this.actors.delete(roomId);
      }
    };
  }

  actorFor(roomId: string): WorkshopOpenRoomTodoActor | undefined {
    return this.actors.get(roomId);
  }
}
