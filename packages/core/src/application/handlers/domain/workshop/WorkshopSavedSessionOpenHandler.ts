/**
 * A persona's saved-session link, opened by the writer (ADR 2026-12-04 D13;
 * #70): `WORKSHOP_OPEN_SAVED_SESSION` in, by ids only, answered by request
 * id. The link is read from the reply in this room's own ledger, so the
 * webview never names a session.
 *
 * - **A read, never a mutation.** It changes nothing in this room, so it is
 *   not behind the gate; it waits out a room replacement in flight, then
 *   checks the room revision the press was drawn in.
 * - **The destination, in order:** this tab's own session (`this-room`; the
 *   webview scrolls); a tab that already holds it (O3), checked before
 *   anything is awaited; otherwise the session is read first, so one that is
 *   gone, being saved in another window, left mid-save or claimed by two
 *   files opens no tab; then the provider's reveal-or-open lands on the turn.
 * - **Logs** carry the reply's turn id and the outcome, never a title.
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport, WorkshopUiActions } from '@handlers/MessageHandlerContracts';
import type { WorkshopBookmarkBrowserPort } from '@handlers/domain/workshop/WorkshopBookmarkBrowserHandler';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopRecallSavedSession } from '@/application/services/workshop/recall/WorkshopRecallSavedSession';
import type { WorkshopRecallUnavailable } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import type { LogSink } from '@/platform';
import {
  MessageType,
  WORKSHOP_SAVED_SESSION_OPEN_REFUSALS,
  type WorkshopTurn,
  type WorkshopOpenSavedSessionMessage,
  type WorkshopOpenSavedSessionResultPayload,
  type WorkshopSavedSessionOpenOutcome,
  type WorkshopSavedSessionOpenRefusal
} from '@messages';

/** The room facts the press reads. */
export interface WorkshopSavedSessionOpenRoom {
  isSessionOperationPending(): boolean;
  waitForSessionOperations(): Promise<void>;
  openRoomIdentity(): { sessionId: string; namedSessionId?: string };
  /** The other room that holds a named session now, if any (ADR 2026-11-25 D4). */
  otherNamedSessionOwner(sessionId: string): string | undefined;
}

export interface WorkshopSavedSessionOpenPorts {
  readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomTurn' | 'readRoomLedger'>;
  readonly room: WorkshopSavedSessionOpenRoom;
  readonly read: Pick<WorkshopBookmarkBrowserPort, 'savedSession'>;
  /** Absent outside the Workshop panel: every press then answers `failed`. */
  readonly openTab?: WorkshopUiActions['openSavedWorkshopSession'];
}

const REQUEST_ID_CHARACTERS = 128;
const TURN_ID_CHARACTERS = 256;

export class WorkshopSavedSessionOpenHandler {
  constructor(
    private readonly ports: WorkshopSavedSessionOpenPorts,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_OPEN_SAVED_SESSION, this.handleOpen.bind(this));
  }

  async handleOpen(message: WorkshopOpenSavedSessionMessage): Promise<void> {
    const payload = message.payload;
    const requestId = typeof payload?.requestId === 'string' && payload.requestId.length > 0
      && payload.requestId.length <= REQUEST_ID_CHARACTERS ? payload.requestId : undefined;
    if (requestId === undefined) {
      this.outputChannel.appendLine('[WorkshopSavedSessionOpen] Refused (malformed request id)');
      return;
    }
    const roomRevision = Number.isSafeInteger(payload.roomRevision) && payload.roomRevision >= 0 ? payload.roomRevision : -1;
    const turnId = typeof payload.turnId === 'string' && payload.turnId.length > 0 && payload.turnId.length <= TURN_ID_CHARACTERS
      ? payload.turnId : undefined;
    const answer = (outcome: WorkshopSavedSessionOpenOutcome, reason?: WorkshopSavedSessionOpenRefusal): Promise<void> =>
      this.answer({ requestId, roomRevision, turnId: turnId ?? '', outcome, ...(reason ? { reason } : {}) });
    if (roomRevision < 0 || turnId === undefined) {
      return answer('refused', 'invalid-request');
    }
    let outcome: WorkshopSavedSessionOpenOutcome | WorkshopSavedSessionOpenRefusal;
    try {
      outcome = await this.open(roomRevision, turnId);
    } catch {
      outcome = 'failed';
    }
    return isRefusal(outcome) ? answer('refused', outcome) : answer(outcome);
  }

  private async open(roomRevision: number, turnId: string): Promise<WorkshopSavedSessionOpenOutcome | WorkshopSavedSessionOpenRefusal> {
    const { session, room, read, openTab } = this.ports;
    while (room.isSessionOperationPending()) {
      await room.waitForSessionOperations();
    }
    if (session.readRoomRevision() !== roomRevision) {
      return 'room-changed';
    }
    const link = workshopSavedSessionLinkOf(session, turnId);
    if (!link) {
      return 'no-link';
    }
    const identity = room.openRoomIdentity();
    if (link.sessionId === identity.namedSessionId || link.sessionId === identity.sessionId) {
      return 'this-room';
    }
    if (!openTab) {
      return 'failed';
    }
    // O3: a tab that holds it is shown, with no read first.
    if (room.otherNamedSessionOwner(link.sessionId) !== undefined) {
      return openTab(link.sessionId, link.turnId);
    }
    const verdict = savedSessionOpenVerdict(await read.savedSession(link.sessionId, link.turnId));
    if (verdict !== 'open') {
      return verdict;
    }
    // The writer may have moved on while the session was read (PR #417 Astra P2): a replacement queued or
    // landed means this press belongs to a room no longer shown, so nothing opens after the newer navigation.
    if (room.isSessionOperationPending() || session.readRoomRevision() !== roomRevision) {
      return 'room-changed';
    }
    // Another tab may have opened it meanwhile: the provider's reveal-or-open shows that tab.
    return openTab(link.sessionId, link.turnId);
  }

  private answer(payload: WorkshopOpenSavedSessionResultPayload): Promise<void> {
    this.outputChannel.appendLine(`[WorkshopSavedSessionOpen] ${payload.outcome}${payload.reason ? ` (${payload.reason})` : ''} (turnId=${payload.turnId})`);
    return Promise.resolve(this.postMessage({
      type: MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT, source: 'extension.workshop', timestamp: Date.now(), payload
    })).then(() => undefined);
  }
}

/**
 * The link a reply's chip opens: the reply's own, else that of the latest
 * trailer-only retry answer drawn into its bubble (D6), found along the
 * chain of `trailerRetryAnswer.sourceTurnId` back to this reply.
 */
export function workshopSavedSessionLinkOf(
  session: Pick<WorkshopSessionService, 'readRoomTurn' | 'readRoomLedger'>,
  turnId: string
): NonNullable<WorkshopTurn['goToSavedSession']> | undefined {
  const own = session.readRoomTurn(turnId);
  if (!own || own.goToSavedSession) {
    return own?.goToSavedSession;
  }
  const ledger = session.readRoomLedger();
  const byId = new Map(ledger.map((turn) => [turn.id, turn]));
  const rootOf = (turn: WorkshopTurn): string => {
    let current = turn;
    for (let steps = 0; current.trailerRetryAnswer?.trailersOnly && steps < ledger.length; steps++) {
      const source = byId.get(current.trailerRetryAnswer.sourceTurnId);
      if (!source) { break; }
      current = source;
    }
    return current.id;
  };
  for (let index = ledger.length - 1; index >= 0; index--) {
    const turn = ledger[index];
    if (turn.goToSavedSession && turn.trailerRetryAnswer?.trailersOnly && rootOf(turn) === turnId) {
      return turn.goToSavedSession;
    }
  }
  return undefined;
}

/** A read's answer: open, or why no tab opens (the design's frame 7). */
export function savedSessionOpenVerdict(
  read: WorkshopRecallSavedSession | WorkshopRecallUnavailable
): 'open' | Extract<WorkshopSavedSessionOpenOutcome, 'this-room' | 'session-gone' | 'session-busy' | 'recovery-required' | 'ambiguous-session' | 'failed'> {
  if ('available' in read) {
    return 'failed';
  }
  switch (read.kind) {
    case 'found':
      return 'open';
    case 'live-session':
      return 'this-room';
    case 'unknown-session':
      return 'session-gone';
    case 'ambiguous-session':
      return 'ambiguous-session';
    case 'busy':
      return 'session-busy';
    case 'recovery-required':
      return 'recovery-required';
    case 'unreadable':
      return 'failed';
    default:
      return assertNever(read);
  }
}

function isRefusal(value: WorkshopSavedSessionOpenOutcome | WorkshopSavedSessionOpenRefusal): value is WorkshopSavedSessionOpenRefusal {
  return (WORKSHOP_SAVED_SESSION_OPEN_REFUSALS as readonly string[]).includes(value);
}

function assertNever(value: never): never {
  throw new Error(`Unhandled saved-session read: ${JSON.stringify(value)}`);
}
