/**
 * The To-dos screen (ADR 2026-12-04 D1–D7): every to-do the writer kept, in
 * the open room and every saved session, with Complete, Dismiss, Reopen and
 * Undo. The writer's own view: nothing here reaches a persona, a room frame
 * or provider history.
 *
 * - **The open room's rows** are the snapshot's `todos` (D2): no route here.
 * - **Saved sessions** come a page at a time (D3), by an opaque cursor the
 *   host returns, through the store's paged walk; each page says how many
 *   sessions it read, could not read, and has yet to read.
 * - **A change** names its target and to-do by id, with the status the row
 *   showed and the one it asks for (D4). The host writes only while the to-do
 *   still holds `from`; Undo names the change by its request id.
 * - Every request carries a webview-minted `requestId` the host echoes, and
 *   the webview takes only the pending request's answer.
 *
 * To-do text, findings and titles are writer text: shown, never logged.
 */

import { MessageEnvelope, MessageType } from '../base';
import type { WorkshopTodoItem, WorkshopTodoStatus } from './session';

/** A saved session's to-dos, as one page carries them. */
export interface WorkshopTodoBrowserSession {
  sessionId: string;
  title: string;
  /** ISO time it was last saved. */
  savedAt: string;
  /** A lock beside its file (ADR 2026-11-19 D6e): its to-dos can't change until it clears. */
  lock?: 'busy' | 'recovery-required';
  /** Another Workshop tab of this window has it open: its changes go through that tab's room (D5). */
  openInTab?: true;
  /** The list's order; `stale` against the excerpt version the session ended on. */
  todos: WorkshopTodoItem[];
}

export interface WorkshopTodoPage {
  /** Sessions this page read that hold to-dos, newest file first. */
  sessions: WorkshopTodoBrowserSession[];
  /** Saved sessions this page read. */
  read: number;
  /** Session files this page could not read. */
  unreadable: number;
  /** Those of them it can name. */
  unreadableSessions: Array<{ sessionId: string; title: string }>;
  /** Session files this page did not read because another file of the walk claims the same id. */
  ambiguous: number;
  ambiguousSessionIds: string[];
  /** Session files not read yet. */
  remaining: number;
  /** Pass as `after` for the next page; absent once every session was read. */
  next?: string;
}

/** Ask for one page of saved sessions' to-dos. */
export interface WorkshopRequestTodoPagePayload {
  requestId: string;
  /** The room on screen: the host answers only while it is still the room. */
  roomRevision: number;
  /** The previous page's `next`; absent for the first page. */
  after?: string;
}

export interface WorkshopRequestTodoPageMessage extends MessageEnvelope<WorkshopRequestTodoPagePayload> {
  type: MessageType.WORKSHOP_REQUEST_TODO_PAGE;
}

/** Stop the page being read (the screen closed, or the room changed). */
export interface WorkshopCancelTodoPagePayload {
  requestId: string;
}

export interface WorkshopCancelTodoPageMessage extends MessageEnvelope<WorkshopCancelTodoPagePayload> {
  type: MessageType.WORKSHOP_CANCEL_TODO_PAGE;
}

export interface WorkshopTodoPagePayload {
  requestId: string;
  roomRevision: number;
  /** Absent when the host refused; then `error` says why, naming no content. */
  page?: WorkshopTodoPage;
  error?: string;
}

export interface WorkshopTodoPageMessage extends MessageEnvelope<WorkshopTodoPagePayload> {
  type: MessageType.WORKSHOP_TODO_PAGE;
}

/** Whose to-do a change names: the open room, or a saved session by id. */
export type WorkshopTodoScreenTarget =
  | { kind: 'current' }
  | { kind: 'saved'; sessionId: string };

/** Complete, Dismiss or Reopen one to-do from the screen. */
export interface WorkshopTodoScreenChangePayload {
  requestId: string;
  roomRevision: number;
  target: WorkshopTodoScreenTarget;
  todoId: string;
  /** The status the row showed: nothing is written unless the to-do still holds it. */
  from: WorkshopTodoStatus;
  to: WorkshopTodoStatus;
}

export interface WorkshopTodoScreenChangeMessage extends MessageEnvelope<WorkshopTodoScreenChangePayload> {
  type: MessageType.WORKSHOP_TODO_SCREEN_CHANGE;
}

/** Undo one of the screen's own changes, named by that change's request id. */
export interface WorkshopTodoScreenUndoPayload {
  requestId: string;
  roomRevision: number;
  changeRequestId: string;
}

export interface WorkshopTodoScreenUndoMessage extends MessageEnvelope<WorkshopTodoScreenUndoPayload> {
  type: MessageType.WORKSHOP_TODO_SCREEN_UNDO;
}

/** Show a saved session's turn, or one part of a split reply, in the Workshop tab that has it open (D6). */
export interface WorkshopSavedScreenRevealAtPayload {
  requestId: string;
  sessionId: string;
  turnId: string;
  part?: number;
}

export interface WorkshopSavedScreenRevealAtMessage extends MessageEnvelope<WorkshopSavedScreenRevealAtPayload> {
  type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT;
}

/** Whether a tab had the session open and showed the turn; when not, the screen opens it here. */
export interface WorkshopSavedScreenRevealResultMessage extends MessageEnvelope<{ requestId: string; revealed: boolean }> {
  type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT;
}

/** What became of a change or an Undo. */
export type WorkshopTodoScreenOutcome =
  | 'changed'
  | 'undone'
  | 'changed-elsewhere'
  | 'busy'
  | 'recovery-required'
  | 'unknown-session'
  | 'unknown-todo'
  | 'room-changed'
  | 'room-busy'
  | 'expired'
  | 'unavailable'
  | 'invalid-request'
  | 'failed';

export interface WorkshopTodoScreenResultPayload {
  requestId: string;
  outcome: WorkshopTodoScreenOutcome;
  /** The host's words for the outcome. */
  message: string;
  /**
   * The to-do's status after a change or Undo landed; on `changed-elsewhere`,
   * the status it holds now, when the host read it.
   */
  status?: WorkshopTodoStatus;
}

export interface WorkshopTodoScreenResultMessage extends MessageEnvelope<WorkshopTodoScreenResultPayload> {
  type: MessageType.WORKSHOP_TODO_SCREEN_RESULT;
}

/** The host asks this tab's webview to show a turn: another tab's saved-item screen asked for it (D6). */
export interface WorkshopRevealTurnPayload {
  turnId: string;
  /** The part of a split reply to land on. */
  part?: number;
}

export interface WorkshopRevealTurnMessage extends MessageEnvelope<WorkshopRevealTurnPayload> {
  type: MessageType.WORKSHOP_REVEAL_TURN;
}
