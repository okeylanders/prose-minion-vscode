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
   * lands on the turn it noted when the new room holds it.
   */
  state: 'reloading' | 'reloaded';
}

export interface WorkshopSessionFileSyncMessage extends MessageEnvelope<WorkshopSessionFileSyncPayload> {
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC;
}

/** Host to webview. */
export type WorkshopSessionFileSyncExtensionMessage = WorkshopSessionFileSyncMessage;
