/**
 * The window's one watch on `prose-minion/sessions/*.json` (ADR 2026-12-09 D2).
 *
 * - **Built once,** in `extension.ts`, in `CoreServices`; disposed at shutdown.
 *   It watches the sessions folder while the store has one (a single-folder
 *   workspace) and nothing otherwise.
 * - **Debounced per file name,** `WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS` after
 *   the last change: git can delete and recreate a file, and one sync touches
 *   many. The last change's kind is the one reported.
 * - **A room hears only its own file.** Each room registers what it follows
 *   (its named session's file, or its rolling slot), read when the debounce
 *   ends, so a room that was renamed or replaced meanwhile is asked by its
 *   current file. Only a session file's name reaches a room: search indexes
 *   (`*.summary.json`) fail both name rules, and lock, staging and temporary
 *   paths are not `*.json` children. Lane A's index backfill writes only
 *   index files, so it never reaches a room (D9).
 * - **A change is a hint.** The room reads its file again before acting (D3).
 * - Logs nothing per change: a file name carries a title slug.
 */

import * as path from 'path';
import type { FileChange, FileChangeKind, FileWatcher, FileWatchSubscription, LogSink } from '@/platform';
import { isNamedSessionFileName, roomIdFromWorkshopFile } from '@/application/services/workshop/WorkshopRoomSlot';

/** ADR 2026-12-09 D2: how long a file must be quiet before its room is told. */
export const WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS = 500;

/** One room's interest in the window watch. */
export interface WorkshopSessionFileWatchRoom {
  /** The file this room follows now, by name; undefined while it follows none. */
  followedFileName(): string | undefined;
  /** Its file was quiet for the debounce after a change. */
  fileChanged(kind: FileChangeKind): void;
}

export interface WorkshopSessionFileWatchTimers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const DEFAULT_TIMERS: WorkshopSessionFileWatchTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)
};

/** A session file's name: a named session's or a rolling slot's, never an index's. */
export function isWorkshopSessionFileName(name: string): boolean {
  return isNamedSessionFileName(name) || roomIdFromWorkshopFile(name) !== undefined;
}

export class WorkshopSessionFileWatch {
  private readonly rooms = new Set<WorkshopSessionFileWatchRoom>();
  private readonly pending = new Map<string, { kind: FileChangeKind; handle: unknown }>();
  private subscription?: FileWatchSubscription;
  private directory?: string;
  private disposed = false;

  constructor(
    private readonly watcher: FileWatcher,
    /** The store's sessions folder, when it has one. */
    private readonly sessionsDirectory: () => string | undefined,
    private readonly log: LogSink,
    private readonly timers: WorkshopSessionFileWatchTimers = DEFAULT_TIMERS,
    private readonly debounceMs = WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS,
    /** Windows compares the folder without case: a drive letter can come back either way (PR #445 release review P3-8). */
    private readonly platform: NodeJS.Platform = process.platform
  ) {}

  /** Start watching, once; a workspace with no sessions folder watches nothing. */
  start(): void {
    if (this.disposed || this.subscription) {
      return;
    }
    const directory = this.sessionsDirectory();
    if (!directory) {
      return;
    }
    this.directory = this.folderKey(directory);
    this.subscription = this.watcher.watch(directory, '*.json', (change) => this.onChange(change));
    this.log.appendLine('[WorkshopSessionFileWatch] Watching the Workshop sessions folder');
  }

  /** Register a room; the returned function unregisters it. */
  register(room: WorkshopSessionFileWatchRoom): () => void {
    this.rooms.add(room);
    return () => { this.rooms.delete(room); };
  }

  dispose(): void {
    this.disposed = true;
    this.subscription?.dispose();
    this.subscription = undefined;
    for (const { handle } of this.pending.values()) {
      this.timers.clearTimeout(handle);
    }
    this.pending.clear();
    this.rooms.clear();
  }

  private folderKey(folder: string): string {
    const normalized = path.normalize(folder);
    return this.platform === 'win32' ? normalized.toLowerCase() : normalized;
  }

  private onChange(change: FileChange): void {
    if (this.disposed || this.folderKey(path.dirname(change.path)) !== this.directory) {
      return;
    }
    const name = path.basename(change.path);
    if (!isWorkshopSessionFileName(name)) {
      return;
    }
    const earlier = this.pending.get(name);
    if (earlier) {
      this.timers.clearTimeout(earlier.handle);
    }
    const handle = this.timers.setTimeout(() => this.settle(name), this.debounceMs);
    this.pending.set(name, { kind: change.kind, handle });
  }

  private settle(name: string): void {
    const settled = this.pending.get(name);
    this.pending.delete(name);
    if (!settled || this.disposed) {
      return;
    }
    for (const room of [...this.rooms]) {
      if (room.followedFileName() === name) {
        room.fileChanged(settled.kind);
      }
    }
  }
}
