/**
 * VsCodeFileWatcher - VS Code adapter for the `FileWatcher` port (ADR 2026-12-09 D1).
 *
 * One `workspace.createFileSystemWatcher` per watch, on a `RelativePattern`
 * over the directory, so the pattern matches that directory's direct children
 * only. Its three events forward as the port's change kinds; disposing the
 * subscription disposes the listeners and the watcher. VS Code may miss,
 * coalesce or reorder events (excluded folders, network drives, Linux watch
 * limits), which is why the port calls a change a hint.
 */
import * as vscode from 'vscode';
import type { FileChange, FileChangeKind, FileWatcher, FileWatchSubscription } from '@prose-minion/core';

export class VsCodeFileWatcher implements FileWatcher {
  watch(directory: string, pattern: string, listener: (change: FileChange) => void): FileWatchSubscription {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(directory), pattern));
    const forward = (kind: FileChangeKind) => (uri: vscode.Uri): void => listener({ kind, path: uri.fsPath });
    const listeners = [
      watcher.onDidCreate(forward('created')),
      watcher.onDidChange(forward('changed')),
      watcher.onDidDelete(forward('deleted'))
    ];
    let disposed = false;
    return {
      dispose: () => {
        if (disposed) { return; }
        disposed = true;
        listeners.forEach((subscription) => subscription.dispose());
        watcher.dispose();
      }
    };
  }
}
