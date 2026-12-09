/**
 * `VsCodeFileWatcher` (ADR 2026-12-09 D1): the `FileWatcher` port over
 * `workspace.createFileSystemWatcher`. VS Code is a controlled double. The
 * watch is a `RelativePattern` over the directory; each event forwards as the
 * port's change kind with the file's path; disposing releases everything once.
 */

/* eslint-disable @typescript-eslint/naming-convention -- the double mirrors VS Code's own API names. */
jest.mock('vscode', () => {
  class RelativePattern {
    constructor(public base: { fsPath: string }, public pattern: string) {}
  }
  return {
    RelativePattern,
    Uri: { file: (fsPath: string) => ({ fsPath, scheme: 'file' }) },
    workspace: { createFileSystemWatcher: jest.fn() }
  };
}, { virtual: true });

import * as vscode from 'vscode';
import { VsCodeFileWatcher } from '@app/platform/vscode/VsCodeFileWatcher';

const SESSIONS = '/projects/wonderland/prose-minion/sessions';

function watcherDouble() {
  const handlers: Record<'create' | 'change' | 'delete', Array<(uri: { fsPath: string }) => void>> = { create: [], change: [], delete: [] };
  const disposals = { listeners: 0, watcher: 0 };
  const event = (kind: keyof typeof handlers) => jest.fn((handler: (uri: { fsPath: string }) => void) => {
    handlers[kind].push(handler);
    return { dispose: () => { disposals.listeners += 1; } };
  });
  const watcher = {
    onDidCreate: event('create'),
    onDidChange: event('change'),
    onDidDelete: event('delete'),
    dispose: jest.fn(() => { disposals.watcher += 1; })
  };
  (vscode.workspace.createFileSystemWatcher as jest.Mock).mockReturnValue(watcher);
  return { handlers, disposals };
}

describe('VsCodeFileWatcher', () => {
  it('watches the directory\'s direct children by pattern and forwards each event as its change kind', () => {
    const { handlers } = watcherDouble();
    const changes: unknown[] = [];
    new VsCodeFileWatcher().watch(SESSIONS, '*.json', (change) => changes.push(change));
    const [pattern] = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.calls[0];
    expect(pattern).toBeInstanceOf(vscode.RelativePattern);
    expect(pattern).toMatchObject({ base: { fsPath: SESSIONS }, pattern: '*.json' });

    handlers.create[0]({ fsPath: `${SESSIONS}/alice.json` });
    handlers.change[0]({ fsPath: `${SESSIONS}/current.json` });
    handlers.delete[0]({ fsPath: `${SESSIONS}/rabbit.json` });
    expect(changes).toEqual([
      { kind: 'created', path: `${SESSIONS}/alice.json` },
      { kind: 'changed', path: `${SESSIONS}/current.json` },
      { kind: 'deleted', path: `${SESSIONS}/rabbit.json` }
    ]);
  });

  it('disposes its listeners and the watcher once, however often it is disposed', () => {
    const { disposals } = watcherDouble();
    const subscription = new VsCodeFileWatcher().watch(SESSIONS, '*.json', () => undefined);
    subscription.dispose();
    subscription.dispose();
    expect(disposals).toEqual({ listeners: 3, watcher: 1 });
  });
});
