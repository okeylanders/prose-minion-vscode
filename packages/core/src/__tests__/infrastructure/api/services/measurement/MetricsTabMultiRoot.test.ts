/**
 * The Metrics tab in a two-root workspace (2.18 tech-debt sweep, slice 5).
 * Two roots each hold `ch01.md`. The tab used to deduplicate by the
 * workspace-relative path, without the root, so it counted the first root's
 * file and silently dropped the other: "Chapters: 1", 11 words, and a
 * chapter table with one `ch01.md` row. The persona measures deduplicate by
 * host identity and counted both, so the two disagreed. Now the tab counts
 * both by host identity, carries each one's root name (only when several
 * roots are open), and matches `measure.stats`.
 */
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { MetricsHandler } from '@/application/handlers/domain/MetricsHandler';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
import { MessageType } from '@messages';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import type { WorkshopStats } from '@services/measurement/WorkshopMeasureStatsRows';
import { StandardsService } from '@services/resources/StandardsService';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { metricsChapterLabel } from '@formatters';
import { createFakeEditorContext, createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';

interface Root { name: string; path: string; text: string }

const ALICE: Root = { name: 'alice', path: '/books/alice', text: 'Alice fell down the rabbit hole. She fell a long way.' };
const HATTER: Root = { name: 'hatter', path: '/books/hatter', text: 'The Hatter poured the tea.' };

function workspaceOf(roots: readonly Root[]) {
  const file = (root: Root) => `${root.path}/ch01.md`;
  const rootOf = (absolute: string) => roots.find(root => absolute.startsWith(`${root.path}/`))!;
  const fileSystem = createFakeFileSystem({}, Object.fromEntries(roots.map(root => [file(root), root.text])));
  const workspace = createFakeWorkspace({
    workspaceFolders: () => roots.map(({ name, path }) => ({ name, path })),
    asRelativePath: absolute => absolute.slice(rootOf(absolute).path.length + 1),
    findFiles: async folder => roots.filter(root => root.path === folder).map(file)
  });
  const editor = createFakeEditorContext();
  const settings = createFakeSettings({ 'publishingStandards.preset': 'none', 'wordFrequency.posEnabled': false });
  const listing: ContextResourceCandidate[] = roots.map(root => ({
    group: 'chapters', relativePath: 'ch01.md', absolutePath: file(root), sizeBytes: Buffer.byteLength(root.text), workspaceFolderPath: root.path
  }));
  const scopes = new ProjectScopeFiles({
    fileSystem, workspace, editor, limits: PROMPT_BUDGETS.passageSearch,
    listing: { listGroupFiles: async () => listing, listPatternFiles: jest.fn(), matchPatterns: jest.fn() }
  });
  const options = new ToolOptionsProvider(settings);
  const stats = new ProseStatsService();
  const flags = new StyleFlagsService();
  const frequency = new WordFrequencyService(options);
  const standards = new StandardsService('/ext', fileSystem, settings);
  const measures = new ProjectWorkshopMeasures(scopes, stats, flags, frequency, new WordSearchService(options, fileSystem, workspace), standards);
  const post = jest.fn().mockResolvedValue(true);
  const metrics = new MetricsHandler(stats, flags, frequency, standards, post, { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() },
    new TextSourceResolver(fileSystem, workspace, settings, editor));

  async function tab(): Promise<WorkshopStats> {
    await metrics.handleMeasureProseStats({
      type: MessageType.MEASURE_PROSE_STATS, source: 'webview.metrics.tab', timestamp: 1,
      payload: { source: { mode: 'chapters', pathText: '**/*.md' } }
    });
    return post.mock.calls.at(-1)[0].payload.result;
  }
  async function measured(): Promise<readonly string[]> {
    const result = await measures.run({ capability: 'measure.stats', scopes: [{ kind: 'group', group: 'chapters' }] },
      { signal: new AbortController().signal, selectedTexts: [] });
    if (result.kind === 'refused') {
      throw Error(result.reason);
    }
    return result.rows;
  }
  return { tab, measured };
}

describe('the Metrics tab across workspace roots', () => {
  it('counts the same-named file in each root, names each by its root, and matches measure.stats', async () => {
    const { tab, measured } = workspaceOf([ALICE, HATTER]);
    const report = await tab();

    expect({ chapters: report.chapterCount, words: report.wordCount }).toEqual({ chapters: 2, words: 16 });
    expect(report.perChapterStats!.map(chapter => [chapter.path, chapter.root, chapter.stats.wordCount]))
      .toEqual([['ch01.md', 'alice', 11], ['ch01.md', 'hatter', 5]]);
    expect(report.perChapterStats!.map(metricsChapterLabel)).toEqual(['ch01.md\u00a0· alice', 'ch01.md\u00a0· hatter']);

    const rows = await measured();
    expect(rows).toEqual(expect.arrayContaining([
      `Words: ${report.wordCount}`, `Chapters: ${report.chapterCount}`, `Sentences: ${report.sentenceCount}`,
      `F1 · Words: ${report.perChapterStats![0].stats.wordCount}`, `F2 · Words: ${report.perChapterStats![1].stats.wordCount}`
    ]));
  });

  it('leaves a single root as it was: one file, its plain name, no root', async () => {
    const { tab, measured } = workspaceOf([ALICE]);
    const report = await tab();

    expect({ chapters: report.chapterCount, words: report.wordCount }).toEqual({ chapters: 1, words: 11 });
    expect(report.perChapterStats!.map(chapter => [chapter.path, 'root' in chapter])).toEqual([['ch01.md', false]]);
    expect(report.perChapterStats!.map(metricsChapterLabel)).toEqual(['ch01.md']);
    expect(await measured()).toEqual(expect.arrayContaining([`Words: ${report.wordCount}`, `Chapters: ${report.chapterCount}`]));
  });
});
