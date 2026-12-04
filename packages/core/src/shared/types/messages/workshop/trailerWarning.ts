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
  'file-edit',
  'memory',
  'locations',
  'todos',
  'go-to',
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
export const WORKSHOP_TRAILER_WARNING_RETRY_STATES = ['offered', 'not-latest', 'turned-off', 'author-left'] as const;
export type WorkshopTrailerWarningRetry = (typeof WORKSHOP_TRAILER_WARNING_RETRY_STATES)[number];

export interface WorkshopTrailerWarningView {
  /** At least one row, in `WORKSHOP_TRAILER_WARNING_KINDS`' order. */
  readonly rows: readonly WorkshopTrailerWarningRow[];
  readonly retry: WorkshopTrailerWarningRetry;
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

/** Webview to host. */
export type WorkshopTrailerWarningWebviewMessage = WorkshopDismissTrailerWarningMessage;

/** Host to webview. */
export type WorkshopTrailerWarningExtensionMessage = WorkshopTrailerWarningResultMessage;
