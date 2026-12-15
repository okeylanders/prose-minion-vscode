/**
 * VsCodeFileSystem - VS Code adapter for the `FileSystem` port.
 *
 * File operations go through `vscode.workspace.fs` for virtual/remote
 * providers. Local rolling claims can release their own token when VS Code closes
 * the RPC channel during window reload. Owners of an authorized local
 * stage use publishExclusive for one synchronous native publication.
 *
 * CAVEAT (string-path port boundary): each call reconstructs a URI via
 * `vscode.Uri.file(path)`, which forces the `file:` scheme. So this faithfully
 * preserves behavior for `file://` workspaces (the norm), but a non-`file://`
 * path (e.g. a `vscode-vfs://` remote) is rebuilt as `file:` and effectively
 * degrades — the original scheme is lost on the `fsPath` round-trip. Promoting
 * full URI fidelity into the port is the documented fix if that ever matters
 * (see migration tech-debt notes).
 *
 * `writeFile` does MORE than the bare `workspace.fs` call: the port contract
 * promises mkdir-p, but `vscode.workspace.fs.writeFile` throws on a missing
 * parent — so this adapter `createDirectory`s the parent first (recursive +
 * idempotent). At every prior call site the parent already existed, so this is a
 * superset of the old behavior. `rename` and `delete` preserve the native
 * workspace filesystem operations so persistence can replace temp checkpoints
 * without a read/write/delete emulation. `stat`/`readDirectory` map fields
 * explicitly so a future shape-drift is caught by the compiler instead of
 * suppressed.
 */
import { linkExclusive } from './linkExclusive';
import * as fs from 'node:fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { prepareLocalFile } from './prepareLocalFile';
import { reportSourceSpelling, reportStorage } from './reportStorage';
import type { FileStat, FileSystem, FileType, LocalRollingClaim } from '@prose-minion/core';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export class VsCodeFileSystem implements FileSystem {
  readonly reportStorage = (root: string, allowProbe: boolean) => reportStorage(root, allowProbe, this.publishExclusive);
  readonly reportSourceSpelling = reportSourceSpelling;
  prepareRollingClaim(filePath: string, token: string): LocalRollingClaim | undefined {
    const folders = vscode.workspace.workspaceFolders;
    if (vscode.env?.remoteName || folders?.length !== 1 || !uuid.test(token)) {
      return undefined;
    }
    const root = folders[0].uri;
    if (root.scheme !== 'file' || root.authority || path.dirname(filePath) !== path.join(root.fsPath, 'prose-minion', 'sessions') ||
        !/^current(?:-[a-f0-9-]{36})?\.json$/.test(path.basename(filePath))) {
      return undefined;
    }
    // The local renderer can close its filesystem RPC while deactivate is still awaiting this
    // writer. Verify the exact token exists on this host before choosing a native release.
    const lock = path.join(path.dirname(filePath), `.${path.basename(filePath)}.lock`);
    const own = path.join(lock, token);
    const marker = path.join(lock, `owner-${token}.json`);
    const ownsToken = () => fs.lstatSync(lock, { throwIfNoEntry: false })?.isDirectory() &&
      fs.lstatSync(marker, { throwIfNoEntry: false })?.isFile();
    try {
      if (!ownsToken()) { return undefined; }
    } catch {
      return undefined;
    }
    return {
      replace: async staged => {
        // workspace.fs.rename(overwrite: true) deletes the destination before moving the source.
        // Both files are on this local volume. Replace in one OS operation under the acquired token.
        const prefix = `${filePath}.tmp-`;
        if (!staged.startsWith(prefix) || !uuid.test(staged.slice(prefix.length)) || !ownsToken()) {
          throw new Error('The Workshop rolling publication no longer owns its staging path or token.');
        }
        await fs.promises.rename(staged, filePath);
      },
      release: () => {
        try {
          if (!ownsToken()) {
            return true; // Our token is gone. Leave any successor alone.
          }
          // Rolling claims have an empty private folder. No recursive removals, even on a damaged lock.
          if (fs.lstatSync(own, { throwIfNoEntry: false })) { fs.rmdirSync(own); }
          fs.unlinkSync(marker);
          fs.rmdirSync(lock);
          return true;
        } catch {
          return false;
        }
      }
    };
  }

  async preparePrivateFile(filePath: string, bytes: Uint8Array, action: 'publish' | 'delete') {
    return prepareLocalFile(filePath, bytes, action, () => this.requireLocalDirectory(filePath), this.publishExclusive);
  }

  private requireLocalDirectory(filePath: string): void {
    const root = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath))?.uri;
    if (vscode.env?.remoteName || root?.scheme !== 'file' || root.authority) {
      throw new Error('Exclusive publication needs a local file provider.');
    }
    const parent = path.dirname(filePath);
    const relative = path.relative(root.fsPath, parent);
    if (path.isAbsolute(relative) || relative.split(path.sep).includes('..')) {
      throw new Error('The publication directory is outside the workspace.');
    }
    for (let dir = parent; path.dirname(dir) !== dir; dir = path.dirname(dir)) {
      if (!fs.lstatSync(dir).isDirectory()) {
        throw new Error('The publication directory is unavailable.');
      }
    }
  }

  readFile(filePath: string): Promise<Uint8Array> {
    return Promise.resolve(vscode.workspace.fs.readFile(vscode.Uri.file(filePath)));
  }

  /** The workspace.fs provider has no range API. For a local file-backed workspace, limit what
   * this host reads from the opened file even if it grows after the caller inspected its size. */
  readFileBounded(filePath: string, maximumBytes: number): Promise<Uint8Array | 'too-large'> | undefined {
    const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath));
    if (vscode.env?.remoteName || folder?.uri.scheme !== 'file' || folder.uri.authority) { return undefined; }
    return this.readLocalFileBounded(filePath, maximumBytes);
  }

  private async readLocalFileBounded(filePath: string, maximumBytes: number): Promise<Uint8Array | 'too-large'> {
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0) { throw new RangeError('Invalid file byte limit.'); }
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
    const file = await fs.promises.open(filePath, flags);
    try {
      const stat = await file.stat();
      if (!stat.isFile()) { throw new Error('The source is not a regular file.'); }
      if (stat.size > maximumBytes) { return 'too-large'; }
      const chunks: Buffer[] = [];
      let total = 0;
      // Read one extra byte to distinguish a file exactly at the limit from a growing file.
      for (;;) {
        const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, maximumBytes - total + 1));
        const { bytesRead } = await file.read(chunk, 0, chunk.length, null);
        if (bytesRead === 0) { return Buffer.concat(chunks, total); }
        total += bytesRead;
        if (total > maximumBytes) { return 'too-large'; }
        chunks.push(chunk.subarray(0, bytesRead));
      }
    } finally {
      await file.close();
    }
  }

  async writeFile(filePath: string, data: Uint8Array): Promise<void> {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(filePath)));
    await vscode.workspace.fs.writeFile(vscode.Uri.file(filePath), data);
  }

  /** The owning adapter has validated both local paths and keeps the private stage. */
  readonly publishExclusive = (stagedPath: string, targetPath: string): void => linkExclusive(stagedPath, targetPath);

  rename(fromPath: string, toPath: string, options?: { overwrite?: boolean }): Promise<void> {
    return Promise.resolve(
      vscode.workspace.fs.rename(vscode.Uri.file(fromPath), vscode.Uri.file(toPath), {
        overwrite: options?.overwrite ?? false,
      })
    );
  }

  delete(filePath: string, options?: { recursive?: boolean; useTrash?: boolean }): Promise<void> {
    return Promise.resolve(
      vscode.workspace.fs.delete(vscode.Uri.file(filePath), {
        recursive: options?.recursive ?? false,
        ...(options?.useTrash && { useTrash: true })
      })
    );
  }

  async readDirectory(filePath: string): Promise<Array<[string, FileType]>> {
    const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(filePath));
    return entries.map(([name, type]): [string, FileType] => [name, type as number as FileType]);
  }

  async stat(filePath: string): Promise<FileStat> {
    const stat = await vscode.workspace.fs.stat(vscode.Uri.file(filePath));
    return {
      type: stat.type as number as FileType,
      ctime: stat.ctime,
      mtime: stat.mtime,
      size: stat.size,
    };
  }

  createDirectory(filePath: string): Promise<void> {
    return Promise.resolve(vscode.workspace.fs.createDirectory(vscode.Uri.file(filePath)));
  }
}
