/**
 * The To-dos screen's routes (ADR 2026-12-04 D3–D6).
 *
 * - `WORKSHOP_REQUEST_TODO_PAGE` / `WORKSHOP_CANCEL_TODO_PAGE`: one page of
 *   saved sessions' to-dos, through the room's `WorkshopSavedScreenPager`.
 *   One page is in flight per webview; a newer request or a cancel aborts it,
 *   and an aborted page answers nothing. Reads, registered directly.
 * - `WORKSHOP_TODO_SCREEN_CHANGE` / `WORKSHOP_TODO_SCREEN_UNDO`: Complete,
 *   Dismiss, Reopen and Undo, through `WorkshopTodoScreenChanges`. Registered
 *   behind the room's mutation gate: a change to this room waits out nothing
 *   and lands at once, and a refused one says so.
 * - `WORKSHOP_SAVED_SCREEN_REVEAL_AT`: open a saved session without replacing
 *   this room (D6; #74). The tab that has it open shows the turn, or a part of
 *   a split reply, through the window's directory; otherwise
 *   `openWorkshopSavedSessionElsewhere` (a persona link's own steps) reads it
 *   and opens it in a new tab, landing there. The Bookmarks, To-dos and
 *   Reactions tabs' Open at message use it, and so does an in-tab Open of a
 *   room with work, naming no turn. A read: it never replaces this room.
 *
 * It is also this room's actor in the window's open-room directory (D5): another
 * tab's screen changes this room's to-dos, or reveals a turn here, through it.
 *
 * Every request echoes its webview-minted id. Logs name ids, counts and
 * outcomes, never a to-do's text, a finding or a title.
 */

import { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopCancelTodoPageMessage,
  type WorkshopRequestTodoPageMessage,
  type WorkshopRevealTurnMessage,
  type WorkshopTodoPageMessage,
  type WorkshopTodoPagePayload,
  type WorkshopTodoScreenChangeMessage,
  type WorkshopTodoScreenOutcome,
  type WorkshopSavedScreenRevealAtMessage,
  type WorkshopSavedScreenRevealResultMessage,
  type WorkshopTodoScreenResultMessage,
  type WorkshopTodoScreenTarget,
  type WorkshopTodoScreenUndoMessage,
  type WorkshopTodoStatus,
  type WorkshopSavedSessionOpenOutcome,
  type WorkshopSavedSessionOpenRefusal
} from '@messages';
import { WORKSHOP_TODO_SCREEN_WORDS } from '@shared/constants/workshopTodoBrowserWords';
import type { WorkshopSavedScreenUnavailableReason } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import type { WorkshopSavedScreenPorts } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPorts';
import { WORKSHOP_TODO_SCREEN_ROWS } from '@/application/services/workshop/savedScreens/WorkshopTodoScreenRows';
import type {
  WorkshopOpenRoomTodoActor,
  WorkshopOpenRoomTodoChange,
  WorkshopOpenRoomTodoOutcome
} from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import { WorkshopTodoScreenChanges } from '@/application/services/workshop/savedScreens/WorkshopTodoScreenChanges';
import type { WorkshopSavedSessionTodos } from '@/application/services/workshop/todos/WorkshopSavedSessionTodos';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import {
  openWorkshopSavedSessionElsewhere,
  type WorkshopSavedSessionDestinationPorts
} from '@handlers/domain/workshop/WorkshopSavedSessionDestination';

/** The room facts this handler reads. */
export interface WorkshopTodoBrowserRoomState {
  isSessionOperationPending(): boolean;
  waitForSessionOperations(): Promise<void>;
  openRoomIdentity(): { sessionId: string; namedSessionId?: string };
  otherNamedSessionOwner(sessionId: string): string | undefined;
}

/** What the reveal route's fallback opens with (#74): a saved session's read and the panel's tab port. */
export type WorkshopTodoBrowserDestination = Pick<WorkshopSavedSessionDestinationPorts, 'read' | 'openTab'>;

export interface WorkshopTodoBrowserEffects {
  markDirty(reason: string): void;
  postSessionState(): void;
  reportError(message: string): void;
  revealWorkshopRoom?: (roomId: string) => boolean;
}

const REQUEST_ID_CHARACTERS = 128;
/** Without the panel's ports nothing opens elsewhere (the destination answers `failed` before any read). */
const UNREAD: WorkshopTodoBrowserDestination['read'] = {
  savedSession: () => Promise.resolve({ available: false, reason: 'not-ready' } as const)
};
const CURSOR_CHARACTERS = 512;
const ID_CHARACTERS = 256;
const STATUSES: readonly WorkshopTodoStatus[] = ['open', 'completed', 'dismissed'];
const ROOM_CHANGED = 'The room changed before the to-dos could be shown.';
const PAGE_FAILED = 'The saved sessions couldn’t be read just now.';
const WALK_EXPIRED = 'The list of saved sessions was reset. Close To-dos and open it again.';
const MALFORMED = 'That request could not be read.';

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the reasons' kebab-case words. */
const UNAVAILABLE: Readonly<Record<WorkshopSavedScreenUnavailableReason, string>> = {
  'no-workspace': 'Saved sessions need an open folder. Open a single folder to browse their to-dos.',
  'multi-root': 'Saved sessions need a single-folder workspace. Open one folder to browse their to-dos.',
  'workspace-changed': 'The workspace changed while the to-dos were read. Try again.',
  'not-ready': 'The room changed while the to-dos were read. Try again.'
};
/* eslint-enable @typescript-eslint/naming-convention */

export class WorkshopTodoBrowserHandler implements WorkshopOpenRoomTodoActor {
  private inFlight?: { requestId: string; controller: AbortController };
  private readonly changes: WorkshopTodoScreenChanges;
  private readonly unregister?: () => void;

  constructor(
    private readonly session: Pick<WorkshopSessionService, 'findTodo' | 'setTodoStatus' | 'readRoomRevision'>,
    private readonly room: WorkshopTodoBrowserRoomState,
    private readonly effects: WorkshopTodoBrowserEffects,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly ports?: WorkshopSavedScreenPorts,
    saved?: WorkshopSavedSessionTodos,
    private readonly destination?: WorkshopTodoBrowserDestination
  ) {
    this.changes = new WorkshopTodoScreenChanges({
      ownRoom: this,
      readRoomRevision: () => this.session.readRoomRevision(),
      ownerOf: (sessionId) => this.room.otherNamedSessionOwner(sessionId),
      ...(ports ? { openRooms: ports.openRooms } : {}),
      ...(saved ? { saved } : {}),
      log: (line) => this.log(line)
    });
    this.unregister = ports?.openRooms.register(ports.roomId, this);
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    router.register(MessageType.WORKSHOP_REQUEST_TODO_PAGE, this.handleRequestPage.bind(this));
    router.register(MessageType.WORKSHOP_CANCEL_TODO_PAGE, this.handleCancelPage.bind(this));
    registerMutation(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, this.handleChange.bind(this), undefined,
      (_reason, message: WorkshopTodoScreenChangeMessage) => this.answerBlocked(message.payload));
    registerMutation(MessageType.WORKSHOP_TODO_SCREEN_UNDO, this.handleUndo.bind(this), undefined,
      (_reason, message: WorkshopTodoScreenUndoMessage) => this.answerBlocked(message.payload));
    router.register(MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT, this.handleRevealAt.bind(this));
  }

  /** Stop any page still being read, and leave the window's directory (the webview is going). */
  dispose(): void {
    this.inFlight?.controller.abort();
    this.inFlight = undefined;
    this.unregister?.();
  }

  // ── This room as the directory's actor (D5) ──

  changeTodo(change: WorkshopOpenRoomTodoChange): WorkshopOpenRoomTodoOutcome {
    if (change.sessionId !== undefined && this.room.openRoomIdentity().namedSessionId !== change.sessionId) {
      return { kind: 'refused', reason: 'not-open' };
    }
    if (this.room.isSessionOperationPending()) {
      return { kind: 'refused', reason: 'busy' };
    }
    const todo = this.session.findTodo(change.todoId);
    if (!todo) {
      return { kind: 'refused', reason: 'unknown-todo' };
    }
    if (todo.status !== change.from || (change.requireUnclosed && todo.closedBy)) {
      // The status it holds now, so the row shows it and a retry starts from it (PR #405 review F3).
      return { kind: 'refused', reason: 'changed-elsewhere', current: todo.status };
    }
    const cleared = todo.closedBy;
    try {
      this.session.setTodoStatus(change.todoId, change.to, change.closedBy);
    } catch {
      return { kind: 'refused', reason: 'unknown-todo' };
    }
    this.effects.markDirty('to-do changed from the To-dos screen');
    this.effects.postSessionState();
    return { kind: 'changed', ...(cleared ? { cleared } : {}) };
  }

  revealTurn(sessionId: string, turnId: string, part?: number): boolean {
    if (!this.ports || this.room.openRoomIdentity().namedSessionId !== sessionId) {
      return false;
    }
    if (!this.effects.revealWorkshopRoom?.(this.ports.roomId)) {
      return false;
    }
    const message: WorkshopRevealTurnMessage = {
      type: MessageType.WORKSHOP_REVEAL_TURN,
      source: 'extension.workshop',
      payload: { turnId, ...(part !== undefined ? { part } : {}) },
      timestamp: Date.now()
    };
    void this.postMessage(message);
    this.log(`reveal turn (sessionId=${sessionId}, turnId=${turnId}${part !== undefined ? `, part=${part}` : ''})`);
    return true;
  }

  // ── Routes ──

  async handleRequestPage(message: WorkshopRequestTodoPageMessage): Promise<void> {
    const payload = message.payload;
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.effects.reportError('A to-dos page must carry its request id');
      return;
    }
    const roomRevision = revisionOf(payload);
    const after = payload?.after;
    if (after !== undefined && boundedText(after, CURSOR_CHARACTERS) === undefined) {
      this.postPage({ requestId, roomRevision, error: MALFORMED }, 'refused', 'malformed');
      return;
    }
    if (!this.ports) {
      this.postPage({ requestId, roomRevision, error: PAGE_FAILED }, 'refused', 'no-pager');
      return;
    }
    this.inFlight?.controller.abort();
    const controller = new AbortController();
    this.inFlight = { requestId, controller };
    try {
      if (!(await this.sameRoom(roomRevision))) {
        this.postPage({ requestId, roomRevision, error: ROOM_CHANGED }, 'refused', 'room-changed');
        return;
      }
      const result = await this.ports.pager.page(after !== undefined ? { after } : {}, WORKSHOP_TODO_SCREEN_ROWS, controller.signal);
      if (controller.signal.aborted) {
        this.log(`todo page cancelled (requestId=${requestId})`);
        return;
      }
      if (this.session.readRoomRevision() !== roomRevision) {
        this.postPage({ requestId, roomRevision, error: ROOM_CHANGED }, 'refused', 'room-changed');
        return;
      }
      switch (result.kind) {
        case 'page': {
          const { sessions, ...counts } = result.page;
          const page = { ...counts, sessions: sessions.map(({ items, ...session }) => ({ ...session, todos: items })) };
          this.postPage({ requestId, roomRevision, page }, 'sent');
          return;
        }
        case 'walk-expired':
          this.postPage({ requestId, roomRevision, error: WALK_EXPIRED }, 'refused', 'walk-expired');
          return;
        case 'unavailable':
          this.postPage({ requestId, roomRevision, error: UNAVAILABLE[result.reason] }, 'refused', result.reason);
          return;
        default: {
          const unreachable: never = result;
          return unreachable;
        }
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        this.log(`todo page cancelled (requestId=${requestId})`);
        return;
      }
      this.log(`todo page failed (requestId=${requestId}): ${error instanceof Error ? error.name : 'error'}`);
      this.postPage({ requestId, roomRevision, error: PAGE_FAILED }, 'refused', 'error');
    } finally {
      if (this.inFlight?.controller === controller) {
        this.inFlight = undefined;
      }
    }
  }

  async handleCancelPage(message: WorkshopCancelTodoPageMessage): Promise<void> {
    const requestId = boundedText(message.payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId !== undefined && this.inFlight?.requestId === requestId) {
      this.inFlight.controller.abort();
    }
  }

  async handleChange(message: WorkshopTodoScreenChangeMessage): Promise<void> {
    const payload = message.payload;
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.effects.reportError(WORKSHOP_TODO_SCREEN_WORDS['invalid-request']);
      return;
    }
    const target = targetOf(payload?.target);
    const todoId = boundedText(payload?.todoId, ID_CHARACTERS);
    const from = statusOf(payload?.from);
    const to = statusOf(payload?.to);
    if (!target || todoId === undefined || !from || !to || from === to) {
      this.answer(requestId, 'invalid-request');
      return;
    }
    try {
      const result = await this.changes.change({ requestId, roomRevision: revisionOf(payload), target, todoId, from, to });
      this.answer(requestId, result.outcome, 'status' in result ? result.status : undefined);
    } catch (error) {
      this.log(`change failed (requestId=${requestId}): ${error instanceof Error ? error.name : 'error'}`);
      this.answer(requestId, 'failed');
    }
  }

  async handleUndo(message: WorkshopTodoScreenUndoMessage): Promise<void> {
    const payload = message.payload;
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.effects.reportError(WORKSHOP_TODO_SCREEN_WORDS['invalid-request']);
      return;
    }
    const changeRequestId = boundedText(payload?.changeRequestId, REQUEST_ID_CHARACTERS);
    if (changeRequestId === undefined) {
      this.answer(requestId, 'invalid-request');
      return;
    }
    try {
      const result = await this.changes.undo(requestId, changeRequestId, revisionOf(payload));
      this.answer(requestId, result.outcome, 'status' in result ? result.status : undefined);
    } catch (error) {
      this.log(`undo failed (requestId=${requestId}): ${error instanceof Error ? error.name : 'error'}`);
      this.answer(requestId, 'failed');
    }
  }

  async handleRevealAt(message: WorkshopSavedScreenRevealAtMessage): Promise<void> {
    const payload = message.payload;
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.effects.reportError(WORKSHOP_TODO_SCREEN_WORDS['invalid-request']);
      return;
    }
    const sessionId = boundedText(payload?.sessionId, ID_CHARACTERS);
    const turnId = payload?.turnId === undefined ? undefined : boundedText(payload.turnId, ID_CHARACTERS);
    const part = payload?.part;
    const roomRevision = payload?.roomRevision;
    const valid = sessionId !== undefined
      && (payload?.turnId === undefined || turnId !== undefined)
      && (part === undefined || (turnId !== undefined && typeof part === 'number' && Number.isSafeInteger(part) && part >= 0 && part < 16))
      && typeof roomRevision === 'number' && Number.isSafeInteger(roomRevision) && roomRevision >= 0;
    let result: { outcome: WorkshopSavedSessionOpenOutcome; reason?: WorkshopSavedSessionOpenRefusal };
    if (!valid) {
      result = { outcome: 'refused', reason: 'invalid-request' };
    } else {
      try {
        result = await this.revealOrOpen(sessionId, turnId, part as number | undefined, roomRevision);
      } catch (error) {
        this.log(`reveal failed (requestId=${requestId}): ${error instanceof Error ? error.name : 'error'}`);
        result = { outcome: 'failed' };
      }
    }
    this.log(`reveal ${result.outcome}${result.reason ? ` (${result.reason})` : ''} (requestId=${requestId}, turn=${turnId !== undefined ? 'yes' : 'no'})`);
    const reply: WorkshopSavedScreenRevealResultMessage = {
      type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT,
      source: 'extension.workshop',
      payload: { requestId, outcome: result.outcome, ...(result.reason ? { reason: result.reason } : {}) },
      timestamp: Date.now()
    };
    void this.postMessage(reply);
  }

  /** The tab that has it open shows the turn (D6); otherwise a persona link's own steps open it elsewhere (#74). */
  private async revealOrOpen(
    sessionId: string,
    turnId: string | undefined,
    part: number | undefined,
    roomRevision: number
  ): Promise<{ outcome: WorkshopSavedSessionOpenOutcome; reason?: WorkshopSavedSessionOpenRefusal }> {
    while (this.room.isSessionOperationPending()) {
      await this.room.waitForSessionOperations();
    }
    if (this.session.readRoomRevision() !== roomRevision) {
      return { outcome: 'refused', reason: 'room-changed' };
    }
    const owner = turnId !== undefined ? this.room.otherNamedSessionOwner(sessionId) : undefined;
    if (owner !== undefined && this.ports?.openRooms.actorFor(owner)?.revealTurn(sessionId, turnId!, part) === true) {
      return { outcome: 'revealed' };
    }
    const outcome = await openWorkshopSavedSessionElsewhere({
      session: this.session,
      room: this.room,
      read: this.destination?.read ?? UNREAD,
      ...(this.destination?.openTab ? { openTab: this.destination.openTab } : {})
    }, { sessionId, ...(turnId !== undefined ? { turnId } : {}), ...(part !== undefined ? { part } : {}) }, roomRevision);
    return outcome === 'room-changed' ? { outcome: 'refused', reason: 'room-changed' } : { outcome };
  }

  private answerBlocked(payload: { requestId?: unknown } | undefined): void {
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId !== undefined) {
      this.answer(requestId, 'room-busy');
    }
  }

  private answer(requestId: string, outcome: WorkshopTodoScreenOutcome, status?: WorkshopTodoStatus): void {
    this.log(`screen ${outcome} (requestId=${requestId}${status ? `, status=${status}` : ''})`);
    const reply: WorkshopTodoScreenResultMessage = {
      type: MessageType.WORKSHOP_TODO_SCREEN_RESULT,
      source: 'extension.workshop',
      payload: { requestId, outcome, message: WORKSHOP_TODO_SCREEN_WORDS[outcome], ...(status ? { status } : {}) },
      timestamp: Date.now()
    };
    void this.postMessage(reply);
  }

  private async sameRoom(roomRevision: number): Promise<boolean> {
    while (this.room.isSessionOperationPending()) {
      await this.room.waitForSessionOperations();
    }
    return this.session.readRoomRevision() === roomRevision;
  }

  private postPage(payload: WorkshopTodoPagePayload, outcome: 'sent' | 'refused', reason?: string): void {
    const counts = payload.page
      ? `, read=${payload.page.read}, unreadable=${payload.page.unreadable}, ambiguous=${payload.page.ambiguous}, remaining=${payload.page.remaining}`
      : '';
    this.log(`todo page ${outcome} (requestId=${payload.requestId}${counts}${reason ? `, reason=${reason}` : ''})`);
    const reply: WorkshopTodoPageMessage = {
      type: MessageType.WORKSHOP_TODO_PAGE,
      source: 'extension.workshop',
      payload,
      timestamp: Date.now()
    };
    void this.postMessage(reply);
  }

  private log(line: string): void {
    this.outputChannel.appendLine(`[WorkshopTodoBrowserHandler] ${line}`);
  }
}

function boundedText(value: unknown, limit: number): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= limit ? value : undefined;
}

function revisionOf(payload: { roomRevision?: unknown } | undefined): number {
  const revision = payload?.roomRevision;
  return typeof revision === 'number' && Number.isSafeInteger(revision) ? revision : -1;
}

function statusOf(value: unknown): WorkshopTodoStatus | undefined {
  return STATUSES.find((status) => status === value);
}

function targetOf(value: unknown): WorkshopTodoScreenTarget | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const target = value as Record<string, unknown>;
  if (target.kind === 'current') {
    return { kind: 'current' };
  }
  const sessionId = boundedText(target.sessionId, ID_CHARACTERS);
  return target.kind === 'saved' && sessionId !== undefined ? { kind: 'saved', sessionId } : undefined;
}
