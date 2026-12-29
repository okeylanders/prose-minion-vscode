/* eslint-disable @typescript-eslint/naming-convention -- the mocked module's export names. */
jest.mock('vscode', () => {
  class FileSystemError extends Error { constructor(readonly code: string) { super(code); } }
  return {
    FileSystemError, FileType: { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 },
    Uri: { joinPath: (base: { path: string; scheme: string }, name: string) => ({ ...base, path: `${base.path}/${name}` }) },
    workspace: { fs: { readDirectory: jest.fn(), stat: jest.fn(), readFile: jest.fn(), writeFile: jest.fn(), createDirectory: jest.fn(), rename: jest.fn(), delete: jest.fn() } }
  };
}, { virtual: true });
/* eslint-enable @typescript-eslint/naming-convention */
import * as vscode from 'vscode';
import { VsCodeFolderStorage } from '@app/platform/vscode/VsCodeFolderStorage';

const fs = vscode.workspace.fs as jest.Mocked<typeof vscode.workspace.fs>;
const folder = { scheme: 'vscode-userdata', path: '/User/globalStorage/pm/read-aloud' } as unknown as vscode.Uri;
const missing = () => new (vscode.FileSystemError as unknown as new (code: string) => Error)('FileNotFound');
const storage = new VsCodeFolderStorage(folder);
afterEach(() => jest.resetAllMocks());

it('is empty until it’s made, and lists plain files only', async () => {
  fs.readDirectory.mockRejectedValueOnce(missing());
  expect(await storage.list()).toEqual([]);
  fs.readDirectory.mockResolvedValueOnce([['a.mp3', 1], ['linked.mp3', 65 as vscode.FileType], ['folder', 2], ['raced.mp3', 1]]);
  fs.stat.mockResolvedValueOnce({ size: 3, mtime: 7, ctime: 1, type: 1 }).mockRejectedValueOnce(missing());
  expect(await storage.list()).toEqual([{ name: 'a.mp3', bytes: 3, modifiedAt: 7 }]);
  fs.readDirectory.mockRejectedValueOnce(new Error('offline'));
  await expect(storage.list()).rejects.toThrow('offline');
});

it('keeps the host’s own address, and makes the folder before writing', async () => {
  await storage.write('a.mp3', new Uint8Array([1]));
  expect(fs.createDirectory).toHaveBeenCalledWith(folder);
  expect(fs.writeFile).toHaveBeenCalledWith({ scheme: 'vscode-userdata', path: '/User/globalStorage/pm/read-aloud/a.mp3' }, new Uint8Array([1]));
});

it('takes a file already gone as deleted, and never a path', async () => {
  fs.delete.mockRejectedValueOnce(missing());
  await storage.delete('a.mp3');
  for (const name of ['../a', 'a/b', '..', '', 'a\\b']) { await expect(storage.read(name)).rejects.toThrow('Not a name'); }
  expect(fs.readFile).not.toHaveBeenCalled();
});
