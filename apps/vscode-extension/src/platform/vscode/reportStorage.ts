/** Report storage admission. Actual publication keeps the independent checks in prepareLocalFile. */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { FileSystem, ReportStorage } from '@prose-minion/core';

type Publish = NonNullable<FileSystem['publishExclusive']>;

const existing = (name: string) => fs.lstatSync(name, { bigint: true, throwIfNoEntry: false });
const same = (one: fs.BigIntStats, other?: fs.BigIntStats) =>
  !!other && one.dev === other.dev && one.ino > 0n && one.ino === other.ino;

function inside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}

/** No project probes. Test both the link and refusal of an occupied final name. */
export function canLinkOutsideProject(root: string, directory: string, publish: Publish): boolean {
  const temp = fs.realpathSync.native(os.tmpdir());
  if (inside(fs.realpathSync.native(root), temp)
    || fs.statSync(directory, { bigint: true }).dev !== fs.statSync(temp, { bigint: true }).dev) { return false; }
  const probe = fs.mkdtempSync(path.join(temp, 'pm-link-'));
  const parent = existing(probe);
  const source = path.join(probe, 'source');
  const target = path.join(probe, 'published');
  const rival = path.join(probe, 'other');
  const handles = new Map<string, number>();
  try {
    const first = fs.openSync(source, 'wx', 0o600);
    handles.set(source, first);
    const second = fs.openSync(rival, 'wx', 0o600);
    handles.set(rival, second);
    publish(source, target);
    handles.set(target, first);
    try {
      publish(rival, target);
      return false;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'EEXIST'
        && same(fs.fstatSync(first, { bigint: true }), existing(target));
    }
  } finally {
    try {
      if (parent && same(parent, existing(probe))) {
        for (const [entry, fd] of handles) {
          if (same(fs.fstatSync(fd, { bigint: true }), existing(entry))) { fs.unlinkSync(entry); }
        }
        fs.rmdirSync(probe);
      }
    } finally {
      for (const fd of new Set(handles.values())) { fs.closeSync(fd); }
    }
  }
}

// Linux superblock magic numbers for ext2/3/4, XFS, btrfs and tmpfs. Unknown mounts need independent evidence.
const localVolumes = new Set([0xef53, 0x58465342, 0x9123683e, 0x01021994]);

export function reportStorage(root: string, allowProbe: boolean, publish: Publish): ReportStorage {
  if (vscode.env.remoteName) { return 'remote'; }
  const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(root))?.uri;
  if (!vscode.workspace.isTrusted || folder?.scheme !== 'file' || folder.authority
    || vscode.workspace.fs.isWritableFileSystem('file') !== true) { return 'provider'; }
  try {
    for (let dir = root; path.dirname(dir) !== dir; dir = path.dirname(dir)) {
      const stat = existing(dir);
      if (stat?.isSymbolicLink()) { return 'linked'; }
      if (!stat?.isDirectory()) { return 'volume'; }
    }
    let directory = root;
    for (const name of ['prose-minion', 'reports', 'files']) {
      const next = path.join(directory, name);
      const stat = existing(next);
      if (!stat) { break; }
      if (stat.isSymbolicLink()) { return 'linked'; }
      if (!stat.isDirectory()) { return 'volume'; }
      directory = next;
    }
    if (process.platform === 'linux' && localVolumes.has(fs.statfsSync(directory).type >>> 0)) { return 'project'; }
    // With auto-save disabled, read old reports without testing a write. A future save must settle admission first.
    if (!allowProbe) { return 'deferred'; }
    return canLinkOutsideProject(root, directory, publish) ? 'project' : 'volume';
  } catch { return 'volume'; }
}

/** Preserve distinct names on case-sensitive hosts. Resolve only aliases of the same actual directory entry. */
export function reportSourceSpelling(root: string, file: string): string | undefined {
  if (vscode.env.remoteName) { return file; }
  if (!inside(root, file)) { return undefined; }
  try {
    let current = root;
    for (const name of path.relative(root, file).split(path.sep)) {
      const entry = existing(path.join(current, name));
      if (!entry || entry.isSymbolicLink()) { return undefined; }
      const names = fs.readdirSync(current);
      let found = name;
      if (!names.includes(name)) {
        const fold = (value: string) => value.normalize('NFC').toUpperCase();
        const matches = names.filter(candidate => fold(candidate) === fold(name) && same(entry, existing(path.join(current, candidate))));
        if (matches.length !== 1) { return undefined; }
        found = matches[0];
      }
      current = path.join(current, found);
    }
    return current;
  } catch { return undefined; }
}
