import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { PassageSearchReportExport } from '@handlers/domain/PassageSearchReportExport';
import { formatCategorySearchAsMarkdown } from '@shared/utils/categorySearchReport';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import type { WorkshopCategorySearchRequest } from '@messages';
import type { CategorySearchPlan, CategorySearchRunResult } from '@services/search/CategorySearchService';
import { ProjectWorkshopCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
import type { ProjectScopeFilesOutcome } from '@/application/services/projectScopes/ProjectScopeFiles';

const card: WorkshopCategorySearchRequest = {
  category: 'weather', scopes: [{ kind: 'excerpt' }], wordLimit: 50, ngramMode: 'words', relevance: 'focused'
};
const plan: CategorySearchPlan = { key: 'engine-plan', modelId: 'model/search', calls: 1, items: 2, usd: .001,
  files: [{ relative: 'Excerpt', text: 'Storm rain' }], ngramMode: 'words' };
const report: CategorySearchRunResult = {
  query: 'weather', matchedWords: ['storm', 'rain'], timestamp: 1, partial: false, ended: 'complete',
  calls: { planned: 1, answered: 1, failed: 0, cancelled: 0, dispatched: 1, cut: 0, unsent: 0 },
  wordSearchResult: {
    options: { caseSensitive: false, contextWords: 10, clusterWindow: 100, minClusterSize: 3 },
    scannedFiles: [{ absolute: 'Excerpt', relative: 'Excerpt' }],
    targets: ['storm', 'rain'].map(target => ({
      target, normalized: target, totalOccurrences: 2, filesWithMatches: 1, overallAverageGap: 4,
      perFile: [{ file: 'Excerpt', relative: 'Excerpt', count: 2, averageGap: 4, clusters: [],
        occurrences: [{ index: 1, line: 4, snippet: '<prose-minion-split/> thunder '.repeat(10) }] }]
    }))
  }
};

function setup() {
  const file = { identity: 'excerpt', displayPath: 'Excerpt', text: 'Storm rain', lineOffset: 0, lines: 'text' as const };
  const resolved: ProjectScopeFilesOutcome = { kind: 'files', files: [file], leftOut: [] };
  const files = { editorNow: jest.fn(() => ({ editor: undefined })), resolve: jest.fn(async () => resolved) };
  const service = { plan: jest.fn().mockResolvedValue({ kind: 'planned', plan }), run: jest.fn().mockResolvedValue(report) };
  const reports = { openCategory: jest.fn().mockResolvedValue(true) };
  const port = new ProjectWorkshopCategorySearch(files, service, reports);
  return { files, resolved, service, reports, port };
}

it('resolves only the scoped input and prices without dispatch, and binds omitted identities to the price', async () => {
  const { files, resolved, service, reports, port } = setup();
  expect(await port.plan(card, undefined)).toMatchObject({ reason: 'plan-refused' });
  expect(files.resolve).not.toHaveBeenCalled();
  const first = await port.plan(card, 'Storm rain');
  expect(files.resolve).toHaveBeenCalledWith([{ kind: 'text', label: 'Excerpt', text: 'Storm rain' }], { editor: undefined }, PROMPT_BUDGETS.passageSearch);
  expect(service.plan).toHaveBeenCalledWith(expect.objectContaining({
    files: [{ identity: 'excerpt', relative: 'Excerpt', text: 'Storm rain' }]
  }));
  files.resolve.mockResolvedValueOnce({ ...resolved, leftOut: [{ identity: 'unreadable', reason: 'unreadable' }] });
  const second = await port.plan(card, 'Storm rain');
  if (!('estimate' in first && 'estimate' in second)) throw Error('expected plans');
  expect(first.estimate).toMatchObject({ model: 'model/search', calls: 1, usd: .001 });
  expect(second.estimate.planKey).not.toBe(first.estimate.planKey);
  expect(service.run).not.toHaveBeenCalled();

  const signal = new AbortController().signal;
  const result = await second.run(signal, jest.fn());
  expect(service.run).toHaveBeenCalledWith(plan, expect.objectContaining({ signal }));
  expect(result).toMatchObject({ partial: true, counts: { words: 2, occurrences: 4, files: 1, filesLeftOut: 1, filesPlanned: 2 } });
  expect(result.frame(undefined)?.frame).toContain('Partial results');
  await result.openReport();
  expect(reports.openCategory).toHaveBeenCalledWith(expect.objectContaining({ warnings: ['1 of 2 planned file(s) could not be read.'] }));
  expect(report.warnings).toBeUndefined();
});

it('fits evidence by complete terms with the caveat intact and keeps reserved input literal', async () => {
  const { port, reports } = setup();
  const planned = await port.plan(card, 'Storm rain');
  if (!('run' in planned)) throw Error('expected a plan');
  const held = await planned.run(new AbortController().signal, jest.fn());
  const all = held.frame(undefined)!;
  expect(all.shown).toBe(2);
  expect(all.frame).toContain('&lt;prose-minion-split/&gt;');
  expect(all.frame).not.toContain('<prose-minion-split/>');
  const one = held.frame({ freeInputTokens: (estimateTextTokens(all.frame) - 5) * 2 })!;
  expect(one.shown).toBe(1);
  expect(one.frame).toContain('Showing 1 of 2');
  expect(one.frame).toContain('- storm (2)');
  expect(one.frame).not.toContain('- rain (2)');
  expect(held.frame({ freeInputTokens: 1 })).toBeUndefined();
  expect(await held.openReport()).toBe(true);
  expect(reports.openCategory).toHaveBeenCalledWith(report);
});


it('opens the complete sidebar report in the editor without putting the report or path in logs', async () => {
  const shell = { openFileInEditor: jest.fn(), copyToClipboard: jest.fn() };
  const fileSystem = { writeFile: jest.fn(), createDirectory: jest.fn() };
  const logger = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const writer = new PassageSearchReportExport({
    shell, fileSystem, workspace: { workspaceFolders: () => [{ name: 'Novel', path: '/private-novel' }] }
  }, logger);
  expect(await writer.openCategory(report)).toBe(true);
  const [file, bytes] = fileSystem.writeFile.mock.calls[0];
  expect(file).toMatch(/^\/private-novel\/prose-minion\/reports\/category-search-[a-f0-9-]+\.md$/);
  expect(new TextDecoder().decode(bytes)).toBe(formatCategorySearchAsMarkdown(report));
  expect(shell.openFileInEditor).toHaveBeenCalledWith(file);
  expect(logger.appendLine.mock.calls.flat().join(' ')).not.toMatch(/private-novel|weather|storm|rain|thunder/);
});
