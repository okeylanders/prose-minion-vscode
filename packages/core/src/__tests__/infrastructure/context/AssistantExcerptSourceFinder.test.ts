import { UIHandler } from '@handlers/domain/UIHandler';
import { MessageRouter } from '@handlers/MessageRouter';
import { MessageType } from '@messages';
import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { createFakeEditorContext, createFakeFileSystem, createFakeGlobalState, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { FileType } from '@/platform';
import { AssistantExcerptSourceFinder } from '@/infrastructure/context/AssistantExcerptSourceFinder';
import { pastedExcerptMatcher } from '@/infrastructure/context/pastedExcerptMatches';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ContextPathGroup } from '@shared/types/context';

const excerpt = 'One bird found home.';
const limits = PROMPT_BUDGETS.assistantExcerptFind;

function project(contents: Record<string, string>, options: { missingGroup?: boolean; denied?: string; oversized?: string } = {}) {
  const folder = '/novel';
  const listGroupFiles = jest.fn(async (groups: ContextPathGroup[]) => {
    if (options.missingGroup && groups[0] === 'manuscript') { throw new Error('private location'); }
    return Object.keys(contents).map(name => ({ group: groups[0], relativePath: name,
      absolutePath: folder + '/' + name, workspaceFolderPath: folder, sizeBytes: 0 }));
  });
  const readFile = jest.fn(async (path: string) => {
    if (path === options.denied) { throw new Error('private error'); }
    return Buffer.from(contents[path.slice(folder.length + 1)]);
  });
  const stat = async (path: string) => ({ type: FileType.File, size: path === options.oversized
    ? limits.fileBytes + 1 : Buffer.byteLength(contents[path.slice(folder.length + 1)]), ctime: 0, mtime: 0 });
  const log = { appendLine: jest.fn() };
  const finder = new AssistantExcerptSourceFinder({ listGroupFiles, openWorkspaceFolders: () => [{ path: folder, name: 'novel' }] },
    { stat, readFile }, log);
  return { finder, listGroupFiles, readFile, log };
}

describe('an Assistant paste searches its configured prose', () => {
  it('lists each group once, reads an overlapping file once, and reports its original CRLF file lines', async () => {
    const { finder, listGroupFiles, readFile, log } = project({ 'secret.md': '# Scene\r\nOne bird\r\n  found home.' });
    expect(await finder.find(excerpt)).toEqual({ complete: true, totalPlaces: 1, places: [
      { uri: 'file:///novel/secret.md', displayPath: 'secret.md', startLine: 2, endLine: 3, lineLayoutVerified: false }
    ] });
    expect(listGroupFiles.mock.calls.map(([groups]) => groups)).toEqual([['chapters'], ['manuscript']]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(log.appendLine.mock.calls).toEqual([['[AssistantExcerptSourceFinder] filesRead=1 places=1 outcome=complete']]);
  });
  it('keeps leading blank lines in the comparison and ignores separators after the final word', async () => {
    const { finder } = project({ 'secret.md': '  One bird\r\n  found home.\n' });
    for (const [paste, verified] of [
      ['  One bird\nfound home.\n\n', true],
      ['\nOne bird\nfound home.', false]
    ] as const) {
      const result = await finder.find(paste);
      expect(result.places).toEqual([{ uri: 'file:///novel/secret.md', displayPath: 'secret.md',
        startLine: 1, endLine: 2, lineLayoutVerified: verified }]);
    }
  });

  it('finds a configured chapter with a literal colon in its filename', async () => {
    const relative = 'notes/act:1.md';
    const file = '/novel/' + relative;
    const content = 'Act One\n' + excerpt;
    const fs = createFakeFileSystem({ stat: async target => ({
      type: target === file ? FileType.File : FileType.Directory,
      size: target === file ? Buffer.byteLength(content) : 0, ctime: 0, mtime: 0
    }) }, { [file]: content });
    const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Novel', path: '/novel' }],
      findFiles: async () => [file] });
    const listing = new ContextResourceResolver(createFakeSettings({ 'contextPaths.chapters': 'notes/*.md' }), fs, workspace);
    const result = await new AssistantExcerptSourceFinder(listing, fs).find(excerpt);
    expect(result).toMatchObject({ complete: true, totalPlaces: 1, places: [{
      uri: 'file:///novel/notes/act:1.md', displayPath: relative, startLine: 2, endLine: 2
    }] });
  });

  it.each(['missingGroup', 'denied', 'oversized'] as const)('keeps one real place as a choice after %s', async reason => {
    const { finder, readFile } = project({ 'secret.md': excerpt, 'other.md': 'other' }, { [reason]: reason === 'missingGroup' || '/novel/other.md' });
    expect(await finder.find(excerpt)).toMatchObject({ complete: false, totalPlaces: 1, places: [{ displayPath: 'secret.md' }] });
    if (reason === 'oversized') { expect(readFile).not.toHaveBeenCalledWith('/novel/other.md'); }
  });
  it('does not list files for three words or an above-limit excerpt', async () => {
    const { finder, listGroupFiles } = project({});
    for (const short of ['one two three', 'a '.repeat(limits.excerptCharacters)]) {
      expect(await finder.find(short)).toMatchObject({ totalPlaces: 0 });
    }
    expect(listGroupFiles).not.toHaveBeenCalled();
  });
  it('counts overlapping places beyond the chooser ceiling', async () => {
    const { finder } = project({ 'repeat.md': 'a '.repeat(35) });
    const result = await finder.find('a a a a');
    expect(result.totalPlaces).toBe(32);
    expect(result.places).toHaveLength(limits.places);
  });
  it('marks a file-limit scan partial when a later file was not searched', async () => {
    const files = Object.fromEntries(Array.from({ length: limits.files + 1 }, (_, i) => [i + '.md', i === 0 ? excerpt : 'nothing']));
    const { finder, readFile } = project(files);
    expect(await finder.find(excerpt)).toMatchObject({ complete: false, totalPlaces: 1 });
    expect(readFile).toHaveBeenCalledTimes(limits.files);
  });
  it('bounds the production resolver before metadata inspection for a broad pattern', async () => {
    const names = Array.from({length: 2000}, (_, i) => '/novel/' + i + '.md');
    const fileStat = jest.fn(async () => ({type: FileType.File, size: excerpt.length, ctime: 0, mtime: 0}));
    const listing = jest.fn(async (_root: string, _pattern: string, _skip?: string, maximum?: number) => names.slice(0, maximum));
    const fs = createFakeFileSystem({stat: fileStat, readFile: async name => Buffer.from(name === names[0] ? excerpt : ' '.repeat(excerpt.length))});
    const workspace = createFakeWorkspace({workspaceFolders: () => [{name: 'novel', path: '/novel'}], findFiles: listing});
    const resolver = new ContextResourceResolver(createFakeSettings({ 'contextPaths.chapters': '**/*.md' }), fs, workspace);
    const result = await new AssistantExcerptSourceFinder(resolver, fs).find(excerpt);
    expect(result).toMatchObject({complete: false, totalPlaces: 1});
    expect(listing.mock.calls[0][3]).toBe(limits.files + 1);
    expect(fileStat).toHaveBeenCalledTimes(2 * limits.files); // discovery and read-time admission
  });

  it.each(['cancel', 'supersede'])('interrupts an active production listing on %s before any metadata or body read', async action => {
    let started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const listing = jest.fn(async (_root: string, _pattern: string, _skip?: string, _maximum?: number, signal?: AbortSignal) => {
      started();
      await new Promise<void>(resolve => signal!.addEventListener('abort', () => resolve(), {once: true}));
      return ['/novel/old.md'];
    });
    const fs = createFakeFileSystem();
    const stat = jest.spyOn(fs, 'stat');
    const workspace = createFakeWorkspace({workspaceFolders: () => [{name: 'novel', path: '/novel'}], findFiles: listing});
    const resolver = new ContextResourceResolver(createFakeSettings({ 'contextPaths.chapters': '**/*.md' }), fs, workspace);
    const router = new MessageRouter();
    const post = jest.fn();
    const log = {appendLine: jest.fn(), clear: jest.fn(), show: jest.fn()};
    new UIHandler(post, log, fs, workspace, createFakeShellService(), createFakeEditorContext(), createFakeGlobalState(),
      {surface: 'sidebar'}, new AssistantExcerptSourceFinder(resolver, fs, log)).registerRoutes(router);
    const envelope = {source: 'webview.selection', timestamp: 1} as const;
    const first = router.route({...envelope, type: MessageType.FIND_ASSISTANT_EXCERPT_SOURCE, payload: {requestId: 'old', excerpt}});
    await ready;
    await router.route({...envelope, type: MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH, payload: {requestId: 'unrelated'}});
    expect(listing.mock.calls[0][4]?.aborted).toBe(false);
    if (action === 'cancel') {
      await router.route({...envelope, type: MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH, payload: {requestId: 'old'}});
    } else {
      await router.route({...envelope, type: MessageType.FIND_ASSISTANT_EXCERPT_SOURCE, payload: {requestId: 'new', excerpt: 'short'}});
    }
    await first;
    expect(listing.mock.calls[0][4]?.aborted).toBe(true);
    expect(stat).not.toHaveBeenCalled();
    expect(post.mock.calls.map(([message]) => message.payload.requestId)).not.toContain('old');
  });

  it('reads within the aggregate byte budget, admits verified empty files, and offers a partial match when prose remains', async () => {
    const full = 'x'.repeat(limits.fileBytes);
    const files: Record<string, string> = {'first.md': excerpt + full.slice(excerpt.length)};
    for (let i = 1; i < limits.totalBytes / limits.fileBytes; i++) { files[i + '.md'] = full; }
    files['empty.md'] = '';
    const complete = project(files);
    expect(await complete.finder.find(excerpt)).toMatchObject({complete: true, totalPlaces: 1});
    const partial = project({...files, 'last.md': excerpt});
    expect(await partial.finder.find(excerpt)).toMatchObject({complete: false, totalPlaces: 1});
    expect(partial.readFile).not.toHaveBeenCalledWith('/novel/last.md');
  });

  it('keeps case, accents and punctuation exact and maps repeated places to original offsets', () => {
    const match = pastedExcerptMatcher('Était  là.');
    const text = 'était là.\rÉtait\n là!\r\nÉtait\t là.\nÉtait là.';
    const result = match(text, 2);
    expect(result.totalPlaces).toBe(2);
    expect(result.places.map(place => [place.startLine, place.endLine, text.slice(place.start, place.end)]))
      .toEqual([[4, 4, 'Était\t là.'], [5, 5, 'Était là.']]);
  });
});
