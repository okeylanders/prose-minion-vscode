import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { VsCodeFileSystem } from '../../../platform/vscode/VsCodeFileSystem';
import { canLinkOutsideProject, reportSourceSpelling } from '../../../platform/vscode/reportStorage';
import { VsCodeWorkspace } from '../../../platform/vscode/VsCodeWorkspace';

let mockRoot: { scheme: string; fsPath: string; authority: string; path: string; toString(): string };
let mockRemote: string | undefined;
let mockWritable = true;
jest.mock('vscode', () => {
  const parse = (uri: string) => {
    const [, scheme, authority = '', name] = /^([\w-]+):(?:\/\/([^/]*))?(\/.*)$/.exec(uri)!;
    return { scheme, authority, path: name, fsPath: name, toString: () => uri };
  };
  return {
    env: { get remoteName() { return mockRemote; } },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- VS Code API
    Uri: { parse, file: (name: string) => ({ fsPath: name }), joinPath: (parent: string, child: string) => parse(parent + '/' + child) },
    // eslint-disable-next-line @typescript-eslint/naming-convention -- VS Code API
    FileType: { File: 1, Directory: 2 },
    workspace: {
      isTrusted: true,
      getWorkspaceFolder: () => ({ uri: mockRoot }),
      get workspaceFolders() { return [{ uri: mockRoot, name: 'novel' }]; },
      fs: { isWritableFileSystem: () => mockWritable, stat: jest.fn(), readFile: jest.fn() }
    }
  };
}, { virtual: true });

describe('report provider admission', () => {
  const host = new VsCodeFileSystem();
  let root: string;
  beforeEach(() => {
    mockRemote = undefined;
    mockWritable = true;
    root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-reports-')));
    mockRoot = { scheme: 'file', authority: '', path: root, fsPath: root, toString: () => 'file://' + root };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(root, { force: true, recursive: true });
  });

  it('proves exclusive links beside a project, cleans both names, and never probes inside it', () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    const mkdir = jest.spyOn(native, 'mkdtempSync');
    const link = jest.spyOn(native, 'linkSync');
    const publish = jest.spyOn(host, 'publishExclusive');
    expect(canLinkOutsideProject(os.tmpdir(), root, host.publishExclusive)).toBe(false);
    expect(mkdir).not.toHaveBeenCalled();
    expect(canLinkOutsideProject(root, root, host.publishExclusive)).toBe(true);
    expect(link).toHaveBeenCalledTimes(2);
    const created = mkdir.mock.results[0].value;
    expect(fs.existsSync(created)).toBe(false);
    expect(fs.readdirSync(root)).toEqual([]);
    jest.spyOn(native, 'statfsSync').mockReturnValue({ type: 0 } as fs.StatsFs);
    publish.mockClear();
    expect(host.reportStorage(root, true)).toBe('project');
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish.mock.calls[1][1]).toBe(publish.mock.calls[0][1]);
  });

  it('avoids probing on opt-out, refuses a volume without links and leaves no stage', () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    jest.spyOn(native, 'statfsSync').mockReturnValue({ type: 0 } as fs.StatsFs);
    const mkdir = jest.spyOn(native, 'mkdtempSync');
    expect(host.reportStorage(root, false)).toBe('deferred');
    expect(mkdir).not.toHaveBeenCalled();
    jest.spyOn(native, 'linkSync').mockImplementation(() => { throw Object.assign(new Error('unsupported'), { code: 'ENOTSUP' }); });
    expect(host.reportStorage(root, true)).toBe('volume');
    expect(fs.existsSync(mkdir.mock.results[0].value)).toBe(false);
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it.each(['wsl', 'ssh-remote', 'dev-container'])('keeps %s on the provider, without a local probe', remote => {
    mockRemote = remote;
    const stat = jest.spyOn(jest.requireActual<typeof fs>('node:fs'), 'lstatSync');
    expect(host.reportStorage(root, true)).toBe('remote');
    expect(reportSourceSpelling(root, path.join(root, 'Tea.md'))).toBe(path.join(root, 'Tea.md'));
    expect(stat).not.toHaveBeenCalled();
  });

  it('recognizes linked ancestors and storage links before attempting any publication', () => {
    const child = path.join(root, 'book');
    const alias = path.join(root, 'alias');
    fs.mkdirSync(child);
    fs.symlinkSync(root, alias, 'junction');
    expect(host.reportStorage(path.join(alias, 'book'), true)).toBe('linked');
    fs.symlinkSync(child, path.join(root, 'prose-minion'), 'junction');
    expect(host.reportStorage(root, true)).toBe('linked');
    mockWritable = false;
    expect(host.reportStorage(root, true)).toBe('provider');
    mockWritable = true;
    mockRoot.scheme = 'vscode-vfs';
    expect(host.reportStorage(root, true)).toBe('provider');
  });

  it('keeps exact names distinct and resolves alternate spellings only with matching identity', () => {
    const listed = path.join(root, 'Tea-é.md');
    const alternate = path.join(root, 'tea-e\u0301.md');
    fs.writeFileSync(listed, 'Alice');
    const native = jest.requireActual<typeof fs>('node:fs');
    const read = native.lstatSync;
    const spy = jest.spyOn(native, 'lstatSync').mockImplementation(((file: string, options: fs.StatOptions) =>
      read(file === alternate ? listed : file, options)) as typeof fs.lstatSync);
    expect(reportSourceSpelling(root, alternate)).toBe(listed);
    spy.mockRestore();
    if (!fs.existsSync(alternate)) {
      fs.writeFileSync(alternate, 'Rabbit');
      expect(reportSourceSpelling(root, alternate)).toBe(alternate);
      expect(reportSourceSpelling(root, listed)).toBe(listed);
    }
    const other = path.join(root, 'linked');
    fs.symlinkSync(root, other, 'junction');
    expect(reportSourceSpelling(root, path.join(other, 'Tea-é.md'))).toBeUndefined();
  });

  it('recognizes a provider URI without an authority and preserves its canonical spelling', async () => {
    mockRoot = vscode.Uri.parse('memfs:/novel');
    const workspace = new VsCodeWorkspace(vscode.Uri.parse('file:///extension'));
    const source = workspace.reportSource('memfs:/novel/Tea.md');
    expect(source).toMatchObject({ root: 'memfs:/novel', uri: 'memfs:/novel/Tea.md', relativePath: 'Tea.md' });
    expect(workspace.reportSource('memfs://other/novel/Tea.md')).toBeUndefined();
    expect(workspace.reportSource('/novel/Tea.md')).toBeUndefined();
    (vscode.workspace.fs.stat as jest.Mock).mockResolvedValueOnce({ type: 1, size: 3 });
    expect(await source?.size()).toBe(3);
  });

  it('keeps the workspace scheme and authority on every provider read and refuses sibling authorities', async () => {
    const origin = 'vscode-remote://wsl+book/novel';
    mockRoot = vscode.Uri.parse(origin);
    const workspace = new VsCodeWorkspace(vscode.Uri.parse(origin));
    expect(workspace.workspaceFolders()[0]).toMatchObject({ nonLocal: true, providerRoot: origin });
    const uri = origin + '/chapters/Tea.md';
    for (const other of [uri.replace('wsl+book', 'ssh+other'), uri.replace('vscode-remote', 'file'),
      origin + '/%2f.md', origin + '/../tea.md', origin + '-other/tea.md']) {
      expect(workspace.reportSource(other)).toBeUndefined();
    }
    const source = workspace.reportSource(uri)!;
    const stat = vscode.workspace.fs.stat as jest.Mock;
    stat.mockResolvedValueOnce({ type: 66 });
    expect(await source.size()).toBeUndefined();
    stat.mockResolvedValueOnce({ type: 2 }).mockResolvedValueOnce({ type: 1, size: 5 });
    expect(await source.size()).toBe(5);
    const read = vscode.workspace.fs.readFile as jest.Mock;
    read.mockResolvedValue(Buffer.from('Alice'));
    expect(await source.read()).toEqual(Buffer.from('Alice'));
    expect(read.mock.calls[0][0].toString()).toBe(uri);
    expect(stat.mock.calls.at(-1)![0].toString()).toBe(uri);
  });
});
