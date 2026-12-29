/**
 * FolderStorage - one private folder the host keeps for the extension,
 * outside the writer's project (ADR 2026-12-29 D6).
 *
 * It names files, never paths: a VS Code window with no folder keeps this one
 * at a `vscode-userdata:` address, which `FileSystem`'s file paths can't
 * hold. An adapter creates the folder on the first write.
 */
export interface FolderFile {
  readonly name: string;
  readonly bytes: number;
  readonly modifiedAt: number;
}

export interface FolderStorage {
  /** The folder's own regular files. Links and subfolders are left out; a folder not made yet is empty. */
  list(): Promise<readonly FolderFile[]>;
  read(name: string): Promise<Uint8Array>;
  write(name: string, bytes: Uint8Array): Promise<void>;
  /** Replaces `to` when it stands. */
  rename(from: string, to: string): Promise<void>;
  /** A file already gone is no failure. */
  delete(name: string): Promise<void>;
}
