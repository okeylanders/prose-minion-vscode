/* eslint-disable @typescript-eslint/naming-convention -- VS Code's enum and URI names. */
jest.mock('vscode', () => ({
  workspace: { onDidCloseTextDocument: jest.fn(() => ({ dispose: jest.fn() })), openTextDocument: jest.fn() },
  window: { showTextDocument: jest.fn(), activeTextEditor: { document: { uri: 'file:///different.md' } } },
  Uri: { parse: (value: string) => value },
  ViewColumn: { Beside: -2 }
}), { virtual: true });

import * as vscode from 'vscode';
import { VsCodeDraftEditBuffers } from '@app/platform/vscode/VsCodeDraftEditBuffers';

const uri = 'file:///alice.md';
const document = { uri, isClosed: false, version: 1, text: 'Alice', label: 'chapter', languageId: 'markdown' };

afterEach(() => jest.clearAllMocks());

it('estimates without showing, then reads the returned editor beside Workshop even when focus stays elsewhere', async () => {
  const snapshot = jest.fn(() => document);
  const buffers = new VsCodeDraftEditBuffers(snapshot);
  (vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(document);
  (vscode.window.showTextDocument as jest.Mock).mockResolvedValue({ document });
  const priced = await buffers.open(uri, false);
  expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
  const opened = await buffers.open(uri, true);
  expect(opened?.read()).toEqual(document);
  expect(snapshot).toHaveBeenCalledWith(document);
  expect(opened?.lifetime).toEqual(priced?.lifetime);
  expect(vscode.window.showTextDocument).toHaveBeenCalledWith(document, { viewColumn: -2, preserveFocus: true });

  const close = (vscode.workspace.onDidCloseTextDocument as jest.Mock).mock.calls[0][0];
  close(document);
  expect(opened?.read()).toBeUndefined();
  expect((await buffers.open(uri, true))?.lifetime).not.toEqual(priced?.lifetime);
  buffers.dispose();
});

it('refuses a replacement object with the same URI and version, or a failed open', async () => {
  const buffers = new VsCodeDraftEditBuffers(() => document);
  (vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(document);
  (vscode.window.showTextDocument as jest.Mock).mockResolvedValue({ document: { ...document } });
  expect(await buffers.open(uri, true)).toBeUndefined();
  (vscode.workspace.openTextDocument as jest.Mock).mockRejectedValueOnce(new Error('gone'));
  expect(await buffers.open(uri, true)).toBeUndefined();
  buffers.dispose();
});
