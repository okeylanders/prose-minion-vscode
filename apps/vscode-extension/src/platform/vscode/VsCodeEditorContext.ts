/**
 * VsCodeEditorContext - VS Code adapter for the `EditorContext` port.
 *
 * Wraps `vscode.window.activeTextEditor`, with one deliberate wrinkle: when a
 * webview PANEL holds focus (the Workshop editor tab), VS Code reports NO
 * active text editor — the panel is the active editor. A paste into the
 * Workshop's excerpt box would therefore never see the selection it was
 * copied from. So this adapter remembers the most recent real editor
 * selection (editor-area editors only — `viewColumn` filters out output and
 * debug consoles) and serves it whenever no text editor is focused.
 *
 * Serving a remembered selection is safe for verification flows because the
 * consumer compares EXACTLY: a stale selection that doesn't match the pasted
 * text verifies nothing. Returns `undefined` only when there is no active
 * editor AND nothing was ever selected.
 *
 * Selected Text (ADR 2026-11-14 D10) needs the opposite of a memory: what is
 * selected *now*. `currentSelection()` reads the last focused editor-area
 * editor live, so a deselect reports empty and a closed document reports
 * nothing, and `onDidChangeSelection` fires, raw, whenever that answer may
 * have changed. `getActiveSelection()` and its remembered selection are
 * untouched; its callers' paste verification depends on them.
 */
import { randomUUID } from 'node:crypto';
import { posix } from 'path';
import * as vscode from 'vscode';
import type { CadenceEditor, CadenceEditorCapture, CadenceSourceChoice } from '@prose-minion/core';
import { ActiveSelectionInfo, EditorContext, toInclusiveLineRange } from '@prose-minion/core';

function cadenceFileName(document: vscode.TextDocument): string {
  return document.isUntitled ? 'Untitled' : posix.basename(document.uri.path);
}

function selectionInfo(editor: vscode.TextEditor): ActiveSelectionInfo {
  const selection = editor.selection;
  const text = selection.isEmpty ? '' : editor.document.getText(selection);
  const isEmpty = selection.isEmpty || text.length === 0;
  const lineRange = isEmpty
    ? undefined
    : toInclusiveLineRange({
        startLine: selection.start.line,
        endLine: selection.end.line,
        endCharacter: selection.end.character
      });
  return {
    text,
    isEmpty,
    uriString: editor.document.uri.toString(),
    fsPath: editor.document.uri.fsPath,
    relativePath: vscode.workspace.asRelativePath(editor.document.uri, false),
    startLine: lineRange?.startLine,
    endLine: lineRange?.endLine,
  };
}

/** Follow the exact selected occurrence through edits outside it, including when the text occurs twice. */
class LiveCadenceCapture implements CadenceEditorCapture {
  readonly uriString: string;
  readonly version: number;
  readonly fileName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly endUtf16: number;
  private liveStart: number;
  private observedVersion: number;
  private valid = true;

  constructor(
    readonly document: vscode.TextDocument,
    readonly fileRevision: string,
    private readonly source: CadenceSourceChoice,
    readonly text: string,
    readonly startUtf16: number,
    private readonly release: (capture: LiveCadenceCapture) => void
  ) {
    this.uriString = document.uri.toString();
    this.fileName = cadenceFileName(document);
    this.version = document.version;
    this.observedVersion = document.version;
    this.liveStart = startUtf16;
    this.endUtf16 = startUtf16 + text.length;
    const first = document.positionAt(startUtf16);
    const last = document.positionAt(this.endUtf16);
    const lines = toInclusiveLineRange({ startLine: first.line, endLine: last.line, endCharacter: last.character });
    this.startLine = lines.startLine;
    this.endLine = lines.endLine;
  }

  changed(event: vscode.TextDocumentChangeEvent): void {
    if (event.document !== this.document || this.source !== 'selection') {
      return;
    }
    if (!event.contentChanges.length && this.observedVersion !== this.document.version) {
      // A changed version without offsets cannot prove which occurrence survived.
      this.dispose();
      return;
    }
    // Every member of this batch uses the document's offsets BEFORE the batch.
    const end = this.liveStart + this.text.length;
    let shift = 0;
    for (const change of event.contentChanges) {
      if (change.rangeOffset + change.rangeLength <= this.liveStart) {
        shift += change.text.length - change.rangeLength;
      } else if (change.rangeOffset < end) {
        this.dispose();
        return;
      }
    }
    this.liveStart += shift;
    this.observedVersion = this.document.version;
  }

  private matches(): boolean {
    if (!this.valid || this.document.isClosed) { return false; }
    if (this.source === 'activeFile') { return this.document.getText() === this.text; }
    if (this.document.version !== this.observedVersion) { return false; }
    const range = new vscode.Range(this.document.positionAt(this.liveStart), this.document.positionAt(this.liveStart + this.text.length));
    return this.document.getText(range) === this.text;
  }

  async reveal(start: number, end: number): Promise<boolean> {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= end || end > this.text.length || !this.matches()) {
      return false;
    }
    try {
      const editor = await vscode.window.showTextDocument(this.document, { preserveFocus: false });
      if (editor.document !== this.document || !this.matches()) { return false; }
      const from = this.liveStart + start;
      const to = this.liveStart + end;
      const first = this.document.positionAt(from);
      const last = this.document.positionAt(to);
      // A CRLF pair has no editor position between its two code units.
      if (this.document.offsetAt(first) !== from || this.document.offsetAt(last) !== to) { return false; }
      const range = new vscode.Selection(first, last);
      editor.selection = range;
      editor.revealRange(range);
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    this.valid = false;
    this.release(this);
  }
}

export class VsCodeEditorContext implements EditorContext, CadenceEditor, vscode.Disposable {
  private readonly captures = new Set<LiveCadenceCapture>();
  private readonly fileRevisions = new WeakMap<vscode.TextDocument, { version: number; id: string }>();
  private lastSelection?: ActiveSelectionInfo;
  /** The last editor-area text editor that had focus; a webview tab taking focus leaves it standing. */
  private lastEditor?: vscode.TextEditor;
  private readonly selectionListeners = new Set<() => void>();
  private readonly subscriptions: vscode.Disposable[];

  constructor() {
    const active = vscode.window.activeTextEditor;
    if (active && active.viewColumn !== undefined) {
      this.lastEditor = active;
      const seed = selectionInfo(active);
      if (!seed.isEmpty) {
        this.lastSelection = seed;
      }
    }
    this.subscriptions = [
      vscode.window.onDidChangeTextEditorSelection((event) => {
        if (event.textEditor.viewColumn === undefined) {
          return; // output channels / debug console — not writer selections
        }
        const info = selectionInfo(event.textEditor);
        if (!info.isEmpty) {
          this.lastSelection = info;
        }
        // A selection made in the focused editor makes it the last focused one, even if no focus event was seen.
        if (event.textEditor === vscode.window.activeTextEditor) {
          this.lastEditor = event.textEditor;
        }
        if (event.textEditor === this.lastEditor) {
          this.fireSelectionChanged();
        }
      }),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        // `undefined` is a webview or nothing taking focus: the last text editor stands.
        if (!editor || editor.viewColumn === undefined || editor === this.lastEditor) {
          return;
        }
        this.lastEditor = editor;
        this.fireSelectionChanged();
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        for (const capture of this.captures) { capture.changed(event); }
        if (this.lastEditor && event.document === this.lastEditor.document) {
          this.fireSelectionChanged();
        }
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        for (const capture of this.captures) {
          if (capture.document === document) { capture.dispose(); }
        }
        if (this.lastEditor && document === this.lastEditor.document) {
          this.lastEditor = undefined;
          this.fireSelectionChanged();
        }
      })
    ];
  }

  getActiveSelection(): ActiveSelectionInfo | undefined {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      return selectionInfo(editor);
    }
    // No focused text editor (a webview panel is active): fall back to the
    // last real selection so paste-verification can still compare against it.
    return this.lastSelection;
  }

  currentFile(): Pick<ActiveSelectionInfo, 'fsPath' | 'uriString'> | undefined {
    const document = this.lastEditor?.document;
    if (!document || document.isClosed || document.isUntitled || document.uri.scheme === 'untitled' || (document.uri.scheme !== 'file'
      && !vscode.workspace.getWorkspaceFolder(document.uri))) { return undefined; }
    return { fsPath: document.uri.fsPath, uriString: document.uri.toString() };
  }

  currentSelection(): ActiveSelectionInfo | undefined {
    const editor = this.lastEditor;
    // A closed document counts as nothing, whether or not its close event has been seen yet.
    if (!editor || editor.document.isClosed) {
      return undefined;
    }
    return selectionInfo(editor);
  }

  private revisionOf(document: vscode.TextDocument): string {
    const known = this.fileRevisions.get(document);
    if (known?.version === document.version) { return known.id; }
    const revision = { version: document.version, id: randomUUID() };
    this.fileRevisions.set(document, revision);
    return revision.id;
  }

  cadenceFileMetadata(): ReturnType<CadenceEditor['cadenceFileMetadata']> {
    const document = this.lastEditor?.document;
    if (!document || document.isClosed) { return undefined; }
    return { fileName: cadenceFileName(document), fileRevision: this.revisionOf(document) };
  }

  captureCadenceSource(source: CadenceSourceChoice): CadenceEditorCapture | undefined {
    const editor = this.lastEditor;
    if (!editor || editor.document.isClosed) { return undefined; }
    const document = editor.document;
    const selection = source === 'selection' ? editor.selection : undefined;
    const capture = new LiveCadenceCapture(
      document, this.revisionOf(document), source, document.getText(selection), selection ? document.offsetAt(selection.start) : 0,
      item => this.captures.delete(item)
    );
    this.captures.add(capture);
    return capture;
  }

  onDidChangeSelection(listener: () => void): { dispose(): void } {
    this.selectionListeners.add(listener);
    return { dispose: () => { this.selectionListeners.delete(listener); } };
  }

  private fireSelectionChanged(): void {
    for (const listener of Array.from(this.selectionListeners)) {
      try {
        listener();
      } catch {
        // A listener's failure is its own; the editor's events never depend on one.
      }
    }
  }

  dispose(): void {
    this.subscriptions.forEach((subscription) => subscription.dispose());
    this.selectionListeners.clear();
    for (const capture of this.captures) { capture.dispose(); }
    this.lastEditor = undefined;
  }
}
