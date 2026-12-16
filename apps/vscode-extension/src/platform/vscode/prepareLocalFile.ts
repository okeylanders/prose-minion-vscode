/** Immutable local files. Keep a descriptor alive so a substituted pathname cannot reuse its inode. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FileSystem, PrivateFileOperation } from '@prose-minion/core';
import { holdPrivate, type PublishedMode, restoreForPublication, STAGE_CREATION_MODE } from './stageMode';

const inspect = (name: string) => fs.lstatSync(name, { bigint: true });
const same = (one: fs.BigIntStats, two: fs.BigIntStats) => one.dev === two.dev && one.ino === two.ino;

/** Verify size and bytes through the held descriptor. Never read past the caller's bound. */
function verify(fd: number, name: string, expected: Buffer): void {
  const file = fs.fstatSync(fd, { bigint: true });
  if (!file.isFile() || file.size !== BigInt(expected.length) || !same(file, inspect(name))) {
    throw new Error('The staged file changed.');
  }
  const block = Buffer.allocUnsafe(Math.min(expected.length, 64 * 1024));
  for (let offset = 0; offset < expected.length;) {
    const n = fs.readSync(fd, block, 0, Math.min(block.length, expected.length - offset), offset);
    if (!n || !block.subarray(0, n).equals(expected.subarray(offset, offset + n))) {
      throw new Error('The staged bytes changed.');
    }
    offset += n;
  }
  const current = inspect(name);
  if (!same(file, current) || current.size !== file.size || current.mtimeNs !== file.mtimeNs) {
    throw new Error('The staged file changed.');
  }
}

export async function prepareLocalFile(
  filePath: string, bytes: Uint8Array, action: 'publish' | 'delete', checkParent: () => void,
  publish: NonNullable<FileSystem['publishExclusive']>
): Promise<PrivateFileOperation> {
  checkParent();
  const expected = Buffer.from(bytes);
  const publishing = action === 'publish';
  const prefix = publishing ? '.stage-' : '.claim-';
  const dir = path.join(path.dirname(filePath), prefix + path.basename(filePath) + '-' + randomUUID());
  fs.mkdirSync(dir, { mode: 0o700 });
  const identity = inspect(dir);
  const entry = path.join(dir, 'entry');
  const checkDirectory = () => {
    checkParent();
    const current = inspect(dir);
    if (!identity.isDirectory() || !same(current, identity)) { throw new Error('The private directory changed.'); }
  };
  let handle: fs.promises.FileHandle | undefined;
  let published: PublishedMode;
  let written = false;
  let attempted = false;
  let recovering = false;
  const release = async () => {
    try {
      checkDirectory();
      if (handle && (publishing || recovering) && fs.lstatSync(entry, { throwIfNoEntry: false })) {
        if (publishing && !written) {
          // Never complete, so never publishable: remove our own inode whatever it holds.
          if (!same(fs.fstatSync(handle.fd, { bigint: true }), inspect(entry))) { throw new Error('The staged file changed.'); }
        } else {
          verify(handle.fd, entry, expected);
        }
        if (!publishing) {
          // This includes a rename that moved the file and then threw. Preserve an occupied rollback.
          publish(entry, filePath);
          verify(handle.fd, filePath, expected);
          verify(handle.fd, entry, expected);
        }
        fs.unlinkSync(entry);
      }
      fs.rmdirSync(dir);
    } finally {
      await handle?.close();
      handle = undefined;
    }
  };
  try {
    checkDirectory();
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
    handle = await fs.promises.open(publishing ? entry : filePath, publishing ? 'wx+' : flags, STAGE_CREATION_MODE);
    if (publishing) {
      published = holdPrivate(handle.fd);
      await handle.writeFile(expected);
      written = true;
    }
    return {
      commit() {
        if (attempted || !handle) { throw new Error('Operation no longer available.'); }
        attempted = true;
        checkDirectory();
        if (publishing) {
          // A saved report gets the folder's ordinary file mode, like the session files.
          restoreForPublication(handle.fd, published);
          verify(handle.fd, entry, expected);
          publish(entry, filePath);
          verify(handle.fd, filePath, expected);
        } else {
          if (fs.lstatSync(entry, { throwIfNoEntry: false })) { throw new Error('Occupied claim.'); }
          verify(handle.fd, filePath, expected);
          recovering = true;
          fs.renameSync(filePath, entry);
          verify(handle.fd, entry, expected);
          fs.unlinkSync(entry);
          recovering = false;
        }
      },
      release
    };
  } catch (error) {
    await release().catch(() => undefined);
    throw error;
  }
}
