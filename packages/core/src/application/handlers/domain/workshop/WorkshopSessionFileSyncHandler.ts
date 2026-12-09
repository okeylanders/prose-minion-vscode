/**
 * Owns a tab's following of its session file (ADR 2026-12-09 D8; #72).
 *
 * - **Subscribes to the window watch** for its room on construction (through
 *   `WorkshopSessionFileSync`) and unsubscribes on dispose: the watch reaches
 *   only rooms with an attached handler, and a webview load checks again.
 * - **A clean tab's reload** (D4) is told in order: `reloading` just before
 *   the room is replaced (the tab notes the turn it shows while the old room
 *   is drawn), the session state, then `reloaded`, the quiet line. The reload
 *   rescans no context file, so it never writes back the file it read.
 * - **The run-settled path** (`afterRoomRunSettled`) checks a change noted
 *   during a run (D6).
 * - Logs are the sync service's: ids, kinds and closed outcomes only.
 */

import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { LogSink } from '@/platform';
import { MessageType, type WorkshopSessionFileSyncMessage } from '@messages';
import { roomIdFromWorkshopFile } from '@/application/services/workshop/WorkshopRoomSlot';
import {
  WorkshopSessionFileSync,
  type WorkshopSessionFileSyncRoom
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileSync';
import type { WorkshopSessionFileWatchRoom } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import type { WorkshopSessionFileSyncOutcome } from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';

export interface WorkshopSessionFileSyncHandlerPorts {
  room: WorkshopSessionFileSyncRoom;
  /** The window's watch, when the host has one. */
  watch?: { register(room: WorkshopSessionFileWatchRoom): () => void };
  session: { readRoomRevision(): number };
  runActive(): boolean;
  postSessionState(): void;
  /** A reload that kept the slot's own work as a recovery session says where it went (PR #438 Astra P2-2). */
  postRecoveryNotices(): void;
}

export class WorkshopSessionFileSyncHandler {
  private readonly sync?: WorkshopSessionFileSync;
  private nextSyncId = 0;

  constructor(
    private readonly ports: WorkshopSessionFileSyncHandlerPorts,
    private readonly postMessage: MessageTransport,
    outputChannel: LogSink
  ) {
    if (ports.watch) {
      this.sync = new WorkshopSessionFileSync({
        room: ports.room,
        watch: ports.watch,
        runActive: ports.runActive,
        beforeReload: () => this.post('reloading'),
        settled: (outcome) => this.settled(outcome),
        log: outputChannel
      });
    }
  }

  /** The room's run settled (D6): a change noted during it is checked now. */
  afterRoomRunSettled(): void {
    this.sync?.afterRun();
  }

  dispose(): void {
    this.sync?.dispose();
  }

  private settled(outcome: WorkshopSessionFileSyncOutcome): void {
    // A kept copy is told even when the reload after it rolled back.
    this.ports.postRecoveryNotices();
    if (outcome !== 'reloaded') {
      return;
    }
    this.ports.postSessionState();
    this.post('reloaded');
  }

  private post(state: WorkshopSessionFileSyncMessage['payload']['state']): void {
    const name = this.ports.room.followedSessionFileName();
    const message: WorkshopSessionFileSyncMessage = {
      type: MessageType.WORKSHOP_SESSION_FILE_SYNC,
      source: 'extension.workshop',
      payload: {
        syncId: `session-file-sync-${state === 'reloading' ? ++this.nextSyncId : this.nextSyncId}`,
        roomRevision: this.ports.session.readRoomRevision(),
        kind: name !== undefined && roomIdFromWorkshopFile(name) ? 'rolling' : 'named',
        state
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }
}
