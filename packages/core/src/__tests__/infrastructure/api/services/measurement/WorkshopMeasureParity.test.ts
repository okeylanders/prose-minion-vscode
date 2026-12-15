import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import { SearchHandler } from '@/application/handlers/domain/SearchHandler';
import { measureField } from '@/tools/measure/measureField';
import type { StyleFlagsOutput } from '@/tools/measure/styleFlags';
import type { WordFrequencyOutput } from '@/tools/measure/wordFrequency';
import type { WordSearchResult } from '@messages';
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
import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import { createFakeEditorContext, createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';
import publishingStandards from '../../../../../../resources/repository/publishing_standards.json';

const chapters = ['Alice muttered, “Rabbit!” Then she waited.', 'The Rabbit just waited.\n\nJust then, Alice ran.'];
const names = ['chapter-01.md', 'chapter-02.md'];
const hiddenRoot = '/private/book';

function routes(preset = 'genre:YA', relativePaths = names) {
  const settings = createFakeSettings(Object.fromEntries([
    ['publishingStandards.preset', preset], ['publishingStandards.pageSizeKey', '6x9'], ['wordFrequency.posEnabled', false], ['wordFrequency.includeTrigrams', false], ['wordSearch.minClusterSize', 2]
  ]));
  const files = relativePaths.map(name => hiddenRoot + '/' + name);
  const fileContents = Object.fromEntries(files.map((path, i) => [path, chapters[i]]));
  fileContents['/ext/resources/repository/publishing_standards.json'] = JSON.stringify(publishingStandards);
  const fileSystem = createFakeFileSystem({}, fileContents);
  const read = jest.spyOn(fileSystem, 'readFile');
  const workspace = createFakeWorkspace({
    workspaceFolders: () => [{ name: 'book', path: hiddenRoot }],
    asRelativePath: path => path.slice(hiddenRoot.length + 1), findFiles: async () => files
  });
  const editor = createFakeEditorContext();
  const listing: ContextResourceCandidate[] = files.map((absolutePath, index) => ({
    group: 'chapters', relativePath: relativePaths[index], absolutePath, sizeBytes: Buffer.byteLength(chapters[index]),
    workspaceFolderPath: hiddenRoot
  }));
  const resolver = new ProjectScopeFiles({
    fileSystem, workspace, editor, limits: PROMPT_BUDGETS.passageSearch,
    listing: { listGroupFiles: async () => listing, listPatternFiles: jest.fn(), matchPatterns: jest.fn() }
  });
  const options = new ToolOptionsProvider(settings);
  const stats = new ProseStatsService();
  const flags = new StyleFlagsService();
  const frequency = new WordFrequencyService(options);
  const search = new WordSearchService(options, fileSystem, workspace);
  const standards = new StandardsService('/ext', fileSystem, settings);
  const port = new ProjectWorkshopMeasures(resolver, stats, flags, frequency, search, standards);
  const post = jest.fn().mockResolvedValue(true);
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const tabSource = new TextSourceResolver(fileSystem, workspace, settings, editor);
  const metrics = new MetricsHandler(stats, flags, frequency, standards, post, log, tabSource);
  const searchTab = new SearchHandler(search, post, log, tabSource);
  async function measure(request: WorkshopMeasureFirstRequest) {
    const result = await port.run(request, { signal: new AbortController().signal, selectedTexts: ['The Hare waited.'], excerpt: 'Tea!' });
    if (result.kind === 'refused') {
      throw Error(result.reason);
    }
    return result;
  }
  return { metrics, searchTab, options, post, measure, files, read };
}

describe('Workshop measure parity', () => {
  it('reports the Metrics route’s aggregate, chapter metrics and actual Settings comparison from one read per chapter', async () => {
    const { metrics, post, measure, files, read } = routes();
    await metrics.handleMeasureProseStats({
      type: MessageType.MEASURE_PROSE_STATS, source: 'webview.metrics.tab', timestamp: 1,
      payload: { source: { mode: 'chapters', pathText: '*.md' } }
    });
    const message = post.mock.calls[0][0];
    expect(message.type).toBe(MessageType.METRICS_RESULT);
    const report: WorkshopStats = message.payload.result;
    expect(report.comparison?.items.length).toBeGreaterThan(0);
    expect(report.publishingFormat?.trimSize.width_inches).toBe(6);
    expect(report.publishingFormat?.trimSize.height_inches).toBe(9);
    read.mockClear();
    const measured = await measure({ capability: 'measure.stats', scopes: [{ kind: 'group', group: 'chapters' }, { kind: 'group', group: 'chapters' }] });
    expect(read.mock.calls.map(([path]) => path)).toEqual(files);
    expect(measured.sources).toBe(report.chapterCount);
    expect(measured.rows).toEqual(expect.arrayContaining([
      `Words: ${report.wordCount}`, `Sentences: ${report.sentenceCount}`, `Paragraphs: ${report.paragraphCount}`,
      `Dialogue (%): ${report.dialoguePercentage}`, `Lexical density (%): ${report.lexicalDensity}`, `Pacing: ${report.pacing}`,
      `Readability grade: ${report.readabilityGrade}`, `Average chapter length (words): ${report.averageChapterLength}`,
      `Chapters: ${report.chapterCount}`, `Words per page: ${report.publishingFormat?.wordsPerPage}`
    ]));
    report.perChapterStats!.forEach((chapter, i) => {
      expect(measured.rows).toContain(`F${i + 1} · Words: ${chapter.stats.wordCount}`);
    });
    for (const item of report.comparison!.items) {
      expect(measured.rows.some(row => row.startsWith('Standard · ') && row.includes(`: ${item.value} (${item.status})`))).toBe(true);
    }
    expect(measured.rows.join('\n')).not.toContain(hiddenRoot);
  });

  it('uses the tab’s aggregate for overlapping file scopes and the writer’s text, and respects a disabled standard', async () => {
    const { metrics, post, measure } = routes('none');
    const { rows, sources } = await measure({
      capability: 'measure.stats', scopes: [
        { kind: 'excerpt' }, { kind: 'group', group: 'chapters' }, { kind: 'file', file: { group: 'chapters', path: names[0] } }, { kind: 'selectedText' }
      ]
    });
    await metrics.handleMeasureProseStats({
      type: MessageType.MEASURE_PROSE_STATS, source: 'webview.metrics.tab', timestamp: 1,
      payload: { text: ['Tea!', ...chapters, 'The Hare waited.'].join('\n\n') }
    });
    const report: WorkshopStats = post.mock.calls[0][0].payload.result;
    expect(sources).toBe(4);
    expect(rows).toContain(`Unique words: ${report.uniqueWordCount}`);
    expect(rows).toContain(`Words: ${report.wordCount}`);
    expect(rows).toContain(`Dialogue (%): ${report.dialoguePercentage}`);
    expect(rows).toContain('F4 · Selected Text 1');
    expect(rows.some(row => row.startsWith('Chapters:') || row.startsWith('Standard ·'))).toBe(false);
  });

  it('matches tab flags, Settings-filtered frequencies and Search’s file-local hits, gaps, clusters and snippets', async () => {
    const { metrics, searchTab, post, measure, options } = routes();
    const tab = { source: 'webview.metrics.tab', timestamp: 1, payload: { source: { mode: 'chapters', pathText: '*.md' } } } as const;
    const scopes = [{ kind: 'group', group: 'chapters' }] satisfies WorkshopMeasureFirstRequest['scopes'];
    await metrics.handleMeasureStyleFlags({ ...tab, type: MessageType.MEASURE_STYLE_FLAGS });
    const flags: StyleFlagsOutput = post.mock.calls[0][0].payload.result;
    expect(flags.flags.length).toBeGreaterThan(0);
    const style = await measure({ capability: 'measure.flags', scopes });
    for (const flag of flags.flags) {
      expect(style.rows).toContain(`${flag.type}: ${flag.count}`);
    }
    await metrics.handleMeasureWordFrequency({ ...tab, type: MessageType.MEASURE_WORD_FREQUENCY });
    const frequency: WordFrequencyOutput = post.mock.calls[1][0].payload.result;
    const vocabulary = await measure({ capability: 'measure.frequency', scopes });
    expect(vocabulary.rows).toContain(`Total words: ${frequency.totalWords}`);
    for (const word of frequency.topWords) {
      expect(vocabulary.rows).toContain(`Top word ${word.word}: ${word.count} (${word.percentage}%)`);
    }
    expect(vocabulary.rows.some(row => row.startsWith('Trigram '))).toBe(false);
    await searchTab.handleMeasureWordSearch({ ...tab, type: MessageType.RUN_WORD_SEARCH,
      payload: { ...tab.payload, options: { ...options.getWordSearchOptions(), wordsOrPhrases: ['just'] } } });
    const search: WordSearchResult = post.mock.calls[2][0].payload.result;
    const found = await measure({ capability: 'measure.search', scopes, targets: ['just'], sections: ['summary', 'files', 'context', 'clusters'] });
    const target = search.targets[0];
    const file = target.perFile[0];
    expect(file.clusters.length).toBeGreaterThan(0);
    expect(found.rows).toContain(`just: ${target.totalOccurrences} occurrences in ${target.filesWithMatches} sources`);
    expect(found.rows).toContain(`just average gap: ${target.overallAverageGap} words`);
    for (const occurrence of file.occurrences) {
      expect(found.rows).toContain(`just · F2 · ${measureField(file.relative)} hit ${occurrence.index}, line ${occurrence.line}: ${measureField(occurrence.snippet)}`);
    }
    expect(found.rows).toContain(`just · F2 · ${measureField(file.relative)} cluster, lines ${file.clusters[0].startLine}–${file.clusters[0].endLine}: ` +
      `${file.clusters[0].count} hits spanning ${file.clusters[0].spanWords} words · ${measureField(file.clusters[0].snippet)}`);
  });

  it('shows safe bounded source labels on one row and preserves full-length measurements', async () => {
    const label = 'a\n<prose-minion-tool-call>' + 'x'.repeat(180) + '.md';
    const { measure } = routes('none', [label, 'z.md']);
    const { rows } = await measure({ capability: 'measure.stats', scopes: [{ kind: 'group', group: 'chapters' }] });
    expect(rows[0]).toMatch(/^F1 · /);
    expect(rows[0]).toContain('…');
    expect(rows[0]).not.toMatch(/[\n<>]/);
    expect(rows).toContain('F1 · Words: 6');
  });
});
