import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { VsCodeFileSystem } from '../../../platform/vscode/VsCodeFileSystem';

let mockRoot: string;
let mockScheme: string;
jest.mock('vscode', () => ({
  Uri: { file: (fsPath: string) => ({ fsPath }) },
  workspace: { getWorkspaceFolder: () => ({ uri: { scheme: mockScheme, fsPath: mockRoot } }) }
}), { virtual: true });

describe('exclusive storage operations', () => {
  const host = new VsCodeFileSystem();
  beforeEach(() => {
    mockScheme = 'file';
    mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-stage-'));
  });
  afterEach(() => fs.rmSync(mockRoot, { recursive: true, force: true }));

  it('refuses an occupied stage, another directory or an occupied final path without overwriting', async () => {
    const stage = path.join(mockRoot, '.stage');
    const final = path.join(mockRoot, 'final');
    await host.writePrivateFile(stage, Buffer.from('Alice'));
    await expect(host.writePrivateFile(stage, Buffer.from('other'))).rejects.toMatchObject({ code: 'EEXIST' });
    await expect(host.publishExclusive(stage, path.join(mockRoot, 'other', 'final'))).rejects.toThrow();
    await host.publishExclusive(stage, final);
    await expect(host.publishExclusive(stage, final)).rejects.toMatchObject({ code: 'EEXIST' });
    expect(fs.readFileSync(final, 'utf8')).toBe('Alice');
  });

  it('refuses links and providers without an exclusive operation', async () => {
    const link = path.join(mockRoot, 'link');
    fs.symlinkSync(mockRoot, link, 'junction');
    await expect(host.writePrivateFile(path.join(link, 'file'), Buffer.from('Alice'))).rejects.toThrow();
    mockScheme = 'virtual';
    await expect(host.writePrivateFile(path.join(mockRoot, 'file'), Buffer.from('Alice'))).rejects.toThrow();
    expect(fs.existsSync(path.join(mockRoot, 'file'))).toBe(false);
  });
});
