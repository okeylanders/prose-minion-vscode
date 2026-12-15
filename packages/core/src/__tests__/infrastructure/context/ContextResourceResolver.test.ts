import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { FileStat, FileType, LogSink } from '@/platform';
import {
  createFakeFileSystem,
  createFakeSettings,
  createFakeWorkspace
} from '../../mocks/platform';

const stat = (type: FileType, size = 0): FileStat => ({ type, size, ctime: 0, mtime: 0 });

describe('ContextResourceResolver configured-resource boundary', () => {
  it('indexes and reads only contained, non-symlink configured files', async () => {
    const files: Record<string, string> = {
      '/ws/characters/raven.md': 'Raven is cautious.',
      '/private/secret.md': 'Never expose this.',
      '/ws/linked/secret.md': 'Also never expose this.'
    };
    const fileSystem = createFakeFileSystem({
      stat: async (filePath: string) => {
        if (filePath === '/ws/characters') return stat(FileType.Directory);
        if (filePath === '/ws/characters/raven.md') return stat(FileType.File, files[filePath].length);
        if (filePath === '/ws/linked') return stat(FileType.SymbolicLink);
        if (filePath === '/ws/linked/secret.md') return stat(FileType.File, files[filePath].length);
        if (filePath === '/private' || filePath === '/private/secret.md') return stat(FileType.File);
        throw new Error('missing');
      }
    }, files);
    const log = { appendLine: jest.fn() } as unknown as LogSink;
    const resolver = new ContextResourceResolver(
      createFakeSettings({ 'contextPaths.characters': 'characters/**/*.md' }),
      fileSystem,
      createFakeWorkspace({
        workspaceFolders: () => [{ path: '/ws', name: 'novel' }],
        findFiles: async () => [
          '/ws/characters/raven.md',
          '/ws/characters/../../private/secret.md',
          '/private/secret.md',
          '/ws/linked/secret.md'
        ]
      }),
      log
    );

    const provider = await resolver.createProvider(['characters']);
    expect(provider.incompleteGroups?.size).toBe(0);
    expect(provider.listResources()).toEqual([{
      group: 'characters',
      path: 'characters/raven.md',
      label: 'Raven',
      sizeBytes: files['/ws/characters/raven.md'].length,
      absolutePath: '/ws/characters/raven.md',
      workspaceFolder: 'novel'
    }]);
    await expect(provider.loadResources(['characters/raven.md'])).resolves.toEqual([{
      group: 'characters',
      path: 'characters/raven.md',
      label: 'Raven',
      sizeBytes: files['/ws/characters/raven.md'].length,
      absolutePath: '/ws/characters/raven.md',
      workspaceFolder: 'novel',
      content: 'Raven is cautious.'
    }]);
    expect(log.appendLine).toHaveBeenCalledWith(expect.stringContaining('outside its workspace root'));
    expect(log.appendLine).toHaveBeenCalledWith(expect.stringContaining('Skipped symbolic-link resource'));
  });

  it('marks failed lookups and unreadable matches in the counts-only listing by group', async () => {
    const appendLine = jest.fn();
    const resolver = new ContextResourceResolver(
      createFakeSettings({
        'contextPaths.characters': 'private/*.md',
        'contextPaths.general': 'notes/*.md',
        'contextPaths.chapters': 'draft/*.md'
      }),
      createFakeFileSystem({ stat: async () => { throw new Error('private error'); } }),
      createFakeWorkspace({
        workspaceFolders: () => [{ path: '/ws', name: 'novel' }],
        findFiles: async (_root, pattern) => {
          if (pattern.includes('private')) { throw new Error('private lookup'); }
          return pattern.includes('notes') ? ['/ws/notes/private.md'] : [];
        }
      }),
      { appendLine } as unknown as LogSink
    );
    const provider = await resolver.createProvider(['characters', 'general', 'chapters'], 'counts');
    expect(provider.incompleteGroups).toEqual(new Set(['characters', 'general']));
    expect(appendLine.mock.calls.flat().join(' ')).not.toContain('private');
  });

  it('never turns an absolute, traversal, or unknown requested key into a filesystem read', async () => {
    const readFile = jest.fn().mockResolvedValue(new TextEncoder().encode('safe'));
    const log = { appendLine: jest.fn() } as unknown as LogSink;
    const resolver = new ContextResourceResolver(
      createFakeSettings({ 'contextPaths.general': 'notes/*.md' }),
      createFakeFileSystem({
        readFile,
        stat: async (filePath: string) => filePath === '/ws/notes'
          ? stat(FileType.Directory)
          : stat(FileType.File)
      }),
      createFakeWorkspace({
        workspaceFolders: () => [{ path: '/ws', name: 'novel' }],
        findFiles: async () => ['/ws/notes/safe.md']
      }),
      log
    );
    const provider = await resolver.createProvider(['general']);

    await expect(provider.loadResources([
      '/etc/passwd',
      '../.env',
      'file:///private/secret',
      'notes/unknown.md'
    ])).resolves.toEqual([]);
    expect(readFile).not.toHaveBeenCalled();
    expect(log.appendLine).toHaveBeenCalledWith(expect.stringContaining('catalogSize=1'));
  });

  it('fails closed when an ancestor stat throws during catalog admission', async () => {
    const readFile = jest.fn();
    const log = { appendLine: jest.fn() } as unknown as LogSink;
    const resolver = new ContextResourceResolver(
      createFakeSettings({ 'contextPaths.characters': 'characters/**/*.md' }),
      createFakeFileSystem({
        readFile,
        stat: async (filePath: string) => {
          if (filePath === '/ws/characters') {
            throw new Error('permission denied');
          }
          return stat(FileType.File, 20);
        }
      }),
      createFakeWorkspace({
        workspaceFolders: () => [{ path: '/ws', name: 'novel' }],
        findFiles: async () => ['/ws/characters/raven.md']
      }),
      log
    );

    const provider = await resolver.createProvider(['characters']);

    expect(provider.listResources()).toEqual([]);
    expect(readFile).not.toHaveBeenCalled();
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('Skipped unreadable configured resource')
    );
  });
});
