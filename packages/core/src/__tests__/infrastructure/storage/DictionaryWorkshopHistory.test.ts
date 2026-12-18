import type { WorkspaceFolderInfo } from '@/platform';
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
  const folders: WorkspaceFolderInfo[] = [{ name: 'novel', path: '/novel' }];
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

  it.each(['memfs://one/novel', 'memfs:/novel', 'vscode-remote://wsl+book/novel'])(
    'keeps a virtual ledger in the window without touching the local namesake for %s', async providerRoot => {
      const { fs, open, folders, appendLine } = fixture();
      fs.setJson(file, { formatVersion: 1, entries: [legacy] });
      const before = new Map(fs.files);
      folders[0] = { ...folders[0], nonLocal: true, providerRoot };
      const ledger = open();
      expect(await ledger.get(legacy.id, 'inspect')).toBeUndefined();
      const saved = await ledger.record(input);
      expect((await ledger.snapshot('inspect')).durability).toEqual({ kind: 'session', reason: 'provider' });
      expect(await ledger.get(saved.id, 'inspect')).toEqual(saved);
      expect((await ledger.searchDefinitions('rabbit', 'inspect')).matches.map(hit => hit.id)).toEqual([saved.id]);
      expect(await open().get(saved.id, 'inspect')).toBeUndefined();
      expect(fs.readFileCalls).toEqual([]);
      expect(fs.renameCalls).toEqual([]);
      expect(fs.files).toEqual(before);
      expect(JSON.stringify(appendLine.mock.calls)).not.toContain(providerRoot);
    });

  it.each(['virtual', 'multi-root', 'local to virtual'])(
    'blocks lookups and writes on a stale %s store after a provider change without a path change', async mode => {
      const { fs, open, folders } = fixture();
      const first = { ...folders[0], nonLocal: true as const, providerRoot: 'memfs://one/novel' };
      if (mode !== 'local to virtual') { folders[0] = first; }
      if (mode === 'multi-root') { folders.push({ name: 'notes', path: '/notes' }); }
      const ledger = open();
      const saved = await ledger.record(input);
      const before = new Map(fs.files);
      const changed = jest.fn();
      ledger.onDidChange(changed);
      folders[0] = { ...first, providerRoot: 'memfs://two/novel' };
      await expect(ledger.get(saved.id, 'inspect')).rejects.toThrow('unavailable');
      await expect(ledger.searchDefinitions('rabbit', 'inspect')).rejects.toThrow('unavailable');
      await expect(ledger.snapshot('inspect')).rejects.toThrow('unavailable');
      await expect(ledger.get(saved.id)).rejects.toThrow('unavailable');
      await expect(ledger.record(input)).rejects.toThrow('unavailable');
      await expect(ledger.record(legacy)).rejects.toThrow('unavailable');
      expect(changed).not.toHaveBeenCalled();
      expect(fs.files).toEqual(before);
      expect((await open().snapshot('inspect')).entries).toEqual([]);
    });

  it('declines a virtual root whose provider identity is missing', async () => {
    const { fs, open, folders } = fixture();
    folders[0] = { ...folders[0], nonLocal: true };
    const ledger = open();
    await expect(ledger.snapshot('inspect')).rejects.toThrow('unavailable');
    await expect(ledger.record(input)).rejects.toThrow('unavailable');
    expect(fs.readFileCalls).toEqual([]);
    expect(fs.files.size).toBe(0);
  });

  it('keeps a file-scheme extension host on its verified workspace filesystem', async () => {
    const { fs, open } = fixture();
    const entry = await open().record(input);
    expect(fs.files.has(file)).toBe(true);
    expect(await open().get(entry.id, 'inspect')).toEqual(entry);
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

describe('dictionary history follows the workspace folder event', () => {
  it('starts a fresh session after a multi-root change and reloads only the active single project', async () => {
    const { open, folders, fs } = fixture();
    fs.setJson(file, { formatVersion: 1, entries: [legacy] });
    const original = new Map(fs.files);
    folders.push({ name: 'notes', path: '/notes' });
    const ledger = open();
    const first = await ledger.record(input);
    const changed = jest.fn();
    ledger.onDidChange(changed);
    folders.push({ name: 'other', path: '/other' });
    ledger.workspaceChanged();
    expect(await ledger.snapshot()).toMatchObject({ entries: [], durability: { kind: 'session', reason: 'multi-root' } });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await ledger.get(first.id, 'inspect')).toBeUndefined();
    const second = await ledger.record(input);
    expect((await ledger.snapshot('inspect')).entries.map(row => row.id)).toEqual([second.id]);
    expect((await ledger.searchDefinitions('rabbit')).matches.map(row => row.id)).toEqual([second.id]);
    folders.splice(1);
    ledger.workspaceChanged();
    expect(await ledger.get(legacy.id, 'inspect')).toEqual(legacy);
    expect(await ledger.get(second.id)).toBeUndefined();
    expect(fs.files).toEqual(original);
    const third = await ledger.record(input);
    expect((await open().snapshot()).entries.map(row => row.id)).toEqual([third.id, legacy.id]);
  });

  it.each(['record', 'delete', 'clear'])('withdraws a staged %s and queued read even after a round trip', async kind => {
    const { open, folders, fs } = fixture();
    fs.setJson(file, { formatVersion: 1, entries: [legacy] });
    const original = new Map(fs.files);
    const ledger = open();
    const write = fs.writeFile.bind(fs);
    jest.spyOn(fs, 'writeFile').mockImplementationOnce(async (name, data) => {
      await write(name, data);
      folders[0].path = '/other';
      ledger.workspaceChanged();
      folders[0].path = '/novel';
      ledger.workspaceChanged();
    });
    const writeResult = kind === 'record' ? ledger.record(input)
      : kind === 'delete' ? ledger.delete(legacy.id) : ledger.clear();
    const staleRead = ledger.get(legacy.id, 'inspect');
    await expect(writeResult).rejects.toThrow('unavailable');
    await expect(staleRead).rejects.toThrow('unavailable');
    expect(await ledger.get(legacy.id, 'inspect')).toEqual(legacy);
    expect(fs.renameCalls).toHaveLength(0);
    expect(fs.files).toEqual(original);
  });

  it('discards a late load failure and its write block before entering a new project', async () => {
    const { open, folders, fs } = fixture();
    const ledger = open();
    jest.spyOn(fs, 'readFile').mockImplementationOnce(async () => {
      folders[0].path = '/next';
      ledger.workspaceChanged();
      throw Object.assign(new Error('denied'), { code: 'EACCES' });
    });
    await expect(ledger.snapshot()).rejects.toThrow('unavailable');
    const fresh = await ledger.record(input);
    expect((await ledger.snapshot()).durability.kind).toBe('project');
    expect(fs.files.has(file)).toBe(false);
    expect(await open().get(fresh.id)).toEqual(fresh);
  });

  it('does not adopt a late committed result in a new provider or mix equal paths', async () => {
    const { open, folders, fs } = fixture();
    const ledger = open();
    const rename = fs.rename.bind(fs);
    jest.spyOn(fs, 'rename').mockImplementationOnce(async (...args) => {
      await rename(...args);
      folders[0] = { ...folders[0], nonLocal: true, providerRoot: 'memfs://one/novel' };
      ledger.workspaceChanged();
    });
    await expect(ledger.record(input)).rejects.toThrow('unavailable');
    expect((await ledger.snapshot('inspect')).entries).toEqual([]);
    expect(fs.files.has(file)).toBe(true);
    const local = new Map(fs.files);
    const virtual = await ledger.record(input);
    folders[0] = { ...folders[0], providerRoot: 'memfs://two/novel' };
    ledger.workspaceChanged();
    expect(await ledger.get(virtual.id)).toBeUndefined();
    expect(fs.files).toEqual(local);
  });
});
