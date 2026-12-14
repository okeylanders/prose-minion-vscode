/**
 * FileWatcher - platform port for changes to files on disk (ADR 2026-12-09 D1).
 *
 * Its own port, not a `watch` on `FileSystem`: `FileSystem` mirrors
 * `workspace.fs` (byte I/O on paths), and a watch is a subscription whose
 * lifetime the composition root owns.
 *   - VS Code adapter = `VsCodeFileWatcher`, over
 *     `workspace.createFileSystemWatcher` (see `src/platform/vscode/`).
 *   - A host with no watcher passes `NO_FILE_WATCHER`, which never fires;
 *     callers keep their own checks (a Workshop tab checks its file at send
 *     and at load).
 *
 * A change is a hint, never a verdict: watchers miss events (excluded
 * folders, network drives, watch limits) and coalesce or reorder them, so a
 * listener reads the file again before acting.
 */

export type FileChangeKind = 'created' | 'changed' | 'deleted';

export interface FileChange {
  readonly kind: FileChangeKind;
  /** The changed file's absolute path. */
  readonly path: string;
}

export interface FileWatchSubscription {
  dispose(): void;
}

export interface FileWatcher {
  /** Changes to `directory`'s direct children whose names match `pattern`, a glob of one path segment. */
  watch(directory: string, pattern: string, listener: (change: FileChange) => void): FileWatchSubscription;
}

/** A host without a file watcher: nothing ever fires. */
export const NO_FILE_WATCHER: FileWatcher = Object.freeze({
  watch: (): FileWatchSubscription => ({ dispose: () => undefined })
});
