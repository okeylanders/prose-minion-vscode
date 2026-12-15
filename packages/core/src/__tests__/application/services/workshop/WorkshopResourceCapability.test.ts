import { WorkshopResourceCapability } from '@/application/services/workshop/WorkshopResourceCapability';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopResourceSources } from '@/application/services/workshop/WorkshopResourceCapability';
import { groupListingOver, withAbsolutePaths } from '@/__tests__/application/services/workshop/resource/groupListingFixtures';
import type { LogSink } from '@/platform';

describe('WorkshopResourceCapability', () => {
  const summary = {
    group: 'characters' as const,
    path: 'characters/raven.md',
    label: 'Raven',
    sizeBytes: Buffer.byteLength('Raven waits.', 'utf8'),
    workspaceFolder: 'novel'
  };
  let listResources: jest.Mock;
  let loadResources: jest.Mock;
  let factory: WorkshopResourceSources;
  let controller: AbortController;
  let capability: WorkshopResourceCapability;

  beforeEach(() => {
    listResources = jest.fn().mockReturnValue([summary]);
    loadResources = jest.fn().mockResolvedValue([{ ...summary, content: 'Raven waits.' }]);
    factory = {
      // A host's summaries carry their absolute paths, which a pair's file is matched by (S50).
      createProvider: jest.fn().mockResolvedValue({ listResources: () => withAbsolutePaths(listResources()), loadResources }),
      ...groupListingOver(() => withAbsolutePaths(listResources()))
    };
    controller = new AbortController();
    capability = new WorkshopResourceCapability(
      factory,
      { appendLine: jest.fn() } as unknown as LogSink,
      { requestId: 'host-1', personaId: 'jill', signal: controller.signal }
    );
  });

  it('reports bounded group availability and a display-safe catalog', async () => {
    listResources.mockReturnValue([
      summary,
      { group: 'characters', path: 'characters/mara.md', label: 'Mara' },
      { group: 'chapters', path: 'chapters/01.md', label: 'Chapter 1' }
    ]);

    expect(await capability.availability()).toEqual([
      { group: 'characters', fileCount: 2 },
      { group: 'chapters', fileCount: 1 }
    ]);
    const catalog = await capability.fulfill({ capability: 'resource.catalog', group: 'characters' });
    // The search's own listing, in reading order (ADR 2026-11-20 S46): one workspace folder, so none is named.
    expect(catalog.content).toContain('2 files:\n- [characters] `characters/mara.md`\n- [characters] `characters/raven.md`');
    expect(catalog.content).not.toContain('workspace:');
    expect(catalog.metadata).toMatchObject({ fileCount: 2, group: 'characters', page: 1, pages: 1, truncated: false });
  });

  it('reads a new search hit with a fresh private listing after availability', async () => {
    const providers = jest.mocked(factory.createProvider);
    providers.mockResolvedValueOnce({ listResources: () => [], loadResources });
    expect(await capability.availability()).toEqual([]);
    await capability.fulfill({ capability: 'resource.search', query: 'raven' });
    const result = await capability.fulfill({
      capability: 'resource.read', files: [{ group: 'characters', path: summary.path }], lineNumbers: true
    });
    expect(result.content).toContain('1\tRaven waits.');
    expect(providers.mock.calls.map(([, diagnostics]) => diagnostics)).toEqual(['counts', 'counts', 'counts']);
  });

  it('pages literal search matches and reads returned paths', async () => {
    const lines = Array.from({ length: PROMPT_BUDGETS.workshopResource.searchMatches + 5 },
      (_, index) => `Threshold match ${index + 1}`
    ).join('\n');
    loadResources.mockResolvedValue([{ ...summary, content: lines }]);

    const search = await capability.fulfill({
      capability: 'resource.search',
      query: 'Threshold',
      group: 'characters'
    });
    expect(search.metadata).toMatchObject({
      filesScanned: 1,
      matchCount: PROMPT_BUDGETS.workshopResource.searchMatches,
      totalMatches: 25, page: 1, pages: 2, bounded: false,
      truncated: true
    });
    expect(search.content?.match(/### \[characters\]/g)).toHaveLength(
      PROMPT_BUDGETS.workshopResource.searchMatches
    );

    const read = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }]
    });
    expect(read.status).toBe('success');
    expect(loadResources).toHaveBeenLastCalledWith(['characters/raven.md']);
  });

  it('reads any configured path directly and resolves unique path casing canonically', async () => {
    const canonical = {
      group: 'characters' as const,
      path: 'Characters/Micah/micah-voice-guide.md',
      label: 'Micah Voice Guide'
    };
    listResources.mockReturnValue([canonical]);
    loadResources.mockResolvedValue([{ ...canonical, content: 'Dude is conversational punctuation.' }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/Micah/micah-voice-guide.md' }]
    });

    expect(result.status).toBe('success');
    expect(result.requestSummary).toBe(canonical.path);
    expect(result.metadata).toMatchObject({ path: canonical.path });
    expect(result.content).toContain('Dude is conversational punctuation.');
    expect(loadResources).toHaveBeenCalledWith([canonical.path]);
  });

  it('rejects an ambiguous case-insensitive path instead of choosing one', async () => {
    listResources.mockReturnValue([
      { ...summary, path: 'Characters/Micah.md' },
      { ...summary, path: 'characters/micah.md' }
    ]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'CHARACTERS/MICAH.MD' }]
    });

    expect(result).toMatchObject({ status: 'rejected' });
    expect(result.error).toContain('more than one configured resource');
    expect(loadResources).not.toHaveBeenCalled();
  });

  it('searches catalog paths and labels before bounded file contents', async () => {
    const summaries = ['Micah', 'Jasper', 'Ava', 'Nate', 'Raven', 'Savannah'].map(label => ({
      group: 'characters' as const,
      path: `characters/${label.toLowerCase()}.md`,
      label,
      sizeBytes: 32
    }));
    listResources.mockReturnValue(summaries);
    loadResources.mockImplementation(async (paths: string[]) => paths.map(resourcePath => {
      const resource = summaries.find(item => item.path === resourcePath)!;
      return { ...resource, content: `${resource.label} has a standalone guide.` };
    }));

    const search = await capability.fulfill({
      capability: 'resource.search',
      query: 'Micah, Jasper, Ava, and Nate character guides',
      group: 'characters'
    });

    expect(search).toMatchObject({
      status: 'success',
      metadata: {
        searchMode: 'catalog+content',
        catalogEntriesScanned: 6,
        filesScanned: 6,
        matchCount: 4,
        truncated: false
      }
    });
    expect(search.content).toContain('characters/micah.md');
    expect(search.content).toContain('characters/jasper.md');
    expect(search.content).toContain('characters/ava.md');
    expect(search.content).toContain('characters/nate.md');
    expect(search.content).not.toContain('characters/raven.md');
    expect(search.content).not.toContain('characters/savannah.md');
    expect(loadResources).toHaveBeenCalledTimes(6);

    const read = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/micah.md' }]
    });
    expect(read.status).toBe('success');
    expect(loadResources).toHaveBeenCalledWith(['characters/micah.md']);
  });

  it('does not let a filename hit suppress a content match in another configured file', async () => {
    const chapter = {
      group: 'chapters' as const,
      path: 'chapters/01.md',
      label: 'Chapter 1',
      sizeBytes: 22
    };
    listResources.mockReturnValue([summary, chapter]);
    loadResources.mockImplementation(async (paths: string[]) => paths.map(resourcePath =>
      resourcePath === summary.path
        ? { ...summary, content: 'Character profile.' }
        : { ...chapter, content: 'Raven appears at dusk.' }
    ));

    const result = await capability.fulfill({ capability: 'resource.search', query: 'Raven' });

    expect(result).toMatchObject({
      status: 'success',
      metadata: {
        searchMode: 'catalog+content',
        filesScanned: 2,
        matchCount: 2,
        truncated: false
      }
    });
    expect(result.content).toContain('characters/raven.md');
    expect(result.content).toContain('chapters/01.md:1');
  });

  it('does not claim truncation when exhaustive content search lands exactly on the match cap', async () => {
    const content = Array.from(
      { length: PROMPT_BUDGETS.workshopResource.searchMatches },
      (_, index) => `Threshold match ${index + 1}`
    ).join('\n');
    listResources.mockReturnValue([{ ...summary, sizeBytes: Buffer.byteLength(content, 'utf8') }]);
    loadResources.mockResolvedValue([{ ...summary, content }]);

    const result = await capability.fulfill({
      capability: 'resource.search',
      query: 'Threshold',
      group: 'characters'
    });

    expect(result).toMatchObject({
      status: 'success',
      metadata: {
        filesScanned: 1,
        matchCount: PROMPT_BUDGETS.workshopResource.searchMatches,
        truncated: false
      }
    });
    expect(result.content).toContain('Matches 1–20 of 20 in 1 file.');
    expect(result.content).not.toContain('<page>');
    expect(result.content).not.toContain('additional configured matches may not have been shown');
  });

  it('reports omitted configured files when the search-file cap is reached', async () => {
    const summaries = Array.from(
      { length: PROMPT_BUDGETS.workshopResource.searchFiles + 1 },
      (_, index) => ({
        group: 'characters' as const,
        path: `characters/person-${index}.md`,
        label: `Person ${index}`
      })
    );
    listResources.mockReturnValue(summaries);
    loadResources.mockImplementation(async (paths: string[]) => paths.map(resourcePath => ({
      ...summaries.find(item => item.path === resourcePath)!,
      content: 'No match.'
    })));

    const result = await capability.fulfill({ capability: 'resource.search', query: 'Raven' });

    expect(result).toMatchObject({
      status: 'partial',
      metadata: {
        filesScanned: PROMPT_BUDGETS.workshopResource.searchFiles,
        configuredFiles: PROMPT_BUDGETS.workshopResource.searchFiles + 1,
        truncated: true
      }
    });
    expect(loadResources).toHaveBeenCalledTimes(PROMPT_BUDGETS.workshopResource.searchFiles);
    expect(loadResources.mock.calls.flatMap(([paths]) => paths)).toHaveLength(
      PROMPT_BUDGETS.workshopResource.searchFiles
    );
  });

  it('applies the default line window before the hard byte limit', async () => {
    const content = Array.from(
      { length: PROMPT_BUDGETS.workshopResource.readDefaultLines + 5 },
      (_, index) => `Line ${index + 1}`
    ).join('\n');
    loadResources.mockResolvedValue([{ ...summary, content }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }]
    });

    expect(result.metadata).toMatchObject({
      startLine: 1,
      endLine: PROMPT_BUDGETS.workshopResource.readDefaultLines,
      totalLines: PROMPT_BUDGETS.workshopResource.readDefaultLines + 5,
      defaultLineWindow: true,
      truncated: false
    });
    expect(result.content).toContain(`Line ${PROMPT_BUDGETS.workshopResource.readDefaultLines}`);
    expect(result.content).not.toContain(`Line ${PROMPT_BUDGETS.workshopResource.readDefaultLines + 1}`);
  });

  it('reads an inclusive requested line window', async () => {
    const content = Array.from({ length: 100 }, (_, index) => `Line ${index + 1}`).join('\n');
    loadResources.mockResolvedValue([{ ...summary, content }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }],
      startLine: 41,
      endLine: 45
    });

    expect(result.metadata).toMatchObject({
      startLine: 41,
      endLine: 45,
      requestedEndLine: 45,
      totalLines: 100,
      defaultLineWindow: false,
      truncated: false
    });
    expect(result.content).toContain('Line 41');
    expect(result.content).toContain('Line 45');
    expect(result.content).not.toContain('Line 40');
    expect(result.content).not.toContain('Line 46');
  });

  it('enforces the shared byte ceiling at a whole line even when a larger line window is requested', async () => {
    // 1,000 lines of 99 characters: 100 bytes each with its separator.
    const largeContent = Array.from({ length: 1_000 }, () => 'a'.repeat(99)).join('\n');
    const wholeLines = Math.floor((PROMPT_BUDGETS.workshopResource.readBytes + 1) / 100);
    loadResources.mockResolvedValue([{ ...summary, content: largeContent }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }],
      startLine: 1,
      endLine: 2_000
    });

    // A line is never cut (ADR 2026-11-14 D2a): the read stops at the last whole line under the ceiling.
    expect(result.metadata).toMatchObject({
      startLine: 1,
      endLine: wholeLines,
      bytes: wholeLines * 100 - 1,
      totalBytes: 1_000 * 100 - 1,
      truncated: true
    });
    expect(result.metadata!.bytes as number).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopResource.readBytes);
    expect(result.content).toContain(`${PROMPT_BUDGETS.workshopResource.readBytes}-byte ceiling`);
    expect(result.content).toContain(`<startLine>${wholeLines + 1}</startLine>`);
  });

  it.each([
    ['LF', '\n'],
    ['CRLF', '\r\n']
  ])('stops before a line the ceiling would cut, after multi-line %s content', async (_label, separator) => {
    const first = 'a'.repeat(40_000);
    const second = 'b'.repeat(40_000);
    const content = [first, second, 'third'].join(separator);
    listResources.mockReturnValue([{ ...summary, sizeBytes: Buffer.byteLength(content, 'utf8') }]);
    loadResources.mockResolvedValue([{ ...summary, content }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }],
      startLine: 1,
      endLine: 3
    });

    // Line 2 would end mid-line at the ceiling, so the read stops after line 1 (ADR 2026-11-14 D2a).
    expect(result.metadata).toMatchObject({
      startLine: 1,
      endLine: 1,
      totalLines: 3,
      bytes: 40_000,
      truncated: true
    });
    expect(result.content).toContain('Lines: 1-1 of 3.');
    expect(result.content).not.toContain('bbbb');
  });

  it('measures complete CRLF reads on the same normalized basis', async () => {
    const content = 'First\r\nSecond\r\nThird';
    const normalizedBytes = Buffer.byteLength('First\nSecond\nThird', 'utf8');
    listResources.mockReturnValue([{ ...summary, sizeBytes: Buffer.byteLength(content, 'utf8') }]);
    loadResources.mockResolvedValue([{ ...summary, content }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }],
      endLine: 3
    });

    expect(result.metadata).toMatchObject({
      endLine: 3,
      bytes: normalizedBytes,
      totalBytes: normalizedBytes,
      windowBytes: normalizedBytes,
      truncated: false
    });
  });

  it('refuses an oversized read source before provider I/O', async () => {
    listResources.mockReturnValue([{
      ...summary,
      sizeBytes: PROMPT_BUDGETS.workshopResource.readSourceBytes + 1
    }]);

    const result = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/raven.md' }]
    });

    expect(result).toMatchObject({ status: 'failed' });
    expect(result.error).toContain('source-read ceiling');
    expect(loadResources).not.toHaveBeenCalled();
  });

  it('skips oversized search sources before provider I/O and reports the partial scan', async () => {
    listResources.mockReturnValue([{
      ...summary,
      sizeBytes: PROMPT_BUDGETS.workshopResource.searchFileBytes + 1
    }]);

    const result = await capability.fulfill({
      capability: 'resource.search',
      query: 'Threshold',
      group: 'characters'
    });

    expect(result).toMatchObject({
      status: 'partial',
      metadata: { filesScanned: 0, truncated: true }
    });
    expect(result.content).toContain('Search was bounded');
    expect(loadResources).not.toHaveBeenCalled();
  });

  it('rejects paths outside the configured catalog and ignores unrequested provider output', async () => {
    const unknown = await capability.fulfill({
      capability: 'resource.read',
      files: [{ group: 'characters', path: 'characters/unknown.md' }]
    });
    expect(unknown).toMatchObject({ status: 'rejected' });
    expect(unknown.error).toContain('configured project resources');
    expect(loadResources).not.toHaveBeenCalled();

    loadResources.mockResolvedValue([
      { ...summary, content: 'Allowed Raven evidence.' },
      { group: 'general', path: '../.env', label: 'Secret', content: 'TOKEN=never' }
    ]);
    const search = await capability.fulfill({ capability: 'resource.search', query: 'TOKEN' });
    expect(search.content).not.toContain('TOKEN=never');
    expect(search.metadata).toMatchObject({ matchCount: 0 });
  });

  it('qualifies a tolerant browse listing only for searches of affected groups', async () => {
    jest.mocked(factory.createProvider).mockResolvedValue({
      listResources, loadResources, incompleteGroups: new Set(['chapters'])
    });
    const search = { capability: 'resource.search', query: 'Raven' } as const;
    const result = await capability.fulfill(search);
    expect(result.content).toContain('at least 2 in at least 1 file');
    expect(result.content).toContain('catalog lookup or metadata read failure');
    expect((await capability.fulfill({ ...search, group: 'characters' })).status).toBe('success');
  });

  it('requests private diagnostics and keeps a failed listing out of the result', async () => {
    jest.mocked(factory.createProvider).mockRejectedValueOnce(new Error('private file name'));
    const result = await capability.fulfill({ capability: 'resource.search', query: 'Alice' });
    expect(factory.createProvider).toHaveBeenCalledWith(expect.any(Array), 'counts');
    expect(result.status).toBe('failed');
    expect(JSON.stringify(result)).not.toContain('private file name');
  });

  it('cascades cancellation before provider I/O', async () => {
    controller.abort(new Error('writer cancelled'));
    await expect(capability.fulfill({ capability: 'resource.catalog' }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(factory.createProvider).not.toHaveBeenCalled();
  });

  it('cascades cancellation after resource I/O begins and before evidence is returned', async () => {
    loadResources.mockImplementationOnce(async () => {
      controller.abort(new Error('writer cancelled during search'));
      return [{ ...summary, content: 'Raven waits.' }];
    });

    await expect(capability.fulfill({ capability: 'resource.search', query: 'waits' }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(loadResources).toHaveBeenCalledTimes(1);
  });
});
