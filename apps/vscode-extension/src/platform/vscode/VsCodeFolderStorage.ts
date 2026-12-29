/**
 * VsCodeFolderStorage - the `FolderStorage` port over one of the extension's
 * own storage folders. It keeps the host's address whole: a window with no
 * folder stores under `vscode-userdata:`, not `file:`.
 */
import * as vscode from 'vscode';
import type { FolderFile, FolderStorage } from '@prose-minion/core';

export class VsCodeFolderStorage implements FolderStorage {
  constructor(private readonly folder: vscode.Uri) {}

  async list(): Promise<readonly FolderFile[]> {
    let entries: [string, vscode.FileType][];
    try {
      entries = await vscode.workspace.fs.readDirectory(this.folder);
    } catch (error) {
      if (missing(error)) { return []; }
      throw error;
    }
    const files: FolderFile[] = [];
    for (const [name, type] of entries) {
      // A link's type carries its target's bit too, so only a plain file matches.
      if (type !== vscode.FileType.File) { continue; }
      try {
        const { size, mtime } = await vscode.workspace.fs.stat(this.at(name));
        files.push({ name, bytes: size, modifiedAt: mtime });
      } catch (error) {
        if (!missing(error)) { throw error; }
      }
    }
    return files;
  }

  async read(name: string): Promise<Uint8Array> {
    return vscode.workspace.fs.readFile(this.at(name));
  }

  async write(name: string, bytes: Uint8Array): Promise<void> {
    await vscode.workspace.fs.createDirectory(this.folder);
    await vscode.workspace.fs.writeFile(this.at(name), bytes);
  }

  async rename(from: string, to: string): Promise<void> {
    await vscode.workspace.fs.rename(this.at(from), this.at(to), { overwrite: true });
  }

  async delete(name: string): Promise<void> {
    try {
      await vscode.workspace.fs.delete(this.at(name));
    } catch (error) {
      if (!missing(error)) { throw error; }
    }
  }

  private at(name: string): vscode.Uri {
    if (!/^[\w.-]+$/.test(name) || /^\.+$/.test(name)) { throw new Error('Not a name in this folder.'); }
    return vscode.Uri.joinPath(this.folder, name);
  }
}

const missing = (error: unknown): boolean => error instanceof vscode.FileSystemError && error.code === 'FileNotFound';
