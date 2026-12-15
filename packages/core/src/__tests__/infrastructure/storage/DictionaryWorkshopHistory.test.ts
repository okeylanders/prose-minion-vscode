import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { createFakeWorkspace } from '@/__tests__/mocks/platform';
import { DictionaryHistoryStore } from '@/infrastructure/storage/DictionaryHistoryStore';
import { decodeDictionaryHistoryFile } from '@/infrastructure/storage/dictionaryHistoryCodec';

const file = '/novel/prose-minion/history/dictionary.json';
const legacy = {
  id: 'earlier', createdAt: '2026-10-12T02:01:00.000Z', modelIds: ['reader'], toolName: 'dictionary_lookup',
  request: { mode: 'standard' as const, word: 'spoon', context: '', includeEncyclopedia: false, includePalettes: false },
  result: 'A utensil.'
};
const input = { ...legacy, origin: 'workshop' as const, result: 'A silent rabbit.' };

function fixture() {
  const fs = new MemoryFileSystem();
  const appendLine = jest.fn();
  const folders = [{ name: 'novel', path: '/novel' }];
  const workspace = createFakeWorkspace({ workspaceFolders: () => folders });
  const open = () => new DictionaryHistoryStore(fs, workspace, { appendLine, show: jest.fn(), clear: jest.fn() });
  return { fs, appendLine, open, folders };
}

describe('Workshop dictionary reads and paid history', () => {
  it('keeps pre-field records and Workshop origin through copy, reload, search, delete and summary', async () => {
    const { fs, open } = fixture();
    fs.setJson(file, { formatVersion: 1, entries: [legacy] });
    const ledger = open();
    const changed = jest.fn();
    ledger.onDidChange(changed);
    const entry = await ledger.record(input);
    expect(entry.origin).toBe('workshop');
    expect(changed).toHaveBeenCalledTimes(1);
    const reload = open();
    reload.onDidChange(changed);
    const snapshot = await reload.snapshot('inspect');
    expect(snapshot.entries.map(row => row.origin)).toEqual(['workshop', undefined]);
    expect(await reload.get(legacy.id, 'inspect')).toEqual(legacy);
    expect((await reload.get(entry.id, 'inspect'))?.origin).toBe('workshop');
    expect((await reload.searchDefinitions('rabbit', 'inspect')).matches.map(hit => hit.id)).toEqual([entry.id]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await reload.delete(legacy.id)).toBe(true);
    expect(await open().get(entry.id, 'inspect')).toEqual(entry);
    expect(await open().get(legacy.id, 'inspect')).toBeUndefined();
    expect(decodeDictionaryHistoryFile(JSON.stringify({ formatVersion: 1, entries: [{ ...legacy, origin: 'untrusted' }, entry] })))
      .toEqual({ kind: 'ok', dropped: 1, entries: [entry] });
  });

  it('leaves bad history untouched through every private read and reserves recovery for a later mutation', async () => {
    const { fs, open, appendLine } = fixture();
    const original = Buffer.from('{"sentinel_private_words":');
    fs.files.set(file, original);
    const ledger = open();
    const changed = jest.fn();
    ledger.onDidChange(changed);
    await expect(ledger.snapshot('inspect')).rejects.toThrow('unavailable');
    await expect(ledger.get(legacy.id, 'inspect')).rejects.toThrow('unavailable');
    await expect(ledger.searchDefinitions('rabbit', 'inspect')).rejects.toThrow('unavailable');
    expect(changed).not.toHaveBeenCalled();
    expect(fs.renameCalls).toHaveLength(0);
    expect(fs.files).toEqual(new Map([[file, original]]));
    expect(JSON.stringify(appendLine.mock.calls)).not.toContain('sentinel');
    const saved = await ledger.record(input);
    expect(fs.renameCalls[0]).toMatchObject({ fromPath: file, overwrite: false });
    expect(fs.files.get(fs.renameCalls[0].toPath)).toEqual(original);
    expect(await open().get(saved.id, 'inspect')).toEqual(saved);
  });

  it.each(['new root', 'second root', 'while staging'])('cannot write Workshop entries to the previous project after %s', async kind => {
    const { fs, open, folders } = fixture();
    const ledger = open();
    fs.setJson(file, { formatVersion: 1, entries: [legacy] });
    await ledger.snapshot('inspect');
    const before = new Map(fs.files);
    const changed = jest.fn();
    ledger.onDidChange(changed);
    const move = () => { folders[0].path = '/other'; };
    if (kind === 'while staging') {
      const write = fs.writeFile.bind(fs);
      jest.spyOn(fs, 'writeFile').mockImplementationOnce(async (name, bytes) => {
        await write(name, bytes);
        move();
      });
    } else if (kind === 'new root') { move(); }
    else { folders.push({ name: 'elsewhere', path: '/other' }); }
    await expect(ledger.record(input)).rejects.toThrow('unavailable');
    expect(fs.files).toEqual(before);
    expect(changed).not.toHaveBeenCalled();
  });

  it('does not leak read or write errors and cannot show a stale workspace’s entries', async () => {
    const { fs, open, appendLine, folders } = fixture();
    const ledger = open();
    const error = Object.assign(new Error('EACCES /private/not found/hidden'), { code: 'EACCES' });
    jest.spyOn(fs, 'readFile').mockRejectedValueOnce(error);
    await expect(ledger.snapshot('inspect')).rejects.toThrow('unavailable');
    jest.spyOn(fs, 'writeFile').mockRejectedValueOnce(error);
    const saved = await ledger.record(input);
    expect(await ledger.get(saved.id, 'inspect')).toEqual(saved);
    expect(JSON.stringify(appendLine.mock.calls)).not.toMatch(/private|hidden|silent rabbit/);
    folders[0].path = '/elsewhere';
    await expect(ledger.snapshot('inspect')).rejects.toThrow('unavailable');
  });
});
