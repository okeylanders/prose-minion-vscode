import { scansionFixture } from '@/__tests__/infrastructure/api/services/analysis/scansion/scansionOriginFixture';
import { MessageRouter } from '@handlers/MessageRouter';
import { UIHandler } from '@handlers/domain/UIHandler';
import { MessageType } from '@messages';
import { AssistantExcerptFiles } from '@/application/handlers/domain/AssistantExcerptFiles';
import { WorkshopContextIntakeCatalog } from '@/application/services/workshop/WorkshopContextIntakeService';
import { createFakeEditorContext, createFakeGlobalState, createFakeFileSystem, createFakeWorkspace, createFakeShellService } from '@/__tests__/mocks/platform';
import { FileType, type PickedFile, type WorkspaceFolderInfo } from '@/platform';
import type { ContextResourceSummary } from '@/domain/models/ContextGeneration';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const novel = {path: '/novel', name: 'Novel'};
const chosen = {fsPath: '/novel/scene.md', uri: 'file:///novel/scene.md'};
const passage = 'Alice read the letter.\r\nShe closed it.\rA last line.\n';
function setup(content: string | Uint8Array = passage, dialog: PickedFile | undefined = chosen) {
  const roots: WorkspaceFolderInfo[] = [novel];
  const workspace = createFakeWorkspace({workspaceFolders: () => roots});
  const shell = createFakeShellService({pickFile: jest.fn(async () => dialog)});
  const bytes = typeof content === 'string' ? Buffer.from(content) : content;
  const fs = createFakeFileSystem({}, { [chosen.fsPath]: bytes });
  const row: ContextResourceSummary = {group: 'chapters', path: 'scene.md', label: 'Scene', sizeBytes: bytes.length, absolutePath: chosen.fsPath};
  const entries = [row];
  const catalogs = {openCatalog: jest.fn(async () => new WorkshopContextIntakeCatalog({
    listResources: () => entries, loadResources: async () => [{...row, content: passage}]
  }))};
  return {service: new AssistantExcerptFiles(catalogs, workspace, fs, shell), roots, fs, entries, catalogs, shell};
}

describe('whole Assistant excerpt file', () => {
  it.each([1600, 3600])('loads a %i-word workspace file and applies Scansion’s separate word limit', async words => {
    const text = 'Alice took her tea.\n'.repeat(words / 4);
    const { service: picker } = setup(text);
    const picked = await picker.answer({ action: 'explore' });
    if (picked.kind !== 'file') { throw new Error(picked.kind); }
    expect(picked.text).toBe(text);
    const { service, runInitial } = scansionFixture();
    await service.refreshConfiguration();
    const report = await service.analyzeWritingTools(picked.text, undefined, picked.source, 'scansion');
    if (words === 3600) {
      expect(report.content).toContain('Select one scene');
      expect(report.content).toContain('3,600 words');
      expect(runInitial).not.toHaveBeenCalled();
    } else {
      expect(runInitial).toHaveBeenCalledTimes(1);
      expect(report.content).toContain('| S1 | 1 |');
    }
  });

  it('registers only on the sidebar and logs outcomes and counts without paths, queries or file contents', async () => {
    const {service, fs, shell} = setup();
    const log = {appendLine:jest.fn(),clear:jest.fn(),show:jest.fn()};
    const post = jest.fn();
    const router = new MessageRouter(log);
    const handler = (surface: 'sidebar' | 'workshop') => new UIHandler(post,log,fs,createFakeWorkspace(),
      shell,createFakeEditorContext(),createFakeGlobalState(),{surface},undefined,service);
    handler('sidebar').registerRoutes(router);
    await router.route({type:MessageType.ASSISTANT_EXCERPT_FILE_REQUEST,source:'webview.selection',timestamp:1,
      payload:{action:'catalog',requestId:'one'}});
    await router.route({type:MessageType.ASSISTANT_EXCERPT_FILE_REQUEST,source:'webview.selection',timestamp:1,
      payload:{action:'search',query:'letter',requestId:'two'}});
    await router.route({type:MessageType.ASSISTANT_EXCERPT_FILE_REQUEST,source:'webview.selection',timestamp:1,
      payload:{action:'explore',requestId:'three'}});
    expect(post.mock.calls.at(-1)?.[0].payload).toMatchObject({requestId:'three',kind:'file',text:passage});
    const records = log.appendLine.mock.calls.flat().join(' ');
    expect(records).toContain('catalog files=1');
    expect(records).not.toMatch(/scene|novel|Alice|letter/);
    const workshop = new MessageRouter();
    handler('workshop').registerRoutes(workshop);
    expect(workshop.hasHandler(MessageType.ASSISTANT_EXCERPT_FILE_REQUEST)).toBe(false);
  });
  it('resolves a listed key in a fresh catalog and returns the entire file with original line endings', async () => {
    const {service, entries, catalogs, fs} = setup();
    const listing = await service.answer({action: 'catalog'});
    if (listing.kind !== 'catalog') { throw Error('Expected catalog'); }
    const key = listing.entries[0].fileKey;
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(listing)).not.toContain('/novel');
    const read = jest.spyOn(fs, 'readFile');
    expect(await service.answer({action:'pick',fileKey:chosen.fsPath})).toMatchObject({kind:'refused'});
    expect(read).not.toHaveBeenCalled();
    expect(await service.answer({action:'pick',fileKey:key})).toEqual({kind: 'file', text: passage,
      source: { uri: chosen.uri, displayPath: 'scene.md', wholeFile: true, startLine: 1, endLine: 4 }});
    entries.length = 0;
    expect(await service.answer({action:'pick',fileKey:key})).toMatchObject({kind:'refused'});
    expect(catalogs.openCatalog).toHaveBeenCalledTimes(4);
    expect(catalogs.openCatalog.mock.calls).toEqual(Array(4).fill(['counts']));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('reloads the chosen file as it is saved now, by the exact URI it issued, with no catalog', async () => {
    const {service, fs, catalogs} = setup();
    fs.readFile = async () => Buffer.from('Alice wrote back.');
    fs.stat = async file => ({type: file === chosen.fsPath ? FileType.File : FileType.Directory, size: 17, ctime: 1, mtime: 2});
    expect(await service.answer({action:'reload',uri:chosen.uri})).toEqual({kind:'file',text:'Alice wrote back.',
      source:{uri:chosen.uri,displayPath:'scene.md',wholeFile:true,startLine:1,endLine:1}});
    expect(catalogs.openCatalog).not.toHaveBeenCalled();
  });

  it('says when the open file has unsaved changes, for Choose file and a reload alike', async () => {
    const {roots, fs, catalogs, shell} = setup();
    const hasUnsavedChanges = jest.fn((uri: string) => uri === chosen.uri);
    const service = new AssistantExcerptFiles(catalogs, createFakeWorkspace({workspaceFolders: () => roots}), fs, shell, hasUnsavedChanges);
    expect(await service.answer({action:'reload',uri:chosen.uri})).toMatchObject({kind:'file',unsaved:true});
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'file',unsaved:true});
    hasUnsavedChanges.mockReturnValue(false);
    expect(await service.answer({action:'reload',uri:chosen.uri})).not.toHaveProperty('unsaved');
  });

  it('refuses a reload it can’t make, with the reason and the way on, and reads nothing for a URI it would never issue', async () => {
    const {service, fs, roots} = setup();
    const read = jest.spyOn(fs, 'readFile');
    const refusal = async (uri: unknown) => {
      const answer = await service.answer({action:'reload',uri: uri as string});
      if (answer.kind !== 'refused') { throw Error(answer.kind); }
      expect(answer.message).toMatch(/so nothing was sent\. .+ To run on the text shown here, clear the file with ×\.$/);
      return answer.message;
    };
    for (const uri of [undefined, 7, '', 'untitled:scene', 'https://novel/scene.md', 'file://server/novel/scene.md',
      'file:///novel/../novel/scene.md', 'file:///novel/%2e%2e/novel/scene.md', 'file:///novel/scene%2Fpart.md',
      'file:///novel/scene.md?x', 'file:///novel/scene.md#x', 'file:///elsewhere/scene.md']) {
      expect(await refusal(uri)).not.toContain('/');
    }
    expect(await refusal('file:///novel/gone.md')).toContain('Couldn’t reload gone.md, so nothing was sent. It may have been moved, renamed or deleted.');
    expect(read).not.toHaveBeenCalled();
    const size = (bytes: number) => { fs.stat = async file => ({type: file === chosen.fsPath ? FileType.File : FileType.Directory, size: bytes, ctime: 1, mtime: 1}); };
    const holds = (bytes: Uint8Array) => { size(bytes.length); read.mockResolvedValue(bytes); };
    holds(Buffer.from([0xff, 0xfe, 0x41]));
    expect(await refusal(chosen.uri)).toContain('It isn’t plain text now.');
    holds(Buffer.from(' \n'));
    expect(await refusal(chosen.uri)).toContain('It’s empty now.');
    size(9);
    expect(await refusal(chosen.uri)).toContain('Try again.');
    size(PROMPT_BUDGETS.sourceDocument.bytes + 1);
    expect(await refusal(chosen.uri)).toContain('more text than the excerpt can fit now');
    holds(Buffer.from('tea '.repeat(PROMPT_BUDGETS.assistantExcerptFind.excerptCharacters / 4 + 1)));
    expect(await refusal(chosen.uri)).toContain('25,001 words now');
    roots.length = 0;
    expect(await refusal(chosen.uri)).toContain('open workspace folder');
  });

  it('searches the configured catalog by content and opens the system dialog at the workspace folder', async () => {
    const {service, shell} = setup();
    expect(await service.answer({action:'search',query:'letter'})).toMatchObject({kind:'search',results:{matches:[{group:'chapters',path:'scene.md'}]}});
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'file',text:passage});
    expect(shell.pickFile).toHaveBeenCalledWith(expect.objectContaining({defaultPath:'/novel'}));
    jest.mocked(shell.pickFile).mockResolvedValue(undefined);
    expect(await service.answer({action:'explore'})).toEqual({kind:'cancelled'});
  });

  it.each([
    {fsPath:'/else/story.md', uri:'file:///else/story.md'},
    {fsPath:chosen.fsPath, uri:'https://example.com/scene.md'},
    {fsPath:chosen.fsPath, uri:'file:///novel/other.md'},
    {fsPath:chosen.fsPath, uri:'file:///novel/scene.md?x=1'}
  ])('refuses an invalid or outside choice before inspecting or reading a file', async dialog => {
    const {service, fs} = setup(passage,dialog);
    const stat = jest.spyOn(fs,'stat');
    const read = jest.spyOn(fs,'readFile');
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'refused'});
    expect(stat).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it('refuses a symbolic link in a parent directory, and a non-file workspace', async () => {
    const {service, fs, roots} = setup(passage,{fsPath:'/novel/linked/scene.md', uri:'file:///novel/linked/scene.md'});
    const stat = jest.spyOn(fs,'stat').mockResolvedValue({type:FileType.SymbolicLink | FileType.Directory, size:0, ctime:0, mtime:0});
    const read = jest.spyOn(fs,'readFile');
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'refused'});
    expect(stat).toHaveBeenCalledTimes(1);
    roots[0] = {...novel, nonLocal:true};
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'refused'});
    expect(read).not.toHaveBeenCalled();
  });

  it('applies the same workspace and text checks during content search', async () => {
    const {service, fs} = setup(Buffer.from('private binary hit\0'));
    const read = jest.spyOn(fs, 'readFile');
    expect(await service.answer({action:'search',query:'private'})).toMatchObject({kind:'search',results:{matches:[]}});
    expect(read).toHaveBeenCalledTimes(1);
    jest.spyOn(fs,'stat').mockResolvedValue({type:FileType.SymbolicLink, size:12, ctime:0, mtime:0});
    expect(await service.answer({action:'search',query:'private'})).toMatchObject({kind:'search',results:{matches:[]}});
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('accepts exactly the character limit and refuses a larger chapter in words', async () => {
    expect(await setup('é'.repeat(100_000)).service.answer({action:'explore'})).toMatchObject({kind:'file'});
    expect(await setup('word '.repeat(20_000) + 'a').service.answer({action:'explore'})).toEqual({
      kind:'refused', message:'This file is about 20,001 words, more than the excerpt holds. Select a scene and use Paste.'
    });
    const {service, fs} = setup('x');
    jest.spyOn(fs,'stat').mockResolvedValue({type:FileType.File,size:PROMPT_BUDGETS.sourceDocument.bytes + 1,ctime:0,mtime:0});
    const read = jest.spyOn(fs,'readFile');
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'refused',message:expect.stringContaining('Select a scene')});
    expect(read).not.toHaveBeenCalled();
  });
  it.each([Buffer.from('looks like prose\0binary'), Uint8Array.from([0xff,0xfe])])('refuses binary or malformed UTF-8', async raw => {
    expect(await setup(raw).service.answer({action:'explore'})).toMatchObject({kind:'refused'});
  });
  it('discards bytes if the workspace closes during the bounded read', async () => {
    const {service, fs, roots} = setup();
    fs.readFileBounded = jest.fn(async () => { roots.length = 0; return Buffer.from(passage); });
    expect(await service.answer({action:'explore'})).toMatchObject({kind:'refused'});
    expect(fs.readFileBounded).toHaveBeenCalledWith(chosen.fsPath, PROMPT_BUDGETS.sourceDocument.bytes);
  });
});
