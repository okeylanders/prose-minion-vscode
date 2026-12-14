/**
 * The session index backfill and index freshness (ADR 2026-10-05, amendment
 * 2026-12-09 B1–B8), over the real store and an in-memory file system.
 */
import { createHash } from 'crypto';
import { isNamedSessionFileName } from '@/application/services/workshop/WorkshopRoomSlot';
import { WORKSHOP_SESSION_STORE_LIMITS, WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import {
  WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS,
  WorkshopSessionIndexBackfill
} from '@/infrastructure/storage/WorkshopSessionIndexBackfill';
import { buildWorkshopSessionSearchIndexV1, parseWorkshopSessionSearchIndexV1, workshopSessionSearchIndexFileName } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { RECALL_ROOT, RECALL_WORKSPACE, recallLog, recallSession } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';

const DIRECTORY = `${RECALL_ROOT}/prose-minion/sessions`;
const decoder = new TextDecoder();
const encoder = new TextEncoder();

function folder() {
  const fs = new MemoryFileSystem();
  const log = recallLog();
  let clock = Date.parse('2026-01-01T00:00:00.000Z');
  const store = new WorkshopSessionStore(fs, RECALL_WORKSPACE, log, () => new Date(clock += 60_000), WORKSHOP_SESSION_STORE_LIMITS);
  const indexPath = (fileName: string) => `${DIRECTORY}/${workshopSessionSearchIndexFileName(fileName)}`;
  /**
   * A real save, then its index taken away ('none') or made one from before
   * indexes named their source ('unverified'). Later saves have later names.
   */
  const legacy = async (id: string, index: 'none' | 'unverified' | 'fresh' = 'none') => {
    const saved = await store.saveNamed(recallSession({ sessionId: id, title: `Alice ${id}`, turns: [] }));
    const file = `${DIRECTORY}/${saved.fileName}`;
    if (index === 'none') { fs.files.delete(indexPath(saved.fileName)); }
    if (index === 'unverified') {
      const { source: _source, ...rest } = JSON.parse(decoder.decode(fs.files.get(indexPath(saved.fileName))!)) as Record<string, unknown>;
      fs.files.set(indexPath(saved.fileName), encoder.encode(JSON.stringify(rest)));
    }
    return { file, fileName: saved.fileName };
  };
  /** Rewrite a session file's text without the lock, as a sync would. */
  const replace = (file: string, edit: (text: string) => string) => fs.files.set(file, encoder.encode(edit(decoder.decode(fs.files.get(file)!))));
  const indexOf = (fileName: string) => {
    const bytes = fs.files.get(indexPath(fileName));
    return bytes && parseWorkshopSessionSearchIndexV1(JSON.parse(decoder.decode(bytes)), fileName);
  };
  const backfill = (limits: Partial<typeof WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS> = {}) =>
    new WorkshopSessionIndexBackfill(store.indexBackfillPort(), log, { ...WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS, ...limits });
  return { fs, log, store, legacy, replace, indexPath, indexOf, backfill };
}

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

afterEach(() => jest.restoreAllMocks());

describe('an index names the bytes it describes (B2)', () => {
  it('saves record the committed bytes as the index source', async () => {
    const { fs, store, indexOf } = folder();
    const saved = await store.saveNamed(recallSession({ sessionId: 'alice', title: 'Alice', turns: [] }));
    const bytes = fs.files.get(`${DIRECTORY}/${saved.fileName}`)!;
    expect(indexOf(saved.fileName)?.source).toEqual({ bytes: bytes.byteLength, sha256: sha(bytes) });

    const read = (await store.readNamed('alice'))!;
    await store.updateNamed('alice', { ...read, title: 'Alice, again' }, read);
    const updated = fs.files.get(`${DIRECTORY}/${saved.fileName}`)!;
    expect(indexOf(saved.fileName)?.source).toEqual({ bytes: updated.byteLength, sha256: sha(updated) });
  });

  it('reads an index from before its source as unverified, and refuses a malformed source', () => {
    const session = recallSession({ sessionId: 'alice', turns: [] });
    const old = buildWorkshopSessionSearchIndexV1(session, 'alice.json');
    expect(parseWorkshopSessionSearchIndexV1(JSON.parse(JSON.stringify(old)), 'alice.json').source).toBeUndefined();
    expect(() => parseWorkshopSessionSearchIndexV1({ ...old, source: { bytes: 1, sha256: 'nope' } }, 'alice.json')).toThrow(/source/);
    expect(() => parseWorkshopSessionSearchIndexV1({ ...old, source: { bytes: 1, sha256: 'a'.repeat(64), extra: 1 } }, 'alice.json')).toThrow();
  });

  it('never lets a stale index list, rule out or vouch for a file a sync replaced', async () => {
    const { store, legacy, replace } = folder();
    const row = await legacy('alice', 'fresh');
    // A git sync replaces the file without the lock: another session id, a different length.
    replace(row.file, text => text.replace(/"alice"/g, '"rabbit-from-the-sync"'));
    expect((await store.list()).sessions.map(listed => listed.sessionId)).toEqual(['rabbit-from-the-sync']);
    expect((await store.readNamed('rabbit-from-the-sync'))?.sessionId).toBe('rabbit-from-the-sync');
  });

  it('reads the files an unverified index ruled out before an exact read answers missing', async () => {
    const { store, legacy, replace } = folder();
    const row = await legacy('alice', 'unverified');
    // A same-length swap the old index cannot see: the file now holds another id.
    replace(row.file, text => text.replace(/"alice"/g, '"mouse"'));
    expect((await store.readNamed('mouse'))?.sessionId).toBe('mouse');
  });
});

describe('the backfill (B3–B5)', () => {
  it.each(['fresh', 'unreadable'] as const)('finishes a directory of 6,001 %s sessions without cycling through earlier batches', async kind => {
    const bytes = encoder.encode('session');
    const sha256 = sha(bytes);
    const files = Array.from({ length: 6_001 }, (_, i) => ({
      fileName: `${i}.json`, size: bytes.length, mtime: 1, state: 'fresh' as const, sha256
    }));
    const read = jest.fn(async () => kind === 'fresh'
      ? { kind: 'read' as const, bytes, size: bytes.length, mtime: 1 }
      : { kind: 'unreadable' as const });
    const filesPerRun = 1_000;
    const runner = new WorkshopSessionIndexBackfill({
      folder: () => DIRECTORY, files: async () => files, read, stat: jest.fn(), rebuild: jest.fn()
    }, recallLog(), { ...WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS, filesPerRun });
    try {
      for (let batch = 0; batch < Math.ceil(files.length / filesPerRun); batch++) {
        await runner.runOnce();
      }
      expect(runner.status()).toEqual({ pending: false, unindexable: kind === 'fresh' ? 0 : files.length });
      await runner.runOnce();
      expect(read).toHaveBeenCalledTimes(files.length);
    } finally {
      await runner.shutDown();
    }
  });

  it('forgets a terminal revision when its file disappears or the workspace changes', async () => {
    const { legacy, store, log } = folder();
    await legacy('alice');
    const port = store.indexBackfillPort();
    const files = await port.files();
    let listed = files;
    let directory = DIRECTORY;
    const read = jest.fn(async () => ({ kind: 'unreadable' as const }));
    const runner = new WorkshopSessionIndexBackfill({
      ...port, folder: () => directory, files: async () => listed, read
    }, log);
    await runner.runOnce();
    listed = [];
    await runner.runOnce();
    expect(runner.status().unindexable).toBe(0);
    listed = files;
    await runner.runOnce();
    expect(read).toHaveBeenCalledTimes(2);
    directory = '/another/project';
    await runner.runOnce();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('indexes missing, unreadable and stale first, newest name first, then upgrades unverified ones, within its budget', async () => {
    const { fs, legacy, replace, indexPath, indexOf, backfill } = folder();
    const fresh = await legacy('z', 'fresh');
    const freshIndex = fs.files.get(indexPath(fresh.fileName));
    const unverified = await legacy('a', 'unverified');
    const missing = await legacy('b');
    const corrupt = await legacy('c', 'fresh');
    fs.files.set(indexPath(corrupt.fileName), encoder.encode('{ not an index'));
    const stale = await legacy('d', 'fresh');
    replace(stale.file, text => text.replace('"Alice d"', '"Alice d, after a sync"'));
    const reads = jest.spyOn(fs, 'readFile');

    const runner = backfill({ filesPerRun: 2 });
    await runner.runOnce();
    const sessionReads = reads.mock.calls.map(([file]) => String(file)).filter(file => !file.endsWith('.summary.json'));
    // The stale save (newest name) and the corrupt index come first; the missing one waits for the next run.
    expect(sessionReads).toEqual([stale.file, corrupt.file]);
    expect(indexOf(corrupt.fileName)?.source).toBeDefined();
    expect(indexOf(stale.fileName)?.title).toBe('Alice d, after a sync');
    expect(indexOf(missing.fileName)).toBeUndefined();

    await runner.runOnce();
    expect(indexOf(missing.fileName)?.source).toBeDefined();
    expect(indexOf(unverified.fileName)?.source).toBeDefined();
    // The legacy-overflow note's third test: in a mixed folder only what needs an index gets one.
    await runner.runOnce();
    await runner.shutDown();
    expect(fs.files.get(indexPath(fresh.fileName))).toBe(freshIndex);
  });

  it('counts a file it cannot index, stops retrying it, and tries again once it changes', async () => {
    const { fs, legacy, backfill } = folder();
    const broken = await legacy('alice');
    const good = fs.files.get(broken.file)!;
    fs.files.set(broken.file, encoder.encode('{"schemaVersion": 2, "broken'));
    const runner = backfill();
    await runner.runOnce();
    expect(runner.status()).toEqual({ pending: false, unindexable: 1 });
    const reads = jest.spyOn(fs, 'readFile');
    await runner.runOnce();
    expect(reads.mock.calls.filter(([file]) => file === broken.file)).toHaveLength(0);

    fs.files.set(broken.file, good);
    await runner.runOnce();
    expect(runner.status()).toEqual({ pending: false, unindexable: 0 });
  });

  // PR #443 release review P2-1: a refused write once rescheduled every 5 s, forever, each time an unhandled rejection.
  it('in a read-only sessions folder, never rejects or reschedules: each refused file is terminal, one a run, logged by kind', async () => {
    const { fs, legacy, store, log } = folder();
    const older = await legacy('alice-older');
    const newer = await legacy('alice-newer');
    jest.spyOn(fs, 'writeFile').mockImplementation(async () => {
      throw Object.assign(new Error(`EACCES: permission denied, open '${DIRECTORY}/alice-newer.summary.json'`), { code: 'EACCES' });
    });
    const scheduled: number[] = [];
    const runner = new WorkshopSessionIndexBackfill(store.indexBackfillPort(), log, WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS, {
      set: (_run, ms) => { scheduled.push(ms); return 0 as unknown as ReturnType<typeof setTimeout>; },
      clear: () => undefined
    });

    await expect(runner.runOnce()).resolves.toBeUndefined();
    expect(runner.status()).toEqual({ pending: false, unindexable: 1 });
    expect(scheduled).toEqual([]);
    const lines = log.appendLine.mock.calls.map(([line]) => String(line)).filter(line => line.includes('WorkshopSessionIndexBackfill'));
    expect(lines.at(-1)).toMatch(/handled=1 written=0 .*failed=1 failures=write:EACCES /);
    for (const line of lines) { expect(line).not.toMatch(/alice|summary\.json|permission/i); }

    // The next ask tries the next file once, and then nothing is left to try.
    await runner.runOnce();
    expect(runner.status()).toEqual({ pending: false, unindexable: 2 });
    const writes = (fs.writeFile as jest.Mock).mock.calls.length;
    await runner.runOnce();
    expect((fs.writeFile as jest.Mock).mock.calls.length).toBe(writes);
    expect(scheduled).toEqual([]);
    expect([older.fileName, newer.fileName]).toHaveLength(2);
  });

  it('treats a read or stat that throws as that file terminal for its revision, and goes on to the next', async () => {
    const { legacy, store, log, indexOf } = folder();
    const first = await legacy('alice-first');
    const second = await legacy('alice-second');
    const port = store.indexBackfillPort();
    const runner = new WorkshopSessionIndexBackfill({
      ...port,
      read: async (fileName) => {
        if (fileName === second.fileName) { throw new Error('EIO'); }
        return port.read(fileName);
      }
    }, log);
    await expect(runner.runOnce()).resolves.toBeUndefined();
    expect(runner.status()).toEqual({ pending: false, unindexable: 1 });
    expect(indexOf(first.fileName)?.source).toBeDefined();
    expect(indexOf(second.fileName)).toBeUndefined();
  });

  // PR #443 release review P2-2: an ask during the walk once kept `pending` true, so "couldn't be read" never showed.
  it('reads as not pending once only terminal files are left, whatever asks arrive', async () => {
    const { fs, legacy, backfill } = folder();
    const broken = await legacy('alice');
    fs.files.set(broken.file, encoder.encode('{"schemaVersion": 2, "broken'));
    const runner = backfill();
    runner.ask();
    expect(runner.status().pending).toBe(true);
    await runner.runOnce();
    runner.ask();
    expect(runner.status()).toEqual({ pending: false, unindexable: 1 });
    await runner.shutDown();
  });

  it('writes nothing for a file replaced between its read and its write, and indexes the new bytes next run', async () => {
    const { fs, legacy, replace, indexOf, backfill } = folder();
    const row = await legacy('alice');
    const read = fs.readFile.bind(fs);
    let replaced = false;
    jest.spyOn(fs, 'readFile').mockImplementation(async (file: string) => {
      const bytes = await read(file);
      if (file === row.file && !replaced) {
        replaced = true;
        // The synthetic external replacement (B4): no lock, new bytes, a new length.
        replace(row.file, text => text.replace('"Alice alice"', '"Alice, synced in mid-read"'));
      }
      return bytes;
    });
    const runner = backfill();
    await runner.runOnce();
    expect(indexOf(row.fileName)).toBeUndefined();
    expect(runner.status().pending).toBe(true);
    await runner.runOnce();
    expect(indexOf(row.fileName)?.title).toBe('Alice, synced in mid-read');
    expect(indexOf(row.fileName)?.source?.bytes).toBe(fs.files.get(row.file)!.byteLength);
    await runner.shutDown();
  });

  it('catches a same-length replacement in its verification pass, once per window', async () => {
    const { fs, store, indexOf, backfill } = folder();
    const saved = await store.saveNamed(recallSession({ sessionId: 'alice', title: 'Alice', turns: [] }));
    const file = `${DIRECTORY}/${saved.fileName}`;
    const original = decoder.decode(fs.files.get(file)!);
    // Same length, other bytes: the size check cannot see it.
    fs.files.set(file, encoder.encode(original.replace('"title": "Alice"', '"title": "Alicf"')));
    expect(fs.files.get(file)!.byteLength).toBe(original.length);
    const runner = backfill();
    await runner.runOnce();
    expect(indexOf(saved.fileName)?.title).toBe('Alicf');
    const reads = jest.spyOn(fs, 'readFile');
    await runner.runOnce();
    expect(reads.mock.calls.filter(([path]) => path === file)).toHaveLength(0);
  });

  it('takes no lock and writes only index files, so a named save beside it never meets one', async () => {
    const { fs, store, legacy, backfill } = folder();
    await legacy('alice');
    await store.saveNamed(recallSession({ sessionId: 'rabbit', title: 'Rabbit', turns: [] }));
    const writes = jest.spyOn(fs, 'writeFile');
    const renames = jest.spyOn(fs, 'rename');
    const run = backfill().runOnce();
    const read = (await store.readNamed('rabbit'))!;
    await expect(store.updateNamed('rabbit', { ...read, title: 'Rabbit, saved during the backfill' }, read)).resolves.toBeDefined();
    await run;
    const touched = [...writes.mock.calls.map(([file]) => String(file)), ...renames.mock.calls.map(([, to]) => String(to))]
      .filter(file => !file.includes('.lock') && !file.includes('/.'));
    for (const file of touched) {
      const name = file.split('/').pop()!;
      // Every name the backfill writes fails the watcher's session-file rule (lane B's D9).
      if (name.endsWith('.summary.json')) { expect(isNamedSessionFileName(name)).toBe(false); }
    }
    expect([...fs.files.keys()].some(key => key.includes('.lock/'))).toBe(false);
  });

  it('stops at its next check when shut down, and when the workspace changes', async () => {
    const { legacy, indexOf, store, fs, log } = folder();
    const names: string[] = [];
    for (const id of ['a', 'b', 'c']) { names.push((await legacy(id)).fileName); }
    const port = store.indexBackfillPort();
    let folderName: string | undefined = DIRECTORY;
    const runner = new WorkshopSessionIndexBackfill({
      ...port,
      folder: () => folderName,
      read: async (fileName) => { const read = await port.read(fileName); folderName = undefined; return read; }
    }, log);
    await runner.runOnce();
    expect(names.filter(name => indexOf(name))).toEqual([]);

    folderName = DIRECTORY;
    const stopping = new WorkshopSessionIndexBackfill({ ...port, read: async (fileName) => { void stopping.shutDown(); return port.read(fileName); } }, log);
    await stopping.runOnce();
    expect(names.filter(name => indexOf(name))).toHaveLength(0);
    stopping.ask();
    expect(stopping.status().pending).toBe(false);
    expect(fs.files.size).toBeGreaterThan(0);
  });

  it('is asked by a listing that meets an index it needs to build, and logs no file name', async () => {
    const { store, legacy, log } = folder();
    await legacy('alice-in-a-titled-file');
    const ask = jest.fn();
    store.attachIndexBackfill({ ask, status: () => ({ pending: true, unindexable: 0 }) });
    await store.list();
    expect(ask).toHaveBeenCalled();

    await new WorkshopSessionIndexBackfill(store.indexBackfillPort(), log).runOnce();
    const lines = log.appendLine.mock.calls.map(([line]) => String(line)).filter(line => line.includes('WorkshopSessionIndexBackfill'));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) { expect(line).not.toMatch(/alice/i); }
  });

  it('drains at shutdown: the run in hand settles before shutDown resolves', async () => {
    const { legacy, store, log } = folder();
    await legacy('alice');
    const port = store.indexBackfillPort();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const runner = new WorkshopSessionIndexBackfill({ ...port, read: async (fileName) => { await gate; return port.read(fileName); } }, log);
    const run = runner.runOnce();
    let drained = false;
    const shut = runner.shutDown().then(() => { drained = true; });
    await Promise.resolve();
    expect(drained).toBe(false);
    release();
    await shut;
    await run;
    expect(drained).toBe(true);
  });
});
