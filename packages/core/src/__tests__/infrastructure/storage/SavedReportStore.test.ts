import * as path from 'node:path';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { FileType } from '@/platform';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { decodeSavedReport, encodeSavedReport, reportDigest, type SavedReportDraft } from '@/infrastructure/storage/SavedReportCodec';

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

class ReportsDisk extends MemoryFileSystem {
  readonly dirs = new Set<string>();
  link?: string;
  async createDirectory(name?: string): Promise<void> { if (name) { this.dirs.add(name); } }
  async stat(name: string) {
    return this.dirs.has(name)
      ? { type: name === this.link ? FileType.SymbolicLink : FileType.Directory, size: 0, mtime: 0, ctime: 0 }
      : super.stat(name);
  }
  async publishExclusive(from: string, to: string) {
    if (this.files.has(to)) { throw Object.assign(new Error('Alice collision'), { code: 'EEXIST' }); }
    this.files.set(to, this.files.get(from)!);
  }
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
    { markdown: ' ' }, { extra: true }, { sha256: 'wrong' }, { createdAt: 'yesterday' }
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
    expect(await store.list(store.address('/novel/other/alice.md')!)).toEqual({ entries: [], unreadable: 0 });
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

  it('restores a competitor found under a delete claim', async () => {
    const { store, disk, target } = setup();
    await store.save(target, draft());
    const row = (await store.list(target))!.entries[0];
    const move = disk.rename.bind(disk);
    jest.spyOn(disk, 'rename').mockImplementationOnce(async (from, to, options) => {
      disk.files.set(from, encoder.encode('Alice moved'));
      await move(from, to, options);
    });
    expect(await store.delete(target, row.id, row.revision, () => true)).toBe(false);
    expect([...disk.files.values()]).toEqual([encoder.encode('Alice moved')]);
  });

  it('contains staging and commit faults, redacts paths and drains all accepted saves', async () => {
    const { store, target, disk, log } = setup();
    jest.spyOn(disk, 'writeFile').mockRejectedValueOnce(new Error('Alice ' + file));
    jest.spyOn(disk, 'publishExclusive').mockRejectedValueOnce(new Error('Alice ' + file));
    const pending = [store.save(target, draft()), store.save(target, draft()), store.save(target, draft())];
    await store.shutDown();
    expect((await Promise.all(pending)).map(it => it.kind)).toEqual(['failed', 'failed', 'saved']);
    expect(disk.files.size).toBe(1);
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/Alice|novel|chapters|alice/);
  });
});
