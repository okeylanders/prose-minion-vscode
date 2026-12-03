/** @jest-environment jsdom */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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

it('pastes the editor selection in the Assistant and sends the bounded source document to the context model', async () => {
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
  const editor = createFakeEditorContext({ getActiveSelection: () => ({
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
  new UIHandler(post, log, files, workspace, createFakeShellService(), editor, createFakeGlobalState()).registerRoutes(router);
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

  fireEvent.click(screen.getByRole('button', { name: 'Generate context with assistant' }));
  const payload = await dispatchLast(MessageType.GENERATE_CONTEXT);
  expect(payload.excerptSource).toEqual({ uri, displayPath, startLine: 2, endLine: 2 });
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
