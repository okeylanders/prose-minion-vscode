/**
 * VsCodeWorkspace - VS Code adapter for the `Workspace` port.
 *
 * Folder/glob/relative-path readers delegate to `vscode.workspace.*` fresh on
 * each call so they reflect runtime `onDidChangeWorkspaceFolders` changes (no
 * folder cache). `extensionPath` is captured once from the extension URI the
 * composition root injects.
 */
import * as vscode from 'vscode';
import { Workspace, WorkspaceFolderInfo } from '@prose-minion/core';

export class VsCodeWorkspace implements Workspace {
  constructor(private readonly extensionUri: vscode.Uri) {}

  get extensionPath(): string {
    return this.extensionUri.fsPath;
  }

  workspaceFolders(): WorkspaceFolderInfo[] {
    return (vscode.workspace.workspaceFolders ?? []).map((folder) => ({
      path: folder.uri.fsPath,
      name: folder.name,
      ...(folder.uri.scheme && (folder.uri.scheme !== 'file' || folder.uri.authority) ? { nonLocal: true as const, providerRoot: folder.uri.toString() } : {}),
    }));
  }

  /** Preserve the exact provider and authority throughout report reads. */
  reportSource(raw: string) {
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || /[\\?#\u0000-\u0020]|%(?:00|2f|5c)/i.test(raw)) { return undefined; }
    const uri = vscode.Uri.parse(raw, true);
    if (uri.scheme === 'file' || uri.query || uri.fragment) { return undefined; }
    const folder = vscode.workspace.getWorkspaceFolder(uri)?.uri;
    if (!folder || uri.scheme !== folder.scheme || uri.authority !== folder.authority) { return undefined; }
    const prefix = folder.path.replace(/\/$/, '') + '/';
    if (!uri.path.startsWith(prefix)) { return undefined; }
    const relativePath = uri.path.slice(prefix.length);
    const parts = relativePath.split('/');
    if (parts.some(part => !part || part === '.' || part === '..' || /[\\\u0000-\u001f]/.test(part))) { return undefined; }
    return {
      uri: uri.toString(), root: folder.toString(), relativePath,
      async size() {
        let current = folder;
        for (let i = 0; i < parts.length; i++) {
          current = vscode.Uri.joinPath(current, parts[i]);
          const stat = await vscode.workspace.fs.stat(current);
          if (i === parts.length - 1) { return stat.type === vscode.FileType.File ? stat.size : undefined; }
          if (stat.type !== vscode.FileType.Directory) { return undefined; }
        }
        return undefined;
      },
      read: async () => vscode.workspace.fs.readFile(uri)
    };
  }

  // NOTE: `Uri.file()` forces the `file:` scheme on the string-path boundary, so
  // a non-`file://` workspace degrades here (the original scheme is not
  // recoverable from `fsPath`). Faithful for `file://` workspaces (the norm).
  asRelativePath(absolutePath: string, includeWorkspaceFolder = false): string {
    return vscode.workspace.asRelativePath(vscode.Uri.file(absolutePath), includeWorkspaceFolder);
  }

  async findFiles(folderPath: string, includeGlob: string, excludeGlob?: string, maximum?: number, signal?: AbortSignal): Promise<string[]> {
    const pattern = new vscode.RelativePattern(vscode.Uri.file(folderPath), includeGlob);
    if (!signal && maximum === undefined) {
      const uris = await vscode.workspace.findFiles(pattern, excludeGlob);
      return uris.map(uri => uri.fsPath);
    }
    if (signal?.aborted) { return []; }
    const cancellation = new vscode.CancellationTokenSource();
    const cancel = () => cancellation.cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      const uris = await vscode.workspace.findFiles(pattern, excludeGlob, maximum, cancellation.token);
      return uris.map(uri => uri.fsPath);
    } finally {
      signal?.removeEventListener('abort', cancel);
      cancellation.dispose();
    }
  }
}
