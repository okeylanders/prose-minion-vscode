/**
 * A tab following its session file on disk (ADR 2026-12-09 D8): what the host
 * tells the tab when the file changed. It never carries a path or a file name.
 */

import type { MessageEnvelope, MessageType } from '../base';

/** Which file the tab follows: its named session's, or its rolling slot. */
export type WorkshopSessionFileKind = 'named' | 'rolling';

/** Host to webview, after a check of the tab's file. */
export interface WorkshopSessionFileSyncPayload {
  /** One check's identity, so a later state replaces an earlier one. */
  syncId: string;
  /** For `reloading`, the room still on screen; for `reloaded`, the room the file loaded. */
  roomRevision: number;
  kind: WorkshopSessionFileKind;
  /**
   * `reloading`: posted just before the room is replaced, so the tab notes the turn it shows while the old
   * room is still drawn. `reloaded`: a clean tab loaded the file on disk (D4): one quiet line, and the tab
   * lands on the turn it noted when the new room holds it. `changed`: the file changed and the tab's own work
   * is already kept in `recoveryTitle`; the banner offers Reload or Save mine as a copy (D5). `removed`: a file
   * the tab knew is gone; the banner offers Save again or Close (D7). `waiting`: the file changed and the tab
   * is clean, but a persona's paid search, running or holding a result not yet sent, holds the reload (D6); the
   * banner offers no choice and names Send or Discard. `settled`: no banner.
   */
  state: 'reloading' | 'reloaded' | 'changed' | 'removed' | 'waiting' | 'settled';
  /** For `changed`: the recovery session that holds the tab's work. */
  recoveryTitle?: string;
}

/** The banner's choices: `changed` offers the first two, `removed` the last two. */
export type WorkshopSessionFileSyncChoice = 'reload' | 'keep-mine' | 'save-again' | 'close';

/** Webview to host: ids only. */
export interface WorkshopSessionFileSyncChoicePayload {
  requestId: string;
  syncId: string;
  roomRevision: number;
  choice: WorkshopSessionFileSyncChoice;
}

export interface WorkshopSessionFileSyncChoiceMessage extends MessageEnvelope<WorkshopSessionFileSyncChoicePayload> {
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE;
}

/**
 * What a choice came to: `done`; `stale` (the file moved again, or no longer differs: the banner is posted
 * afresh); `room-changed`; `run-active`; `busy` (another writer holds the file); `failed`.
 */
export type WorkshopSessionFileSyncChoiceOutcome = 'done' | 'stale' | 'room-changed' | 'run-active' | 'busy' | 'failed';

export interface WorkshopSessionFileSyncChoiceResultPayload {
  requestId: string;
  outcome: WorkshopSessionFileSyncChoiceOutcome;
}

export interface WorkshopSessionFileSyncChoiceResultMessage extends MessageEnvelope<WorkshopSessionFileSyncChoiceResultPayload> {
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT;
}

/** Webview to host. */
export type WorkshopSessionFileSyncWebviewMessage = WorkshopSessionFileSyncChoiceMessage;

export interface WorkshopSessionFileSyncMessage extends MessageEnvelope<WorkshopSessionFileSyncPayload> {
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC;
}

/** Host to webview. */
export type WorkshopSessionFileSyncExtensionMessage = WorkshopSessionFileSyncMessage | WorkshopSessionFileSyncChoiceResultMessage;
