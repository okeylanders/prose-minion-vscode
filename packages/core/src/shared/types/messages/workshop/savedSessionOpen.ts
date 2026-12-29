/**
 * A persona's saved-session link, opened by the writer (ADR 2026-12-04 D13;
 * #70): the press, what it came to, and the landing a destination tab is
 * sent. The press carries ids only; the host reads the link from the
 * reply in its own ledger, so the webview never names a session.
 */

import type { MessageEnvelope, MessageType } from '../base';

/**
 * What a press came to, in the order the host decides:
 * - `this-room`: the link names this tab's own session; the thread scrolls.
 * - `revealed`: another tab had it open; that tab is shown and lands there.
 * - `opened`: a new tab opened it, at the message when one was named.
 * - `turn-gone`: the session opened, or was shown, at its end: the message
 *   is no longer in it.
 * - `session-gone`, `session-busy`, `recovery-required`,
 *   `ambiguous-session`: no tab opened (the design's frame 7).
 * - `newer-version`: no tab opened; the file holds a field or version this
 *   build doesn't know, so updating helps and trying again doesn't.
 * - `tab-closed`: the link named an unsaved tab, and no open tab answers to
 *   it now (ADR 2026-10-05, amendment 2026-12-29 T6); nothing opened.
 * - `refused`: the press itself could not be read (`reason`).
 * - `failed`: the tab could not be opened.
 */
export const WORKSHOP_SAVED_SESSION_OPEN_OUTCOMES = [
  'this-room', 'revealed', 'opened', 'turn-gone',
  'session-gone', 'session-busy', 'recovery-required', 'newer-version', 'ambiguous-session',
  'tab-closed',
  'refused', 'failed'
] as const;
export type WorkshopSavedSessionOpenOutcome = typeof WORKSHOP_SAVED_SESSION_OPEN_OUTCOMES[number];

/** What the host's tab port came to: a new tab, the owner shown, the end because the message is gone, or nothing. */
export type WorkshopSavedSessionTabOutcome = 'opened' | 'revealed' | 'turn-gone' | 'failed';

/** Why a press was refused before anything was read. */
export const WORKSHOP_SAVED_SESSION_OPEN_REFUSALS = ['invalid-request', 'room-changed', 'no-link'] as const;
export type WorkshopSavedSessionOpenRefusal = typeof WORKSHOP_SAVED_SESSION_OPEN_REFUSALS[number];

/** The press: the reply that holds the link, in the room it was drawn in. */
export interface WorkshopOpenSavedSessionPayload {
  requestId: string;
  roomRevision: number;
  /** The reply turn holding `goToSavedSession` or `goToOpenTab`. */
  turnId: string;
}

export interface WorkshopOpenSavedSessionMessage extends MessageEnvelope<WorkshopOpenSavedSessionPayload> {
  type: MessageType.WORKSHOP_OPEN_SAVED_SESSION;
}

export interface WorkshopOpenSavedSessionResultPayload {
  requestId: string;
  roomRevision: number;
  turnId: string;
  outcome: WorkshopSavedSessionOpenOutcome;
  reason?: WorkshopSavedSessionOpenRefusal;
}

export interface WorkshopOpenSavedSessionResultMessage extends MessageEnvelope<WorkshopOpenSavedSessionResultPayload> {
  type: MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT;
}

/**
 * Where a destination tab lands: on a turn (walked to through the Earlier
 * Turns jump when it is outside the window), on one part of a split reply
 * when the Reactions tab named one (#74), or at the end with the design's
 * toast when the message is gone.
 */
export type WorkshopTurnLanding = { kind: 'turn'; turnId: string; part?: number } | { kind: 'turn-gone' };

/** Host to the destination tab, once its session is in place. `sessionId` lets a tab that moved on drop it. */
export interface WorkshopLandOnTurnPayload {
  sessionId: string;
  landing: WorkshopTurnLanding;
}

export interface WorkshopLandOnTurnMessage extends MessageEnvelope<WorkshopLandOnTurnPayload> {
  type: MessageType.WORKSHOP_LAND_ON_TURN;
}

/** Webview to host. */
export type WorkshopSavedSessionOpenWebviewMessage = WorkshopOpenSavedSessionMessage;

/** Host to webview. */
export type WorkshopSavedSessionOpenExtensionMessage = WorkshopOpenSavedSessionResultMessage | WorkshopLandOnTurnMessage;
