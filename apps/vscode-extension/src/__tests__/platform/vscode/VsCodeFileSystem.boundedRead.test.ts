import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { VsCodeFileSystem } from '../../../platform/vscode/VsCodeFileSystem';

let mockRemote: string | undefined;
let mockFolder: { uri: { scheme: string; authority: string } } | undefined;
jest.mock('vscode', () => ({
  Uri: { file: (fsPath: string) => ({ scheme: 'file', fsPath }) },
  env: { get remoteName() { return mockRemote; } },
  workspace: { getWorkspaceFolder: () => mockFolder }
}), { virtual: true });

describe('bounded local workspace file reads', () => {
  let root: string, file: string;
  const fsPort = new VsCodeFileSystem();
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'assistant-source-'));
    file = path.join(root, 'alice.md');
    mockRemote = undefined;
    mockFolder = { uri: { scheme: 'file', authority: '' } };
  });
  afterEach(() => { jest.restoreAllMocks(); fs.rmSync(root, { recursive: true, force: true }); });

  it('returns every byte at the limit, including across read chunks, and refuses a larger file', async () => {
    const bytes = Buffer.alloc(80_000, 0x61);
    fs.writeFileSync(file, bytes);
    expect(Buffer.compare((await fsPort.readFileBounded(file, bytes.length)) as Buffer, bytes)).toBe(0);
    await expect(fsPort.readFileBounded(file, bytes.length - 1)).resolves.toBe('too-large');
  });

  it('reads at most the limit plus one byte if the open file grows after its size was checked', async () => {
    fs.writeFileSync(file, 'x');
    const handle = await fs.promises.open(file, 'r');
    const small = await handle.stat();
    const read = jest.spyOn(handle, 'read');
    jest.spyOn(handle, 'stat').mockResolvedValue(small);
    jest.spyOn(fs.promises, 'open').mockResolvedValueOnce(handle);
    fs.appendFileSync(file, 'a'.repeat(1000));
    await expect(fsPort.readFileBounded(file, 12)).resolves.toBe('too-large');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][0]).toHaveLength(13);
  });

  it('defers remote hosts and workspace providers to their own filesystem', () => {
    mockRemote = 'ssh-remote';
    expect(fsPort.readFileBounded(file, 12)).toBeUndefined();
    mockRemote = undefined;
    mockFolder = { uri: { scheme: 'vscode-vfs', authority: 'remote' } };
    expect(fsPort.readFileBounded(file, 12)).toBeUndefined();
    mockFolder = undefined;
    expect(fsPort.readFileBounded(file, 12)).toBeUndefined();
  });
});
