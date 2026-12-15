import * as fs from 'node:fs';
import * as vscode from 'vscode';
import type {
  FileSystem, ProjectFileAuthority, ProjectFileFault, ProjectFileHost, ProjectFileInspection, ProjectFilePublication, ProjectFileReceipt,
  ProjectFileRemoval, StagedProjectFile
} from '@prose-minion/core';
import { checkRegular, requireNoEditor } from './ProjectFileBytes';
import { inspectEntry, ProjectFilePath, refusal } from './ProjectFilePath';
import { publishProjectFile } from './publishProjectFile';
import { checkRemoval, removeProjectFile, revealRecoveredFile } from './removeProjectFile';

export class VsCodeProjectFileHost implements ProjectFileHost {
  constructor(private readonly files: Pick<FileSystem, 'publishExclusive'>) { }

  providerLimited(): boolean {
    return (process.platform !== 'darwin' && process.platform !== 'linux') ||
      typeof this.files.publishExclusive !== 'function' || typeof fs.realpathSync.native !== 'function' ||
      !fs.constants.O_NOFOLLOW || !fs.constants.O_DIRECTORY;
  }

  available(): boolean {
    const folders = vscode.workspace.workspaceFolders;
    return vscode.workspace.isTrusted && !vscode.env.remoteName && vscode.env.uiKind === vscode.UIKind.Desktop &&
      !!folders?.length && folders.every(({ uri }) => uri.scheme === 'file' && !uri.authority) &&
      vscode.workspace.fs.isWritableFileSystem('file') === true && !this.providerLimited();
  }

  private local(root: string): boolean {
    return this.available() && vscode.workspace.workspaceFolders?.length === 1 &&
      vscode.workspace.workspaceFolders[0].uri.fsPath === root;
  }

  inspect(root: string, relative: string): ProjectFileInspection {
    if (this.providerLimited()) { return { kind: 'refused', reason: 'provider-limit' }; }
    if (!this.local(root)) { return { kind: 'refused', reason: 'unavailable' }; }
    const chain = new ProjectFilePath();
    try {
      chain.root(root, relative);
      chain.walk(relative);
      if (!chain.missing.length && inspectEntry(chain.target)) { return { kind: 'refused', reason: 'exists' }; }
      requireNoEditor(chain.absolute);
      chain.check(() => this.local(root));
      return { kind: 'ready', parents: chain.parents, missing: chain.missing };
    } catch (error) { return refusal(error); } finally { chain.close(); }
  }

  publish(file: StagedProjectFile, id: string, current: ProjectFileAuthority): ProjectFilePublication {
    const { publishExclusive } = this.files;
    if (!publishExclusive || this.providerLimited()) { return { kind: 'refused', reason: 'provider-limit' }; }
    if (!this.local(file.root) || !current()) { return { kind: 'refused', reason: 'changed' }; }
    return publishProjectFile(file, id, publishExclusive, () => this.local(file.root) && current());
  }

  async trash(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority): Promise<ProjectFileRemoval> {
    const { publishExclusive } = this.files;
    if (!publishExclusive || this.providerLimited()) { return { kind: 'refused', reason: 'provider-limit' }; }
    if (!this.local(file.root) || !current()) { return { kind: 'refused', reason: 'changed' }; }
    // Stable VS Code desktop passes useTrash to the main disk provider. Unsupported providers reject.
    if (typeof vscode.workspace.fs.delete !== 'function') { return { kind: 'refused', reason: 'no-trash' }; }
    return removeProjectFile(file, receipt, attempt, publishExclusive, () => this.local(file.root) && current());
  }

  async open(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): Promise<boolean> {
    if (!this.local(file.root)) { return false; }
    const chain = new ProjectFilePath();
    try {
      chain.root(file.root, file.path);
      chain.walk(file.path, receipt.parents);
      checkRegular(chain.target, receipt);
      chain.check(() => this.local(file.root) && current());
      await vscode.window.showTextDocument(vscode.Uri.file(chain.absolute), { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true });
      return true;
    } catch { return false; } finally { chain.close(); }
  }

  checkRemoval(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): ProjectFileFault | undefined {
    if (this.providerLimited()) { return 'provider-limit'; }
    if (!this.local(file.root)) { return 'unavailable'; }
    if (typeof vscode.workspace.fs.delete !== 'function') { return 'no-trash'; }
    return checkRemoval(file, receipt, () => this.local(file.root) && current());
  }

  async reveal(file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority, interrupted = false, checkOnly = false): Promise<boolean> {
    if (!this.local(file.root)) { return false; }
    return revealRecoveredFile(file, receipt, attempt, () => this.local(file.root) && current(), interrupted, checkOnly);
  }
}
