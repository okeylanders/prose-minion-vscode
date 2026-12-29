/**
 * The warning under a reply whose trailers were dropped (ADR 2026-12-04 D1,
 * D2; #71 slice 1): the view the host derives for each turn it posts, and
 * Dismiss.
 *
 * - **The view is codes and counts, never text.** It is derived from the
 *   reply's `trailerOutcomes` (host-only) when the turn is posted, and never
 *   stored. The words are `workshopTrailerWarningText`'s, from fixed tables:
 *   no frame's text, group, file, title or quote ever reaches it.
 * - **Dismiss carries ids only,** and its answer is correlated by request id.
 *   It is the writer's answer: kept on the turn, never told to the persona.
 */

import { MessageEnvelope, MessageType } from '../base';
import type { WorkshopHighlightFrameReason, WorkshopTrailerDropReason } from '../../workshopTrailerOutcomes';

/** The kinds a warning names, in the order it lists them (the design's order). */
export const WORKSHOP_TRAILER_WARNING_KINDS = [
  'passage-search',
  'category-search',
  'draft-edit-run',
  'report-batch',
  'read-aloud',
  'file-edit',
  'memory',
  'locations',
  'todos',
  'go-to',
  'next-prompt',
  'highlights'
] as const;
export type WorkshopTrailerWarningKind = (typeof WORKSHOP_TRAILER_WARNING_KINDS)[number];

/** One kind's dropped frames: how many landed beside them, and each reason with its count. */
export type WorkshopTrailerWarningRow =
  | {
    readonly kind: Exclude<WorkshopTrailerWarningKind, 'highlights'>;
    /** Frames of this kind that made a card or a change; 0 when none did. */
    readonly kept: number;
    /** At least one entry, each `count` at least 1, in the record's order. */
    readonly reasons: readonly { readonly reason: WorkshopTrailerDropReason; readonly count: number }[];
    /** A go-to link that named a saved session (ADR 2026-12-04 D12): "link to a saved session". */
    readonly saved?: true;
    /** A go-to link that named an open tab (ADR 2026-10-05, amendment 2026-12-29 T6): "link to another tab". */
    readonly tab?: true;
  }
  | {
    readonly kind: 'highlights';
    readonly kept: number;
    readonly reasons: readonly { readonly reason: WorkshopHighlightFrameReason; readonly count: number }[];
  };

/**
 * Whether Try again is offered (slice 2 draws it), and if not, why: the
 * design's Dismiss-only states, each with its own second line.
 */
export const WORKSHOP_TRAILER_WARNING_RETRY_STATES = ['offered', 'not-latest', 'turned-off', 'author-left', 'not-retryable'] as const;
export type WorkshopTrailerWarningRetry = (typeof WORKSHOP_TRAILER_WARNING_RETRY_STATES)[number];

export interface WorkshopTrailerWarningView {
  /** At least one row, in `WORKSHOP_TRAILER_WARNING_KINDS`' order. */
  readonly rows: readonly WorkshopTrailerWarningRow[];
  readonly retry: WorkshopTrailerWarningRetry;
  /** Set by the webview's drawing only, never the host: a trailer-only retry's answer dropped again (D6). */
  readonly again?: true;
}

/**
 * One dropped frame's text, kept host-only on the reply for a retry (D4):
 * the request as the persona wrote it, bounded; `cut` when it was longer
 * than the bound. Never sent to the webview, exported or logged.
 */
export interface WorkshopDroppedTrailerFrame {
  kind: WorkshopTrailerWarningKind;
  text: string;
  cut?: true;
}

/** On the writer-role turn a Try again records (D5): the reply whose warning was pressed. Its content is the host's sentence. */
export interface WorkshopTrailerRetryRequest {
  sourceTurnId: string;
}

/**
 * On the reply that answers a Try again (D5, D6): the reply pressed, and
 * whether the answer held no prose of its own (its cards then draw in the
 * reply pressed, and the ask and the answer draw as no turn).
 */
export interface WorkshopTrailerRetryAnswer {
  sourceTurnId: string;
  trailersOnly: boolean;
}

/** Dismiss (D2): ids only. The host reads the turn from its own ledger. */
export interface WorkshopDismissTrailerWarningPayload {
  requestId: string;
  /** The room generation the warning was shown in; another room's Dismiss is refused. */
  roomRevision: number;
  turnId: string;
}

export interface WorkshopDismissTrailerWarningMessage extends MessageEnvelope<WorkshopDismissTrailerWarningPayload> {
  type: MessageType.WORKSHOP_DISMISS_TRAILER_WARNING;
}

/** Why a Dismiss was refused: a closed list, with words in `WORKSHOP_TRAILER_WARNING_REFUSAL_WORDS`. */
export const WORKSHOP_TRAILER_WARNING_REFUSALS = [
  /** It did not name a request, a room and a turn. */
  'invalid-request',
  /** The room was replaced since the warning was shown. */
  'room-changed',
  /** A session save or replacement is going. */
  'session-operation',
  /** The room holds no such turn. */
  'no-turn',
  /** The turn holds no warning (none, or already dismissed). */
  'no-warning'
] as const;
export type WorkshopTrailerWarningRefusal = (typeof WORKSHOP_TRAILER_WARNING_REFUSALS)[number];

export interface WorkshopTrailerWarningResultPayload {
  requestId: string;
  roomRevision: number;
  turnId: string;
  outcome: 'dismissed' | 'refused';
  /** With `refused`. */
  reason?: WorkshopTrailerWarningRefusal;
  /** The writer's words for a refusal; empty when dismissed. */
  message: string;
}

export interface WorkshopTrailerWarningResultMessage extends MessageEnvelope<WorkshopTrailerWarningResultPayload> {
  type: MessageType.WORKSHOP_TRAILER_WARNING_RESULT;
}

/** Try again (D5): ids only. The host reads the reply, its outcomes and its kept frames from its own ledger. */
export interface WorkshopTrailerRetryPayload {
  requestId: string;
  roomRevision: number;
  turnId: string;
}

export interface WorkshopTrailerRetryMessage extends MessageEnvelope<WorkshopTrailerRetryPayload> {
  type: MessageType.WORKSHOP_TRAILER_RETRY;
}

/** Why a Try again was refused, or left no answer: a closed list, with words in `WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS`. */
export const WORKSHOP_TRAILER_RETRY_REFUSALS = [
  'invalid-request',
  'room-changed',
  'session-operation',
  /** A reply is running: one run at a time, never queued. */
  'run-active',
  'no-turn',
  /** The reply's warning offers no Try again (none, dismissed, or one of the Dismiss-only states). */
  'not-offered',
  /** A Try again on this reply is already being prepared. */
  'already-asked',
  /** The room could not take the message. */
  'not-sent',
  /** The writer stopped the run. */
  'stopped',
  'failed'
] as const;
export type WorkshopTrailerRetryRefusal = (typeof WORKSHOP_TRAILER_RETRY_REFUSALS)[number];

/**
 * What a Try again came to: `answered` (the answer's turn, and whether its
 * requests all landed), `refused` (nothing was asked, no turn added) or
 * `failed` (the run was asked and left no turns; the warning stays).
 */
export interface WorkshopTrailerRetryResultPayload {
  requestId: string;
  roomRevision: number;
  turnId: string;
  outcome: 'answered' | 'refused' | 'failed';
  answerTurnId?: string;
  /** With `answered`: the answer sent a request again and none of it was dropped. */
  landed?: boolean;
  /**
   * With a trailer-only answer that landed: the host's words to announce once
   * ("Jill's passage search is ready, under the reply."), and the webview
   * moves focus to the answer's cards in the source bubble (D6).
   */
  announcement?: string;
  reason?: WorkshopTrailerRetryRefusal;
  /** The writer's words for a refusal or failure; empty when answered. */
  message: string;
}

export interface WorkshopTrailerRetryResultMessage extends MessageEnvelope<WorkshopTrailerRetryResultPayload> {
  type: MessageType.WORKSHOP_TRAILER_RETRY_RESULT;
}

/** Webview to host. */
export type WorkshopTrailerWarningWebviewMessage = WorkshopDismissTrailerWarningMessage | WorkshopTrailerRetryMessage;

/** Host to webview. */
export type WorkshopTrailerWarningExtensionMessage = WorkshopTrailerWarningResultMessage | WorkshopTrailerRetryResultMessage;
