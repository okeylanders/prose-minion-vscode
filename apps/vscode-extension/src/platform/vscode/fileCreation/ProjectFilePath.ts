/** Local desktop traversal. Hold and verify every directory, with Linux descriptor-relative child names (D16). */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ProjectFileAuthority, ProjectFileFault, ProjectFileRefusal, StagedProjectFile } from '@prose-minion/core';

export class PathFailure extends Error {
  constructor(readonly reason: ProjectFileFault) { super(reason); }
}
export function refusal(fault: unknown): ProjectFileRefusal {
  return { kind: 'refused', reason: fault instanceof PathFailure ? fault.reason : 'unavailable' };
}
export function hasCode(error: unknown, code: string): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === code;
}
export function requireCurrent(current: ProjectFileAuthority): void {
  if (!current()) { throw new PathFailure('changed'); }
}

export function identity(stat: fs.BigIntStats): string {
  if (!stat.ino || stat.birthtimeNs <= 0n) { throw new PathFailure('unavailable'); }
  return [stat.dev, stat.ino, stat.birthtimeNs].join(':');
}

export function inspectEntry(entry: string): fs.BigIntStats | undefined {
  try {
    const info = fs.lstatSync(entry, { bigint: true });
    if (info.isSymbolicLink()) { throw new PathFailure('link'); }
    return info;
  } catch (error) {
    if (hasCode(error, 'ENOENT')) { return undefined; }
    throw error;
  }
}

export function verify(entry: string, id: string): void {
  const info = inspectEntry(entry);
  if (!info || identity(info) !== id) { throw new PathFailure('changed'); }
}

export function close(fd: number): void {
  try { fs.closeSync(fd); } catch { /* Never retry a possibly reused descriptor. */ }
}

export interface Directory {
  readonly entry: string;
  readonly fd: number;
  readonly anchor: string;
  readonly id: string;
  readonly device: bigint;
}

function child(parent: Directory, name: string): string {
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
    throw new PathFailure('unsafe-path');
  }
  return path.join(parent.anchor, name);
}

/** The catalog folds keys even on Linux. Refuse a second spelling of a path. */
export function checkCase(parent: Directory, name: string): void {
  const wanted = name.normalize('NFC').toLowerCase();
  const dir = fs.opendirSync(parent.anchor);
  try {
    for (let entry = dir.readSync(); entry; entry = dir.readSync()) {
      if (entry.name === name && entry.isSymbolicLink()) { throw new PathFailure('link'); }
      if (entry.name !== name && entry.name.normalize('NFC').toLowerCase() === wanted) {
        throw new PathFailure('ambiguous');
      }
    }
  } finally { dir.closeSync(); }
}

// On Windows lstat checks symlinks and junctions. Directory enumeration also identifies other reparse points.
// Native realpath detects redirects. Refuse unavailable identities rather than relying on a lexical prefix.
function canonical(entry: string): void {
  const key = (name: string) => path.normalize(name).normalize('NFC');
  const real = key(fs.realpathSync.native(entry));
  const expected = key(entry);
  if (real !== expected && !(process.platform === 'win32' && real.toLowerCase() === expected.toLowerCase())) {
    throw new PathFailure('link');
  }
}

export class ProjectFilePath {
  constructor(private readonly traversal: 'descriptor' | 'canonical' = process.platform === 'linux' ? 'descriptor' : 'canonical') { }

  private readonly chain: Directory[] = [];
  readonly parents: string[] = [];
  readonly missing: string[] = [];
  madeFolder = false;
  workspace!: Directory;
  folder!: Directory;
  basename!: string;
  absolute!: string;

  get target(): string { return child(this.folder, this.basename); }

  private hold(entry: string, device?: bigint): Directory {
    const observed = inspectEntry(entry);
    if (!observed) { throw new PathFailure('changed'); }
    if (!observed.isDirectory()) { throw new PathFailure('folder-is-file'); }
    if (device !== undefined && device !== observed.dev) { throw new PathFailure('unavailable'); }
    if (this.traversal === 'canonical') { canonical(entry); }
    // libuv opens directories with FILE_FLAG_BACKUP_SEMANTICS on Windows. No public O_NOFOLLOW there.
    const flags = process.platform === 'win32' ? fs.constants.O_RDONLY : fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
    const fd = fs.openSync(entry, flags);
    try {
      const id = identity(fs.fstatSync(fd, { bigint: true }));
      const anchor = this.traversal === 'descriptor' ? '/proc/self/fd/' + fd : entry;
      verify(entry, id);
      if (id !== identity(observed) || identity(fs.statSync(anchor, { bigint: true })) !== id) {
        throw new PathFailure('changed');
      }
      const directory = { entry, fd, anchor, id, device: observed.dev };
      this.chain.push(directory);
      return directory;
    } catch (error) { close(fd); throw error; }
  }

  /** Before opening project descendants, refuse even a symlink in the path to the root. */
  root(root: string, relative: string): void {
    if (!path.isAbsolute(root) || path.resolve(root) !== root || relative.split('/').some(s => !s || s === '.' || s === '..')) {
      throw new PathFailure('unsafe-path');
    }
    const base = path.parse(root).root;
    if (process.platform === 'win32' && !/^[A-Za-z]:\\$/u.test(base)) { throw new PathFailure('unsafe-path'); }
    let folder = this.hold(base);
    for (const segment of root.slice(base.length).split(path.sep).filter(Boolean)) {
      if (process.platform === 'win32') { checkCase(folder, segment); }
      folder = this.hold(child(folder, segment));
    }
    this.workspace = this.folder = folder;
    this.parents.push(folder.id);
    this.basename = path.basename(relative);
    this.absolute = path.join(root, relative);
  }

  /** Only publish may make missing folders. Never count a public mkdir as proof of ownership. */
  walk(relative: string, expected?: readonly string[], create?: { file: StagedProjectFile; current: ProjectFileAuthority }): void {
    const parts = relative.split('/').slice(0, -1);
    if (expected && (expected[0] !== this.workspace.id || expected.length > parts.length + 1)) {
      throw new PathFailure('changed');
    }
    const suffix = parts.map((_part, i) => parts.slice(0, i + 1).join('/'));
    if (create && JSON.stringify(create.file.missing) !== JSON.stringify(suffix.slice(create.file.parents.length - 1))) {
      throw new PathFailure('changed');
    }
    for (const [i, name] of parts.entries()) {
      checkCase(this.folder, name);
      const entry = child(this.folder, name);
      if (!inspectEntry(entry)) {
        if (expected && (!create || i + 1 < expected.length)) { throw new PathFailure('changed'); }
        if (!create) { this.missing.push(...suffix.slice(i)); return; }
        this.check(create.current);
        try {
          fs.mkdirSync(entry, { recursive: false });
          this.madeFolder = true;
        } catch (error) { if (!hasCode(error, 'EEXIST')) { throw error; } }
      }
      this.folder = this.hold(entry, this.workspace.device);
      if (expected && i + 1 < expected.length && expected[i + 1] !== this.folder.id) { throw new PathFailure('changed'); }
      this.parents.push(this.folder.id);
    }
    if (expected && !create && expected.length !== this.parents.length) { throw new PathFailure('changed'); }
    checkCase(this.folder, this.basename);
  }

  /** Attempt areas use fresh, private names. Existing items are never adopted. */
  privateDirectory(parent: Directory, name: string, current?: ProjectFileAuthority): Directory {
    const entry = child(parent, name);
    if (current) {
      this.check(current);
      fs.mkdirSync(entry, { mode: 0o700, recursive: false });
    }
    if (process.platform === 'win32') { checkCase(parent, name); }
    const held = this.hold(entry, parent.device);
    const stat = fs.fstatSync(held.fd, { bigint: true });
    // Windows inherits the trusted project's ACL. POSIX permissions must belong to this account.
    if (process.platform !== 'win32' && ((stat.mode & 0o077n) !== 0n || stat.uid !== BigInt(process.getuid!()))) {
      throw new PathFailure('unavailable');
    }
    return held;
  }

  check(current: ProjectFileAuthority): void {
    for (const held of this.chain) {
      verify(held.entry, held.id);
      if (this.traversal === 'canonical') { canonical(held.entry); }
      if (identity(fs.fstatSync(held.fd, { bigint: true })) !== held.id) { throw new PathFailure('changed'); }
    }
    requireCurrent(current);
  }

  /** Only for an attempt's private area. rmdir checks emptiness in the kernel. */
  releasePrivate(directory: Directory, current: ProjectFileAuthority): void {
    if (this.chain[this.chain.length - 1] !== directory) { throw new PathFailure('changed'); }
    this.check(current);
    fs.rmdirSync(directory.entry);
    this.chain.pop();
    close(directory.fd);
  }

  close(): void {
    while (this.chain.length) { close(this.chain.pop()!.fd); }
  }
}
