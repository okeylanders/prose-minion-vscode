/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AnalysisTab } from '@components/tabs/AnalysisTab';
import { middleTruncatedPathParts } from '@components/tabs/AssistantExcerptFileOverlay';
import { useAnalysis } from '@hooks/domain/useAnalysis';
import { useContext } from '@hooks/domain/useContext';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { useSelection } from '@hooks/domain/useSelection';
import { useSettings } from '@hooks/domain/useSettings';
import { useRecentWorkshopSessions, useUnsavedWorkshopSessions } from '@hooks/domain/useWorkshopSessions';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType, type SelectionDataPayload } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

const excerpt = 'Alice set the cup down.\nThe Hatter waited.';
const source = { uri: 'file:///draft/chapters/alice.md', displayPath: 'chapters/alice.md', startLine: 7, endLine: 8 };
const fromEditor = { sourceUri: source.uri, relativePath: source.displayPath, startLine: 7, endLine: 8 };
const host = { source: 'extension.test', timestamp: 1 } as const;

describe('Assistant excerpt source', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  let selection: ReturnType<typeof useSelection>;
  let analysis: ReturnType<typeof useAnalysis>;

  // eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
  function Assistant() {
    selection = useSelection();
    analysis = useAnalysis();
    const settings = useSettings();
    return <AnalysisTab vscode={vscode} selection={selection} analysis={analysis} context={useContext()}
      modelsSettings={useModelsSettings()} settings={settings} recentSessions={useRecentWorkshopSessions()}
      unsavedSessions={useUnsavedWorkshopSessions()} onManageUnsavedSessions={settings.open} />;
  }

  const message = (type: MessageType) => vscode.postMessage.mock.calls.map(([value]) => value)
    .filter(value => value.type === type).pop();
  const reply = (payload: SelectionDataPayload) => act(() => selection.handleSelectionData({
    ...host, type: MessageType.SELECTION_DATA, payload
  }, jest.fn()));
  function pasteSelection() {
    fireEvent.click(screen.getByRole('button', { name: 'Paste excerpt' }));
    const { target, requestId } = message(MessageType.REQUEST_SELECTION).payload;
    reply({ target, requestId, content: excerpt, ...fromEditor });
  }

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  it('sends only the opaque project key, replaces the whole excerpt, and preserves it on refusal or a stale reply', () => {
    render(<Assistant />);
    pasteSelection();
    const request = () => message(MessageType.ASSISTANT_EXCERPT_FILE_REQUEST).payload;
    const open = () => fireEvent.click(screen.getByRole('button', {name: 'Choose file for the excerpt'}));
    open();
    act(() => selection.filePicker.handleReply({...host, type:MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload:{requestId:request().requestId,kind:'catalog',entries:[{
        group:'chapters',path:'chapters/new.md',label:'New',sizeBytes:42,fileKey:'opaque'
      }]}}));
    fireEvent.click(screen.getByRole('button',{name:/Chapters & Scenes/}));
    fireEvent.click(screen.getByRole('button',{name:/chapters\/new.md/}));
    expect(request()).toEqual({action:'pick',fileKey:'opaque',requestId:expect.any(String)});
    const fileSource = {uri:'file:///draft/chapters/new.md',displayPath:'chapters/new.md',wholeFile:true as const,startLine:1,endLine:2};
    act(() => selection.filePicker.handleReply({...host,type:MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload:{requestId:request().requestId,kind:'file',source:fileSource,text:'A new chapter.\nThe end.'}}));
    expect(selection.persistedState).toEqual({selectedText:'A new chapter.\nThe end.',excerptSource:fileSource});
    // A whole file covers the dimmed box with its name and ×, in place of the source line.
    expect(selection.excerptIsWholeFile).toBe(true);
    expect(screen.queryByText(/Source:/)).toBeNull();
    expect(screen.getByTitle('chapters/new.md').textContent).toContain('new.md');
    expect(screen.getByRole('button', {name: 'Clear chapters/new.md'})).toBeTruthy();
    open();
    fireEvent.click(screen.getByRole('button',{name:/Explore project folders/}));
    expect(request()).toEqual({action:'explore',requestId:expect.any(String)});
    act(() => selection.filePicker.handleReply({...host,type:MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload:{requestId:request().requestId,kind:'refused',message:'This file is too long. Select a scene and use Paste.'}}));
    expect(screen.getByText(/This file is too long/)).toBeTruthy();
    expect(selection.persistedState).toEqual({selectedText:'A new chapter.\nThe end.',excerptSource:fileSource});
    open();
    fireEvent.click(screen.getByRole('button',{name:/Explore project folders/}));
    const oldId = request().requestId;
    fireEvent.change(screen.getByPlaceholderText(/Select text in your editor/), {target:{value:'Newer words'}});
    act(() => selection.filePicker.handleReply({...host,type:MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload:{requestId:oldId,kind:'file',source,text:excerpt}}));
    expect(selection.persistedState).toEqual({selectedText:'Newer words',excerptSource:{...fileSource,lineLayoutVerified:false}});
    // An edit ends the whole-file state: the source line comes back, and the box is the writer's again.
    expect(selection.excerptIsWholeFile).toBe(false);
    expect(screen.getByText(/Source: chapters\/new.md · lines 1–2/)).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Clear chapters/new.md'})).toBeNull();
  });

  it('clears a whole-file excerpt\'s source with its × and keeps the text', () => {
    render(<Assistant />);
    fireEvent.click(screen.getByRole('button', {name: 'Choose file for the excerpt'}));
    const requestId = () => message(MessageType.ASSISTANT_EXCERPT_FILE_REQUEST).payload.requestId;
    fireEvent.click(screen.getByRole('button', {name: 'Close project picker'}));
    act(() => selection.filePicker.explore());
    const fileSource = {uri:'file:///draft/chapters/rabbit-hole.md',displayPath:'chapters/part-one/rabbit-hole.md',wholeFile:true as const,startLine:1,endLine:1};
    act(() => selection.filePicker.handleReply({...host,type:MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
      payload:{requestId:requestId(),kind:'file',source:fileSource,text:'Down, down, down.'}}));
    const box = document.querySelector('.assistant-excerpt-box');
    expect(box?.classList.contains('is-whole-file')).toBe(true);
    expect(document.querySelector('.assistant-excerpt-file-head')?.textContent).toBe('chapters/part-one/');
    expect(document.querySelector('.assistant-excerpt-file-tail')?.textContent).toBe('rabbit-hole.md');
    fireEvent.click(screen.getByRole('button', {name: 'Clear chapters/part-one/rabbit-hole.md'}));
    expect(selection.persistedState).toEqual({selectedText:'Down, down, down.'});
    expect(box?.classList.contains('is-whole-file')).toBe(false);
    expect(document.querySelector('.assistant-excerpt-file-overlay')).toBeNull();
  });

  it('draws a restored whole file as it was chosen, until an edit, and an edited one as plain text', () => {
    const wholeFile = {uri:'file:///draft/chapters/tea.md',displayPath:'chapters/tea.md',wholeFile:true as const,startLine:1,endLine:2};
    vscode.getState.mockReturnValue({ selectedText: excerpt, excerptSource: { ...wholeFile, reportSourceRef: 'issued' } });
    const ui = render(<Assistant />);
    expect(screen.getByTitle('chapters/tea.md').textContent).toContain('tea.md');
    expect(document.querySelector('.assistant-excerpt-box')?.classList.contains('is-whole-file')).toBe(true);
    expect(screen.queryByText(/Source:/)).toBeNull();

    const edited = `${excerpt} Alice sat.`;
    fireEvent.change(screen.getByPlaceholderText(/Select text in your editor/), { target: { value: edited } });
    expect(document.querySelector('.assistant-excerpt-file-overlay')).toBeNull();
    expect(screen.getByText(/Source: chapters\/tea.md · lines 1–2/)).toBeTruthy();

    vscode.getState.mockReturnValue(selection.persistedState);
    ui.unmount();
    render(<Assistant />);
    expect(screen.getByPlaceholderText<HTMLTextAreaElement>(/Select text in your editor/).value).toBe(edited);
    expect(document.querySelector('.assistant-excerpt-file-overlay')).toBeNull();
    expect(screen.getByText(/Source: chapters\/tea.md · lines 1–2/)).toBeTruthy();
  });

  it('middle-truncates a long name: the folders and the name\'s start may go, its end and extension stay', () => {
    expect(middleTruncatedPathParts('drafts/part-one/chapter-01-the-riverbank.md'))
      .toEqual({head: 'drafts/part-one/chapter-01-', tail: 'the-riverbank.md'});
    expect(middleTruncatedPathParts('alice.md')).toEqual({head: '', tail: 'alice.md'});
    expect(middleTruncatedPathParts('notes/alice.md')).toEqual({head: 'notes/', tail: 'alice.md'});
  });

  it('keeps a pasted editor selection\'s source line and an undimmed box', () => {
    render(<Assistant />);
    pasteSelection();
    expect(selection.excerptIsWholeFile).toBe(false);
    expect(screen.getByText(/Source: chapters\/alice.md · lines 7–8/)).toBeTruthy();
    expect(document.querySelector('.assistant-excerpt-file-overlay')).toBeNull();
  });

  function findFromClipboard(content: string) {
    fireEvent.click(screen.getByRole('button', {name: 'Paste excerpt'}));
    const {target, requestId} = message(MessageType.REQUEST_SELECTION).payload;
    reply({target, requestId, content, clipboardFallback: true});
    return message(MessageType.FIND_ASSISTANT_EXCERPT_SOURCE).payload.requestId;
  }

  it('offers one place from a partial search, then preserves the chosen file on edit', () => {
    render(<Assistant />);
    const requestId = findFromClipboard(excerpt);
    act(() => selection.handleFoundSource({...host, type: MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT,
      payload: {requestId, complete: false, totalPlaces: 1, places: [source]}}));
    fireEvent.click(screen.getByText('Found in 1 place · Choose…'));
    fireEvent.click(screen.getByRole('button', {name: 'chapters/alice.md · lines 7–8'}));
    const input = screen.getByPlaceholderText('Select text in your editor or paste text here...') as HTMLTextAreaElement;
    expect(input.value).toBe(excerpt);
    fireEvent.change(input, {target: {value: 'A changed passage.'}});
    expect(screen.getByText(/chapters\/alice.md · lines 7–8 · found/)).toBeTruthy();
    expect(message(MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED).payload).toEqual({requestId, outcome: 'chosen'});
  });

  it('ignores superseded and cleared searches, with no changes for a zero-match reply', () => {
    render(<Assistant />);
    const old = findFromClipboard(excerpt);
    const latest = findFromClipboard('Alice carried a new map.');
    const result = (requestId: string, places = [source]) => act(() => selection.handleFoundSource({
      ...host, type: MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT, payload: {requestId, complete: true, totalPlaces: places.length, places}
    }));
    result(old);
    expect(selection.excerptSource).toBeUndefined();
    expect(selection.findingSource).toBe(true);
    fireEvent.click(screen.getByRole('button', {name: 'Cancel source search'}));
    expect(message(MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH).payload).toEqual({requestId: latest});
    result(latest);
    expect(selection.excerptSource).toBeUndefined();
    const unmatched = findFromClipboard('There is no such passage.');
    result(unmatched, []);
    expect(screen.getByDisplayValue('There is no such passage.')).toBeTruthy();
    expect(selection.excerptSource).toBeUndefined();
  });

  it('reports omitted choices and accepts None', () => {
    render(<Assistant />);
    const requestId = findFromClipboard(excerpt);
    act(() => selection.handleFoundSource({...host, type: MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT,
      payload: {requestId, complete: true, totalPlaces: 29, places: Array(20).fill(source)}}));
    fireEvent.click(screen.getByText('Found in 29 places · Choose…'));
    expect(screen.getByText('and 9 more')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'None'}));
    expect(message(MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED).payload).toEqual({requestId, outcome: 'none'});
    expect(selection.excerptSource).toBeUndefined();
  });

  it.each([
    ['Generate context with assistant', MessageType.GENERATE_CONTEXT],
    ['Dialogue & Beats', MessageType.ANALYZE_DIALOGUE],
    ['Prose', MessageType.ANALYZE_PROSE],
    ['Gestures', MessageType.ANALYZE_WRITING_TOOLS]
  ] as const)('sends the editor URI, display path and inclusive lines to %s', (name, type) => {
    render(<Assistant />);
    pasteSelection();
    expect(screen.getByText('Source: chapters/alice.md · lines 7–8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name }));
    const payload = message(type).payload;
    expect(payload.excerptSource).toEqual(source);
    expect(payload).not.toHaveProperty('sourceFileUri');
    expect(payload.text ?? payload.excerpt).toBe(excerpt);
  });

  it('keeps the context-menu source on ordinary edits and clears only the source with ×', () => {
    render(<Assistant />);
    act(() => selection.handleSelectionUpdated({
      ...host, type: MessageType.SELECTION_UPDATED, payload: { text: excerpt, ...fromEditor, endLine: 7 }
    }, jest.fn()));
    expect(screen.getByText('Source: chapters/alice.md · line 7')).toBeTruthy();
    const input = screen.getByDisplayValue(excerpt.replace('\n', ' '));
    const edited = 'Alice set the blue cup down.';
    fireEvent.change(input, { target: { value: edited } });
    expect(selection.persistedState.excerptSource).toEqual({ ...source, endLine: 7, lineLayoutVerified: false });
    fireEvent.click(screen.getByRole('button', { name: 'Clear excerpt source' }));
    expect(selection.persistedState).toEqual({ selectedText: edited, excerptSource: undefined });
    expect(screen.getByDisplayValue(edited)).toBe(input);
    expect(screen.queryByText(/Source: chapters/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Generate context with assistant' }));
    expect(message(MessageType.GENERATE_CONTEXT).payload.excerptSource).toBeUndefined();
  });

  it('migrates a persisted URI/path pair without inventing lines and drops it on an empty excerpt', () => {
    vscode.getState.mockReturnValue({ selectedText: excerpt, selectedSourceUri: source.uri, selectedRelativePath: source.displayPath });
    render(<Assistant />);
    expect(screen.getByText('Source: chapters/alice.md')).toBeTruthy();
    expect(selection.persistedState.excerptSource).toEqual({ uri: source.uri, displayPath: source.displayPath });
    fireEvent.change(screen.getByPlaceholderText(/Select text in your editor/), { target: { value: '' } });
    expect(selection.persistedState.excerptSource).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Clear excerpt source' })).toBeNull();
  });

  it('restores a legacy found passage with its range and unverified sentence lines', () => {
    vscode.getState.mockReturnValue({ selectedText: excerpt, excerptSource: source, sourceFound: true });
    render(<Assistant />);
    expect(screen.getByText(/chapters\/alice.md · lines 7–8 · found/)).toBeTruthy();
    expect(selection.excerptSource).toEqual({ ...source, lineLayoutVerified: false });
  });

  it('accepts only the latest verified paste with an actual editor source', () => {
    render(<Assistant />);
    pasteSelection();
    const input = screen.getByPlaceholderText<HTMLTextAreaElement>(/Select text in your editor/);
    const pasteText = (text: string) => {
      input.select();
      fireEvent.paste(input, { clipboardData: { getData: () => text } });
      fireEvent.change(input, { target: { value: text } });
      return message(MessageType.REQUEST_SELECTION).payload;
    };
    const first = pasteText('First paste');
    const second = pasteText(excerpt);
    expect(selection.excerptSource).toBeUndefined();
    reply({ ...first, content: 'First paste', ...fromEditor });
    expect(selection.excerptSource).toBeUndefined();
    reply({ ...second, content: excerpt, ...fromEditor });
    expect(selection.excerptSource).toEqual(source);
    const clipboard = pasteText('From the clipboard');
    reply({ ...clipboard, content: 'From the clipboard' });
    expect(selection.excerptSource).toBeUndefined();
  });

  it.each([
    ['insertion at the caret', false],
    ['replacement of the whole excerpt', true]
  ] as const)('attributes a native paste only when the complete excerpt matches: %s', (_case, replaceAll) => {
    render(<Assistant />);
    pasteSelection();
    const input = screen.getByPlaceholderText<HTMLTextAreaElement>(/Select text in your editor/);
    const fragment = 'A silver key.';
    const offset = excerpt.indexOf('cup');
    const fromOtherFile = { sourceUri: 'file:///draft/key.md', relativePath: 'key.md', startLine: 9, endLine: 9 };
    input.setSelectionRange(replaceAll ? 0 : offset, replaceAll ? excerpt.length : offset);
    const completeExcerpt = excerpt.slice(0, input.selectionStart) + fragment + excerpt.slice(input.selectionEnd);
    fireEvent.paste(input, { clipboardData: { getData: () => fragment } });
    fireEvent.change(input, { target: { value: completeExcerpt } });
    reply({ ...message(MessageType.REQUEST_SELECTION).payload, content: fragment, ...fromOtherFile });
    const expectedSource = replaceAll ? {
      uri: fromOtherFile.sourceUri, displayPath: fromOtherFile.relativePath, startLine: 9, endLine: 9
    } : undefined;
    expect(selection.excerptSource).toEqual(expectedSource);
    fireEvent.click(screen.getByRole('button', { name: 'Generate context with assistant' }));
    expect(message(MessageType.GENERATE_CONTEXT).payload).toMatchObject({
      excerpt: completeExcerpt, excerptSource: expectedSource
    });
  });

  it('saves the original selection after the live source is cleared and the view reopened', () => {
    const ui = render(<Assistant />);
    pasteSelection();
    fireEvent.click(screen.getByRole('button', { name: 'Prose' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear excerpt source' }));
    act(() => analysis.handleAnalysisResult({
      ...host, type: MessageType.ANALYSIS_RESULT, payload: { result: 'Analysis of Alice.', toolName: 'prose_analysis' }
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Save analysis' }));
    const savedSource = { excerpt, sourceFileUri: source.uri, relativePath: source.displayPath };
    expect(message(MessageType.SAVE_RESULT).payload.metadata).toMatchObject(savedSource);
    const persisted = { ...analysis.persistedState, ...selection.persistedState };
    vscode.getState.mockReturnValue(persisted);
    ui.unmount();
    render(<Assistant />);
    expect(screen.queryByRole('button', { name: 'Clear excerpt source' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save analysis' }));
    expect(message(MessageType.SAVE_RESULT).payload.metadata).toMatchObject(savedSource);
  });
});
