import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { StandardsService } from '@services/resources/StandardsService';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';

const context = { signal: new AbortController().signal, excerpt: 'Alice ran', selectedTexts: ['after the Rabbit.', 'Alice followed.'] };

function host() {
  const secretRoot = '/not-for-the-model';
  const listed: ContextResourceCandidate[] = ['one.md', 'broken.md'].map(relativePath => ({
    group: 'chapters', relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12
  }));
  const listGroupFiles = jest.fn(async () => listed);
  const readFile = jest.fn(async (path: string) => {
    if (path === listed[0].absolutePath) {
      return Buffer.from('Rabbit ran.');
    }
    throw new Error('sensitive path ' + path);
  });
  const fileSystem = createFakeFileSystem({ readFile });
  const workspace = createFakeWorkspace();
  const editor = { currentSelection: jest.fn(() => { throw new Error('live editor read'); }) };
  const limits = PROMPT_BUDGETS.workshopMeasure;
  const resolver = new ProjectScopeFiles({ limits: { ...limits, scopes: limits.files + limits.scopes },
    fileSystem, workspace, editor, listing: { listGroupFiles, listPatternFiles: jest.fn(), matchPatterns: jest.fn() } });
  const settings = createFakeSettings(Object.fromEntries([['wordSearch.caseSensitive', true], ['publishingStandards.preset', 'genre:absent']]));
  const logs = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const options = new ToolOptionsProvider(settings);
  const stats = new ProseStatsService(fileSystem, workspace, logs);
  const measures = new ProjectWorkshopMeasures(resolver, stats, new StyleFlagsService(), new WordFrequencyService(options, logs),
    new WordSearchService(options, fileSystem, workspace, logs), new StandardsService(secretRoot, fileSystem, settings, logs));
  return { measures, stats, logs, listGroupFiles, readFile, editor, secretRoot };
}

describe('ProjectWorkshopMeasures', () => {
  it('resolves markers and overlapping catalog scopes once, keeps per-file searching and Settings, and counts omissions', async () => {
    const { measures, listGroupFiles, readFile, editor } = host();
    const result = await measures.run({ capability: 'measure.search', scopes: [
      { kind: 'excerpt' }, { kind: 'selectedText' }, { kind: 'group', group: 'chapters' },
      { kind: 'file', file: { group: 'chapters', path: 'one.md' } }
    ], targets: ['Alice', 'alice', 'ran after'] }, context);
    expect(result).toMatchObject({ kind: 'rows', sources: 4, omitted: 1 });
    if (result.kind !== 'rows') {
      throw Error(result.reason);
    }
    expect(result.rows).toEqual(expect.arrayContaining(['Alice: 2 occurrences in 2 sources', 'alice: 0 occurrences in 0 sources', 'ran after: 0 occurrences in 0 sources']));
    expect(listGroupFiles).toHaveBeenCalledTimes(1);
    expect(readFile).toHaveBeenCalledTimes(2);
    expect(editor.currentSelection).not.toHaveBeenCalled();
  });

  it('preserves attached bodies individually, including more bodies than public scope elements', async () => {
    const { measures } = host();
    const selectedTexts = Array.from({ length: 15 }, (_, i) => `Tea ${i}.`);
    const result = await measures.run({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'selectedText' }] }, { ...context, selectedTexts });
    expect(result).toMatchObject({ kind: 'rows', sources: 15, rows: expect.arrayContaining([expect.stringMatching(/^F15:S1/)]) });
  });

  it('rejects missing context, oversize UTF-8 text or cancellation before starting the file listing', async () => {
    const { measures, listGroupFiles } = host();
    const request: WorkshopMeasureFirstRequest = { capability: 'measure.flags', scopes: [{ kind: 'group', group: 'chapters' }, { kind: 'selectedText' }] };
    const controller = new AbortController();
    controller.abort();
    for (const contextOverride of [{ selectedTexts: [] }, { selectedTexts: ['é'.repeat(PROMPT_BUDGETS.workshopMeasure.fileBytes)] }, { signal: controller.signal }]) {
      await expect(measures.run(request, { ...context, ...contextOverride })).resolves.toMatchObject({ kind: 'refused' });
    }
    expect(listGroupFiles).not.toHaveBeenCalled();
  });

  it('keeps a failing standards read and an unexpected service exception out of logs and refusal text', async () => {
    const { measures, logs, stats, secretRoot } = host();
    const request: WorkshopMeasureFirstRequest = { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }] };
    await expect(measures.run(request, context)).resolves.toMatchObject({ kind: 'rows', rows: expect.arrayContaining(['Words: 2']) });
    jest.spyOn(stats, 'analyze').mockImplementation(() => { throw new Error('private exception'); });
    const result = await measures.run(request, context);
    expect(result).toEqual({ kind: 'refused', reason: 'The measurement could not be completed.' });
    const logText = JSON.stringify(logs.appendLine.mock.calls);
    expect(logText).not.toContain(secretRoot);
    expect(logText).not.toContain('private exception');
    expect(logText).not.toContain(context.excerpt);
  });
});
