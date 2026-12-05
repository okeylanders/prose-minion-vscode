/**
 * Owns Try again on a reply whose trailers were dropped (ADR 2026-12-04 D5;
 * #71 slice 2): `WORKSHOP_TRAILER_RETRY` in, `WORKSHOP_TRAILER_RETRY_RESULT`
 * out.
 *
 * - **Ids only:** `{ requestId, roomRevision, turnId }`. Everything else is
 *   read from the host's own ledger: the reply, its outcomes, its kept
 *   frames (D4).
 * - **Checked before anything is awaited:** the room is the one shown and no
 *   run is going; the turn is in the full ledger and its warning offers Try
 *   again (a persona reply, not dismissed, the room's latest message, its
 *   author still in the room: the view's `retry`).
 * - **One attempt per press.** The press is claimed, so a second press on
 *   the same reply is refused while it is prepared. There is no automatic
 *   retry.
 * - **Then the host's aid is asked** (the names, D7; the helper's checked
 *   correction, D8), and every check runs again, a pending session operation
 *   (Save, rename, Open) included; a room that moved refuses the press with
 *   nothing recorded (PR #417 review P2-2).
 * - **The aid stops with its room.** A room replacement (New, Open, Rewind,
 *   a reload) or the panel closing aborts the listings and the helper's call
 *   in flight (P3-3).
 * - **The run is addressed to the reply's author's own conversation,** on
 *   the room's one message path (`runDirected`), as an edit offer's press
 *   is. The host never sends a request itself (H3): the frame carries the
 *   correction as evidence, and the persona writes the request again.
 * - **A stopped or failed run leaves no turns**, and the warning stays.
 * - **Logs** carry turn ids, kinds, counts and closed reasons only.
 */

import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopChatTarget,
  type WorkshopTrailerRetryMessage,
  type WorkshopTrailerRetryRefusal,
  type WorkshopTrailerRetryResultMessage,
  type WorkshopTrailerRetryResultPayload,
  type WorkshopTrailerWarningKind,
  type WorkshopTurn
} from '@messages';
import { WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS, workshopTrailerRetryLandedLine, workshopTrailerRetryRequestLine } from '@shared/constants/workshopTrailerWarningWords';
import { workshopTrailerOutcomeLines } from '@shared/constants/workshopTrailerOutcomeWords';
import {
  workshopTrailerWarningRowRetryable,
  workshopTrailerWarningView,
  type WorkshopTrailerWarningRoom
} from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { buildWorkshopTrailerRetryFrame, WORKSHOP_TRAILER_RETRY_MESSAGE, type WorkshopTrailerRetryFramePart } from '@/utils/workshopTrailerRetryFrame';
import { workshopEditOfferAuthorTarget } from '@handlers/domain/workshop/WorkshopEditOfferHandler';
import type { WorkshopDirectedRun, WorkshopDirectedRunResult, WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopOpenRoomInstancePort } from '@/application/services/workshop/WorkshopOpenRoomInstance';
import { workshopMemoryRequestIdOf as requestIdOf } from '@handlers/domain/workshop/WorkshopProjectMemoryRefusals';

/** The room facts a Try again reads, and the one message path it runs on. */
export interface WorkshopTrailerRetryRoomGate extends Pick<WorkshopOpenRoomInstancePort, 'onRoomReplaced'> {
  activeRunLabel(): string | undefined;
  /** A Save, rename, Open or other session operation queued or running: the room may be about to be replaced. */
  sessionOperationPending(): boolean;
  /** The full ledger and author presence, as the warning's view reads them. */
  warningRoom(): WorkshopTrailerWarningRoom;
  runDirected(target: WorkshopChatTarget, run: WorkshopDirectedRun): Promise<WorkshopDirectedRunResult>;
}

/**
 * What the host finds for a reply's kept frames (D7, D8): the nearest
 * configured names and the helper's correction, accepted by the production
 * code. Never throws; a part it cannot help with comes back as it went in.
 */
export interface WorkshopTrailerRetryAid {
  prepare(turn: WorkshopTurn, signal: AbortSignal): Promise<readonly WorkshopTrailerRetryFramePart[]>;
}

type Ids = Pick<WorkshopTrailerRetryResultPayload, 'roomRevision' | 'turnId'>;

const LOG = '[WorkshopTrailerRetryHandler]';

export class WorkshopTrailerRetryHandler {
  private readonly claimed = new Set<string>();
  /** The aid's calls in flight, each aborted when its room is replaced or the panel closes. */
  private readonly preparing = new Set<AbortController>();
  private readonly stopListening: () => void;
  private disposed = false;

  constructor(
    private readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomLedger' | 'getSelectedPersonaId' | 'isLivePersonaGuest'>,
    private readonly room: WorkshopTrailerRetryRoomGate,
    private readonly aid: WorkshopTrailerRetryAid,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {
    this.stopListening = room.onRoomReplaced(() => this.abortPreparing());
  }

  dispose(): void {
    this.disposed = true;
    this.stopListening();
    this.abortPreparing();
  }

  registerRoutes(registerMutation: WorkshopMutationRouteRegistrar): void {
    registerMutation(MessageType.WORKSHOP_TRAILER_RETRY, this.handleRetry.bind(this), undefined,
      (_reason, message: WorkshopTrailerRetryMessage) => {
        const press = pressOf(message.payload);
        if (press) {
          this.answer(press.requestId, press.ids, { outcome: 'refused', reason: 'session-operation' });
        }
      });
  }

  async handleRetry(message: WorkshopTrailerRetryMessage): Promise<void> {
    const press = pressOf(message.payload);
    if (!press) {
      this.outputChannel.appendLine(`${LOG} press refused (reason=invalid-request)`);
      return;
    }
    const { requestId, ids } = press;
    const first = this.prepare(ids);
    if (typeof first === 'string') {
      this.answer(requestId, ids, { outcome: 'refused', reason: first });
      return;
    }
    if (this.claimed.has(ids.turnId)) {
      this.answer(requestId, ids, { outcome: 'refused', reason: 'already-asked' });
      return;
    }
    this.claimed.add(ids.turnId);
    const controller = new AbortController();
    this.preparing.add(controller);
    try {
      const parts = await this.aid.prepare(first.turn, controller.signal);
      this.preparing.delete(controller);
      if (this.disposed) {
        // The panel closed while the host looked: nothing is recorded, and no one is left to answer.
        return;
      }
      // The room may have moved while the host looked: every check runs again, with nothing recorded.
      const prepared = controller.signal.aborted ? 'room-changed' : this.prepare(ids);
      if (typeof prepared === 'string') {
        controller.abort();
        this.answer(requestId, ids, { outcome: 'refused', reason: prepared });
        return;
      }
      await this.run(requestId, ids, prepared, parts);
    } finally {
      this.preparing.delete(controller);
      this.claimed.delete(ids.turnId);
    }
  }

  private abortPreparing(): void {
    for (const controller of this.preparing) {
      controller.abort();
    }
    this.preparing.clear();
  }

  private async run(requestId: string, ids: Ids, prepared: Prepared, parts: readonly WorkshopTrailerRetryFramePart[]): Promise<void> {
    const { turn, target, label, kinds } = prepared;
    this.log(`press taken turn=${turn.id} kinds=${kinds.join(',')} frames=${parts.length} corrections=${parts.filter((part) => part.correction).length}`);
    const ran = await this.room.runDirected(target, {
      trailerRetry: { sourceTurnId: turn.id },
      displayText: workshopTrailerRetryRequestLine(label, kinds),
      message: WORKSHOP_TRAILER_RETRY_MESSAGE,
      // Built from the ledger and the host's own checks, never from anything the press carried.
      frame: buildWorkshopTrailerRetryFrame({ lines: workshopTrailerOutcomeLines(turn.trailerOutcomes ?? {}), parts })
    });
    const answer = ran.committed
      ? [...this.session.readRoomLedger()].reverse().find((candidate) => candidate.trailerRetryAnswer?.sourceTurnId === turn.id)
      : undefined;
    if (answer) {
      // Landed: the answer sent a request again and none of it was dropped. Prose alone sent nothing.
      const landed = answer.trailerOutcomes !== undefined && !workshopTrailerWarningView(answer);
      const announcement = landed && answer.trailerRetryAnswer?.trailersOnly ? workshopTrailerRetryLandedLine(label, kinds) : undefined;
      this.answer(requestId, ids, { outcome: 'answered', answerTurnId: answer.id, landed, ...(announcement ? { announcement } : {}) });
      this.log(`press answered turn=${turn.id} answer=${answer.id} landed=${landed} trailersOnly=${answer.trailerRetryAnswer?.trailersOnly === true}`);
      return;
    }
    const reason: WorkshopTrailerRetryRefusal = ran.cancelled ? 'stopped' : ran.refusalReason !== undefined ? 'not-sent' : 'failed';
    this.answer(requestId, ids, { outcome: 'failed', reason });
  }

  /** D5's checks, in order, with nothing awaited: the press as the ledger holds it, or why it is refused. */
  private prepare(ids: Ids): WorkshopTrailerRetryRefusal | Prepared {
    if (ids.roomRevision !== this.session.readRoomRevision()) {
      return 'room-changed';
    }
    if (this.room.sessionOperationPending()) {
      return 'session-operation';
    }
    if (this.room.activeRunLabel() !== undefined) {
      return 'run-active';
    }
    const turn = this.session.readRoomLedger().find((candidate) => candidate.id === ids.turnId);
    if (!turn) {
      return 'no-turn';
    }
    const view = workshopTrailerWarningView(turn, this.room.warningRoom());
    const target = workshopEditOfferAuthorTarget(this.session, turn);
    if (!view || view.retry !== 'offered' || !target || !turn.personaLabel) {
      return 'not-offered';
    }
    return { turn, target, label: turn.personaLabel, kinds: view.rows.filter(workshopTrailerWarningRowRetryable).map((row) => row.kind) };
  }

  private answer(requestId: string, ids: Ids, result: Pick<WorkshopTrailerRetryResultPayload, 'outcome' | 'answerTurnId' | 'landed' | 'reason' | 'announcement'>): void {
    const reply: WorkshopTrailerRetryResultMessage = {
      type: MessageType.WORKSHOP_TRAILER_RETRY_RESULT,
      source: 'extension.workshop',
      payload: { requestId, ...ids, ...result, message: result.reason ? WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS[result.reason] : '' },
      timestamp: Date.now()
    };
    void this.postMessage(reply);
    if (result.reason) {
      this.log(`press ${result.outcome} turn=${ids.turnId} reason=${result.reason}`);
    }
  }

  private log(line: string): void {
    this.outputChannel.appendLine(`${LOG} ${line}`);
  }
}

interface Prepared {
  readonly turn: WorkshopTurn;
  readonly target: WorkshopChatTarget;
  readonly label: string;
  readonly kinds: readonly WorkshopTrailerWarningKind[];
}

function pressOf(payload: { requestId?: unknown; roomRevision?: unknown; turnId?: unknown } | undefined): { requestId: string; ids: Ids } | undefined {
  const requestId = requestIdOf(payload);
  if (!requestId || typeof payload?.turnId !== 'string' || payload.turnId.length === 0 || !Number.isSafeInteger(payload.roomRevision)) {
    return undefined;
  }
  return { requestId, ids: { roomRevision: payload.roomRevision as number, turnId: payload.turnId } };
}
