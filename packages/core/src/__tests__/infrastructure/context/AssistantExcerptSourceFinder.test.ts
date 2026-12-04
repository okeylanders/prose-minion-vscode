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
      { uri: 'file:///novel/secret.md', displayPath: 'secret.md', startLine: 2, endLine: 3 }
    ] });
    expect(listGroupFiles.mock.calls).toEqual([[['chapters']], [['manuscript']]]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(log.appendLine.mock.calls).toEqual([['[AssistantExcerptSourceFinder] filesRead=1 places=1 outcome=complete']]);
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
