/**
 * A persona's saved-session link, opened by the writer (ADR 2026-12-04 D13;
 * #70): `WORKSHOP_OPEN_SAVED_SESSION` in, by ids only, answered by request
 * id. The link is read from the reply in this room's own ledger, so the
 * webview never names a session.
 *
 * - **A read, never a mutation.** It changes nothing in this room, so it is
 *   not behind the gate; it waits out a room replacement in flight, then
 *   checks the room revision the press was drawn in.
 * - **The destination** is `openWorkshopSavedSessionElsewhere`'s, the
 *   saved-item screens' too (#74): this tab's own session (`this-room`; the
 *   webview scrolls); a tab that already holds it (O3); otherwise the
 *   session is read first, so one that is gone, being saved in another
 *   window, left mid-save or claimed by two files opens no tab; then the
 *   provider's reveal-or-open lands on the turn.
 * - **A link to an unsaved open tab** (`goToOpenTab`; ADR 2026-10-05,
 *   amendment 2026-12-29 T6) takes the same press: the tab that still answers
 *   to it is shown at the message, and when none does, `tab-closed`: nothing
 *   opens, and no other tab stands in.
 * - **Logs** carry the reply's turn id and the outcome, never a title.
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import {
  openWorkshopSavedSessionElsewhere,
  type WorkshopSavedSessionDestinationPorts,
  type WorkshopSavedSessionDestinationRoom
} from '@handlers/domain/workshop/WorkshopSavedSessionDestination';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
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
export interface WorkshopSavedSessionOpenRoom extends WorkshopSavedSessionDestinationRoom {
  waitForSessionOperations(): Promise<void>;
}

export interface WorkshopSavedSessionOpenPorts extends WorkshopSavedSessionDestinationPorts {
  readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomTurn' | 'readRoomLedger'>;
  readonly room: WorkshopSavedSessionOpenRoom;
  /** Show an open room's tab, at a message when named. The Workshop panel's alone. */
  readonly showTab?: (roomId: string, turnId?: string) => boolean;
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
    const { session, room } = this.ports;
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
    return link.kind === 'tab'
      ? this.showOpenTab(link)
      : openWorkshopSavedSessionElsewhere(this.ports, { sessionId: link.sessionId, turnId: link.turnId }, roomRevision);
  }

  private showOpenTab({ sessionId, turnId }: { sessionId: string; turnId?: string }): WorkshopSavedSessionOpenOutcome {
    const { read, showTab } = this.ports;
    const tab = read.openTabDestination?.(sessionId);
    if (!tab) {
      return 'tab-closed';
    }
    if (tab.thisTab) {
      return 'this-room';
    }
    const gone = turnId !== undefined && read.openTabLink?.({ sessionId, turnId }).kind !== 'open';
    return !showTab?.(tab.roomId, turnId) ? 'failed' : gone ? 'turn-gone' : 'revealed';
  }

  private answer(payload: WorkshopOpenSavedSessionResultPayload): Promise<void> {
    this.outputChannel.appendLine(`[WorkshopSavedSessionOpen] ${payload.outcome}${payload.reason ? ` (${payload.reason})` : ''} (turnId=${payload.turnId})`);
    return Promise.resolve(this.postMessage({
      type: MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT, source: 'extension.workshop', timestamp: Date.now(), payload
    })).then(() => undefined);
  }
}

/** A reply's one link that a tab answers: a saved session, or an unsaved tab open in this window. */
export type WorkshopReplyTabLink = { readonly kind: 'saved' | 'tab'; readonly sessionId: string; readonly turnId?: string };

function linkOf(turn: WorkshopTurn): WorkshopReplyTabLink | undefined {
  return turn.goToSavedSession ? { kind: 'saved', ...turn.goToSavedSession }
    : turn.goToOpenTab ? { kind: 'tab', ...turn.goToOpenTab } : undefined;
}

/**
 * The link a reply's chip opens: the reply's own, else that of the latest
 * trailer-only retry answer drawn into its bubble (D6), found along the
 * chain of `trailerRetryAnswer.sourceTurnId` back to this reply.
 */
export function workshopSavedSessionLinkOf(
  session: Pick<WorkshopSessionService, 'readRoomTurn' | 'readRoomLedger'>,
  turnId: string
): WorkshopReplyTabLink | undefined {
  const own = session.readRoomTurn(turnId);
  const link = own && linkOf(own);
  if (!own || link) {
    return link;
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
    const answered = turn.trailerRetryAnswer?.trailersOnly ? linkOf(turn) : undefined;
    if (answered && rootOf(turn) === turnId) {
      return answered;
    }
  }
  return undefined;
}

function isRefusal(value: WorkshopSavedSessionOpenOutcome | WorkshopSavedSessionOpenRefusal): value is WorkshopSavedSessionOpenRefusal {
  return (WORKSHOP_SAVED_SESSION_OPEN_REFUSALS as readonly string[]).includes(value);
}
