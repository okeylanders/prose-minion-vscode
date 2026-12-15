/**
 * FileSystem - platform port for byte-level file I/O on string paths
 * (ADR 2026-06-16).
 *
 * A `vscode`-free interface so the file-access layer can be reused across
 * runtimes:
 *   - VS Code adapter  = `VsCodeFileSystem`, a pass-through over
 *     `vscode.workspace.fs` + `vscode.Uri.file()` (see `src/platform/vscode/`).
 *     Backing it with `workspace.fs` (NOT Node `fs`) preserves virtual/remote-FS
 *     support that Node would silently drop.
 *   - Desktop adapter  = a Node-`fs` adapter conforming to this shape.
 *
 * The interface mirrors `vscode.workspace.fs`'s SHAPE on plain string paths so
 * consumer logic barely changes. The numeric `FileType` values EXACTLY match
 * `vscode.FileType`, so `readDirectory` tuples and `stat().type` comparisons are
 * byte-compatible with the prior inline vscode calls.
 *
 * Semantics callers rely on (the VS Code adapter backs these with
 * `vscode.workspace.fs`; a future Node-fs adapter MUST replicate them):
 *   - `writeFile` auto-creates parent directories (mkdir -p before write).
 *     `vscode.workspace.fs.writeFile` does NOT do this on its own, so the adapter
 *     `createDirectory`s the parent first to honor this contract.
 *   - `rename` is the replace primitive used for ordered, temp-file-backed
 *     writes. Callers may request replacement of an existing destination.
 *     Adapters should use their host's native rename rather than emulating it
 *     with read/write/delete, which would reintroduce a torn-write window.
 *   - `delete` removes a file or directory. Recursive deletion is explicit so
 *     callers cannot accidentally erase a directory tree.
 *   - `stat` / `readFile` THROW on a missing path; callers catch for existence.
 *   - `createDirectory` is recursive and idempotent.
 */

export enum FileType {
  Unknown = 0,
  File = 1,
  Directory = 2,
  SymbolicLink = 64,
}

export interface FileStat {
  type: FileType;
  ctime: number;
  mtime: number;
  size: number;
}

/** Native operations for a rolling file whose publisher has already acquired its filesystem token. */
export interface LocalRollingClaim {
  /** Atomically replace the existing file with its staged sibling, after the store checks its observed revision. */
  replace(stagedPath: string): Promise<void>;
  /** A guarded primary keeps the first publication and the derived index under the same native guard. */
  create?(stagedPath: string): Promise<void>;
  replaceIndex?(stagedPath: string): Promise<void>;
  removeIndex?(): Promise<void>;
  /** False requests ordinary port cleanup. */
  release(): boolean;
}

/** One nonblocking OS lock, continuously held through publication or confirmed retirement (Tabs D9). */
export interface PrimaryRollingGuard {
  readonly protocol: string;
  install(staged: string, token: string): void;
  publisher(token: string): LocalRollingClaim;
  observe(): { identity: string; token: string; at: number } | undefined;
  /** Hash the verified slot under the guard. D9a permits only its exact interrupted first publication pair. */
  revision(limit: number): string;
  retire(identity: string): void;
  close(): void;
}

export interface FileSystem {
  /** Unsupported hosts keep their existing writer and copy-only recovery. A busy guard refuses the write. */
  tryPrimaryRollingGuard?(filePath: string): PrimaryRollingGuard | 'busy' | undefined;

  /**
   * Optional operations bound to the exact local rolling file and acquired writer token.
   * Keep remote/provider operations on the regular port. Release after publication settles.
   */
  prepareRollingClaim?(filePath: string, token: string): LocalRollingClaim | undefined;

  /** Read a file's bytes. Throws if missing (mirrors workspace.fs). */
  readFile(path: string): Promise<Uint8Array>;
  /** An optional bounded read. A supporting provider returns the whole file or 'too-large',
   * never a truncated source. Returning undefined leaves the read to the ordinary provider. */
  readFileBounded?(path: string, maximumBytes: number): Promise<Uint8Array | 'too-large'> | undefined;
  /** Write bytes, creating parent directories as needed (workspace.fs semantics). */
  writeFile(path: string, data: Uint8Array): Promise<void>;
  /**
   * Move a path to a new location. `overwrite` defaults to false, matching
   * VS Code's workspace.fs.rename behavior; callers that use a temp file to
   * replace a checkpoint must opt in explicitly.
   */
  rename(fromPath: string, toPath: string, options?: { overwrite?: boolean }): Promise<void>;
  /**
   * Delete a path. `recursive` defaults to false so deleting a directory tree
   * is always deliberate. Explicit writer deletions may request the host trash.
   */
  delete(path: string, options?: { recursive?: boolean; useTrash?: boolean }): Promise<void>;
  /** List a directory as [name, type] tuples. */
  readDirectory(path: string): Promise<Array<[string, FileType]>>;
  /** Stat a path. Throws if missing (callers catch for existence checks). */
  stat(path: string): Promise<FileStat>;
  /** Create a directory (recursive, idempotent — workspace.fs semantics). */
  createDirectory(path: string): Promise<void>;
}
