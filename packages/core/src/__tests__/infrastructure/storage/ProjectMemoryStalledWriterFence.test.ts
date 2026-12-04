/**
 * A memory rewrite stalled past its claim's lease cannot land after another
 * window recovers the claim (the stored-file rewrite fence; ADR 2026-11-04,
 * addendum of 2026-12-04).
 *
 * Window A pins a memory. It has claimed the file and passed its claim
 * check, and is held at the rename that publishes. Its clock stops; window
 * B's runs past the lease. B recovers A's claim (the memory goes back under
 * its saved name, and A's staged bytes, which live in the claim's staging
 * directory, go first), then deletes or rewrites the memory. When A
 * resumes, its publish finds no source: B's result stands, and A reports
 * the memory busy, never replaced.
 *
 * - **Delete:** the memory stays deleted; nothing is left in the folder.
 * - **Rewrite:** B's bytes stand, byte for byte, whether A resumes after B
 *   commits or while B's own claim holds the saved name empty.
 * - **Recovery alone:** A's write did not land and nothing else changed, so
 *   A says it failed.
 *
 * *Alice*, with made-up ids.
 */
import * as path from 'node:path';
import { FileType } from '@/platform';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { STORED_FILE_CLAIM_LEASE_MS } from '@/infrastructure/storage/StoredFileClaims';
import { gatesOn } from '@/__tests__/infrastructure/storage/storedFileGates';
import {
  MEMORY,
  NOW,
  createdEntry,
  everyFile,
  memoryHost as host,
  text
} from '@/__tests__/infrastructure/storage/projectMemoryStoreHost';

/** A memory, and window A held at the rename that publishes its pin, past its claim check. */
async function stalledPin() {
  const fileSystem = new MemoryFileSystem();
  const mine = host({ fileSystem, prefix: 'a', clock: { at: Date.parse(NOW) } });
  const entry = await createdEntry(mine.store);
  const filePath = path.join(MEMORY, entry.fileName);
  const original = text(fileSystem.files.get(filePath));
  const renames = gatesOn(fileSystem, 'rename');
  const publish = renames.hold((from) => from.includes('.tmp-a'));
  const pinning = mine.store.replace(entry.memory.id, (memory) => ({ ...memory, pinned: true }));
  await publish.reached;
  // A holds the claim: the saved name stands empty.
  expect(fileSystem.files.has(filePath)).toBe(false);
  const theirs = host({ fileSystem, prefix: 'b', clock: { at: Date.parse(NOW) + STORED_FILE_CLAIM_LEASE_MS + 1 } });
  return { fileSystem, entry, filePath, original, renames, publish, pinning, theirs };
}

describe('a pin stalled past the lease, between its claim check and its publish', () => {
  it('another window recovers the claim and deletes the memory: it stays deleted, and the stalled pin is busy', async () => {
    const { fileSystem, entry, filePath, publish, pinning, theirs } = await stalledPin();
    expect(await theirs.store.delete(entry.memory.id)).toEqual({ kind: 'deleted' });
    publish.open();

    expect(await pinning).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(filePath)).toBe(false);
    expect(await theirs.store.read(entry.memory.id)).toEqual({ kind: 'missing' });
    expect(everyFile(fileSystem)).toEqual([]);
  });

  it('another window recovers the claim and archives the memory: its bytes stand, and the stalled pin is busy', async () => {
    const { fileSystem, entry, filePath, publish, pinning, theirs } = await stalledPin();
    expect(await theirs.store.replace(entry.memory.id, (memory) => ({ ...memory, status: 'archived' })))
      .toMatchObject({ kind: 'replaced', entry: { memory: { status: 'archived', pinned: false } } });
    const theirsBytes = text(fileSystem.files.get(filePath));
    publish.open();

    expect(await pinning).toEqual({ kind: 'busy' });
    expect(text(fileSystem.files.get(filePath))).toBe(theirsBytes);
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });

  it('the stalled pin resumes while the other window\'s own claim holds the saved name empty: it lands nothing, and the other window commits', async () => {
    const { fileSystem, entry, filePath, renames, publish, pinning, theirs } = await stalledPin();
    // B recovers A's claim, takes its own, and is held at its own publish: the saved name stands empty again.
    const theirsPublish = renames.hold((from) => from.includes('.tmp-b'));
    const archiving = theirs.store.replace(entry.memory.id, (memory) => ({ ...memory, status: 'archived' }));
    await theirsPublish.reached;
    expect(fileSystem.files.has(filePath)).toBe(false);
    publish.open();
    expect(await pinning).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(filePath)).toBe(false);
    theirsPublish.open();

    expect(await archiving).toMatchObject({ kind: 'replaced', entry: { memory: { status: 'archived', pinned: false } } });
    expect(await theirs.store.read(entry.memory.id)).toMatchObject({ kind: 'memory', entry: { memory: { status: 'archived', pinned: false } } });
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });

  it('control: another window only recovers the claim: the memory stands as it was, and the stalled pin failed', async () => {
    const { fileSystem, entry, filePath, original, publish, pinning, theirs } = await stalledPin();
    expect(await theirs.store.list()).toMatchObject({ kind: 'listed', memories: [{ memory: { id: entry.memory.id, pinned: false } }] });
    publish.open();

    expect(await pinning).toEqual({ kind: 'failed' });
    expect(text(fileSystem.files.get(filePath))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });
});

describe('a recovery that cannot clear the staging leaves the claim where it is', () => {
  it('the memory reads busy and is not put back while the staging stays; once it clears, the next recovery puts it back', async () => {
    const { fileSystem, entry, filePath, original, publish, pinning, theirs } = await stalledPin();
    const remove = fileSystem.delete.bind(fileSystem);
    const stuck = { on: true };
    jest.spyOn(fileSystem, 'delete').mockImplementation(async (target, options) => {
      if (stuck.on && target.includes('.staging-a3')) {
        throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
      }
      return remove(target, options);
    });

    expect(await theirs.store.read(entry.memory.id)).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(filePath)).toBe(false);
    expect(theirs.lines).toContain('[ProjectMemoryStore] A stalled rewrite\'s staging beside a memory file could not be cleared (EACCES); its claim is left as it is.');
    stuck.on = false;
    expect(await theirs.store.read(entry.memory.id)).toMatchObject({ kind: 'memory', entry: { memory: { pinned: false } } });
    publish.open();

    expect(await pinning).toEqual({ kind: 'failed' });
    expect(text(fileSystem.files.get(filePath))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });
});

describe('a staging directory that is not there counts as gone, whatever words the provider uses', () => {
  it('a delete refused with an error the classifier does not know as "missing" still recovers the claim, once the directory lists as gone', async () => {
    const { fileSystem, entry, filePath, original, publish, pinning, theirs } = await stalledPin();
    const remove = fileSystem.delete.bind(fileSystem);
    jest.spyOn(fileSystem, 'delete').mockImplementation(async (target, options) => {
      if (target.includes('.staging-')) {
        // As VS Code's file service words a missing path; the staging is really cleared first.
        await remove(target, options).catch(() => undefined);
        throw new Error(`Unable to delete nonexistent file '${target}'`);
      }
      return remove(target, options);
    });

    expect(await theirs.store.read(entry.memory.id)).toMatchObject({ kind: 'memory', entry: { memory: { pinned: false } } });
    publish.open();

    expect(await pinning).toEqual({ kind: 'failed' });
    expect(text(fileSystem.files.get(filePath))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });
});

describe('a staging directory that cannot be listed is gone only when it does not stat either (#396 P3-1)', () => {
  it('delete and listing both refused (EACCES, EPERM), the directory still standing: the claim stays and the memory is busy; once they clear, it recovers', async () => {
    const { fileSystem, entry, filePath, original, publish, pinning, theirs } = await stalledPin();
    const refused = { on: true };
    const staging = (target: string) => refused.on && target.includes('.staging-a3');
    const [remove, list, stat] = [fileSystem.delete.bind(fileSystem), fileSystem.readDirectory.bind(fileSystem), fileSystem.stat.bind(fileSystem)];
    jest.spyOn(fileSystem, 'delete').mockImplementation(async (target, options) => {
      if (staging(target)) {
        throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
      }
      return remove(target, options);
    });
    jest.spyOn(fileSystem, 'readDirectory').mockImplementation(async (target) => {
      if (staging(target)) {
        throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
      }
      return list(target);
    });
    // As a real file system does, a directory that stands stats; the memory one knows only files.
    jest.spyOn(fileSystem, 'stat').mockImplementation(async (target) => {
      const holds = [...fileSystem.files.keys()].some((file) => file.startsWith(`${target}/`));
      return holds && target.includes('.staging-') ? { type: FileType.Directory, ctime: 0, mtime: 0, size: 0 } : stat(target);
    });

    expect(await theirs.store.read(entry.memory.id)).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(filePath)).toBe(false);
    expect([...fileSystem.files.keys()].filter((file) => file.includes('.staging-a3'))).toHaveLength(1);
    expect(theirs.lines).toContain('[ProjectMemoryStore] A stalled rewrite\'s staging beside a memory file could not be cleared (EACCES); its claim is left as it is.');
    refused.on = false;
    expect(await theirs.store.read(entry.memory.id)).toMatchObject({ kind: 'memory', entry: { memory: { pinned: false } } });
    publish.open();

    expect(await pinning).toEqual({ kind: 'failed' });
    expect(text(fileSystem.files.get(filePath))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([entry.fileName]);
  });
});
