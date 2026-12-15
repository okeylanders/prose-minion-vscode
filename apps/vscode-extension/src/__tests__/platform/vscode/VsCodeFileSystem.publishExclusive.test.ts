import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { FileSystem } from '@prose-minion/core';

const mockProviderWrite = jest.fn();
jest.mock('vscode', () => ({
  workspace: { fs: { rename: mockProviderWrite, copy: mockProviderWrite, writeFile: mockProviderWrite, delete: mockProviderWrite } }
}), { virtual: true });

jest.mock('node:fs', () => {
  const native = jest.requireActual<typeof import('node:fs')>('node:fs');
  return { ...native, linkSync: jest.fn(native.linkSync) };
});

import { VsCodeFileSystem } from '../../../platform/vscode/VsCodeFileSystem';

function publisher(): NonNullable<FileSystem['publishExclusive']> {
  const host: FileSystem = new VsCodeFileSystem();
  return host.publishExclusive!;
}

describe('exclusive publication of a staged file', () => {
  let root: string;
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-exclusive-')); });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
    expect(mockProviderWrite).not.toHaveBeenCalled();
  });

  it('publishes complete bytes and leaves the caller in charge of staging cleanup', () => {
    const staged = path.join(root, 'private', 'one');
    const target = path.join(root, 'chapter.md');
    fs.mkdirSync(path.dirname(staged), { mode: 0o700 });
    fs.writeFileSync(staged, 'Alice waited.');
    publisher()(staged, target);
    expect(fs.statSync(staged).ino).toBe(fs.statSync(target).ino);
    fs.unlinkSync(staged);
    expect(fs.readFileSync(target, 'utf8')).toBe('Alice waited.');
  });

  it('preserves a competing file and the native collision code', () => {
    const staged = path.join(root, '.stage');
    const target = path.join(root, 'chapter.md');
    fs.writeFileSync(staged, 'Alice waited.');
    fs.writeFileSync(target, 'Alice won the race.');
    expect(() => publisher()(staged, target)).toThrow(expect.objectContaining({ code: 'EEXIST' }));
    expect(fs.readFileSync(target, 'utf8')).toBe('Alice won the race.');
    expect(fs.readFileSync(staged, 'utf8')).toBe('Alice waited.');
  });

  it('lets exactly one of two independent publishers take the same name', () => {
    const first = path.join(root, 'first');
    const second = path.join(root, 'second');
    const target = path.join(root, 'chapter.md');
    fs.writeFileSync(first, 'Down the rabbit hole.');
    fs.writeFileSync(second, 'A mad tea party.');
    const publish = publisher();
    const rival = publisher();
    expect(publish(first, target)).toBeUndefined();
    expect(() => rival(second, target)).toThrow(expect.objectContaining({ code: 'EEXIST' }));
    expect(fs.readFileSync(target)).toEqual(fs.readFileSync(first));
    expect(fs.readFileSync(second, 'utf8')).toBe('A mad tea party.');
  });

  it('cannot publish a retired stage or recreate a missing parent', () => {
    const staged = path.join(root, 'private');
    const target = path.join(root, 'absent', 'target');
    const publish = publisher();
    expect(() => publish(staged, path.join(root, 'target'))).toThrow(expect.objectContaining({ code: 'ENOENT' }));
    fs.writeFileSync(staged, 'Alice waited.');
    expect(() => publish(staged, target)).toThrow(expect.objectContaining({ code: 'ENOENT' }));
    expect(fs.readdirSync(root)).toEqual(['private']);
  });

  it.each(['EXDEV', 'ENOTSUP', 'EACCES'])('propagates %s intact without an alternate write', code => {
    const staged = path.join(root, 'stage');
    const target = path.join(root, 'target');
    fs.writeFileSync(staged, 'Alice waited.');
    const failure = Object.assign(new Error('Volume refused publication'), { code });
    jest.mocked(fs.linkSync).mockImplementationOnce(() => { throw failure; });
    let caught: unknown;
    try { publisher()(staged, target); } catch (error) { caught = error; }
    expect(caught).toBe(failure);
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readFileSync(staged, 'utf8')).toBe('Alice waited.');
  });
});
