/**
 * Owns a tab's following of its session file (ADR 2026-12-09 D4–D8; #72).
 *
 * - **Subscribes to the window watch** for its room on construction (through
 *   `WorkshopSessionFileSync`) and unsubscribes on dispose. A refused save
 *   asks for a check too, and a webview load posts what its check left.
 * - **A clean tab's reload** (D4) is told in order: `reloading` just before
 *   the room is replaced (the tab notes the turn it shows while the old room
 *   is drawn), the session state, then `reloaded`, the quiet line. The reload
 *   rescans no context file, so it never writes back the file it read.
 * - **The banner** (D5, D7): `changed` names the recovery session that
 *   already holds the tab's work; `removed` says a known file is gone;
 *   `settled` clears it. `WORKSHOP_SESSION_FILE_SYNC_CHOICE` carries ids
 *   only, behind the session gate; its answer echoes the request id.
 * - **A writer-started run checks first** (`checkBeforeRun`, D6): a reload or
 *   a banner refuses the run, and the caller gives the draft back.
 * - **The run-settled path** (`afterRoomRunSettled`) checks a change noted
 *   during a run (D6), and again while a held reload waits.
 * - **A held reload** (D6): a paid search, running or holding a result not yet
 *   sent, holds a clean room's reload in the coordinator (`reloadHeld`,
 *   registered by this handler). A held check shows the `waiting` line, which
 *   offers no choice; a banner's Reload answers `run-active` while it holds.
 * - Logs are the sync service's and the coordinator's: ids, kinds and closed
 *   outcomes only.
 */

import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopSessionFileSyncChoice,
  type WorkshopSessionFileSyncChoiceMessage,
  type WorkshopSessionFileSyncChoiceOutcome,
  type WorkshopSessionFileSyncChoiceResultMessage,
  type WorkshopSessionFileSyncMessage
} from '@messages';
import { roomIdFromWorkshopFile } from '@/application/services/workshop/WorkshopRoomSlot';
import {
  WorkshopSessionFileSync,
  type WorkshopSessionFileSyncRoom
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileSync';
import type { WorkshopSessionFileWatchRoom } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
import {
  WORKSHOP_SESSION_FILE_CHANGED_REFUSAL,
  WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL,
  type WorkshopSessionFileBanner,
  type WorkshopSessionFileSyncOutcome
} from '@/application/services/workshop/sessionSync/WorkshopSessionFileSyncOutcome';

const CHOICES: readonly WorkshopSessionFileSyncChoice[] = ['reload', 'keep-mine', 'save-again', 'close'];
/** Outcomes after which a writer-started run must not go ahead (D6). */
const REFUSES_RUN: ReadonlySet<WorkshopSessionFileSyncOutcome> = new Set(['reloaded', 'dirty', 'removed']);

/** The coordinator's port. A room without these (a test double of an older shape) follows no file. */
export interface WorkshopSessionFileSyncHandlerRoom extends WorkshopSessionFileSyncRoom {
  sessionFileBanner?(): WorkshopSessionFileBanner | undefined;
  /** D6: whether the last check found the file changed under a clean room whose reload is held. */
  sessionFileWaiting?(): boolean;
  addReloadHold?(hold: () => boolean): () => void;
  resolveSessionFileBanner?(choice: WorkshopSessionFileSyncChoice, beforeReload?: () => void): Promise<WorkshopSessionFileSyncChoiceOutcome>;
  addSessionFileSuspectListener?(listener: () => void): () => void;
}

export interface WorkshopSessionFileSyncHandlerPorts {
  room: WorkshopSessionFileSyncHandlerRoom;
  /** The window's watch, when the host has one. */
  watch?: { register(room: WorkshopSessionFileWatchRoom): () => void };
  session: { readRoomRevision(): number };
  /** A run in flight (a reply, the Context wizard, a running search): the check waits for it to settle. */
  runActive(): boolean;
  /** A reload would drop something (a paid search, running or holding a result not yet sent): a clean room waits (D6). */
  reloadHeld?(): boolean;
  postSessionState(): void;
  /** Closes this room's tab (D7 Close), when the host can. */
  closeRoom?: () => boolean;
  /** A check that kept the room's or the slot's work as a recovery session says where it went (PR #438 Astra P2-2). */
  postRecoveryNotices(): void;
}

/** What the tab is shown: the coordinator's banner, or the waiting line (D6), which offers no choice. */
type ShownBanner = WorkshopSessionFileBanner | { state: 'waiting' };

const sameBanner = (a: ShownBanner, b: ShownBanner): boolean =>
  a.state === b.state && (a.state === 'waiting' || (b.state !== 'waiting' && a.evidence === b.evidence
    && (a.state !== 'changed' || (b.state === 'changed' && a.recoveryTitle === b.recoveryTitle))));

export class WorkshopSessionFileSyncHandler {
  private readonly sync?: WorkshopSessionFileSync;
  private readonly unsubscribeSuspect: () => void;
  private readonly releaseHold: () => void;
  private nextSyncId = 0;
  /** The banner on screen, by sync id: a choice names it. */
  private shown?: { syncId: string; number: number; banner: ShownBanner };

  constructor(
    private readonly ports: WorkshopSessionFileSyncHandlerPorts,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {
    if (ports.watch) {
      this.sync = new WorkshopSessionFileSync({
        room: ports.room,
        watch: ports.watch,
        runActive: ports.runActive,
        beforeReload: () => this.post('reloading', ++this.nextSyncId),
        settled: (outcome) => this.settled(outcome),
        log: outputChannel
      });
    }
    this.unsubscribeSuspect = ports.room.addSessionFileSuspectListener?.(() => this.sync?.changed('changed')) ?? (() => undefined);
    this.releaseHold = ports.reloadHeld && ports.room.addReloadHold?.(ports.reloadHeld) || (() => undefined);
  }

  registerRoutes(registerMutation: WorkshopMutationRouteRegistrar): void {
    registerMutation(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE, (message: WorkshopSessionFileSyncChoiceMessage) => this.handleChoice(message),
      undefined, (_reason, message: WorkshopSessionFileSyncChoiceMessage) => this.answer(message.payload?.requestId, 'busy'));
  }

  /** The room's run settled (D6): a change noted during it is checked now. */
  afterRoomRunSettled(): void {
    this.sync?.afterRun(this.ports.room.sessionFileWaiting?.() ?? false);
  }

  /** A webview load ran its check (D6): the tab hears the banner it left, or that none is left. */
  postCurrentBanner(): void {
    this.showBanner(this.currentBanner());
  }

  /** The coordinator's banner, else the waiting line while a held reload waits (D6). */
  private currentBanner(): ShownBanner | undefined {
    return this.ports.room.sessionFileBanner?.() ?? (this.ports.room.sessionFileWaiting?.() ? { state: 'waiting' } : undefined);
  }

  /**
   * D6: before a writer-started run stages anything, the followed file is checked once. `true` lets it run;
   * otherwise the refusal's words, and the caller gives the draft back. A reload or a banner refuses with the
   * changed-file words. A change the check confirmed but could not settle (`failed`: the reload rolled back, or
   * the tab's work could not be kept first) refuses with its own retryable words, which claim no copy was saved
   * (PR #444 Astra P2-1). A check that could not run at all (no store, a read that failed) lets the run go, as
   * before the check existed: the run's save is still guarded. Nor does it run while the room is busy (the Context
   * wizard, a paid search or its result not yet sent): a reload then would replace the room under it, so the send
   * goes on its guarded save and the change is checked once the room settles (PR #445 release review P2-1).
   */
  checkBeforeRun(): true | Promise<true | string> {
    // A room composed without the window's watch follows no file (a host without file sync, a test double):
    // answered at once, so a run's start keeps its timing.
    if (!this.sync || !this.ports.room.sessionFileBanner) {
      return true;
    }
    if (this.ports.runActive()) {
      this.sync.changed('changed');
      return true;
    }
    return this.checkFollowedFile();
  }

  private async checkFollowedFile(): Promise<true | string> {
    let outcome: WorkshopSessionFileSyncOutcome;
    try {
      outcome = await this.ports.room.syncFollowedSessionFile(() => this.post('reloading', ++this.nextSyncId));
    } catch {
      return true;
    }
    this.settled(outcome);
    const refusal = outcome === 'failed'
      ? WORKSHOP_SESSION_FILE_UNSETTLED_REFUSAL
      : REFUSES_RUN.has(outcome) || this.ports.room.sessionFileBanner?.() ? WORKSHOP_SESSION_FILE_CHANGED_REFUSAL : undefined;
    if (outcome !== 'unchanged' || refusal) {
      this.logLine('send', `outcome=${outcome}${refusal ? ' refused-send' : ''}`);
    }
    return refusal ?? true;
  }

  dispose(): void {
    this.sync?.dispose();
    this.unsubscribeSuspect();
    this.releaseHold();
  }

  private settled(outcome: WorkshopSessionFileSyncOutcome): void {
    // A kept copy is told even when the reload after it rolled back.
    this.ports.postRecoveryNotices();
    if (outcome === 'reloaded') {
      this.shown = undefined;
      this.ports.postSessionState();
      this.post('reloaded', this.nextSyncId);
      return;
    }
    if (outcome === 'unchanged' || outcome === 'dirty' || outcome === 'removed' || outcome === 'held') {
      this.showBanner(this.currentBanner());
    }
  }

  private showBanner(banner: ShownBanner | undefined): void {
    if (!banner) {
      if (this.shown) {
        this.post('settled', ++this.nextSyncId);
        this.shown = undefined;
      }
      return;
    }
    // The same banner keeps its sync id, so a choice pressed while a later check posts it again still lands.
    const same = this.shown !== undefined && sameBanner(this.shown.banner, banner);
    const syncId = same ? this.shown!.number : ++this.nextSyncId;
    this.shown = { syncId: `session-file-sync-${syncId}`, number: syncId, banner };
    this.post(banner.state, syncId, banner.state === 'changed' ? banner.recoveryTitle : undefined);
  }

  private async handleChoice(message: WorkshopSessionFileSyncChoiceMessage): Promise<void> {
    const payload = message.payload;
    const answer = (outcome: WorkshopSessionFileSyncChoiceOutcome) => {
      this.logLine('choice', `choice=${CHOICES.includes(payload?.choice) ? payload.choice : 'malformed'}:${outcome}`);
      this.answer(payload?.requestId, outcome);
    };
    const requestId = payload?.requestId;
    if (typeof requestId !== 'string' || typeof payload.syncId !== 'string' || typeof payload.roomRevision !== 'number'
      || !CHOICES.includes(payload.choice)) {
      answer('failed');
      return;
    }
    // A Reload would drop a held search's result (D6): it waits like the check does. The other choices replace nothing.
    if (this.ports.runActive() || (payload.choice === 'reload' && this.ports.reloadHeld?.())) { answer('run-active'); return; }
    if (payload.roomRevision !== this.ports.session.readRoomRevision()) { answer('room-changed'); return; }
    if (payload.syncId !== this.shown?.syncId) { answer('stale'); this.postCurrentBanner(); return; }
    const choice = payload.choice;
    if (!this.ports.room.resolveSessionFileBanner) { answer('failed'); return; }
    const outcome = await this.ports.room.resolveSessionFileBanner(choice, () => this.post('reloading', ++this.nextSyncId));
    answer(outcome);
    if (outcome === 'done') {
      this.shown = undefined;
      this.ports.postSessionState();
      this.post(choice === 'reload' ? 'reloaded' : 'settled', choice === 'reload' ? this.nextSyncId : ++this.nextSyncId);
      if (choice === 'close') { this.ports.closeRoom?.(); }
      return;
    }
    // The file moved again, or no longer differs: check, and show what is on disk now.
    if (outcome === 'stale') { void this.checkFollowedFile(); }
  }

  /** Ids, the file's kind and closed outcomes only: never a title, a file name or a path. */
  private logLine(trigger: 'send' | 'choice', detail: string): void {
    const name = this.ports.room.followedSessionFileName();
    const kind = name === undefined ? 'none' : roomIdFromWorkshopFile(name) ? 'rolling' : 'named';
    this.outputChannel.appendLine(
      `[WorkshopSessionFileSync] Session file ${trigger} (id=${this.ports.room.openRoomIdentity().sessionId}, kind=${kind}): ${detail}`
    );
  }

  private answer(requestId: string | undefined, outcome: WorkshopSessionFileSyncChoiceOutcome): void {
    if (typeof requestId !== 'string') {
      return;
    }
    const message: WorkshopSessionFileSyncChoiceResultMessage = {
      type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT,
      source: 'extension.workshop',
      payload: { requestId, outcome },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private post(state: WorkshopSessionFileSyncMessage['payload']['state'], syncId: number, recoveryTitle?: string): void {
    const name = this.ports.room.followedSessionFileName();
    const message: WorkshopSessionFileSyncMessage = {
      type: MessageType.WORKSHOP_SESSION_FILE_SYNC,
      source: 'extension.workshop',
      payload: {
        syncId: `session-file-sync-${syncId}`,
        roomRevision: this.ports.session.readRoomRevision(),
        kind: name !== undefined && roomIdFromWorkshopFile(name) ? 'rolling' : 'named',
        state,
        ...(recoveryTitle !== undefined ? { recoveryTitle } : {})
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }
}
