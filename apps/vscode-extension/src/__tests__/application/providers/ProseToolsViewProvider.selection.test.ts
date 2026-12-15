import type * as vscode from 'vscode';
import { MessageType, type SelectionUpdatedMessage } from '@prose-minion/core';
import { ProseToolsViewProvider } from '@app/application/providers/ProseToolsViewProvider';

/* eslint-disable @typescript-eslint/naming-convention -- the mock exposes the same names as the core barrel. */
jest.mock('@prose-minion/core', () => ({
  MessageType: jest.requireActual('@messages').MessageType,
  MessageHandler: class {
    handleMessage() {}
    flushCachedResults() {}
    dispose() {}
  }
}));
/* eslint-enable @typescript-eslint/naming-convention */
jest.mock('vscode', () => ({ workspace: { onDidChangeConfiguration: () => ({ dispose() {} }) } }), { virtual: true });
jest.mock('@app/application/providers/webviewHtml', () => ({ getWebviewHtml: () => '<html></html>' }));

function sidebar(provider: ProseToolsViewProvider) {
  let receive!: (message: { type: MessageType }) => void;
  let visibility!: () => void;
  let dispose!: () => void;
  const postMessage = jest.fn(async (_selection: SelectionUpdatedMessage) => true);
  const view = {
    visible: true,
    webview: { postMessage, onDidReceiveMessage: (listener: typeof receive) => { receive = listener; } },
    onDidChangeVisibility: (listener: typeof visibility) => { visibility = listener; },
    onDidDispose: (listener: typeof dispose) => { dispose = listener; }
  };
  provider.resolveWebviewView(view as unknown as vscode.WebviewView, {} as never, {} as never);
  return { view, postMessage, receive, visibility, dispose };
}

const selected = (text: string, target: 'assistant' | 'dictionary' = 'assistant'): SelectionUpdatedMessage['payload'] => ({
  text, target, sourceUri: 'file:///novel/alice.md', relativePath: 'alice.md', startLine: 2, endLine: 3,
  ...(target === 'dictionary' && { autoRun: true })
});

it('delivers the latest cold command after the actual mount handshake, and each hot command once', async () => {
  const provider = new ProseToolsViewProvider({} as never, {} as never, {} as never, {} as never);
  provider.sendSelectionToWebview(selected('First draft'));
  const page = sidebar(provider);
  page.receive({ type: MessageType.REQUEST_TOKEN_USAGE });
  const revision = selected('Second draft');
  provider.sendSelectionToWebview(revision);
  expect(page.postMessage).not.toHaveBeenCalled();
  page.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(page.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.SELECTION_UPDATED, payload: revision }));
  await Promise.resolve();

  page.visibility();
  page.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(page.postMessage).toHaveBeenCalledTimes(1);
  page.view.visible = false;
  const dictionary = selected('Keyhole', 'dictionary');
  provider.sendSelectionToWebview(dictionary);
  expect(page.postMessage).toHaveBeenCalledTimes(1);
  page.view.visible = true;
  page.visibility();
  expect(page.postMessage.mock.calls[1][0].payload).toEqual(dictionary);
  await Promise.resolve();
  const hot = selected('The cat returned.');
  provider.sendSelectionToWebview(hot);
  expect(page.postMessage.mock.calls[2][0].payload).toEqual(hot);
});

it('retains an undelivered command across disposal and ignores the old view’s listeners', async () => {
  const provider = new ProseToolsViewProvider({} as never, {} as never, {} as never, {} as never);
  const old = sidebar(provider);
  old.receive({ type: MessageType.REQUEST_MODEL_DATA });
  old.postMessage.mockResolvedValueOnce(false);
  const payload = selected('Alice unfolded the map.');
  provider.sendSelectionToWebview(payload);
  await Promise.resolve();
  old.dispose();
  const current = sidebar(provider);
  old.dispose();
  old.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(current.postMessage).not.toHaveBeenCalled();
  current.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(current.postMessage.mock.calls.map(([message]) => message.payload)).toEqual([payload]);
  await Promise.resolve();
  current.dispose();
  const fresh = sidebar(provider);
  fresh.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(fresh.postMessage).not.toHaveBeenCalled();
});

it('adds a window-scoped source reference to a delivered Assistant selection without changing its original payload', () => {
  const sources = { forSidebar: jest.fn((message: SelectionUpdatedMessage) => ({
    ...message, payload: { ...message.payload, reportSourceRef: 'issued' }
  })) };
  const services = { savedReports: { sources } };
  const provider = new ProseToolsViewProvider({} as never, services as never, {} as never, {} as never);
  const page = sidebar(provider);
  const original = selected('A second spoon.');
  provider.sendSelectionToWebview(original);
  page.receive({ type: MessageType.REQUEST_MODEL_DATA });
  expect(page.postMessage.mock.calls[0][0].payload).toEqual({ ...original, reportSourceRef: 'issued' });
  expect(original.reportSourceRef).toBeUndefined();
  expect(sources.forSidebar).toHaveBeenCalledTimes(1);
});
