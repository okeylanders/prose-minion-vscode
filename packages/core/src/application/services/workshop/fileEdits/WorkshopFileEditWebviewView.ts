/**
 * What the webview sees of a turn's file-edit cards and edit offers (ADR
 * 2026-11-05 D4.3; ADR 2026-11-10 D2, D3, U5): each identity without its
 * host-only `documentUri`, so the webview holds only the display path. Every
 * turn the room handler posts (a turn, a session snapshot) passes through
 * this.
 *
 * **An offer's view is the host's** (`WorkshopEditOfferRoomView`, ADR
 * 2026-11-10 D3, U5), worked out again for every turn posted:
 * - while file edits are not `ask`, a turn's offers are left out: a chip
 *   that can never work is not drawn;
 * - otherwise each offer carries its derived status
 *   (`workshopEditOfferStatus`, over the full ledger, so an answer outside
 *   the webview's window still counts), and `blocked: 'author-left'` when
 *   the reply's author is no longer in the room. An offer with options
 *   carries one status per option (`optionStatuses`) in place of its own.
 * The ledger is read only for a turn that holds an offer. Without a room
 * view (a test, a caller with no room), offers pass with no status.
 *
 * `reactionDelivery` (ADR 2026-11-07 D6) is host bookkeeping the webview
 * never reads, so it never leaves the host (PR #246 L3). `trailerOutcomes`
 * (ADR 2026-11-17 D13) is host-only the same way: it is for the persona's
 * next message, never the webview.
 *
 * A reply whose trailers were dropped carries the host's derived
 * `trailerWarning` (ADR 2026-12-04 D1), worked out from `trailerOutcomes`
 * and the full ledger; the writer's Dismiss (`trailerWarningDismissed`) is
 * read here and never leaves the host.
 *
 * A passage-search card (ADR 2026-11-20 D19) carries the host's derived
 * `view` of its state, worked out the same way: from the full ledger and
 * from what this window is doing for it. The delivery's receipt
 * (`passageSearchDelivery`) is read on the host and never leaves it.
 */

import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import { workshopTurnCostView } from '../cost/WorkshopTurnCostView';
import type { InferenceRatesOf } from '@shared/utils/inferenceCost';
import { workshopTodoStatusChangesForWebview } from '@/application/services/workshop/todos/WorkshopTodoStatusRows';
import {
  workshopEditOfferForWebview,
  workshopFileEditProposalForWebview,
  type WorkshopReportBatchCard,
  type WorkshopReadAloudCard,
  type WorkshopDraftEditCard,
  type WorkshopEditOfferStatus,
  type WorkshopTurn
} from '@messages';
import { workshopReadAloudCard } from '../readAloud/WorkshopReadAloudRecords';
import { workshopEditOfferStatus } from './WorkshopEditOfferStatus';
import {
  workshopCategorySearchRequestForWebview,
  workshopPassageSearchRequestForWebview,
  type WorkshopPassageSearchWindowCard
} from '@/application/services/workshop/passageSearch/WorkshopPassageSearchStatus';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { workshopNextPromptForWebview } from '@/utils/workshopReplyNextPrompt';

/** The room facts an offer's view is derived from; read when a turn is posted. */
export interface WorkshopEditOfferRoomView {
  /** `proseMinion.workshop.fileEdits` is `ask` now. */
  readonly fileEditsOpen: boolean;
  readonly creationLimited?: boolean;
  /** `proseMinion.workshop.instructions.nextPrompt`, the optional instructions' `nextPrompt` entry is on now (ADR 2026-12-04, addendum 2026-12-09, N6). Absent reads as on. */
  readonly nextPromptOpen?: boolean;
  /** A reply is running. */
  readonly runActive: boolean;
  readonly pendingSentAttachmentTurnId?: string;
  /** The full ledger, not the snapshot's window. */
  readonly ledger: () => readonly WorkshopTurn[];
  /** Whether the persona who wrote this reply is still in the room, as host or guest. */
  readonly authorPresent: (turn: WorkshopTurn) => boolean;
  /** The open room's session id: a saved to-do row made in another room offers no Undo (ADR 2026-11-19 D5). */
  readonly liveSessionId?: () => string | undefined;
  /** Only a dispatched run can survive closing this window (ADR 2026-11-19 D30). */
  readonly runningReportBatch?: (turnId: string) => WorkshopReportBatchCard['running'];
  /** What this window is doing for a read-aloud card, and its audio's address here (ADR 2026-12-29 D7, D10). */
  readonly readAloud?: (turn: WorkshopTurn) => WorkshopReadAloudCard | undefined;
  readonly runningDraftEdit?: (turnId: string) => WorkshopDraftEditCard['running'];
  /** What this window is doing for a passage-search card (ADR 2026-11-20 D19): searching it, or holding its result. */
  readonly passageSearch?: (turnId: string) => WorkshopPassageSearchWindowCard | undefined;
  /** The catalog's rates for a cost estimate; the live catalog's by default (#88). */
  readonly ratesOf?: InferenceRatesOf;
}

/** A view for several turns that reads the ledger at most once. */
export function workshopEditOfferRoomViewOnce(view: WorkshopEditOfferRoomView): WorkshopEditOfferRoomView {
  let ledger: readonly WorkshopTurn[] | undefined;
  return { ...view, ledger: () => (ledger ??= view.ledger()) };
}

export function workshopTurnForWebview(turn: WorkshopTurn, room?: WorkshopEditOfferRoomView): WorkshopTurn {
  if (turn.role === 'user' && turn.messageAttachments?.length) {
    const count = turn.messageAttachments.length;
    turn = {
      ...turn, content: turn.content || `Shared ${count} ${count === 1 ? 'attachment' : 'attachments'}`,
      ...(turn.id === room?.pendingSentAttachmentTurnId && { sentAttachmentsPending: true as const })
    };
  }
  if (!turn.highlights && !turn.fileEditProposals && !turn.editOffers && !turn.reactionDelivery && !turn.trailerOutcomes && !turn.todoStatusChanges
    && !turn.draftEditRun && !turn.reportBatch && !turn.readAloudRequest && !turn.passageSearchRequest && !turn.passageSearchDelivery && !turn.categorySearchRequest && !turn.categorySearchDelivery
    && !turn.trailerWarningDismissed && !turn.droppedTrailerFrames && !turn.nextPrompt && !turn.inferenceCalls?.length) {
    return turn;
  }
  const {
    highlights, editOffers, reactionDelivery: _hostOnly, trailerOutcomes: _hostOnlyOutcomes, todoStatusChanges,
    draftEditRun, reportBatch, readAloudRequest, readAloudAudio: _audio, readAloudCard: _staleReadAloud, passageSearchRequest: _card, passageSearchDelivery: _receipt,
    categorySearchRequest: _categoryCard, categorySearchDelivery: _categoryReceipt,
    trailerWarningDismissed: _dismissed, trailerWarning: _staleView, costView: _staleCost, droppedTrailerFrames: _frames, nextPrompt, ...rest
  } = turn;
  const batch = reportBatch && room?.runningReportBatch?.(turn.id);
  const readAloudCard = readAloudRequest && (room?.readAloud?.(turn) ?? workshopReadAloudCard(readAloudRequest));
  const running = draftEditRun && room?.runningDraftEdit?.(turn.id);
  const suggestion = nextPrompt && room?.nextPromptOpen !== false ? workshopNextPromptForWebview(nextPrompt.text) : undefined;
  const trailerWarning = workshopTrailerWarningView(turn, room);
  const costView = workshopTurnCostView(turn.inferenceCalls, room?.ratesOf);
  const searchRoom = room && {
    ledger: room.ledger,
    window: (turnId: string) => room.passageSearch?.(turnId),
    authorPresent: room.authorPresent(turn)
  };
  const passageSearchRequest = workshopPassageSearchRequestForWebview(turn, searchRoom);
  const categorySearchRequest = workshopCategorySearchRequestForWebview(turn, searchRoom);
  const offers = editOffers && (!room || room.fileEditsOpen) ? editOffers : undefined;
  return {
    ...rest,
    ...(highlights ? { highlightSummary: { title: highlights.set.title, count: highlights.set.places.length } } : {}),
    ...(trailerWarning ? { trailerWarning } : {}),
    ...(costView ? { costView } : {}),
    ...(suggestion ? { nextPrompt: { text: suggestion } } : {}),
    ...(readAloudCard ? { readAloudCard } : {}),
    ...(reportBatch ? { reportBatch: {
      ...reportBatch, ...(batch && { running: batch }),
      ...(reportBatch.receipt?.charges && { receipt: {
        ...reportBatch.receipt, cost: describeInferenceCharges(reportBatch.receipt.charges, room?.ratesOf ?? catalogInferenceRates)
      } })
    } } : {}),
    ...(draftEditRun ? { draftEditRun: {
      ...draftEditRun, ...(running && { running }),
      ...(draftEditRun.claim?.result?.charges && { claim: { ...draftEditRun.claim, result: {
        ...draftEditRun.claim.result,
        cost: describeInferenceCharges(draftEditRun.claim.result.charges, room?.ratesOf ?? catalogInferenceRates)
      } } })
    } } : {}),
    ...(categorySearchRequest ? { categorySearchRequest } : {}),
    ...(passageSearchRequest ? { passageSearchRequest } : {}),
    ...(turn.fileEditProposals ? { fileEditProposals: turn.fileEditProposals.map(card => {
      const view = workshopFileEditProposalForWebview(card);
      if (room?.creationLimited && view.creation && (view.state === 'pending' || (view.state === 'created' && !view.creation.removal))) {
        return { ...view, reason: 'provider-limit' as const };
      }
      return view;
    }) } : {}),
    ...(todoStatusChanges ? { todoStatusChanges: workshopTodoStatusChangesForWebview(todoStatusChanges, room?.liveSessionId?.()) } : {}),
    ...(offers
      ? { editOffers: offers.map((offer) => workshopEditOfferForWebview(offer, room && ((option) => statusOf(turn, offer.kind, option, room)))) }
      : {})
  };
}

function statusOf(
  turn: WorkshopTurn,
  kind: NonNullable<WorkshopTurn['editOffers']>[number]['kind'],
  option: number | undefined,
  room: WorkshopEditOfferRoomView
): WorkshopEditOfferStatus {
  const status = workshopEditOfferStatus(room.ledger(), turn.id, kind, { runActive: room.runActive }, option);
  return status.state === 'asked' || room.authorPresent(turn) ? status : { ...status, blocked: 'author-left' };
}
