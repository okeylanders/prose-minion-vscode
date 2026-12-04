/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AssistantExcerptSourceFinder } from '@/infrastructure/context/AssistantExcerptSourceFinder';
import { assistantRoutes, scansionFixture } from '@/__tests__/infrastructure/api/services/analysis/scansion/scansionOriginFixture';
import { App } from '@/presentation/webview/App';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageRouter } from '@handlers/MessageRouter';
import { UIHandler } from '@handlers/domain/UIHandler';
import { ContextHandler } from '@handlers/domain/ContextHandler';
import { ContextAssistantService } from '@services/analysis/ContextAssistantService';
import { MessageType } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { FileType, toInclusiveLineRange } from '@/platform';
import { createFakeEditorContext, createFakeFileSystem, createFakeGlobalState, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';

jest.mock('@hooks/useVSCodeApi');
// eslint-disable-next-line @typescript-eslint/naming-convention -- the module exports a React component.
jest.mock('@components/shared/PmLogo', () => ({ PmLogo: () => null }));

it.each(['editor selection', 'clipboard fallback'] as const)('pastes the %s in the Assistant and sends the bounded source document to the context model', async origin => {
  const displayPath = 'chapters/alice-and-the-map.md';
  const filename = '/novel/' + displayPath;
  const lines = [
    'Alice unfolded a tiny map on the library steps.',
    'The compass needle pointed at her shadow.',
    'A cat had marked the missing bridge in green ink.'
  ];
  const selected = lines[1];
  const uri = 'file://' + filename;
  // The platform's selection ends at column zero on the next line, as a whole-line editor selection does.
  const range = toInclusiveLineRange({ startLine: 1, endLine: 2, endCharacter: 0 });
  const editor = createFakeEditorContext({ getActiveSelection: () => origin === 'clipboard fallback' ? undefined : ({
    text: selected + '\n', isEmpty: false, uriString: uri, fsPath: filename, relativePath: displayPath, ...range
  }) });
  const bytes = Buffer.from(lines.join('\n'));
  const files = createFakeFileSystem({
    stat: async path => {
      if (path !== '/novel' && path !== '/novel/chapters' && path !== filename) { throw new Error('Unseeded file'); }
      return { type: path === filename ? FileType.File : FileType.Directory, size: path === filename ? bytes.length : 0, ctime: 1, mtime: 1 };
    }
  }, { [filename]: bytes });
  const readFile = jest.spyOn(files, 'readFile');
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Novel', path: '/novel' }],
    asRelativePath: path => path.slice('/novel/'.length) });
  const engine = { runInitial: jest.fn(async (_request: { userMessage: string }) => ({
    content: 'The compass connects the selection to the lost bridge.', requestedResources: []
  })) };
  const context = new ContextAssistantService(
    { ensureInitialized: async () => undefined, getEngine: () => engine, createContextFileCapability: () => ({ catalog: 'projectContext' }) } as never,
    { getPromptLoader: () => ({ loadPrompts: async () => 'Brief the writer.', loadSharedPrompts: async () => '' }) } as never,
    { getOptions: () => ({}) } as never, createFakeSettings(), files, workspace
  );
  const webview = createMockVSCode();
  jest.mocked(useVSCodeApi).mockReturnValue(webview);
  const router = new MessageRouter();
  const post = async (message: unknown) => { window.dispatchEvent(new MessageEvent('message', { data: message })); };
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const finder = new AssistantExcerptSourceFinder({ openWorkspaceFolders: () => workspace.workspaceFolders(),
    listGroupFiles: async groups => groups.includes('chapters') ? [{
      absolutePath: filename, workspaceFolderPath: '/novel', relativePath: displayPath, group: 'chapters', sizeBytes: bytes.length
    }] : []
  }, files, log);
  new UIHandler(post, log, files, workspace, createFakeShellService({ readClipboard: async () => selected }),
    editor, createFakeGlobalState(), { surface: 'sidebar' }, finder).registerRoutes(router);
  new ContextHandler(context, post).registerRoutes(router);
  const dispatchLast = async (type: MessageType) => {
    const sent = webview.postMessage.mock.calls.map(([message]) => message).filter(message => message.type === type);
    expect(sent).toHaveLength(1);
    await act(async () => { await router.route(sent[0]); });
    return sent[0].payload;
  };

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Paste excerpt' }));
  await dispatchLast(MessageType.REQUEST_SELECTION);
  expect(screen.getByDisplayValue(selected)).toBeTruthy();
  if (origin === 'clipboard fallback') {
    const query = await dispatchLast(MessageType.FIND_ASSISTANT_EXCERPT_SOURCE);
    expect(Object.keys(query).sort()).toEqual(['excerpt', 'requestId']);
    await dispatchLast(MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED);
    expect(screen.getByText(/line 2 · found/)).toBeTruthy();
    expect(log.appendLine.mock.calls.flat().join(' ')).toContain('outcome=applied');
    expect(log.appendLine.mock.calls.flat().join(' ')).not.toMatch(/Alice|alice|bridge|compass|line 2/);
    expect(readFile.mock.calls).toEqual([[filename]]);
    readFile.mockClear();
  } else {
    expect(webview.postMessage.mock.calls.map(([msg]) => msg.type)).not.toContain(MessageType.FIND_ASSISTANT_EXCERPT_SOURCE);
  }

  fireEvent.click(screen.getByRole('button', { name: 'Generate context with assistant' }));
  const payload = await dispatchLast(MessageType.GENERATE_CONTEXT);
  expect(payload.excerptSource).toEqual({ uri, displayPath, startLine: 2, endLine: 2,
    ...(origin === 'clipboard fallback' && { lineLayoutVerified: true }) });
  expect(readFile.mock.calls).toEqual([[filename]]);
  expect(engine.runInitial).toHaveBeenCalledTimes(1);
  const prompt = engine.runInitial.mock.calls[0][0].userMessage;
  expect(prompt).toContain(displayPath);
  expect(prompt).toContain(lines.join('\n'));
  expect(prompt).not.toContain(filename);
  expect(prompt).not.toContain('file://');
  expect(prompt).not.toContain('Invalid URL');
  expect(screen.getByDisplayValue('The compass connects the selection to the lost bridge.')).toBeTruthy();
});

it.each([
  { range: '10–12', lines: [10, 12], separator: '\n\n' },
  { range: '14–16', lines: undefined, separator: '\n\n' },
  { range: '18', lines: undefined, separator: '\n\n' },
  { range: '10–12', lines: undefined, separator: ' ' }
])('chooses the repeated passage at $range and gives Scansion only verified sentence lines (case %#)', async ({ range, lines, separator }) => {
  const pasted = 'Alice had tea.' + separator + 'The Hare nodded.';
  const path = '/novel/tea.md';
  const file = '\n'.repeat(9) + [
    'Alice  had tea.\r\n\r\n  The Hare nodded.',
    'Alice had\n\ntea. The Hare nodded.',
    'Alice had tea. The Hare nodded.'
  ].join('\n\n');
  const files = createFakeFileSystem({}, { [path]: Buffer.from(file) });
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Novel', path: '/novel' }] });
  const finder = new AssistantExcerptSourceFinder({ openWorkspaceFolders: () => workspace.workspaceFolders(),
    listGroupFiles: async groups => groups.includes('chapters') ? [{
      absolutePath: path, workspaceFolderPath: '/novel', relativePath: 'tea.md', group: 'chapters', sizeBytes: file.length
    }] : []
  }, files);
  const { service, logs, runInitial } = scansionFixture();
  const post = (message: unknown) => { window.dispatchEvent(new MessageEvent('message', { data: message })); };
  const { router, messages } = assistantRoutes(service, undefined, post);
  new UIHandler(async message => post(message), logs, files, workspace, createFakeShellService({ readClipboard: async () => pasted }),
    createFakeEditorContext(), createFakeGlobalState(), { surface: 'sidebar' }, finder).registerRoutes(router);
  const webview = createMockVSCode();
  jest.mocked(useVSCodeApi).mockReturnValue(webview);
  const dispatch = async (type: MessageType) => {
    const message = webview.postMessage.mock.calls.map(([value]) => value).filter(value => value.type === type).pop();
    expect(message).toBeDefined();
    await act(async () => { await router.route(message); });
    return message.payload;
  };
  const scan = async (expected?: number[]) => {
    fireEvent.click(screen.getByRole('button', { name: /All tools/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Scansion/i }));
    const payload = await dispatch(MessageType.ANALYZE_WRITING_TOOLS);
    expect(payload.text).toBe(pasted);
    const prompt = runInitial.mock.calls.at(-1)![0].userMessage;
    const rows = prompt.split('\n').filter(line => line.startsWith('{"id":')).map(line => JSON.parse(line));
    expect(rows.map(row => row.id)).toEqual(['S1', 'S2']);
    expect(rows.map(row => row.line)).toEqual(expected ?? [undefined, undefined]);
    const report = messages.filter(message => message.type === MessageType.ANALYSIS_RESULT).at(-1)!.payload.result;
    if (expected) {
      expected.forEach((line, i) => expect(report).toContain(`| S${i + 1} | ${line} |`));
    } else {
      expect(report).toContain('| # | Opens |');
      expect(report).not.toContain('| # | Line |');
    }
    return payload.excerptSource;
  };

  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Paste excerpt' }));
  await dispatch(MessageType.REQUEST_SELECTION);
  await dispatch(MessageType.FIND_ASSISTANT_EXCERPT_SOURCE);
  fireEvent.click(screen.getByText(/Found in 3 places/));
  const label = 'tea.md · ' + (range === '18' ? 'line ' : 'lines ') + range;
  fireEvent.click(screen.getByRole('button', { name: label }));
  expect(screen.getByText('Source: ' + label + ' · found')).toBeTruthy();
  expect(await scan(lines)).toMatchObject({ uri: 'file:///novel/tea.md', lineLayoutVerified: !!lines });
  fireEvent.click(screen.getByRole('button', { name: 'Clear excerpt source' }));
  expect(await scan()).toBeUndefined();
});
