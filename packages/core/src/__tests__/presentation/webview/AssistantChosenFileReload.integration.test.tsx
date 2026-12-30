/** @jest-environment jsdom */

/**
 * A chosen file is read again at each run (ADR 2026-12-15 D4b): the real App, routes, file reader and saved reports.
 * Only the model and the disk are fakes.
 */
import { URL as NodeURL } from 'node:url';
import { TextDecoder, TextEncoder } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import * as React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '@/presentation/webview/App';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageRouter } from '@handlers/MessageRouter';
import { UIHandler } from '@handlers/domain/UIHandler';
import { ContextHandler } from '@handlers/domain/ContextHandler';
import { AnalysisHandler } from '@handlers/domain/AnalysisHandler';
import { AssistantExcerptFiles } from '@/application/handlers/domain/AssistantExcerptFiles';
import { SavedReports } from '@/application/services/savedReports/SavedReports';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { MessageType } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeGlobalState, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';

jest.mock('@hooks/useVSCodeApi');
// The host side of this test runs on Node's own. jsdom leaves some out, and Node 18's fileURLToPath refuses jsdom's URL.
Object.assign(globalThis, {
  TextDecoder, TextEncoder, structuredClone: (value: unknown) => deserialize(serialize(value)), Uint8Array: Object.getPrototypeOf(Buffer),
  URL: NodeURL
});
// eslint-disable-next-line @typescript-eslint/naming-convention -- the module exports a React component.
jest.mock('@components/shared/PmLogo', () => ({ PmLogo: () => null }));

const path = '/novel/chapters/alice-ch3.md';
const uri = 'file://' + path;
const before = 'Alice waited by the door.';
const after = 'Alice opened the door.\r\nThe garden was empty.';
const chosen = { selectedText: before, excerptSource: { uri, displayPath: 'chapters/alice-ch3.md', wholeFile: true, startLine: 1, endLine: 1 } };
const CHANGED = 'alice-ch3.md changed, so it was reloaded.';

function setup(state: Record<string, unknown> | undefined = chosen) {
  const fileSystem = new SavedReportFileSystem();
  fileSystem.dirs.add('/novel/chapters');
  const write = (text: string) => { fileSystem.files.set(path, new TextEncoder().encode(text)); };
  write(before);
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Novel', path: '/novel' }] });
  const settings = createFakeSettings();
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const picked = { path };
  const shell = createFakeShellService({ pickFile: async () => ({ fsPath: picked.path, uri: 'file://' + picked.path }) });
  const editor = createFakeEditorContext();
  const unsaved = { value: false };
  const reports = new SavedReports(new SavedReportStore(fileSystem, workspace, log), { editor, fileSystem, shell, settings, workspace, log }, () => undefined);
  const run = jest.fn(async (_text: string, ..._rest: unknown[]) => ({
    toolName: 'prose_analysis', content: 'A measured pause.', timestamp: new Date('2026-12-29T12:00:00Z'),
    model: { scope: 'assistant', requestedModelId: 'requested', servedModelIds: ['served'] }, replySource: 'provider'
  }));
  const brief = jest.fn(async (_input: { excerpt: string }, _options: unknown) => ({ content: 'She is in the hall.', toolName: 'context', requestedResources: [] }));
  const vscode = createMockVSCode();
  vscode.getState.mockReturnValue(state);
  jest.mocked(useVSCodeApi).mockReturnValue(vscode);
  const router = new MessageRouter();
  const post = async (message: unknown) => { window.dispatchEvent(new MessageEvent('message', { data: message })); };
  new UIHandler(post, log, fileSystem, workspace, shell, editor, createFakeGlobalState(), { surface: 'sidebar' }, undefined,
    new AssistantExcerptFiles({ openCatalog: jest.fn() }, workspace, fileSystem, shell, () => unsaved.value)).registerRoutes(router);
  new AnalysisHandler({ addStatusListener: () => () => undefined, analyzeDialogue: run, analyzeProse: run,
    analyzeWritingTools: run } as never, post, settings, undefined, reports).registerRoutes(router);
  new ContextHandler({ generateContext: brief } as never, post).registerRoutes(router);
  let delivered = 0;
  /** Routes what the sidebar has sent since the last call, and what that leads it to send. */
  const deliver = async () => {
    for (;;) {
      const sent = vscode.postMessage.mock.calls.slice(delivered).map(([message]) => message);
      if (!sent.length) { return; }
      delivered += sent.length;
      for (const message of sent.filter(each => router.hasHandler(each.type))) { await act(async () => { await router.route(message); }); }
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    }
  };
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const box = () => screen.getByPlaceholderText<HTMLTextAreaElement>(/Select text in your editor/);
  const ui = render(<App />);
  return { fileSystem, write, vscode, run, brief, reports, settings, log, unsaved, picked, deliver, press, box, ui };
}

afterEach(() => { cleanup(); delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView; });

it.each([
  ['Dialogue & Beats', 'dialogue'], ['Prose', 'prose'], ['Gestures', 'gestures']
])('%s runs on the file as it is saved now, shows it and saves the report', async (name, toolId) => {
  const { write, run, reports, deliver, press, box, log } = setup();
  await deliver();
  write(after);
  press(name);
  expect(run).not.toHaveBeenCalled();
  await deliver();
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0]).toBe(after);
  expect(box().value).toBe(after.replace('\r\n', '\n'));
  expect(screen.getByText(CHANGED)).toBeTruthy();
  expect(screen.getByText('A measured pause.')).toBeTruthy();
  expect(screen.queryByText(/Report not saved/)).toBeNull();
  expect((await reports.list(path))?.entries).toMatchObject([{ toolId, standing: 'current' }]);
  // An unchanged file runs with no note.
  press(name);
  await deliver();
  expect(run).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(CHANGED)).toBeNull();
  expect(log.appendLine.mock.calls.flat().join('\n')).not.toMatch(/alice|novel|door/i);
});

it('briefs the context assistant on the file as it is saved now', async () => {
  const { write, brief, deliver, press } = setup();
  await deliver();
  write(after);
  press('Generate context with assistant');
  await deliver();
  expect(brief.mock.calls.map(([input]) => input.excerpt)).toEqual([after]);
  expect(screen.getByText(CHANGED)).toBeTruthy();
});

it('chooses a file, then reloads it at the run, and again after a restart', async () => {
  const first = setup({});
  await first.deliver();
  first.press('Choose file for the excerpt');
  fireEvent.click(screen.getByRole('button', { name: /Explore project folders/ }));
  await first.deliver();
  expect(first.box().value).toBe(before);
  first.write(after);
  first.press('Prose');
  await first.deliver();
  expect(first.run.mock.calls[0][0]).toBe(after);
  const remembered = first.vscode.setState.mock.calls.at(-1)?.[0];
  first.ui.unmount();

  const second = setup(remembered);
  await second.deliver();
  second.write('Alice went back in.');
  second.press('Prose');
  await second.deliver();
  expect(second.run.mock.calls[0][0]).toBe('Alice went back in.');
  expect((await second.reports.list(path))?.total).toBe(1);
});

it('sends nothing for a file it can’t read, says why, keeps the text and the last result, and runs once the source is cleared', async () => {
  const { fileSystem, run, brief, deliver, press, box, write } = setup();
  await deliver();
  press('Prose');
  await deliver();
  fileSystem.files.delete(path);
  press('Prose');
  await deliver();
  press('Generate context with assistant');
  await deliver();
  expect(run).toHaveBeenCalledTimes(1);
  expect(brief).not.toHaveBeenCalled();
  expect(screen.getByText(/Couldn’t reload alice-ch3\.md, so nothing was sent/)).toBeTruthy();
  expect(box().value).toBe(before);
  expect(screen.getByText('A measured pause.')).toBeTruthy();
  press('Clear chapters/alice-ch3.md');
  expect(screen.queryByText(/Couldn’t reload/)).toBeNull();
  press('Prose');
  await deliver();
  expect(run).toHaveBeenCalledTimes(2);
  // Text with no file has nothing to save against, so it says nothing.
  expect(screen.queryByText(/Report not saved/)).toBeNull();
  write(before);
});

it('never reloads over an edit in the box, and says that report wasn’t saved', async () => {
  const { write, run, deliver, press, box, vscode } = setup();
  await deliver();
  fireEvent.change(box(), { target: { value: before + ' She knocked.' } });
  write(after);
  press('Prose');
  expect(vscode.postMessage.mock.calls.at(-1)?.[0].type).toBe(MessageType.ANALYZE_PROSE);
  await deliver();
  expect(run.mock.calls.map(([text]) => text)).toEqual([before + ' She knocked.']);
  expect(box().value).toBe(before + ' She knocked.');
  expect(screen.getByText('Report not saved: the text isn’t an exact copy of what’s in the file now.')).toBeTruthy();
});

it.each([
  ['an edit', (box: HTMLTextAreaElement) => { fireEvent.change(box, { target: { value: 'My own words.' } }); }, 'My own words.'],
  ['clearing the source', () => { fireEvent.click(screen.getByRole('button', { name: 'Clear chapters/alice-ch3.md' })); }, before],
  ['Paste', () => { fireEvent.click(screen.getByRole('button', { name: 'Paste excerpt' })); }, before]
])('drops the run when %s comes first', async (_, act_, held) => {
  const { write, run, brief, deliver, press, box, vscode } = setup();
  await deliver();
  write(after);
  press('Prose');
  press('Generate context with assistant');
  act_(box());
  await deliver();
  // The box and a second keystroke each report the change again. The note stays.
  if (held !== before) { fireEvent.change(box(), { target: { value: held + '!' } }); fireEvent.change(box(), { target: { value: held } }); }
  expect(screen.getByText('The excerpt changed before the run started, so nothing was sent.')).toBeTruthy();
  expect(run).not.toHaveBeenCalled();
  expect(brief).not.toHaveBeenCalled();
  expect(box().value).toBe(held);
  expect(vscode.postMessage.mock.calls.map(([message]) => message.type)).not.toContain(MessageType.ANALYZE_PROSE);
});

it('says it beside the button that was pressed, and at the excerpt when the writer changed that', async () => {
  const { fileSystem, deliver, press, box, write } = setup();
  await deliver();
  const beside = (button: string) => screen.getByRole('button', { name: button }).closest('.analysis-buttons-section, .input-container')!;
  const shown = jest.fn();
  Object.assign(Element.prototype, { scrollIntoView(this: Element) { shown(this.textContent); } });
  fileSystem.files.delete(path);
  press('Prose');
  await deliver();
  expect(beside('Prose').textContent).toMatch(/Couldn’t reload/);
  expect(shown.mock.calls).toEqual([[expect.stringMatching(/Couldn’t reload/)]]);
  press('Generate context with assistant');
  await deliver();
  expect(beside('Generate context with assistant').textContent).toMatch(/Couldn’t reload/);
  expect(screen.getAllByText(/Couldn’t reload/)).toHaveLength(1);
  // One run's quiet answer leaves the other's line where it is.
  write(after);
  press('Prose');
  press('Generate context with assistant');
  await deliver();
  expect(beside('Prose').textContent).toContain(CHANGED);
  press('Prose');
  fireEvent.change(box(), { target: { value: 'Alice sat down.' } });
  expect(box().closest('.input-container')!.textContent).toMatch(/nothing was sent/);
});

it('offers Stop on a slow reload, and sends nothing after it', async () => {
  const { write, run, deliver, press, box } = setup();
  await deliver();
  write(after);
  press('Prose');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Prose' }).disabled).toBe(true);
  expect(screen.queryByText('Reloading the file…')).toBeNull();
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  press('Stop reloading the file');
  expect(screen.queryByText('Reloading the file…')).toBeNull();
  expect(document.querySelector('.analysis-buttons-section')!.textContent).toContain('Stopped. Nothing was sent.');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Prose' }).disabled).toBe(false);
  await deliver();
  expect(run).not.toHaveBeenCalled();
  expect(box().value).toBe(before);
});

it('stops only the run whose Stop was pressed', async () => {
  const { write, run, brief, deliver, press } = setup();
  await deliver();
  write(after);
  press('Prose');
  press('Generate context with assistant');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  expect(screen.getAllByText('Reloading the file…')).toHaveLength(2);
  const tools = document.querySelector('.analysis-buttons-section')!;
  fireEvent.click(tools.querySelector('[aria-label="Stop reloading the file"]')!);
  expect(tools.textContent).toContain('Stopped. Nothing was sent.');
  expect(screen.getAllByText('Reloading the file…')).toHaveLength(1);
  await deliver();
  expect(run).not.toHaveBeenCalled();
  expect(brief.mock.calls.map(([input]) => input.excerpt)).toEqual([after]);
});

it('says nothing for a Stop pressed just after its run went out, and leaves the other run waiting', async () => {
  const { brief, press, deliver, vscode } = setup();
  await deliver();
  const asked = () => vscode.postMessage.mock.calls.map(([message]) => message).filter(message => message.payload?.action === 'reload').at(-1);
  press('Prose');
  const { requestId } = asked().payload;
  press('Generate context with assistant');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
  const stop = document.querySelector<HTMLButtonElement>('.analysis-buttons-section [aria-label="Stop reloading the file"]')!;
  // One act: the press lands before the answer has been drawn.
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY, source: 'extension.ui', timestamp: 1,
      payload: { requestId, kind: 'file', text: before, source: chosen.excerptSource, unsaved: false } } }));
    stop.click();
  });
  expect(vscode.postMessage.mock.calls.map(([message]) => message.type)).toContain(MessageType.ANALYZE_PROSE);
  expect(screen.queryByText(/Nothing was sent/)).toBeNull();
  expect(screen.getAllByText('Reloading the file…')).toHaveLength(1);
  await deliver();
  expect(brief).toHaveBeenCalledTimes(1);
});

it('sends one run for a second press while the reload is out', async () => {
  const { write, run, deliver, press, vscode } = setup();
  await deliver();
  write(after);
  press('Prose');
  press('Prose');
  press('Dialogue & Beats');
  await deliver();
  expect(run).toHaveBeenCalledTimes(1);
  expect(vscode.postMessage.mock.calls.filter(([message]) => message.payload?.action === 'reload')).toHaveLength(1);
});

it('keeps a file chosen while a run on the last one was waiting, and sends nothing', async () => {
  const { fileSystem, run, deliver, press, box, vscode, picked } = setup();
  await deliver();
  const next = '/novel/chapters/alice-ch4.md';
  fileSystem.files.set(next, new TextEncoder().encode('The garden was empty.'));
  picked.path = next;
  press('Choose file for the excerpt');
  fireEvent.click(screen.getByRole('button', { name: /Explore project folders/ }));
  press('Prose');
  await deliver();
  expect(run).not.toHaveBeenCalled();
  expect(box().value).toBe('The garden was empty.');
  expect(vscode.setState.mock.calls.at(-1)?.[0].excerptSource.displayPath).toBe('chapters/alice-ch4.md');
  expect(screen.getByText(/nothing was sent/)).toBeTruthy();
});

it('runs the analysis and the context brief from their own reads', async () => {
  const { write, run, brief, deliver, press } = setup();
  await deliver();
  press('Prose');
  write(after);
  press('Generate context with assistant');
  await deliver();
  expect(run.mock.calls[0][0]).toBe(after);
  expect(brief.mock.calls[0][0].excerpt).toBe(after);
});

it('says so when the editor holds unsaved changes, and when the file moves on after the reload', async () => {
  const { write, run, unsaved, deliver, press, reports } = setup();
  await deliver();
  unsaved.value = true;
  press('Prose');
  await deliver();
  expect(screen.getByText('Unsaved changes in the editor aren’t included.')).toBeTruthy();
  // Choose file says it too. A run then says it once, or not at all.
  press('Choose file for the excerpt');
  fireEvent.click(screen.getByRole('button', { name: /Explore project folders/ }));
  await deliver();
  expect(screen.getAllByText('Unsaved changes in the editor aren’t included.')).toHaveLength(1);
  press('Prose');
  await deliver();
  expect(screen.getAllByText('Unsaved changes in the editor aren’t included.')).toHaveLength(1);
  unsaved.value = false;
  const assistant = reports.assistant.bind(reports);
  jest.spyOn(reports, 'assistant').mockImplementationOnce((...input) => { write('Alice left.'); return assistant(...input); });
  press('Prose');
  await deliver();
  expect(run.mock.calls.map(([text]) => text)).toEqual([before, before, before]);
  expect(screen.queryByText(/Unsaved changes/)).toBeNull();
  expect(screen.getByText(/Report not saved: the text isn’t an exact copy/)).toBeTruthy();
});

it('keeps the not-saved line with its result across a restart, and drops it at the next run', async () => {
  const first = setup();
  await first.deliver();
  fireEvent.change(first.box(), { target: { value: before + ' She knocked.' } });
  first.press('Prose');
  await first.deliver();
  expect(screen.getByText(/Report not saved: the text isn’t an exact copy/)).toBeTruthy();
  const remembered = first.vscode.setState.mock.calls.at(-1)?.[0];
  first.ui.unmount();
  const second = setup(remembered);
  expect(screen.getByText(/Report not saved: the text isn’t an exact copy/)).toBeTruthy();
  await second.deliver();
  second.write(before + ' She knocked.');
  second.press('Clear excerpt source');
  second.press('Prose');
  await second.deliver();
  expect(second.run).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Report not saved/)).toBeNull();
});

it('ignores a late not-saved answer for an older run', async () => {
  const { deliver, press, box } = setup();
  const answers: unknown[] = [];
  const keep = ({ data }: MessageEvent) => { if (data.type === MessageType.ANALYSIS_REPORT_NOT_SAVED) { answers.push(data); } };
  window.addEventListener('message', keep);
  try {
    await deliver();
    fireEvent.change(box(), { target: { value: before + ' She knocked.' } });
    press('Prose');
    await deliver();
    expect(answers).toHaveLength(1);
    press('Clear excerpt source');
    press('Prose');
    await deliver();
    act(() => { window.dispatchEvent(new MessageEvent('message', { data: answers[0] })); });
    expect(screen.queryByText(/Report not saved/)).toBeNull();
  } finally { window.removeEventListener('message', keep); }
});
