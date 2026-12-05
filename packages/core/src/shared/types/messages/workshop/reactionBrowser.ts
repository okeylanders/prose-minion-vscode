/**
 * The saved-item screen's Reactions tab (ADR 2026-12-04 D10): every reacted
 * message, the open room's and every saved session's. The writer's own view:
 * nothing here reaches a persona, a room frame or provider history, and
 * reactions still stay out of the shared transcript projection (ADR
 * 2026-11-07 D7).
 *
 * - **A row is one message, or one part of a split reply** (R3), with every
 *   reaction on it: its id from the registry, who made it, when.
 * - **The open room's rows** come from its full ledger (the snapshot's
 *   reactions cover only the window), for the room the request names.
 * - **Saved sessions** come a page at a time, by an opaque cursor the host
 *   returns, through the store's paged walk.
 *
 * Every request carries a webview-minted `requestId` the host echoes. Message
 * text is writer and model text: shown, never logged.
 */

import { MessageEnvelope, MessageType } from '../base';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { WorkshopTurnPreview } from './bookmarks';
import type { WorkshopTurnReactionAuthor } from './reactions';

/** One reaction on a row: its registry id, who made it as the room names them, and when. */
export interface WorkshopReactedMessageReaction {
  reaction: WorkshopReactionId;
  author: WorkshopTurnReactionAuthor;
  /** "You", or the persona's display name. */
  label: string;
  /** Epoch ms. */
  createdAt: number;
}

/** One reacted message, or one part of a split reply. */
export interface WorkshopReactedMessage {
  turnId: string;
  /** Zero-based part of a split reply the reactions name. */
  part?: number;
  /** How many parts the reply is drawn in, when more than one. */
  partCount?: number;
  /** A whole-reply reaction on a split reply (drawn before parts existed). */
  wholeReply?: true;
  /** Who said it, as the thread names them ("You" for the writer). */
  speaker: string;
  /** The identity its color comes from (a persona id, or `tool:{toolId}`); absent for the writer. */
  identity?: string;
  /**
   * The part's own text, when the row is one part of a split reply. Otherwise
   * the row reads `message.content`, sent once (PR #405 review F7).
   */
  text?: string;
  /** The whole message as the turn preview shows it. */
  message: WorkshopTurnPreview;
  /** The writer's first, then the personas', each by when it was made. */
  reactions: WorkshopReactedMessageReaction[];
  /** Epoch ms of the newest reaction. */
  newestAt: number;
}

/** A saved session's reacted messages, as one page carries them. */
export interface WorkshopReactionBrowserSession {
  sessionId: string;
  title: string;
  /** ISO time it was last saved. */
  savedAt: string;
  lock?: 'busy' | 'recovery-required';
  /** Another Workshop tab of this window has it open. */
  openInTab?: true;
  /** Thread order. */
  messages: WorkshopReactedMessage[];
}

export interface WorkshopReactionPage {
  sessions: WorkshopReactionBrowserSession[];
  read: number;
  unreadable: number;
  unreadableSessions: Array<{ sessionId: string; title: string }>;
  ambiguous: number;
  ambiguousSessionIds: string[];
  remaining: number;
  next?: string;
}

export interface WorkshopRequestReactionPagePayload {
  requestId: string;
  roomRevision: number;
  after?: string;
}

export interface WorkshopRequestReactionPageMessage extends MessageEnvelope<WorkshopRequestReactionPagePayload> {
  type: MessageType.WORKSHOP_REQUEST_REACTION_PAGE;
}

export interface WorkshopCancelReactionPageMessage extends MessageEnvelope<{ requestId: string }> {
  type: MessageType.WORKSHOP_CANCEL_REACTION_PAGE;
}

export interface WorkshopReactionPagePayload {
  requestId: string;
  roomRevision: number;
  page?: WorkshopReactionPage;
  error?: string;
}

export interface WorkshopReactionPageMessage extends MessageEnvelope<WorkshopReactionPagePayload> {
  type: MessageType.WORKSHOP_REACTION_PAGE;
}

export interface WorkshopRequestLiveReactionsPayload {
  requestId: string;
  roomRevision: number;
}

export interface WorkshopRequestLiveReactionsMessage extends MessageEnvelope<WorkshopRequestLiveReactionsPayload> {
  type: MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS;
}

export interface WorkshopLiveReactionsPayload {
  requestId: string;
  roomRevision: number;
  /** Thread order; absent when the host refused. */
  messages?: WorkshopReactedMessage[];
  error?: string;
}

export interface WorkshopLiveReactionsMessage extends MessageEnvelope<WorkshopLiveReactionsPayload> {
  type: MessageType.WORKSHOP_LIVE_REACTIONS;
}
