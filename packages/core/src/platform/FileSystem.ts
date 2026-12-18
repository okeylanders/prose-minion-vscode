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
  /** False requests ordinary port cleanup. */
  release(): boolean;
}

/** A pinned local file, held through the final authority check and native operation. */
export interface PrivateFileOperation {
  /** Publish without replacement, or remove the exact bytes inside a private claim. */
  commit(): void;
  /** Close the handle, recovering a failed claim if the original name is available. */
  release(): Promise<void>;
}

/** Closed outcomes for storage of immutable reports. Deferred inspection can read existing history while auto-save is off. */
export type ReportStorage = 'project' | 'remote' | 'linked' | 'provider' | 'volume' | 'deferred';

export interface FileSystem {
  /** No project writes. A host can prove same-volume publication outside the workspace if allowed. */
  reportStorage?(root: string, allowProbe: boolean): ReportStorage;
  /** Use the actual directory spelling. Undefined means the source is unsafe or ambiguous. */
  reportSourceSpelling?(root: string, absolutePath: string): string | undefined;
  /**
   * Optional operations bound to the exact local rolling file and acquired writer token.
   * Keep remote/provider operations on the regular port. Release after publication settles.
   */
  prepareRollingClaim?(filePath: string, token: string): LocalRollingClaim | undefined;

  /**
   * Optional local support for immutable files. Hold the exact file identity until release.
   * Unsupported providers must refuse the operation. Callers must always release.
   */
  preparePrivateFile?(filePath: string, bytes: Uint8Array, action: 'publish' | 'delete'): Promise<PrivateFileOperation>;

  /** Read a file's bytes. Throws if missing (mirrors workspace.fs). */
  readFile(path: string): Promise<Uint8Array>;
  /** An optional bounded read. A supporting provider returns the whole file or 'too-large',
   * never a truncated source. Returning undefined leaves the read to the ordinary provider. */
  readFileBounded?(path: string, maximumBytes: number): Promise<Uint8Array | 'too-large'> | undefined;
  /** Write bytes, creating parent directories as needed (workspace.fs semantics). */
  writeFile(path: string, data: Uint8Array): Promise<void>;
  /**
   * Publish an immutable staged local file under a new name in one synchronous
   * operation. Callers validate paths and authority, then retain responsibility
   * for cleaning up the stage. An occupied file throws EEXIST. Other errors
   * propagate unchanged. Missing support never authorizes a rename fallback.
   */
  publishExclusive?(stagedPath: string, targetPath: string): void;
  /**
   * Move a path to a new location. `overwrite` defaults to false, matching
   * VS Code's workspace.fs.rename behavior; callers that use a temp file to
   * replace a checkpoint must opt in explicitly. A provider may check first
   * and then rename, so overwrite false cannot guarantee an exclusive create.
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
