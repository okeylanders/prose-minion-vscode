import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { aliceCapability, hintsIn, manuscript } from './resourceReadFixtures';

const search = { capability: 'resource.search', query: 'Alice' } as const;
const { searchFileBytes, searchTotalBytes, searchFiles } = PROMPT_BUDGETS.workshopResource;

describe('live resource search pages', () => {
  it('counts names before lines within each file, once per line and once per matching file', async () => {
    const files = Array.from({ length: 21 }, (_, i) => manuscript('Alice ' + i + '.md', i ? '' : 'ALICE Alice\nAlice'));
    const { capability, loadResources } = aliceCapability(files);
    const first = await capability.fulfill(search);
    expect(first.content).toContain('Matches 1–20 of 23 in 21 files');
    expect(first.content?.match(/^### .+$/gm)?.slice(0, 4)).toEqual([
      '### [manuscript] Alice 0.md — Alice 0.md',
      '### [manuscript] Alice 0.md:1 — Alice 0.md',
      '### [manuscript] Alice 0.md:2 — Alice 0.md',
      '### [manuscript] Alice 1.md — Alice 1.md'
    ]);
    expect(loadResources).toHaveBeenCalledTimes(21);
    expect(first.content).not.toContain('Alice 18.md');
    expect(hintsIn(first)).toHaveLength(1);
    files[0] = manuscript(files[0].path, '');
    const last = await capability.fulfill({ ...search, page: 2 });
    expect(last.content).toContain('Matches 21–21 of 21 in 21 files');
    expect(last.content).toContain('Alice 20.md');
    expect(hintsIn(last)).toEqual([]);
    const beyond = await capability.fulfill({ ...search, page: 3 });
    expect(beyond.content).toContain('Page 3 is past the end');
    expect(beyond.content).toContain('21 matches in 21 files');
    expect(hintsIn(beyond)).toEqual([]);
    for (const result of [first, last, beyond]) { expect(result.content).toContain('live files'); }
  });

  it('distinguishes an exact zero from missing input and keeps provider errors private', async () => {
    const { capability, loadResources, logged } = aliceCapability([manuscript('secret.md', 'tea')]);
    const empty = await capability.fulfill(search);
    expect(empty.content).toContain('0 matches in 0 files');
    expect(empty.content).not.toContain('at least');
    loadResources.mockRejectedValueOnce(new Error('private details'));
    const result = await capability.fulfill(search);
    expect(result.content).toContain('at least 0 matches in at least 0 files');
    expect(result.content).toContain('read failure');
    expect(result.content).toContain('measure.search');
    expect(hintsIn(result)).toEqual([]);
    expect(logged().join(' ')).toMatch(/page=1.*matches=0.*partial/);
    expect(logged().join(' ')).not.toMatch(/Alice|secret|private|tea/);
  });

  it('still finds names beyond the file count bound', async () => {
    const files = Array.from({ length: searchFiles }, (_, i) => manuscript(i + '.md', ''));
    const { capability } = aliceCapability([...files, manuscript('Alice.md', 'Alice')]);
    const result = await capability.fulfill(search);
    expect(result.content).toContain('at least 1 in at least 1 file');
    expect(result.content).toContain('file count');
    expect(hintsIn(result)).toEqual([]);
  });

  it('reports a per-file cut after loading UTF-8 and a missing body', async () => {
    const { capability } = aliceCapability([
      { ...manuscript('tea.md', 'é'.repeat(searchFileBytes / 2) + 'Alice'), sizeBytes: 1 },
      { ...manuscript('cake.md', 'Alice'), unreadable: true }
    ]);
    const result = await capability.fulfill(search);
    expect(result.content).toContain('per-file size');
    expect(result.content).toContain('read failure');
    expect(result.metadata).toMatchObject({ bytesScanned: searchFileBytes, totalMatches: 0 });
  });

  it('reports exhausted bytes only if more input remains', async () => {
    const files = Array.from({ length: searchTotalBytes / searchFileBytes }, (_, i) =>
      manuscript(i + '.md', 'x'.repeat(searchFileBytes)));
    const { capability } = aliceCapability(files);
    expect((await capability.fulfill(search)).status).toBe('success');
    files.push(manuscript('cake.md', 'Alice'));
    const result = await capability.fulfill(search);
    expect(result.content).toContain('remaining bytes');
    expect(result.metadata).toMatchObject({ bytesScanned: searchTotalBytes, totalMatches: 0 });
  });
});
