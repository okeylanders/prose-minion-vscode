import { randomUUID } from 'crypto';
import * as vscode from 'vscode';
import type { DraftEditBuffer } from '../../application/commands/pricedDraftEditRuns';
import type { ProofreadEditorSnapshot } from '../../application/commands/proofreadCommands';

/** A language change can close and reopen the same object. Retire its id on every close. */
export class VsCodeDraftEditBuffers implements vscode.Disposable {
  private readonly lifetimes = new WeakMap<vscode.TextDocument, string>();
  private readonly close = vscode.workspace.onDidCloseTextDocument(document => this.lifetimes.delete(document));

  constructor(private readonly snapshot: (document: vscode.TextDocument) => ProofreadEditorSnapshot) {}

  async open(uri: string, beside: boolean): Promise<DraftEditBuffer | undefined> {
    try {
      const loaded = await vscode.workspace.openTextDocument(vscode.Uri.parse(uri, true));
      if (loaded.isClosed || loaded.uri.toString() !== uri) {
        return undefined;
      }
      const document = beside
        ? (await vscode.window.showTextDocument(loaded, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true })).document
        : loaded;
      if (document !== loaded || document.isClosed) {
        return undefined;
      }
      const lifetime = this.lifetimes.get(document) ?? randomUUID();
      this.lifetimes.set(document, lifetime);
      return {
        lifetime,
        read: () => !document.isClosed && this.lifetimes.get(document) === lifetime ? this.snapshot(document) : undefined
      };
    } catch {
      return undefined;
    }
  }

  dispose(): void {
    this.close.dispose();
  }
}
