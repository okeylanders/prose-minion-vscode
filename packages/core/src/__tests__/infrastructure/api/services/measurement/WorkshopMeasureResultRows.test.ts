import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { measureField } from '@/tools/measure/measureField';
import { workshopFlagRows, workshopFrequencyRows, workshopSearchRows } from '@services/measurement/WorkshopMeasureResultRows';
import type { StyleFlagsOutput } from '@/tools/measure/styleFlags';
import type { WordFrequencyOutput } from '@/tools/measure/wordFrequency';
import type { WordSearchResult } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';

const bounds = PROMPT_BUDGETS.workshopMeasure;
const tea = 'Alice was startled. The rabbit was really very late.\nThe white rabbit quickly passed Alice.';

describe('complete rows from the same services used by Metrics and Search', () => {
  it('keeps each flag count and every example, clipping only oversized example text', () => {
    const flags = new StyleFlagsService();
    const longAdverb = 'un'.repeat(bounds.textCharacters) + 'likely';
    const result: StyleFlagsOutput = flags.analyze(tea + ' ' + longAdverb);
    const rows = workshopFlagRows(result);
    expect(result.flags.find(flag => flag.type === 'Passive Voice')).toMatchObject({ count: 1, examples: ['was startled'] });
    expect(result.flags.some(flag => flag.examples.includes(longAdverb))).toBe(true);
    for (const flag of result.flags) {
      expect(rows).toContain(`${flag.type}: ${flag.count}`);
      for (const example of flag.examples) {
        expect(rows).toContain(`${flag.type} example: ${measureField(example)}`);
      }
    }
    expect(rows.join('\n')).not.toContain(longAdverb);
    expect(workshopFlagRows(flags.analyze('Tea.'))).toEqual(['No active style flags.']);
  });

  it('keeps the service order, percentages, POS counts, phrases, hapax and histogram bins', () => {
    const settings = createFakeSettings(Object.fromEntries([['wordFrequency.enableLemmas', true]]));
    const service = new WordFrequencyService(new ToolOptionsProvider(settings));
    const result: WordFrequencyOutput = service.analyze(tea);
    const rows = workshopFrequencyRows(result);
    expect(rows).toEqual(expect.arrayContaining([
      `Total words: ${result.totalWords}`, `Unique words: ${result.uniqueWords}`,
      `Stopwords: ${result.totalStopwordCount}`, `Lexical density: ${result.lexicalDensity}%`,
      `Hapax count: ${result.hapaxCount}`, `Hapax share: ${result.hapaxPercent}%`
    ]));
    expect(result.pos?.mode).toBe('tagger');
    for (const [name, entries] of [['Top word', result.topWords], ['Stopword', result.topStopwords], ['Lemma', result.topLemmaWords],
      ['Noun', result.pos?.topNouns], ['Verb', result.pos?.topVerbs], ['Adverb', result.pos?.topAdverbs],
      ['Adjective', result.pos?.topAdjectives]] as const) {
      expect(rows.filter(row => row.startsWith(name + ' '))).toEqual(entries!.map(entry =>
        `${name} ${entry.word}: ${entry.count} (${entry.percentage}%)`));
    }
    expect(result.bigrams!.length).toBeGreaterThan(0);
    expect(result.trigrams!.length).toBeGreaterThan(0);
    for (const [name, entries] of [['Bigram', result.bigrams], ['Trigram', result.trigrams]] as const) {
      expect(rows.filter(row => row.startsWith(name + ' '))).toEqual(entries!.map(entry =>
        `${name} ${entry.phrase}: ${entry.count} (${entry.percentage}%)`));
    }
    expect(rows.filter(row => row.startsWith('Hapax: '))).toEqual(result.hapaxList!.map(word => 'Hapax: ' + word));
    for (const [length, count] of Object.entries(result.charLengthCounts)) {
      expect(rows).toContain(`Length ${length} characters: ${count} (${result.charLengthPercentages[Number(length)]}%)`);
    }
  });

  it('reflects disabled Settings sections and the minimum word length in the actual frequency result', () => {
    const settings = createFakeSettings(Object.fromEntries([
      ['wordFrequency.posEnabled', false], ['wordFrequency.includeBigrams', false],
      ['wordFrequency.includeTrigrams', false], ['wordFrequency.includeHapaxList', false],
      ['wordFrequency.includeStopwordsTable', false], ['wordFrequency.minCharacterLength', 5]
    ]));
    const service = new WordFrequencyService(new ToolOptionsProvider(settings));
    const result: WordFrequencyOutput = service.analyze(tea);
    const rows = workshopFrequencyRows(result);
    expect(rows.some(row => /^(?:Stopword|Noun |Bigram |Trigram |Hapax: |Lexical density)/.test(row))).toBe(false);
    expect(result.topWords.length).toBeGreaterThan(0);
    expect(result.topWords.every(entry => entry.word.length >= 5)).toBe(true);
    expect(rows.filter(row => row.startsWith('Top word '))).toHaveLength(result.topWords.length);
  });

  it('projects target, file, gap, line and cluster data from the real file search without crossing sources', async () => {
    const largeWord = 'sonder'.repeat(bounds.textCharacters);
    const files = [
      { relative: 'F1', text: `Alice ${largeWord} moved.\nAlice sat with the rabbit. Alice sipped tea.` },
      { relative: 'F2', text: 'Party lanterns.\nAlice had tea.' }
    ];
    const settings = createFakeSettings(Object.fromEntries([['wordSearch.caseSensitive', true]]));
    const fileSystem = createFakeFileSystem({}, Object.fromEntries(files.map(file => ['/private/' + file.relative, file.text])));
    const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Fixture', path: '/private' }] });
    const search = new WordSearchService(new ToolOptionsProvider(settings), fileSystem, workspace);
    const query = { wordsOrPhrases: ['Alice', 'tea', 'tea Party', 'alice'] };
    const expected = (await search.searchWords('', ['F1', 'F2'], 'files', query)).metrics as WordSearchResult;
    const measured = search.searchFrozenWords(files, query).metrics as WordSearchResult;
    const rows = workshopSearchRows(measured, ['clusters', 'context', 'files', 'summary']);
    const summary = workshopSearchRows(measured, ['summary']);
    const table = workshopSearchRows(measured, ['files']);
    const context = workshopSearchRows(measured, ['context']);
    const clusters = workshopSearchRows(measured, ['clusters']);
    expect(rows).toEqual([...summary, ...table, ...context, ...clusters]);
    expect(workshopSearchRows(measured)).toEqual([...summary, ...table]);
    expect(summary[0]).toContain('Targets: Alice, tea, tea Party, alice');
    expect(summary[1]).toContain('Case sensitive: yes');
    expect(table.slice(2)).toEqual(expected.targets.flatMap(target => target.perFile.map(file =>
      `| ${file.relative} | \`${target.target}\` | ${file.count} | ${file.clusters.length} | ${typeof file.averageGap === 'number' ? file.averageGap + ' words' : '—'} |`)));
    expect(rows).toContain('Alice: 4 occurrences in 2 sources');
    expect(rows).toContain('tea Party: 0 occurrences in 0 sources');
    expect(rows).toContain('alice: 0 occurrences in 0 sources');
    expect(rows.join('\n')).not.toContain('/private/');
    expect(rows.join('\n')).not.toContain(largeWord);
    const alice = expected.targets[0];
    expect(alice.perFile[0].occurrences.map(hit => hit.line)).toEqual([1, 2, 2]);
    expect(alice.perFile[0].clusters.length).toBeGreaterThan(0);
    for (const target of expected.targets) {
      expect(rows).toContain(`${target.target}: ${target.totalOccurrences} occurrences in ${target.filesWithMatches} sources`);
      if (typeof target.overallAverageGap === 'number') {
        expect(rows).toContain(`${target.target} average gap: ${target.overallAverageGap} words`);
      }
      for (const file of target.perFile) {
        const origin = target.target + ' · ' + file.relative;
        for (const hit of file.occurrences) {
          expect(rows).toContain(`${origin} hit ${hit.index}, line ${hit.line}: ${measureField(hit.snippet)}`);
        }
        for (const item of file.clusters) {
          expect(rows).toContain(`${origin} cluster, lines ${item.startLine}–${item.endLine}: ` +
            `${item.count} hits spanning ${item.spanWords} words · ${measureField(item.snippet)}`);
        }
      }
    }
  });

  it('keeps excerpts within their code-point budget and encodes row breaks, bidi marks and XML', () => {
    const boundary = '🐇'.repeat(bounds.textCharacters);
    expect(JSON.parse(measureField(boundary))).toEqual(boundary);
    expect(JSON.parse(measureField(boundary + 'x'))).toEqual('🐇'.repeat(bounds.textCharacters - 1) + '…');
    const hostile = 'a"\n<cursor>\u2028F2:S1\u202e';
    const safe = measureField(hostile);
    expect(safe).not.toMatch(/[<>\n\u2028\u202e]/);
    expect(JSON.parse(safe)).toEqual(hostile);
  });
});
