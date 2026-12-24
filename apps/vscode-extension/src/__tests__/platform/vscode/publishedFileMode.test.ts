/**
 * Published names get the mode an ordinary new file or folder gets; stages stay private until the link
 * (ADR 2026-12-15, amendment 2026-12-16). Real files, under a controlled umask.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import type { StagedProjectFile } from '@prose-minion/core';
import { VsCodeProjectFileHost } from '@app/platform/vscode/fileCreation/VsCodeProjectFileHost';
import { VsCodeFileSystem } from '@app/platform/vscode/VsCodeFileSystem';

let mockRoot = '';
jest.mock('vscode', () => ({
  version: '1.148.0', ['UIKind']: { ['Desktop']: 1 },
  env: { uiKind: 1 },
  ['Uri']: { file: (fsPath: string) => ({ scheme: 'file', authority: '', fsPath }) },
  workspace: {
    isTrusted: true, workspaceFolders: [], textDocuments: [],
    getWorkspaceFolder: () => ({ uri: { scheme: 'file', fsPath: mockRoot } }),
    fs: { isWritableFileSystem: () => true }
  }
}), { virtual: true });

const modeOf = (entry: string) => fs.lstatSync(entry).mode & 0o777;
// Create names its private folder through /proc/self/fd on Linux: read the folder, not the descriptor link.
const folderModeOf = (entry: string) => fs.statSync(entry).mode & 0o777;
const nativeFs: typeof fs = jest.requireActual('node:fs');
const refuseChmod = () => jest.spyOn(nativeFs, 'fchmodSync').mockImplementationOnce(() => {
  throw Object.assign(new Error('Operation not permitted'), { code: 'EPERM' });
});
const text = 'Alice poured the tea at six.\n';
const umasks = [0o022, 0o077, 0o000].map(mask => [mask.toString(8).padStart(3, '0'), mask] as const);

const supported = process.platform === 'darwin' || process.platform === 'linux' ? describe : describe.skip;
supported('published file and folder modes on the local filesystem', () => {
  let root: string;
  let previousUmask: number | undefined;
  beforeEach(() => {
    mockRoot = root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alice-modes-')));
    (vscode.workspace as unknown as { workspaceFolders: { uri: vscode.Uri }[] }).workspaceFolders = [{ uri: vscode.Uri.file(root) }];
  });
  afterEach(() => {
    if (previousUmask !== undefined) { process.umask(previousUmask); previousUmask = undefined; }
    jest.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const withUmask = (mask: number) => { previousUmask = process.umask(mask); };

  describe('Create', () => {
    const relative = 'Cast/nested/Alice.md';
    function staged(host: VsCodeProjectFileHost): StagedProjectFile {
      const chain = host.inspect(root, relative);
      if (chain.kind !== 'ready') { throw Error(JSON.stringify(chain)); }
      return { root, group: 'characters', path: relative, text, parents: chain.parents, missing: chain.missing };
    }

    it.each(umasks)('gives the file and the folders it makes the defaults under umask 0%s', (_label, mask) => {
      withUmask(mask);
      const atLink: { stage: number; folder: number; target: boolean }[] = [];
      const host = new VsCodeProjectFileHost({
        publishExclusive: (source, target) => {
          // The instant before the link: the bytes sit in an owner-only folder.
          atLink.push({ stage: modeOf(source), folder: folderModeOf(path.dirname(source)), target: fs.existsSync(target) });
          fs.linkSync(source, target);
        }
      });
      const result = host.publish(staged(host), randomUUID(), () => true);
      expect(result.kind).toBe('created');
      expect(atLink).toEqual([{ stage: 0o666 & ~mask, folder: 0o700, target: false }]);
      expect(modeOf(path.join(root, relative))).toBe(0o666 & ~mask);
      expect(modeOf(path.join(root, 'Cast'))).toBe(0o777 & ~mask);
      expect(modeOf(path.join(root, 'Cast/nested'))).toBe(0o777 & ~mask);
      expect(fs.readFileSync(path.join(root, relative), 'utf8')).toBe(text);
      expect(fs.readdirSync(path.join(root, 'Cast/nested'))).toEqual(['Alice.md']);
    });

    it('holds the bytes owner-only until the final step, even with no umask at all', () => {
      withUmask(0o000);
      const whileWriting: number[] = [];
      const fsync = nativeFs.fsyncSync;
      const sync = jest.spyOn(nativeFs, 'fsyncSync').mockImplementation(fd => {
        // fsync follows the write: the stage holds every byte here.
        whileWriting.push(nativeFs.fstatSync(fd).mode & 0o777);
        fsync(fd);
      });
      const host = new VsCodeProjectFileHost({ publishExclusive: fs.linkSync });
      expect(host.publish(staged(host), randomUUID(), () => true).kind).toBe('created');
      expect(sync).toHaveBeenCalledTimes(1);
      expect(whileWriting).toEqual([0o600]);
      expect(modeOf(path.join(root, relative))).toBe(0o666);
    });

    it('removes the stage with its private folder when publication is refused', () => {
      withUmask(0o022);
      let seen: { stage: number; folder: number } | undefined;
      const host = new VsCodeProjectFileHost({
        publishExclusive: source => {
          seen = { stage: modeOf(source), folder: folderModeOf(path.dirname(source)) };
          throw Object.assign(new Error('Cross-device link'), { code: 'EXDEV' });
        }
      });
      expect(host.publish(staged(host), randomUUID(), () => true)).toMatchObject({ kind: 'refused' });
      expect(seen).toEqual({ stage: 0o644, folder: 0o700 });
      expect(fs.readdirSync(path.join(root, 'Cast/nested'))).toEqual([]);
    });
    it('cleans up the stage when the volume refuses to narrow it', () => {
      withUmask(0o022);
      const publish = jest.fn(fs.linkSync);
      const host = new VsCodeProjectFileHost({ publishExclusive: publish });
      const file = staged(host);
      refuseChmod();
      const result = host.publish(file, randomUUID(), () => true);
      expect(result).toMatchObject({ kind: 'refused' });
      expect(result.privateCleanupFailed).toBeUndefined();
      expect(publish).not.toHaveBeenCalled();
      expect(fs.readdirSync(path.join(root, 'Cast/nested'))).toEqual([]);
    });
  });

  describe('saved reports', () => {
    const host = new VsCodeFileSystem();
    const stageOf = () => {
      const folder = fs.readdirSync(root).find(name => name.startsWith('.stage-'))!;
      return { folder: path.join(root, folder), entry: path.join(root, folder, 'entry') };
    };

    it.each(umasks)('publishes a report with the default file mode under umask 0%s', async (_label, mask) => {
      withUmask(mask);
      const file = path.join(root, 'report.json');
      const operation = await host.preparePrivateFile(file, Buffer.from(text), 'publish');
      const stage = stageOf();
      // Prepared, not yet committed: owner-only file in an owner-only folder.
      expect(modeOf(stage.entry)).toBe(0o600);
      expect(modeOf(stage.folder)).toBe(0o700);
      operation.commit();
      await operation.release();
      expect(modeOf(file)).toBe(0o666 & ~mask);
      expect(fs.readFileSync(file, 'utf8')).toBe(text);
      expect(fs.readdirSync(root)).toEqual(['report.json']);
    });

    it('cleans up the stage when the volume refuses to narrow it', async () => {
      withUmask(0o022);
      refuseChmod();
      await expect(host.preparePrivateFile(path.join(root, 'report.json'), Buffer.from(text), 'publish')).rejects.toThrow(/not permitted/);
      expect(fs.readdirSync(root)).toEqual([]);
    });

    it('keeps a published report\'s mode through a deletion claim that is put back', async () => {
      withUmask(0o022);
      const file = path.join(root, 'report.json');
      const published = await host.preparePrivateFile(file, Buffer.from(text), 'publish');
      published.commit();
      await published.release();
      const claim = await host.preparePrivateFile(file, Buffer.from(text), 'delete');
      expect(modeOf(file)).toBe(0o644);
      await claim.release();
      expect(modeOf(file)).toBe(0o644);
    });
  });
});

describe('Windows', () => {
  it('opens the stage as before and makes no mode call', () => {
    const original = Object.getOwnPropertyDescriptor(process, 'platform')!;
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'alice-win-'));
    const chmod = jest.spyOn(nativeFs, 'fchmodSync');
    try {
      Object.defineProperty(process, 'platform', { ...original, value: 'win32' });
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- evaluate the module as Windows sees it
        const stageMode = require('@app/platform/vscode/stageMode') as typeof import('@app/platform/vscode/stageMode');
        expect(stageMode.STAGE_CREATION_MODE).toBe(0o600);
        const fd = fs.openSync(path.join(folder, 'stage'), 'wx', stageMode.STAGE_CREATION_MODE);
        try {
          const published = stageMode.holdPrivate(fd);
          expect(published).toBeUndefined();
          expect(() => stageMode.restoreForPublication(fd, published)).not.toThrow();
        } finally { fs.closeSync(fd); }
      });
      expect(chmod).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(process, 'platform', original);
      chmod.mockRestore();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
