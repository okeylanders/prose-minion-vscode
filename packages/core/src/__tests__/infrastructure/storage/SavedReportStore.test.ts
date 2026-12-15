import * as path from 'node:path';
import { SavedReportFileSystem as ReportsDisk } from '@/__tests__/mocks/SavedReportFileSystem';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { decodeSavedReport, encodeSavedReport, MAX_REPORT_BYTES, reportDigest, type SavedReportDraft } from '@/infrastructure/storage/SavedReportCodec';

const file = '/novel/chapters/alice.md';
const firstId = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const encoder = new TextEncoder();

function draft(): SavedReportDraft {
  return {
    toolId: 'fresh', origin: 'assistant', model: { requestedModelId: 'reader', servedModelIds: ['reader'] },
    createdAt: '2026-12-15T00:00:00.000Z', sha256: reportDigest('Alice'), markdown: 'Alice reads {"a":1}.',
    usage: { promptTokens: 4, completionTokens: 2, totalTokens: 6 }, costUsd: 0
  };
}

function setup(roots = ['/novel'], disk = new ReportsDisk(), ids?: string[]) {
  const log = { appendLine: jest.fn() };
  const store = new SavedReportStore(disk, { workspaceFolders: () => roots.map(root => ({ path: root, name: root })) },
    log, ids ? () => ids.shift()! : undefined);
  const target = store.address(file)!;
  return { disk, roots, store, target, log };
}

describe('Format 1', () => {
  const record = { ...draft(), id: firstId };
  const source = 'chapters/alice.md';
  const json = JSON.stringify({ formatVersion: 1, relativePath: source, ...record });
  it('round-trips every field and preserves reported zero cost', () => {
    const bytes = encodeSavedReport(record, source)!;
    expect(decodeSavedReport(bytes, source, firstId)).toEqual(record);
    expect(decodeSavedReport(bytes, 'other/alice.md', firstId)).toBeUndefined();
    expect(decodeSavedReport(bytes, source, otherId)).toBeUndefined();
    expect(decodeSavedReport(new Uint8Array([255]), source, firstId)).toBeUndefined();
  });
  it.each([
    { formatVersion: 2 }, { id: '../outside' }, { relativePath: '../alice.md' }, { origin: 'outside' },
    { selection: { startLine: 2, endLine: 1, startCharacter: 0, length: 1 } },
    { selection: { startLine: 1, endLine: 1, startCharacter: -1, length: 1 } },
    { model: { ...record.model, extra: 1 } }, { model: { ...record.model, servedModelIds: [2] } },
    { usage: { ...record.usage, requestCount: 0 } }, { costUsd: -1 }, { toolId: 'measure' },
    { unsaved: false }, { unsaved: 'true' }, { markdown: ' ' }, { extra: true }, { sha256: 'wrong' }, { createdAt: 'yesterday' }
  ])('rejects malformed or additional fields, case %#', change => {
    expect(decodeSavedReport(encoder.encode(JSON.stringify({ ...JSON.parse(json), ...change })), source, firstId)).toBeUndefined();
  });
  it('rejects equivalent escaped duplicate keys, including nested fields', () => {
    for (const altered of [json.replace('{"formatVersion"', '{"formatVersion":1,"formatVersion"'),
      json.replace('"model":{', '"model":{"requestedModel\\u0049d":"reader",')]) {
      expect(decodeSavedReport(encoder.encode(altered), source, firstId)).toBeUndefined();
    }
  });
});

describe('SavedReportStore', () => {
  it('never accepts a session address or a result from another window with the same folders', async () => {
    const first = setup([]);
    const second = setup([]);
    expect(await first.store.save(first.target, draft())).toMatchObject({ kind: 'session' });
    expect(await second.store.list(first.target)).toBeUndefined();
    expect(await second.store.save(first.target, draft())).toMatchObject({ kind: 'withdrawn' });
    expect((await second.store.list(second.target))?.entries).toEqual([]);
  });

  it('uses the verified listing spelling for the hash and keeps distinct names distinct', async () => {
    const disk = new ReportsDisk();
    Object.assign(disk, { reportSourceSpelling: (_root: string, name: string) =>
      name.endsWith('alice.md') ? '/novel/Chapters/Alice.md' : name });
    const { store, target } = setup(['/novel'], disk);
    expect(target).toMatchObject({ relativePath: 'Chapters/Alice.md' });
    expect(await store.save(target, draft())).toMatchObject({ kind: 'saved' });
    expect((await store.list(store.address('/novel/Chapters/Alice.md')!))?.entries).toHaveLength(1);
    expect((await store.list(store.address('/novel/Chapters/ALICE.md')!))?.entries).toHaveLength(0);
  });

  it.each(['preparePrivateFile', 'publishExclusive'])('admits a provider without %s to session only', async missing => {
    const disk = new ReportsDisk();
    Object.assign(disk, { [missing]: undefined });
    const { store, target } = setup(['/novel'], disk);
    expect(target).toMatchObject({ kind: 'session', reason: 'provider' });
    expect(store.durability).toBe('session');
    expect(await store.save(target, draft())).toMatchObject({ kind: 'session' });
    expect(disk.files.size).toBe(0);
  });

  it('keeps each simultaneous version, isolates same basenames and reopens after restart', async () => {
    const { store, disk, target } = setup();
    const second = setup(['/novel'], disk);
    const item = draft();
    const writes = [store.save(target, item), second.store.save(second.target, item)];
    item.markdown = 'changed';
    const results = await Promise.all(writes);
    expect(results.map(result => result.kind)).toEqual(['saved', 'saved']);
    const restarted = setup(['/novel'], disk);
    const rows = (await restarted.store.list(restarted.target))!.entries;
    expect(rows).toHaveLength(2);
    expect(rows[0].id).not.toBe(rows[1].id);
    expect((await store.get(target, rows[0].id))?.report.markdown).toBe(draft().markdown);
    expect(await store.list(store.address('/novel/other/alice.md')!)).toEqual({ entries: [], unreadable: 0, recoveryNeeded: 0 });
    expect(await store.delete(target, rows[0].id, rows[0].revision, () => true)).toBe(true);
    expect((await store.list(target))!.entries).toEqual([rows[1]]);
    expect(disk.files.size).toBe(1);
  });

  it('keeps unreadable versions intact on collision and quarantines them in place', async () => {
    const { store, target, disk } = setup(['/novel'], new ReportsDisk(), [firstId, firstId, otherId]);
    await store.save(target, draft());
    const filename = [...disk.files.keys()][0];
    const old = (await store.list(target))!.entries[0];
    const corrupt = encoder.encode('Alice cannot read this');
    disk.files.set(filename, corrupt);
    expect(await store.save(target, draft())).toEqual({ kind: 'saved', id: otherId });
    expect(await store.delete(target, old.id, old.revision, () => true)).toBe(false);
    expect(await store.list(target)).toMatchObject({ unreadable: 1, entries: [{ id: otherId }] });
    expect(disk.files.get(filename)).toEqual(corrupt);
    expect(disk.files.size).toBe(2);
  });

  it.each([[], ['/novel', '/other']])('isolates session-only reports without disk I/O (case %#)', async (...roots) => {
    const { store, target, disk } = setup(roots);
    const elsewhere = store.address('/other/chapters/alice.md')!;
    expect(target.kind).toBe('session');
    await store.save(target, draft());
    const { id, revision } = (await store.list(target))!.entries[0];
    expect(await store.get(elsewhere, id)).toBeUndefined();
    expect(await store.delete(elsewhere, id, revision, () => true)).toBe(false);
    expect((await store.get(target, id))?.report).toEqual({ id, ...draft() });
    expect(await store.delete(target, id, revision, () => true)).toBe(true);
    await store.save(target, draft());
    await store.shutDown();
    expect(await store.list(target)).toBeUndefined();
    expect(disk.files.size).toBe(0);
    expect(disk.readFileCalls).toEqual([]);
  });

  it('withdraws if the workspace changes after staging and refuses a linked parent', async () => {
    const { roots, store, target, disk } = setup();
    const write = disk.writeFile.bind(disk);
    jest.spyOn(disk, 'writeFile').mockImplementationOnce(async (...args) => { await write(...args); roots.push('/other'); });
    expect(await store.save(target, draft())).toEqual({ kind: 'withdrawn' });
    expect(disk.files.size).toBe(0);
    roots.pop();
    disk.link = path.join('/novel', 'prose-minion');
    expect(await store.save(target, draft())).toEqual({ kind: 'failed' });
    expect(await store.list(target)).toBeUndefined();
  });

  it('never publishes or deletes bytes another writer substituted at the stage', async () => {
    const { store, disk, target } = setup();
    const substitute = encoder.encode('Alice changed the stage.');
    jest.spyOn(disk, 'writeFile').mockImplementationOnce(async name => { disk.files.set(name, substitute); });
    expect(await store.save(target, draft())).toEqual({ kind: 'failed' });
    expect((await store.list(target))?.entries).toHaveLength(0);
    expect([...disk.files.values()]).toEqual([substitute]);
  });

  it('refuses a competitor that arrives during delete', async () => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    const prepare = disk.preparePrivateFile.bind(disk);
    jest.spyOn(disk, 'preparePrivateFile').mockImplementationOnce(async (...args) => {
      const operation = await prepare(...args);
      disk.files.set(args[0], encoder.encode('Alice moved'));
      return operation;
    });
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect([...disk.files.values()]).toEqual([encoder.encode('Alice moved')]);
  });

  it('does not mistake a permission error with a missing-looking path for an empty list', async () => {
    const { store, disk, target } = setup();
    const stat = disk.stat.bind(disk);
    jest.spyOn(disk, 'stat').mockImplementation(async name => {
      if (name === '/novel') { return stat(name); }
      throw Object.assign(new Error('/novel/not found'), { code: 'EACCES' });
    });
    expect(await store.list(target)).toBeUndefined();
    expect(await store.save(target, draft())).toEqual({ kind: 'failed' });
    expect(disk.dirs.size).toBe(1);
  });

  it('refuses a symlinked workspace root even if its children are regular', async () => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    disk.link = '/novel';
    expect(await store.save(target, draft())).toEqual({ kind: 'failed' });
    expect(await store.list(target)).toBeUndefined();
    expect(await store.get(target, row.id)).toBeUndefined();
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect(disk.files.size).toBe(1);
  });

  it.each([-1, NaN, Infinity, 0.5, 1])('refuses an invalid or inaccurate byte count %s before open and delete', async size => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    const stat = disk.stat.bind(disk);
    jest.spyOn(disk, 'stat').mockImplementation(async name => {
      const result = await stat(name);
      return name.endsWith('.json') ? { ...result, size } : result;
    });
    expect(await store.get(target, row.id)).toBeUndefined();
    expect(await store.list(target)).toMatchObject({ unreadable: 1, entries: [] });
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect(disk.files.size).toBe(1);
  });

  it('refuses an oversized disk record before reading, decoding or claiming it', async () => {
    expect(MAX_REPORT_BYTES).toBe(16 * 1024 * 1024);
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    const name = [...disk.files.keys()][0];
    const stat = disk.stat.bind(disk);
    jest.spyOn(disk, 'stat').mockImplementation(async path => {
      const value = await stat(path);
      return path === name ? { ...value, size: MAX_REPORT_BYTES + 1 } : value;
    });
    const prepare = jest.spyOn(disk, 'preparePrivateFile');
    disk.readFileCalls.length = 0;
    expect(await store.list(target)).toMatchObject({ entries: [], unreadable: 1 });
    expect(await store.get(target, row.id)).toBeUndefined();
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect(disk.readFileCalls).toEqual([]);
    expect(prepare).not.toHaveBeenCalled();
    expect(disk.files.has(name)).toBe(true);
  });

  it('refuses a short read hiding trailing bytes from the decoder', async () => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    const [name, bytes] = [...disk.files.entries()][0];
    disk.files.set(name, new Uint8Array([...bytes, 1]));
    jest.spyOn(disk, 'readFile').mockResolvedValue(bytes);
    expect(await store.get(target, row.id)).toBeUndefined();
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect(disk.files.size).toBe(1);
  });

  it('surfaces a blocked recovery without opening or discarding a private claim', async () => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const name = [...disk.files.keys()][0];
    const claim = path.join(path.dirname(name), '.claim-' + path.basename(name) + '-' + otherId, 'entry');
    disk.files.set(claim, encoder.encode('Alice changed'));
    disk.listsFolders = true;
    expect(await store.list(target)).toMatchObject({ recoveryNeeded: 1, unreadable: 0 });
    expect(disk.readFileCalls).not.toContain(claim);
    expect(disk.files.has(claim)).toBe(true);
  });

  it('withdraws across A → B → A while a save is staged', async () => {
    const { store, roots, disk, target } = setup();
    const prepare = disk.preparePrivateFile.bind(disk);
    jest.spyOn(disk, 'preparePrivateFile').mockImplementationOnce(async (...args) => {
      const stage = await prepare(...args);
      roots.push('/other');
      store.workspaceChanged();
      roots.pop();
      store.workspaceChanged();
      return stage;
    });
    expect(await store.save(target, draft())).toEqual({ kind: 'withdrawn' });
    expect(disk.files.size).toBe(0);
    expect(await store.save(store.address(file)!, draft())).toMatchObject({ kind: 'saved' });
  });

  it('contains staging and commit faults, redacts paths and drains all accepted saves', async () => {
    const { store, target, disk, log } = setup();
    jest.spyOn(disk, 'writeFile').mockRejectedValueOnce(new Error('Alice ' + file));
    const prepare = disk.preparePrivateFile.bind(disk);
    jest.spyOn(disk, 'preparePrivateFile').mockImplementationOnce(prepare).mockImplementationOnce(async (...args) => {
      const stage = await prepare(...args);
      return { ...stage, commit: () => { throw new Error('Alice ' + file); } };
    });
    const pending = [store.save(target, draft()), store.save(target, draft()), store.save(target, draft())];
    await store.shutDown();
    expect((await Promise.all(pending)).map(it => it.kind)).toEqual(['failed', 'failed', 'saved']);
    expect(disk.files.size).toBe(1);
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/Alice|novel|chapters|alice/);
  });
});
