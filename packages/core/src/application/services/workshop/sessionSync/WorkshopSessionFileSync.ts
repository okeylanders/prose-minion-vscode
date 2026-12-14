/**
 * One room's following of its session file (ADR 2026-12-09 D2–D6).
 *
 * - **Registers with the window watch** for the file its room follows, read
 *   when each change settles, and unregisters on dispose.
 * - **A change during a run is noted, never acted on** (D6, W5): the room's
 *   run-settled path calls `afterRun`, which checks once.
 * - **Checks coalesce:** a change while a check runs asks for one more after
 *   it, never two in parallel. The check itself is the coordinator's, on the
 *   room's session-operation queue (D3).
 * - **Each outcome is told to the room's handler**, which tells the tab.
 * - Logs carry the room's session id, the file's kind, the trigger and the
 *   outcome: never a title, a file name or a path.
 */

import type { FileChangeKind, LogSink } from '@/platform';
import { roomIdFromWorkshopFile } from '@/application/services/workshop/WorkshopRoomSlot';
import type { WorkshopSessionFileWatchRoom } from './WorkshopSessionFileWatch';
import type { WorkshopSessionFileSyncOutcome } from './WorkshopSessionFileSyncOutcome';

/** What started a check. */
export type WorkshopSessionFileSyncTrigger = 'watch' | 'run-settled';

/** The coordinator's narrow port (ADR 2026-12-09 D8). */
export interface WorkshopSessionFileSyncRoom {
  followedSessionFileName(): string | undefined;
  /** `beforeReload` runs just before a clean room is replaced. */
  syncFollowedSessionFile(beforeReload?: () => void): Promise<WorkshopSessionFileSyncOutcome>;
  openRoomIdentity(): { sessionId: string };
}

export interface WorkshopSessionFileSyncOptions {
  room: WorkshopSessionFileSyncRoom;
  watch: { register(room: WorkshopSessionFileWatchRoom): () => void };
  /** Whether the room has a run in flight. */
  runActive(): boolean;
  /** A clean room is about to be replaced: the tab notes the turn it shows. */
  beforeReload(): void;
  /** A check settled: the handler tells the tab what it came to. */
  settled(outcome: WorkshopSessionFileSyncOutcome, trigger: WorkshopSessionFileSyncTrigger): void;
  log: LogSink;
}

export class WorkshopSessionFileSync {
  private readonly unregister: () => void;
  private deferred = false;
  private running?: Promise<void>;
  private again?: WorkshopSessionFileSyncTrigger;
  private disposed = false;

  constructor(private readonly options: WorkshopSessionFileSyncOptions) {
    this.unregister = options.watch.register({
      followedFileName: () => options.room.followedSessionFileName(),
      fileChanged: (kind) => this.changed(kind)
    });
  }

  /** The window watch's settled change to this room's file. */
  changed(kind: FileChangeKind): void {
    if (this.disposed) {
      return;
    }
    if (this.options.runActive()) {
      if (!this.deferred) {
        this.logLine('watch', `deferred until the run settles (change=${kind})`);
      }
      this.deferred = true;
      return;
    }
    void this.check('watch');
  }

  /**
   * The room's run settled: a change noted during it is checked now. `waiting`: the last check found the reload
   * held on a search result (D6), so this settle (a Send or Discard) checks again too.
   */
  afterRun(waiting = false): void {
    if ((!this.deferred && !waiting) || this.disposed || this.options.runActive()) {
      return;
    }
    this.deferred = false;
    void this.check('run-settled');
  }

  /** One check at a time; a change meanwhile runs one more after it. */
  check(trigger: WorkshopSessionFileSyncTrigger): Promise<void> {
    if (this.running) {
      this.again = trigger;
      return this.running;
    }
    this.running = this.runChecks(trigger).finally(() => { this.running = undefined; });
    return this.running;
  }

  dispose(): void {
    this.disposed = true;
    this.unregister();
  }

  private async runChecks(first: WorkshopSessionFileSyncTrigger): Promise<void> {
    let trigger: WorkshopSessionFileSyncTrigger | undefined = first;
    while (trigger && !this.disposed) {
      this.again = undefined;
      if (this.options.runActive()) {
        this.deferred = true;
        this.logLine(trigger, 'deferred until the run settles');
        return;
      }
      let outcome: WorkshopSessionFileSyncOutcome;
      try {
        outcome = await this.options.room.syncFollowedSessionFile(() => this.options.beforeReload());
      } catch (error) {
        outcome = 'failed';
        this.logLine(trigger, `check failed (${error instanceof Error ? error.name : 'error'})`);
      }
      if (this.disposed) {
        return;
      }
      if (outcome !== 'unchanged') {
        this.logLine(trigger, `outcome=${outcome}`);
      }
      this.options.settled(outcome, trigger);
      trigger = this.again;
    }
  }

  private logLine(trigger: WorkshopSessionFileSyncTrigger, detail: string): void {
    const name = this.options.room.followedSessionFileName();
    const kind = name === undefined ? 'none' : roomIdFromWorkshopFile(name) ? 'rolling' : 'named';
    this.options.log.appendLine(
      `[WorkshopSessionFileSync] Session file check (id=${this.options.room.openRoomIdentity().sessionId}, kind=${kind}, trigger=${trigger}): ${detail}`
    );
  }
}
