/**
 * The helper's draft of a session's name and topics (ADR 2026-12-04 D7;
 * ADR 2026-11-05 amendment D7): asked by the Save session and Export
 * sheets, and by a browser row's Draft again. The webview sends ids only;
 * the host reads the room or the saved file itself, builds the name, and
 * answers by request id.
 */

import type { MessageEnvelope, MessageType } from '../base';
import type { WorkshopSessionDraftReason, WorkshopSessionTopics } from './sessionDescription';

/** `open`: a sheet opened (gated by the helper-drafts setting); `press`: Draft again, Suggest a draft, Try again. */
export type WorkshopSessionDraftTrigger = 'open' | 'press';

export interface WorkshopSessionDraftRequestPayload {
  /** Webview-minted; the result echoes it. */
  requestId: string;
  trigger: WorkshopSessionDraftTrigger;
  /** The open room's revision when the sheet asked; absent for a saved session's row. */
  roomRevision?: number;
  /** A saved session's id, for its browser row (a press only). */
  sessionId?: string;
}

export interface WorkshopSessionDraftRequestMessage extends MessageEnvelope<WorkshopSessionDraftRequestPayload> {
  type: MessageType.WORKSHOP_SESSION_DRAFT_REQUEST;
}

/**
 * - `drafted`: the topics below, and the name when the draft's could be used.
 * - `off`: an opening while helper drafts are off; nothing was read or sent.
 * - `named`: an opening on a named room, which drafts nothing (N4).
 * - `nothing-to-draft`: no public exchange yet (a message or Tools run and a reply).
 * - `refused`: the room changed, or the request named nothing it could read.
 * - `failed`: no key, an error, a timeout or a faulty answer; the sheet shows nothing for the name.
 */
export type WorkshopSessionDraftOutcome = 'drafted' | 'off' | 'named' | 'nothing-to-draft' | 'refused' | 'failed';

export interface WorkshopSessionDraftResultPayload {
  requestId: string;
  outcome: WorkshopSessionDraftOutcome;
  /** Why there is nothing to draft. Absent from older answers. */
  reason?: WorkshopSessionDraftReason;
  /** The full name, built by the host from the excerpt's file name, the draft's middle and the room's start date. Absent when the draft's middle could not be used: the default name stays. */
  name?: string;
  /** The topics as the helper drafted them, with their provenance. */
  topics?: WorkshopSessionTopics;
}

export interface WorkshopSessionDraftResultMessage extends MessageEnvelope<WorkshopSessionDraftResultPayload> {
  type: MessageType.WORKSHOP_SESSION_DRAFT_RESULT;
}

/** The sheet closed, saved, or asked again: the host aborts the call in flight, and writes nothing from it. */
export interface WorkshopSessionDraftCancelMessage extends MessageEnvelope<{ requestId: string }> {
  type: MessageType.WORKSHOP_SESSION_DRAFT_CANCEL;
}

export type WorkshopSessionDraftWebviewMessage = WorkshopSessionDraftRequestMessage | WorkshopSessionDraftCancelMessage;
export type WorkshopSessionDraftHostMessage = WorkshopSessionDraftResultMessage;
