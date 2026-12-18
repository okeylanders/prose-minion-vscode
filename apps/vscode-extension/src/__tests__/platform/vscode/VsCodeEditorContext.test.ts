/**
 * The editor's current selection in VS Code (ADR 2026-11-14 D10):
 * `currentSelection()` reads the last focused editor live, so a deselect
 * reports empty and a closed document reports nothing, and
 * `onDidChangeSelection` fires when that answer may have changed. The
 * remembered selection `getActiveSelection()` serves is untouched.
 */
jest.mock('vscode', () => {
  const channel = <T>() => {
    const listeners = new Set<(event: T) => void>();
    return {
      on: (listener: (event: T) => void) => {
        listeners.add(listener);
        return { dispose: () => listeners.delete(listener) };
      },
      fire: (event: T) => listeners.forEach((listener) => listener(event)),
      size: () => listeners.size
    };
  };
  const selection = channel<unknown>();
  const activeEditor = channel<unknown>();
  const documentChanged = channel<unknown>();
  const documentClosed = channel<unknown>();
  class Range {
    constructor(readonly start: unknown, readonly end: unknown) {}
  }
  return {
    /* eslint-disable @typescript-eslint/naming-convention -- these constructors mirror VS Code's API. */
    Range,
    Selection: Range,
    /* eslint-enable @typescript-eslint/naming-convention */
    window: {
      showTextDocument: jest.fn(),
      activeTextEditor: undefined as unknown,
      onDidChangeTextEditorSelection: selection.on,
      onDidChangeActiveTextEditor: activeEditor.on
    },
    workspace: {
      asRelativePath: (uri: { path: string }) => uri.path.replace(/^\/novel\//, ''),
      onDidChangeTextDocument: documentChanged.on,
      onDidCloseTextDocument: documentClosed.on
    },
    mock: { selection, activeEditor, documentChanged, documentClosed }
  };
}, { virtual: true });

// The adapter reaches the core barrel for one pure function; the whole barrel
// cannot load under jest, so that module is required directly.
jest.mock('@prose-minion/core', () => ({
  toInclusiveLineRange: jest.requireActual('@/platform/EditorContext').toInclusiveLineRange
}));

import * as vscode from 'vscode';
import { VsCodeEditorContext } from '@app/platform/vscode/VsCodeEditorContext';

interface Channel { fire(event: unknown): void; size(): number }
const host = vscode as unknown as {
  window: { activeTextEditor: unknown; showTextDocument: jest.Mock };
  mock: { selection: Channel; activeEditor: Channel; documentChanged: Channel; documentClosed: Channel };
};

const ALICE_LINES = [
  'The Caterpillar and Alice looked at each other for some time in silence.',
  'At last the Caterpillar took the hookah out of its mouth.',
  'It addressed her in a languid, sleepy voice.'
];

interface FakeEditor {
  viewColumn: number | undefined;
  document: { uri: { path: string; fsPath: string; toString(): string }; isClosed: boolean; lines: string[]; getText(range: FakeSelection): string };
  selection: FakeSelection;
}
interface FakeSelection {
  start: { line: number; character: number };
  end: { line: number; character: number };
  isEmpty: boolean;
}

const range = (startLine: number, endLine: number): FakeSelection => ({
  start: { line: startLine, character: 0 },
  end: { line: endLine, character: 999 },
  isEmpty: false
});
const caret = (line: number): FakeSelection => ({
  start: { line, character: 0 },
  end: { line, character: 0 },
  isEmpty: true
});

function editorOf(path: string, selection: FakeSelection, area: 'editor' | 'panel' = 'editor'): FakeEditor {
  const viewColumn = area === 'editor' ? 1 : undefined;
  const document: FakeEditor['document'] = {
    uri: { path, fsPath: path, toString: () => `file://${path}` },
    isClosed: false,
    lines: [...ALICE_LINES],
    getText: (asked) => (asked.isEmpty ? '' : document.lines.slice(asked.start.line, asked.end.line + 1).join('\n'))
  };
  return { viewColumn, document, selection };
}

function focus(editor: FakeEditor | undefined): void {
  host.window.activeTextEditor = editor;
  host.mock.activeEditor.fire(editor);
}

function select(editor: FakeEditor, selection: FakeSelection): void {
  editor.selection = selection;
  host.mock.selection.fire({ textEditor: editor });
}

describe('VsCodeEditorContext.currentSelection', () => {
  let context: VsCodeEditorContext;
  let fired: number;

  const start = (active?: FakeEditor): void => {
    host.window.activeTextEditor = active;
    context = new VsCodeEditorContext();
    fired = 0;
    context.onDidChangeSelection(() => { fired += 1; });
  };

  afterEach(() => {
    context.dispose();
    host.window.activeTextEditor = undefined;
  });

  it('reports nothing before any text editor has had focus', () => {
    start();
    expect(context.currentSelection()).toBeUndefined();
  });

  it('returns only live file identity even with a large selection, without reading the document', () => {
    start();
    const editor = editorOf('/novel/alice-ch3.md', range(0, 2));
    Object.assign(editor.document.uri, { scheme: 'file' });
    const getText = jest.spyOn(editor.document, 'getText').mockImplementation(() => { throw new Error('Unexpected read'); });
    expect(context.currentFile()).toBeUndefined();
    focus(editor);
    expect(context.currentFile()).toEqual({ fsPath: '/novel/alice-ch3.md', uriString: 'file:///novel/alice-ch3.md' });
    Object.assign(editor.document.uri, { scheme: 'untitled' });
    expect(context.currentFile()).toBeUndefined();
    Object.assign(editor.document.uri, { scheme: 'file' });
    editor.document.isClosed = true;
    expect(context.currentFile()).toBeUndefined();
    expect(getText).not.toHaveBeenCalled();
  });

  it('reads the focused editor at construction, with its lines', () => {
    start(editorOf('/novel/alice-ch3.md', range(0, 1)));
    expect(context.currentSelection()).toEqual(expect.objectContaining({
      text: ALICE_LINES.slice(0, 2).join('\n'),
      isEmpty: false,
      relativePath: 'alice-ch3.md',
      startLine: 1,
      endLine: 2
    }));
  });

  it('reports a deselect as empty, while the remembered selection still stands', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(0, 1));
    start(editor);
    select(editor, caret(2));
    expect(fired).toBe(1);
    expect(context.currentSelection()).toEqual(expect.objectContaining({ isEmpty: true, text: '' }));
    // The Workshop tab takes focus: VS Code reports no active text editor.
    focus(undefined);
    expect(context.currentSelection()).toEqual(expect.objectContaining({ isEmpty: true }));
    // The legacy memory is untouched: its paste verification compares exactly.
    expect(context.getActiveSelection()).toEqual(expect.objectContaining({ isEmpty: false, startLine: 1, endLine: 2 }));
  });

  it('keeps the last focused editor when a webview takes focus, and fires nothing for that', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(1, 1));
    start(editor);
    focus(undefined);
    expect(fired).toBe(0);
    expect(context.currentSelection()).toEqual(expect.objectContaining({ text: ALICE_LINES[1], startLine: 2, endLine: 2 }));
  });

  it('follows focus to another editor and fires', () => {
    const first = editorOf('/novel/alice-ch3.md', range(0, 0));
    const second = editorOf('/novel/alice-ch4.md', range(2, 2));
    start(first);
    focus(second);
    expect(fired).toBe(1);
    expect(context.currentSelection()).toEqual(expect.objectContaining({ relativePath: 'alice-ch4.md', text: ALICE_LINES[2] }));
  });

  it('fires on an edit inside the selection, and reads the edited text', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(1, 1));
    start(editor);
    editor.document.lines[1] = 'At last the Caterpillar put the hookah down.';
    host.mock.documentChanged.fire({ document: editor.document });
    expect(fired).toBe(1);
    expect(context.currentSelection()?.text).toBe('At last the Caterpillar put the hookah down.');
  });

  it('ignores an edit to another document', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(1, 1));
    start(editor);
    host.mock.documentChanged.fire({ document: editorOf('/novel/alice-ch4.md', caret(0)).document });
    expect(fired).toBe(0);
  });

  it('reports nothing once its document has closed, and fires', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(0, 2));
    start(editor);
    focus(undefined);
    editor.document.isClosed = true;
    // Closed counts as nothing even before the close event arrives.
    expect(context.currentSelection()).toBeUndefined();
    host.mock.documentClosed.fire(editor.document);
    expect(fired).toBe(1);
    expect(context.currentSelection()).toBeUndefined();
  });

  it('ignores editors outside the editor area', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(0, 0));
    const output = editorOf('/output', range(0, 1), 'panel');
    start(editor);
    focus(output);
    select(output, range(0, 2));
    expect(fired).toBe(0);
    expect(context.currentSelection()).toEqual(expect.objectContaining({ relativePath: 'alice-ch3.md' }));
  });

  it('stops listening on dispose, to VS Code and for its own listeners', () => {
    const editor = editorOf('/novel/alice-ch3.md', range(0, 0));
    start(editor);
    const subscription = context.onDidChangeSelection(() => { fired += 100; });
    subscription.dispose();
    select(editor, range(1, 1));
    expect(fired).toBe(1);
    context.dispose();
    expect(host.mock.selection.size()).toBe(0);
    expect(host.mock.activeEditor.size()).toBe(0);
    expect(host.mock.documentChanged.size()).toBe(0);
    expect(host.mock.documentClosed.size()).toBe(0);
  });
});

interface Point { readonly line: number; readonly character: number }

/** Use the same coordinate units as VS Code (UTF-16 offsets, CRLF as two units). */
function cadenceEditor(text: string, from: number, to: number, untitled = false) {
  const path = untitled ? 'Untitled-1' : '/private/drafts/Chapter.md';
  const document = {
    body: text, version: 7, isClosed: false, isDirty: true, isUntitled: untitled,
    uri: { path, fsPath: path, toString: () => untitled ? 'untitled:' + path : 'file://' + path },
    offsetAt(position: Point) {
      let start = 0;
      for (let i = 0; i < position.line; i++) { start = this.body.indexOf('\n', start) + 1; }
      return start + position.character;
    },
    positionAt(offset: number): Point {
      const before = this.body.slice(0, offset);
      const lineStart = before.lastIndexOf('\n') + 1;
      const inCrLf = before.endsWith('\r') && this.body.charAt(offset) === '\n';
      return { line: before.split('\n').length - 1, character: before.length - lineStart - Number(inCrLf) };
    },
    getText(range?: { start: Point; end: Point }) {
      return range ? this.body.slice(this.offsetAt(range.start), this.offsetAt(range.end)) : this.body;
    }
  };
  return {
    document, viewColumn: 1, revealRange: jest.fn(),
    selection: {
      start: document.positionAt(Math.min(from, to)), end: document.positionAt(Math.max(from, to)),
      anchor: document.positionAt(from), active: document.positionAt(to), isEmpty: from === to
    }
  };
}

describe('VsCodeEditorContext.captureCadenceSource', () => {
  let context: VsCodeEditorContext;
  const bind = (editor?: ReturnType<typeof cadenceEditor>) => {
    host.window.activeTextEditor = editor;
    host.window.showTextDocument.mockReset().mockResolvedValue(editor);
    context = new VsCodeEditorContext();
  };
  afterEach(() => {
    context.dispose();
    host.window.activeTextEditor = undefined;
  });

  it('previews a large active file through caret moves without asking VS Code for its text', () => {
    const editor = cadenceEditor('Tea '.repeat(100_000), 0, 0);
    const getText = jest.spyOn(editor.document, 'getText');
    bind(editor);
    const preview = context.cadenceFileMetadata();
    expect(preview).toEqual({ fileName: 'Chapter.md', fileRevision: expect.any(String) });
    const updates: unknown[] = [];
    context.onDidChangeSelection(() => updates.push(context.cadenceFileMetadata()));
    for (const offset of [50, 2_000, 300_000]) {
      const at = editor.document.positionAt(offset);
      editor.selection = { start: at, end: at, active: at, anchor: at, isEmpty: true };
      host.mock.selection.fire({ textEditor: editor });
    }
    expect(updates).toEqual([preview, preview, preview]);
    expect(getText).not.toHaveBeenCalled();
    const capture = context.captureCadenceSource('activeFile')!;
    expect(capture.text.length).toBe(400_000);
    expect(capture.fileRevision).toBe(preview?.fileRevision);
    expect(getText).toHaveBeenCalledTimes(1);
    host.mock.documentClosed.fire(editor.document);
    expect(context.cadenceFileMetadata()).toBeUndefined();
    const reopened = cadenceEditor('Tea.', 0, 0);
    host.mock.activeEditor.fire(reopened);
    expect(context.cadenceFileMetadata()?.fileRevision).not.toBe(preview?.fileRevision);
  });

  it('captures the second identical phrase at its live, reversed selection and reveals its inner range', async () => {
    const text = '🫖\r\n  Tea waits. Tea waits.\r\n';
    const start = text.lastIndexOf('Tea waits.');
    const editor = cadenceEditor(text, text.length, start);
    bind(editor);
    focus(undefined);
    const capture = context.captureCadenceSource('selection')!;
    expect(capture).toMatchObject({
      text: 'Tea waits.\r\n', fileName: 'Chapter.md', version: 7, startUtf16: start,
      endUtf16: text.length, startLine: 2, endLine: 2, uriString: 'file:///private/drafts/Chapter.md'
    });
    expect(await capture.reveal(4, 9)).toBe(true);
    expect(editor.document.offsetAt(editor.selection.start)).toBe(start + 4);
    expect(editor.document.offsetAt(editor.selection.end)).toBe(start + 9);
    expect(editor.revealRange).toHaveBeenCalledWith(editor.selection);
  });

  it('reads dirty untitled content, including leading whitespace and CRLF, or the collapsed selection', () => {
    const editor = cadenceEditor('  🫖\r\nTea.', 2, 2, true);
    bind(editor);
    expect(context.captureCadenceSource('selection')).toMatchObject({ text: '', startUtf16: 2, endUtf16: 2 });
    expect(context.captureCadenceSource('activeFile')).toMatchObject({
      fileName: 'Untitled', text: editor.document.body, startUtf16: 0, endUtf16: editor.document.body.length,
      startLine: 1, endLine: 2
    });
  });

  it('returns no capture when the last focused text document has closed, or none has opened', async () => {
    bind();
    expect(context.captureCadenceSource('activeFile')).toBeUndefined();
    const editor = cadenceEditor('Tea.', 0, 4);
    host.mock.activeEditor.fire(editor);
    const held = context.captureCadenceSource('activeFile')!;
    host.mock.documentClosed.fire(editor.document);
    expect(context.captureCadenceSource('selection')).toBeUndefined();
    const reopened = cadenceEditor('Tea.', 0, 4);
    host.mock.activeEditor.fire(reopened);
    expect(context.captureCadenceSource('activeFile')!.uriString).toBe(held.uriString);
    expect(await held.reveal(0, 4)).toBe(false);
    expect(host.window.showTextDocument).not.toHaveBeenCalled();
  });

  it('rebases a still-intact occurrence across a batch of outside edits and refuses an overlapping edit', async () => {
    const editor = cadenceEditor('Tea. Tea. Tea.', 5, 9);
    bind(editor);
    const capture = context.captureCadenceSource('selection')!;
    const doc = editor.document;
    doc.body = 'Tea. 🫖Tea. Tea. Done.';
    doc.version++;
    host.mock.documentChanged.fire({ document: doc, contentChanges: [
      { rangeOffset: 14, rangeLength: 0, text: ' Done.' }, { rangeOffset: 5, rangeLength: 0, text: '🫖' }
    ] });
    expect(await capture.reveal(0, 4)).toBe(true);
    expect(doc.offsetAt(editor.selection.start)).toBe(7);
    // Replacing the selected occurrence with identical spelling still destroys this location witness.
    doc.version++;
    host.mock.documentChanged.fire({ document: doc, contentChanges: [{ rangeOffset: 7, rangeLength: 4, text: 'Tea.' }] });
    expect(await capture.reveal(0, 4)).toBe(false);
    expect(editor.revealRange).toHaveBeenCalledTimes(1);
  });

  it.each(['selection', 'activeFile'] as const)('rechecks the %s capture after waiting for the editor to show', async source => {
    const editor = cadenceEditor('Tea. Tea.', 5, 9);
    bind(editor);
    const capture = context.captureCadenceSource(source)!;
    host.window.showTextDocument.mockImplementationOnce(async () => {
      editor.document.body = 'Tea. Mud.';
      editor.document.version++;
      host.mock.documentChanged.fire({ document: editor.document, contentChanges: [{ rangeOffset: 5, rangeLength: 3, text: 'Mud' }] });
      return editor;
    });
    expect(await capture.reveal(0, 4)).toBe(false);
    expect(editor.revealRange).not.toHaveBeenCalled();
  });

  it('distinguishes a full document restored exactly from an untracked selection change', async () => {
    const editor = cadenceEditor('Tea.\r\nTea.', 6, 10);
    bind(editor);
    const selected = context.captureCadenceSource('selection')!;
    const whole = context.captureCadenceSource('activeFile')!;
    editor.document.version++;
    host.mock.documentChanged.fire({ document: editor.document, contentChanges: [] });
    expect(await selected.reveal(0, 4)).toBe(false);
    expect(await whole.reveal(0, 5)).toBe(false); // This would end inside CRLF.
    expect(await whole.reveal(6, 10)).toBe(true);
    expect(editor.revealRange).toHaveBeenCalledTimes(1);
  });

  it('refuses an expired handle, invalid offsets, and a different document returned by the host', async () => {
    const editor = cadenceEditor('Tea.', 0, 4);
    bind(editor);
    const capture = context.captureCadenceSource('activeFile')!;
    for (const [start, end] of [[-1, 1], [0, 5], [1, 1], [2.5, 4], [0, Infinity]]) {
      expect(await capture.reveal(start, end)).toBe(false);
    }
    expect(host.window.showTextDocument).not.toHaveBeenCalled();
    host.window.showTextDocument.mockResolvedValueOnce(cadenceEditor('Tea.', 0, 4));
    expect(await capture.reveal(0, 4)).toBe(false);
    capture.dispose();
    expect(await capture.reveal(0, 4)).toBe(false);
    expect(host.window.showTextDocument).toHaveBeenCalledTimes(1);
  });
});
