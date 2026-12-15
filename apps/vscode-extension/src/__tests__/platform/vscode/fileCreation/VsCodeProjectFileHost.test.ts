import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import type { ProjectFileReceipt, StagedProjectFile } from '@prose-minion/core';
import { VsCodeProjectFileHost } from '@app/platform/vscode/fileCreation/VsCodeProjectFileHost';
import { VsCodeFileSystem } from '@app/platform/vscode/VsCodeFileSystem';

jest.mock('vscode', () => ({
  version: '1.148.0', ['UIKind']: { ['Desktop']: 1 }, ['ViewColumn']: { ['Beside']: -2 },
  env: { uiKind: 1 },
  ['Uri']: { file: (fsPath: string) => ({ scheme: 'file', authority: '', fsPath }) },
  window: { showTextDocument: jest.fn() },
  commands: { executeCommand: jest.fn() },
  workspace: { isTrusted: true, workspaceFolders: [], textDocuments: [], fs: { isWritableFileSystem: () => true, delete: jest.fn() } }
}), { virtual: true });

const nativeLink = new VsCodeFileSystem().publishExclusive;
const publishExclusive = jest.fn(nativeLink);
const editor = vscode.workspace as unknown as {
  isTrusted: boolean;
  workspaceFolders: { uri: vscode.Uri }[];
  textDocuments: { uri: vscode.Uri; isDirty: boolean; isClosed: boolean; version: number; getText: () => string }[];
};
const trash = vscode.workspace.fs.delete as jest.Mock;
const content = '---\r\nname: Alice\r\n---\r\n\r\nTea at six.\r\n';
const current = () => true;
let root: string;
let host: VsCodeProjectFileHost;
let file: StagedProjectFile;
let target: string;

function stage(relative = 'Cast/nested/Alice.md') {
  const chain = host.inspect(root, relative);
  if (chain.kind !== 'ready') { throw Error(JSON.stringify(chain)); }
  target = path.join(root, relative);
  file = { root, group: 'characters', path: relative, text: content, parents: chain.parents, missing: chain.missing };
}

function create(): ProjectFileReceipt {
  const result = host.publish(file, randomUUID(), current);
  if (result.kind !== 'created') { throw Error(JSON.stringify(result)); }
  return result.receipt;
}

it.each(['win32', 'missing publication port'])('refuses an already staged card before touching disk on %s', async limit => {
  const original = Object.getOwnPropertyDescriptor(process, 'platform')!;
  const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alice-disabled-')));
  try {
    const record = { root: folder, path: 'Cast/Alice.md', group: 'characters', text: content, parents: ['1:2:3'], missing: ['Cast'] } as const;
    const receipt = { id: randomUUID(), identity: '1:4:5', digest: '1'.repeat(64), byteLength: 10, parents: record.parents };
    editor.workspaceFolders = [{ uri: vscode.Uri.file(folder) }];
    const publish = jest.fn(nativeLink);
    const adapter = new VsCodeProjectFileHost(limit === 'win32' ? { publishExclusive: publish } : {});
    if (limit === 'win32') { Object.defineProperty(process, 'platform', { ...original, value: 'win32' }); }
    const refused = { kind: 'refused', reason: 'provider-limit' };
    expect(adapter.available()).toBe(false);
    expect(adapter.inspect(folder, record.path)).toEqual(refused);
    expect(adapter.publish(record, randomUUID(), current)).toEqual(refused);
    expect(adapter.checkRemoval(record, receipt, current)).toBe(refused.reason);
    expect(await adapter.trash(record, receipt, randomUUID(), current)).toEqual(refused);
    expect(publish).not.toHaveBeenCalled();
    expect(trash).not.toHaveBeenCalled();
    expect(fs.readdirSync(folder)).toEqual([]);
  } finally {
    Object.defineProperty(process, 'platform', original);
    fs.rmdirSync(folder);
  }
});

// These tests use the actual supported filesystem with a controlled Trash answer.
const supported = process.platform === 'darwin' || process.platform === 'linux' ? describe : describe.skip;
supported('VS Code host on the local filesystem', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    host = new VsCodeProjectFileHost({ publishExclusive });
    root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alice-project-')));
    editor.isTrusted = true;
    editor.workspaceFolders = [{ uri: vscode.Uri.file(root) }];
    editor.textDocuments = [];
    trash.mockImplementation(async (uri: vscode.Uri) => fs.renameSync(uri.fsPath, path.join(root, 'test-trash')));
    stage();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('creates parents in order, publishes all bytes and keeps folders when ownership cannot be proved', async () => {
    expect(file.missing).toEqual(['Cast', 'Cast/nested']);
    expect(fs.readdirSync(root)).toEqual([]);
    const receipt = create();
    expect(receipt.retained).toBe('unproved');
    expect(fs.readFileSync(target, 'utf8')).toBe(content);
    expect(fs.statSync(target).nlink).toBe(1);
    expect(await host.open(file, receipt, current)).toBe(true);
    expect(vscode.window.showTextDocument).toHaveBeenCalledWith(vscode.Uri.file(target), { viewColumn: -2, preserveFocus: true });
    const attempt = randomUUID();
    expect(await host.trash(file, receipt, attempt, current)).toMatchObject({ kind: 'removed', retained: 'unproved', attempt });
    expect(trash).toHaveBeenCalledTimes(1);
    expect(trash).toHaveBeenCalledWith(expect.objectContaining({ fsPath: expect.stringMatching(/\/out\/Alice\.md$/u) }),
      { useTrash: true, recursive: false });
    expect(fs.readFileSync(path.join(root, 'test-trash'), 'utf8')).toBe(content);
    expect(fs.readdirSync(path.dirname(target))).toEqual([]);
    expect(fs.readdirSync(root).sort()).toEqual(['Cast', 'test-trash']);
  });

  it('preserves a contender arriving at the exclusive link', () => {
    publishExclusive.mockImplementationOnce((source, destination) => {
      fs.writeFileSync(target, 'Another Alice.', { flag: 'wx' });
      nativeLink(source, destination);
    });
    expect(host.publish(file, randomUUID(), current)).toEqual({ kind: 'exists', retained: 'unproved' });
    expect(fs.readFileSync(target, 'utf8')).toBe('Another Alice.');
    expect(fs.readdirSync(path.dirname(target))).toEqual(['Alice.md']);
  });

  it('refuses a named untitled document already aimed at the proposed path', () => {
    const uri = { ...vscode.Uri.file(target), scheme: 'untitled' } as vscode.Uri;
    editor.textDocuments = [{ uri, isDirty: true, isClosed: false, version: 1, getText: () => 'Alice' }];
    expect(host.inspect(root, file.path)).toMatchObject({ reason: 'dirty' });
    expect(host.publish(file, randomUUID(), current)).toMatchObject({ reason: 'dirty' });
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it('refuses a dirty hidden editor with equal text', async () => {
    const receipt = create();
    editor.textDocuments = [{ uri: vscode.Uri.file(target), isDirty: true, isClosed: false, version: 2, getText: () => content }];
    expect(host.checkRemoval(file, receipt, current)).toBe('dirty');
    expect(await host.trash(file, receipt, randomUUID(), current)).toMatchObject({ kind: 'refused', reason: 'dirty' });
    expect(trash).not.toHaveBeenCalled();
    expect(fs.readFileSync(target, 'utf8')).toBe(content);
  });

  it('refuses links at the workspace root, a parent, and a dangling destination', () => {
    const linked = path.join(root, 'Cast');
    fs.symlinkSync(root, linked, 'dir');
    expect(host.inspect(root, file.path)).toMatchObject({ reason: 'link' });
    expect(host.publish(file, randomUUID(), current)).toMatchObject({ reason: 'link' });
    editor.workspaceFolders = [{ uri: vscode.Uri.file(linked) }];
    expect(host.inspect(linked, 'Alice.md')).toMatchObject({ reason: 'link' });
    editor.workspaceFolders = [{ uri: vscode.Uri.file(root) }];
    fs.unlinkSync(linked);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.symlinkSync(path.join(root, 'missing'), target);
    expect(host.inspect(root, file.path)).toMatchObject({ reason: 'link' });
    expect(host.publish(file, randomUUID(), current)).toMatchObject({ reason: 'link' });
    expect(fs.lstatSync(target).isSymbolicLink()).toBe(true);
  });

  it('refuses non-directories, colliding spellings, unreadable authority and an untrusted host', () => {
    fs.writeFileSync(path.join(root, 'Cast'), 'Alice');
    expect(host.inspect(root, file.path)).toMatchObject({ reason: 'folder-is-file' });
    expect(host.inspect(root, 'cast/tea.txt')).toMatchObject({ reason: 'ambiguous' });
    editor.isTrusted = false;
    expect(host.inspect(root, file.path)).toMatchObject({ reason: 'unavailable' });
    expect(host.publish(file, randomUUID(), current).kind).toBe('refused');
    editor.isTrusted = true;
    editor.workspaceFolders = [{ uri: { ...vscode.Uri.file(root), scheme: 'synthetic' } as vscode.Uri }];
    expect(host.available()).toBe(false);
  });

  it('rejects a replaced existing parent and preserves both sides', () => {
    const cast = path.join(root, 'Cast');
    fs.mkdirSync(cast);
    stage();
    fs.renameSync(cast, path.join(root, 'first'));
    fs.mkdirSync(cast);
    expect(host.publish(file, randomUUID(), current)).toMatchObject({ kind: 'refused', reason: 'changed' });
    expect(fs.readdirSync(cast)).toEqual([]);
    expect(fs.readdirSync(path.join(root, 'first'))).toEqual([]);
  });

  it('never claims a replacement between mkdir and first open, even on success', async () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    const mkdir = native.mkdirSync;
    const cast = path.join(root, 'Cast');
    jest.spyOn(native, 'mkdirSync').mockImplementationOnce((name, options) => {
      mkdir(name, options);
      fs.renameSync(cast, path.join(root, 'first'));
      mkdir(cast);
      return undefined;
    });
    const receipt = create();
    expect(receipt.retained).toBe('unproved');
    const fd = fs.openSync(path.dirname(target), fs.constants.O_RDONLY);
    try {
      trash.mockImplementationOnce(async (uri: vscode.Uri) => {
        const parent = process.platform === 'linux' ? '/proc/self/fd/' + fd : path.dirname(target);
        fs.writeFileSync(path.join(parent, 'late.txt'), 'Other work.');
        fs.renameSync(uri.fsPath, path.join(root, 'test-trash'));
      });
      expect((await host.trash(file, receipt, randomUUID(), current)).kind).toBe('removed');
    } finally { fs.closeSync(fd); }
    expect(trash).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(path.join(cast, 'nested/late.txt'), 'utf8')).toBe('Other work.');
    expect(fs.readdirSync(path.join(root, 'first'))).toEqual([]);
  });

  it('keeps partial bytes off the public path and cleans only the private stage', () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    jest.spyOn(native, 'writeFileSync').mockImplementationOnce(fd => {
      if (typeof fd !== 'number') { throw Error('Unexpected path'); }
      fs.writeSync(fd, 'Half an Alice.');
      throw Error('Disk full.');
    });
    expect(host.publish(file, randomUUID(), current)).toEqual({ kind: 'refused', reason: 'unavailable', retained: 'unproved' });
    expect(publishExclusive).not.toHaveBeenCalled();
    expect(fs.readdirSync(path.dirname(target))).toEqual([]);
  });

  it('refuses a swapped private stage without publishing or sweeping either file', () => {
    const attempt = randomUUID();
    const stage = path.join(path.dirname(target), '.pm-create-' + attempt, 'stage.tmp');
    const native = jest.requireActual<typeof fs>('node:fs');
    const flush = native.fsyncSync;
    jest.spyOn(native, 'fsyncSync').mockImplementationOnce(fd => {
      flush(fd);
      fs.renameSync(stage, stage + '.saved');
      fs.writeFileSync(stage, 'Another writer.', { flag: 'wx' });
    });
    expect(host.publish(file, attempt, current)).toMatchObject({ kind: 'refused', reason: 'changed', privateCleanupFailed: true });
    expect(publishExclusive).not.toHaveBeenCalled();
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readFileSync(stage, 'utf8')).toBe('Another writer.');
    expect(fs.readFileSync(stage + '.saved', 'utf8')).toBe(content);
  });

  it('cleans up only the private stage on a failed flush and records retained folders', () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    jest.spyOn(native, 'fsyncSync').mockImplementationOnce(() => { throw Error('Alice'); });
    expect(host.publish(file, randomUUID(), current)).toEqual({ kind: 'refused', reason: 'unavailable', retained: 'unproved' });
    expect(fs.readdirSync(path.dirname(target))).toEqual([]);
  });

  it('blocks linkage when authority changes after a private write', () => {
    const native = jest.requireActual<typeof fs>('node:fs');
    const flush = native.fsyncSync;
    let active = true;
    jest.spyOn(native, 'fsyncSync').mockImplementationOnce(fd => { flush(fd); active = false; });
    expect(host.publish(file, randomUUID(), () => active)).toMatchObject({ kind: 'refused', reason: 'changed' });
    expect(fs.existsSync(target)).toBe(false);
  });

  it.each(['line endings', 'front matter', 'replacement', 'extra link', 'new parent'])('preserves a change to %s', async kind => {
    const receipt = create();
    if (kind === 'line endings') { fs.writeFileSync(target, content.replace(/\r/gu, '')); }
    if (kind === 'front matter') { fs.writeFileSync(target, content.replace('Alice', 'Queen')); }
    if (kind === 'replacement') { fs.renameSync(target, target + '.backup'); fs.writeFileSync(target, content); }
    if (kind === 'extra link') { fs.linkSync(target, target + '.other'); }
    if (kind === 'new parent') {
      const parent = path.dirname(target);
      fs.renameSync(parent, parent + '-old');
      fs.mkdirSync(parent);
      fs.renameSync(path.join(parent + '-old', 'Alice.md'), target);
    }
    expect(await host.trash(file, receipt, randomUUID(), current)).toMatchObject({ kind: 'refused', reason: 'changed' });
    expect(trash).not.toHaveBeenCalled();
    expect(fs.existsSync(target)).toBe(true);
  });

  it('permits creation when Trash is absent and refuses Remove before detaching anything', async () => {
    Object.assign(vscode.workspace.fs, { delete: undefined });
    try {
      const receipt = create();
      expect(host.checkRemoval(file, receipt, current)).toBe('no-trash');
      expect(await host.trash(file, receipt, randomUUID(), current)).toEqual({ kind: 'refused', reason: 'no-trash' });
      expect(fs.readFileSync(target, 'utf8')).toBe(content);
      expect(fs.readdirSync(root)).toEqual(['Cast']);
    } finally { Object.assign(vscode.workspace.fs, { delete: trash }); }
  });

  it('restores a late dirty editor through the port and leaves the project build folder alone', async () => {
    const receipt = create();
    const build = path.join(root, 'out');
    fs.mkdirSync(build);
    fs.writeFileSync(path.join(build, 'Alice.md'), 'Build result.');
    const native = jest.requireActual<typeof fs>('node:fs');
    const rename = native.renameSync;
    jest.spyOn(native, 'renameSync').mockImplementationOnce((source, destination) => {
      rename(source, destination);
      editor.textDocuments = [{ uri: vscode.Uri.file(target), isDirty: true, isClosed: false, version: 1, getText: () => content }];
    });
    expect(await host.trash(file, receipt, randomUUID(), current)).toEqual({ kind: 'refused', reason: 'dirty' });
    expect(trash).not.toHaveBeenCalled();
    expect(publishExclusive).toHaveBeenCalledTimes(2);
    expect(fs.readFileSync(target, 'utf8')).toBe(content);
    expect(fs.readFileSync(path.join(build, 'Alice.md'), 'utf8')).toBe('Build result.');
  });

  it('restores exclusively on trash failure without using a permanent deletion fallback', async () => {
    const receipt = create();
    expect(publishExclusive).toHaveBeenCalledTimes(1);
    expect(publishExclusive).toHaveBeenCalledWith(expect.stringMatching(/stage\.tmp$/u), expect.stringMatching(/Alice\.md$/u));
    trash.mockRejectedValueOnce(Error('no provider'));
    expect(await host.trash(file, receipt, randomUUID(), current)).toEqual({ kind: 'refused', reason: 'no-trash' });
    expect(fs.readFileSync(target, 'utf8')).toBe(content);
    expect(fs.statSync(target).nlink).toBe(1);
    expect(fs.readdirSync(root)).toEqual(['Cast']);
    expect(publishExclusive).toHaveBeenCalledTimes(2);
    expect(publishExclusive.mock.calls[1][0]).toMatch(/Alice\.md$/u);
    expect(publishExclusive.mock.calls[1][1]).toMatch(/Alice\.md$/u);
    expect(trash).toHaveBeenCalledTimes(1);
  });

  it('preserves the detached item if the rollback port refuses the link', async () => {
    const receipt = create();
    const attempt = randomUUID();
    trash.mockRejectedValueOnce(Error('no provider'));
    publishExclusive.mockImplementationOnce(() => { throw Error('volume refused'); });
    expect(await host.trash(file, receipt, attempt, current)).toEqual({ kind: 'unknown', attempt });
    expect(publishExclusive).toHaveBeenCalledTimes(2);
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readFileSync(trash.mock.calls[0][0].fsPath, 'utf8')).toBe(content);
  });

  it('reports a leftover private area when Trash refuses and the original has been restored', async () => {
    const receipt = create();
    const attempt = randomUUID();
    const hidden = path.join(root, '.pm-remove-' + attempt, 'out', 'late.txt');
    trash.mockImplementationOnce(async () => {
      fs.writeFileSync(hidden, 'Another writer.', { flag: 'wx' });
      throw Error('No trash');
    });
    expect(await host.trash(file, receipt, attempt, current)).toEqual({ kind: 'refused', reason: 'no-trash', privateCleanupFailed: true });
    expect(fs.readFileSync(target, 'utf8')).toBe(content);
    expect(fs.readFileSync(hidden, 'utf8')).toBe('Another writer.');
  });

  it('leaves an arrival during trash untouched and reveals the held original if rollback is blocked', async () => {
    const receipt = create();
    const attempt = randomUUID();
    trash.mockImplementationOnce(async () => {
      fs.writeFileSync(target, 'Another Alice.', { flag: 'wx' });
      throw Error('No trash');
    });
    expect(await host.trash(file, receipt, attempt, current)).toEqual({ kind: 'unknown', attempt });
    const held: vscode.Uri = trash.mock.calls[0][0];
    expect(fs.readFileSync(target, 'utf8')).toBe('Another Alice.');
    expect(fs.readFileSync(held.fsPath, 'utf8')).toBe(content);
    expect(await host.reveal(file, receipt, attempt, current, false, true)).toBe(true);
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    expect(await host.reveal(file, receipt, attempt, current)).toBe(true);
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith('revealFileInOS', held);
    fs.renameSync(held.fsPath, held.fsPath + '.backup');
    fs.symlinkSync(target, held.fsPath);
    expect(await host.reveal(file, receipt, attempt, current)).toBe(false);
    expect(vscode.commands.executeCommand).toHaveBeenCalledTimes(1);
  });

  it('leaves an arrival alone on a lost trash acknowledgement', async () => {
    const receipt = create();
    trash.mockImplementationOnce(async (uri: vscode.Uri) => {
      fs.writeFileSync(target, 'Another Alice.', { flag: 'wx' });
      fs.renameSync(uri.fsPath, path.join(root, 'test-trash'));
      throw Error('Lost answer');
    });
    expect((await host.trash(file, receipt, randomUUID(), current)).kind).toBe('unknown');
    expect(fs.readFileSync(target, 'utf8')).toBe('Another Alice.');
    expect(fs.readFileSync(path.join(root, 'test-trash'), 'utf8')).toBe(content);
  });

  it('refuses a populated directory substituted immediately before native detachment without moving it', async () => {
    const receipt = create();
    const native = jest.requireActual<typeof fs>('node:fs');
    const rename = native.renameSync;
    const original = target + '.saved';
    jest.spyOn(native, 'renameSync').mockImplementationOnce((source, destination) => {
      rename(target, original);
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, 'late.txt'), 'Another writer.');
      rename(source, destination);
    });
    const result = await host.trash(file, receipt, randomUUID(), current);
    expect(trash).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(target, 'late.txt'))).toBe(true);
    expect(fs.readFileSync(path.join(target, 'late.txt'), 'utf8')).toBe('Another writer.');
    expect(fs.readFileSync(original, 'utf8')).toBe(content);
    expect(result.kind).toBe('refused');
    expect(fs.readdirSync(root)).toEqual(['Cast']);
  });

  it('reveals the holding folder if a competing file was detached and another writer blocked rollback', async () => {
    const receipt = create();
    const attempt = randomUUID();
    const native = jest.requireActual<typeof fs>('node:fs');
    const rename = native.renameSync;
    const original = target + '.saved';
    jest.spyOn(native, 'renameSync').mockImplementationOnce((source, destination) => {
      rename(target, original);
      fs.writeFileSync(target, 'First arrival.', { flag: 'wx' });
      rename(source, destination);
      fs.writeFileSync(target, 'Second arrival.', { flag: 'wx' });
    });
    expect(await host.trash(file, receipt, attempt, current)).toMatchObject({ kind: 'unknown', attempt });
    expect(trash).not.toHaveBeenCalled();
    expect(fs.readFileSync(target, 'utf8')).toBe('Second arrival.');
    expect(fs.readFileSync(original, 'utf8')).toBe(content);
    expect(await host.reveal(file, receipt, attempt, current)).toBe(false);
    expect(await host.reveal(file, receipt, attempt, current, true)).toBe(true);
    expect(vscode.commands.executeCommand).toHaveBeenCalledTimes(1);
    const [command, uri] = (vscode.commands.executeCommand as jest.Mock).mock.calls[0];
    expect(command).toBe('revealFileInOS');
    expect(fs.statSync(uri.fsPath).isDirectory()).toBe(true);
    expect(fs.readFileSync(path.join(uri.fsPath, 'Alice.md'), 'utf8')).toBe('First arrival.');
  });
});
