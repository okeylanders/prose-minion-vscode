/**
 * VsCodeDocumentEditor - VS Code adapter for the `DocumentEditor` port
 * (ADR 2026-10-21 D3).
 *
 * A watch follows one lifetime of an open document: it collects each change
 * event's `contentChanges` (offsets in the text before that event), and it
 * ends as `closed` on the document's close event. VS Code closes a document
 * and opens it again when its language changes, and a reopened document is a
 * new object whose versions start over, so neither a URI nor a version
 * identifies a lifetime (PR #171 F-04). A closed document is never reopened
 * to read it: only open documents are watched.
 *
 * Snapshots read the live buffer, unsaved edits included, never the disk.
 *
 * `applyEdits` (Slice 2) checks the version synchronously, then makes one
 * `WorkspaceEdit` (one undo step), and never saves. For review, each entry
 * carries `needsConfirmation`, which is how an extension opens Refactor
 * Preview; VS Code lists such entries unchecked, so nothing changes until the
 * writer ticks them. What `workspace.applyEdit` resolves to, read from VS
 * Code's source at 1.82.0 and at main (ADR 2026-10-21, Slice 2 amendment):
 * - `true` when any edit was applied, the writer's ticked subset included;
 * - `false` when the preview was discarded, when the buffer changed while it
 *   was open (VS Code refuses: "has changed in the meantime"), or when the
 *   buffer moved after this check (each edit carries the document's version,
 *   and VS Code refuses a stale one).
 * So `false` is told apart by the version, and only the applier's watch shows
 * which edits landed: VS Code may split an edit into smaller ones first.
 *
 * A review should end when its document's lifetime does, and VS Code gives
 * an extension no way to end it (PR #172 F-02, F-06). The preview commits
 * inside `applyEdit`, with no hook between the writer's Apply and the write,
 * and a language change moves no version, so VS Code applies a held review
 * to the document as it now reads. Its Discard command
 * (`refactorPreview.discard`) has no target: it ends whichever preview holds
 * the pane, and no public API ties a preview to the request that opened it,
 * so sending it could end another extension's review, or another chapter's.
 * So the adapter sends nothing. An Apply after a close or a language change
 * during review still writes, the limit the writer accepted and the ADR
 * states; the answer is then `closed`, the run shows nothing, and the end of
 * the lifetime is logged.
 *
 * `open` (persona file edits, ADR 2026-11-05 D6) is
 * `workspace.openTextDocument`: it loads the buffer without showing it, or
 * returns the open one. `reveal` shows a document in a preview tab without
 * taking focus, unless a visible editor already shows it.
 */
import * as vscode from 'vscode';
import type {
  DocumentApplyOutcome,
  DocumentEditor,
  DocumentEditReview,
  DocumentSnapshot,
  DocumentTextChange,
  DocumentTextEdit,
  DocumentWatch,
  DocumentWatchResult,
  LogSink
} from '@prose-minion/core';

interface WatchState {
  readonly uri: string;
  readonly document: vscode.TextDocument;
  readonly edits: DocumentTextChange[][];
  closed: boolean;
}

/** A review VS Code is holding inside `applyEdit`. */
interface HeldReview {
  readonly uri: string;
  /** Its document closed, reopened or changed language while it was held. */
  ended: boolean;
}

export class VsCodeDocumentEditor implements DocumentEditor, vscode.Disposable {
  private readonly watches = new Set<WatchState>();
  private readonly reviews = new Set<HeldReview>();
  private readonly subscriptions: vscode.Disposable[];

  constructor(private readonly log: LogSink) {
    this.subscriptions = [
      vscode.workspace.onDidChangeTextDocument((event) => this.record(event)),
      vscode.workspace.onDidCloseTextDocument((document) => this.close(document))
    ];
  }

  async open(uri: string): Promise<DocumentSnapshot | undefined> {
    let document: vscode.TextDocument;
    try {
      document = await vscode.workspace.openTextDocument(vscode.Uri.parse(uri, true));
    } catch {
      return undefined;
    }
    if (document.isClosed) {
      return undefined;
    }
    return { uri: document.uri.toString(), version: document.version, text: document.getText(), languageId: document.languageId };
  }

  peek(uri: string): DocumentSnapshot | undefined {
    const document = this.find(uri);
    return document && !document.isClosed
      ? { uri: document.uri.toString(), version: document.version, text: document.getText(), languageId: document.languageId }
      : undefined;
  }

  peekBounded(uri: string, maximumBytes: number): DocumentSnapshot | 'too-large' | undefined {
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0) { throw new RangeError('Invalid document byte limit.'); }
    const document = this.find(uri);
    if (!document || document.isClosed) { return undefined; }
    // positionAt clamps to the document end. Count UTF-16 units without copying even a single very long line.
    const length = document.offsetAt(document.positionAt(Number.MAX_SAFE_INTEGER));
    if (!Number.isSafeInteger(length) || length < 0 || length > maximumBytes) { return 'too-large'; }
    const text = document.getText();
    if (text.length !== length || Buffer.byteLength(text, 'utf8') > maximumBytes) { return 'too-large'; }
    return { uri: document.uri.toString(), version: document.version, text, languageId: document.languageId };
  }

  hasUnsavedChanges(uri: string): boolean {
    const document = this.find(uri);
    return !!document && !document.isClosed && document.isDirty;
  }

  async reveal(uri: string): Promise<boolean> {
    const document = this.find(uri);
    if (!document || document.isClosed) {
      return false;
    }
    if (vscode.window.visibleTextEditors.some((editor) => editor.document.uri.toString() === document.uri.toString())) {
      return false;
    }
    try {
      await vscode.window.showTextDocument(document, { preview: true, preserveFocus: true });
      return true;
    } catch {
      return false;
    }
  }

  watch(uri: string, version: number): DocumentWatch | undefined {
    const document = vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri);
    if (!document || document.isClosed || document.version !== version) {
      return undefined;
    }
    const state: WatchState = { uri, document, edits: [], closed: false };
    this.watches.add(state);
    const end = () => {
      this.watches.delete(state);
    };
    return {
      ended: () => state.closed || document.isClosed,
      settle: (): DocumentWatchResult => {
        end();
        if (state.closed || document.isClosed) {
          return { kind: 'closed' };
        }
        return {
          kind: 'open',
          snapshot: { uri, version: document.version, text: document.getText(), languageId: document.languageId },
          edits: state.edits
        };
      },
      dispose: end
    };
  }

  async applyEdits(
    uri: string,
    edits: readonly DocumentTextEdit[],
    options: { readonly expectedVersion: number; readonly review: DocumentEditReview }
  ): Promise<DocumentApplyOutcome> {
    const document = vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri);
    if (!document || document.isClosed) {
      return { kind: 'closed' };
    }
    if (document.version !== options.expectedVersion) {
      return { kind: 'stale' };
    }
    const change = new vscode.WorkspaceEdit();
    for (const edit of edits) {
      const range = new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end));
      if (options.review === 'preview') {
        change.replace(document.uri, range, edit.newText, {
          needsConfirmation: true,
          label: edit.label,
          ...(edit.description !== undefined ? { description: edit.description } : {})
        });
      } else {
        change.replace(document.uri, range, edit.newText);
      }
    }
    const review: HeldReview | undefined = options.review === 'preview' ? { uri, ended: false } : undefined;
    if (review) {
      this.reviews.add(review);
    }
    let applied: boolean;
    try {
      applied = await vscode.workspace.applyEdit(change);
    } catch (error) {
      return { kind: 'failed', message: error instanceof Error ? error.message : String(error) };
    } finally {
      if (review) {
        this.reviews.delete(review);
      }
    }
    if (applied) {
      return { kind: 'submitted' };
    }
    if (document.isClosed || review?.ended) {
      return { kind: 'closed' };
    }
    if (document.version !== options.expectedVersion) {
      return { kind: 'stale' };
    }
    return options.review === 'preview'
      ? { kind: 'declined' }
      : { kind: 'failed', message: 'The editor did not apply the change.' };
  }

  /** An open document by any spelling of its URI: parsed, so a `file:` URL and VS Code's own string agree. */
  private find(uri: string): vscode.TextDocument | undefined {
    let key: string;
    try {
      key = vscode.Uri.parse(uri, true).toString();
    } catch {
      return undefined;
    }
    return vscode.workspace.textDocuments.find((each) => each.uri.toString() === key);
  }

  dispose(): void {
    this.subscriptions.forEach((subscription) => subscription.dispose());
    this.watches.clear();
    this.reviews.clear();
  }

  private record(event: vscode.TextDocumentChangeEvent): void {
    if (event.contentChanges.length === 0) {
      return;
    }
    const uri = event.document.uri.toString();
    const changes = event.contentChanges.map((change) => ({ offset: change.rangeOffset, length: change.rangeLength, text: change.text }));
    for (const state of this.watches) {
      if (state.uri === uri) {
        state.edits.push(changes);
      }
    }
  }

  private close(document: vscode.TextDocument): void {
    const uri = document.uri.toString();
    for (const state of this.watches) {
      if (state.uri === uri) {
        state.closed = true;
      }
    }
    const ending = [...this.reviews].filter((review) => review.uri === uri && !review.ended);
    if (ending.length > 0) {
      ending.forEach((review) => {
        review.ended = true;
      });
      this.log.appendLine('[DraftEdit] A document under review closed or changed language: its Refactor Preview stays open, and Apply would still write');
    }
  }
}
