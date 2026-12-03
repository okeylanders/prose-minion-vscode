import { host } from './mockIssueAnnotatorHost';
import * as vscode from 'vscode';
import { WorkshopHighlightService } from '@prose-minion/core';
import { VsCodeIssueAnnotator, WORKSHOP_HIGHLIGHTS } from '@app/platform/vscode/VsCodeIssueAnnotator';
import { VsCodeWorkshopHighlightDocuments } from '@app/platform/vscode/VsCodeWorkshopHighlightDocuments';

/* eslint-disable @typescript-eslint/naming-convention -- match the host barrel's exports. */
jest.mock('@prose-minion/core', () => ({
  DRAFT_EDIT_LANGUAGE_IDS: jest.requireActual('@/domain/models/DraftEdit').DRAFT_EDIT_LANGUAGE_IDS,
  WorkshopHighlightService: jest.requireActual('@/application/services/workshop/highlights/WorkshopHighlightService').WorkshopHighlightService,
  shiftRanges: jest.requireActual('@/utils/draftEdit/shiftRanges').shiftRanges
}));
/* eslint-enable @typescript-eslint/naming-convention */

it('opens the closed target on Show, draws its current quote, and clears without reopening it', async () => {
  const target = '/Book/notes/light.md';
  const uri = vscode.Uri.file(target);
  const excerpt = vscode.Uri.file('/Book/chapters/arrival.md');
  const quote = 'the bell above the quay';
  const text = 'New opening. Listen for ' + quote + '.';
  const document = {
    uri, version: 4, languageId: 'markdown', isClosed: false, getText: () => text,
    positionAt: (offset: number) => ({ offset })
  } as unknown as vscode.TextDocument;
  const tabs = [{ input: new vscode.TabInputText(excerpt) }];
  const groups = vscode.window.tabGroups as unknown as { all: { tabs: typeof tabs }[] };
  groups.all = [{ tabs }];
  const documents = vscode.workspace.textDocuments as vscode.TextDocument[];
  const open = jest.mocked(vscode.workspace.openTextDocument).mockImplementation(async () => {
    documents.push(document);
    return document;
  });
  const reveal = jest.mocked(vscode.window.showTextDocument).mockImplementation(async () => {
    tabs.push({ input: new vscode.TabInputText(uri) });
    host.tabsChanged.fire({});
    return { document } as vscode.TextEditor;
  });
  const annotations = new VsCodeIssueAnnotator({ dismiss: 'dismiss', clear: 'clear' }, WORKSHOP_HIGHLIGHTS);
  const editor = new WorkshopHighlightService(new VsCodeWorkshopHighlightDocuments(), annotations).forRoom();
  const set = { title: 'Returning sounds', places: [{ start: { quote }, note: 'Hear the harbor again.' }] };
  const show = () => editor.show('reply-1', target, 'Jill', set, () => true);
  const marks = host.collections.get(WORKSHOP_HIGHLIGHTS.collection)!;
  try {
    expect(editor.showOpen('reply-1', target, 'Jill', set)).toBeUndefined();
    expect(open).not.toHaveBeenCalled();
    await expect(show()).resolves.toMatchObject({ placed: 1 });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]?.toString()).toBe(uri.toString());
    expect(reveal).toHaveBeenCalledWith(document, { preview: true });
    expect(marks.get(uri.toString())).toEqual([expect.objectContaining({
      message: 'Jill · Returning sounds: Hear the harbor again.',
      range: expect.objectContaining({ start: { offset: text.indexOf(quote) }, end: { offset: text.indexOf(quote) + quote.length } })
    })]);
    expect(marks.has(excerpt.toString())).toBe(false);

    editor.clear('reply-1');
    expect(marks.get(uri.toString())).toEqual([]);

    // A writer can close the file between Show and Clear, or while Show is loading it.
    tabs.pop();
    documents.pop();
    host.tabsChanged.fire({});
    const loading = show();
    editor.clear('reply-1');
    await expect(loading).resolves.toBeUndefined();
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(2);
    expect(marks.get(uri.toString())).toBeUndefined();
  } finally {
    annotations.dispose();
    groups.all = [];
    documents.length = 0;
    open.mockReset();
    reveal.mockReset();
  }
});
