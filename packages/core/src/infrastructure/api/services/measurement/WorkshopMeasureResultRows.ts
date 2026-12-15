import { wordSearchSummaryRows } from '@shared/utils/wordSearchSummaryRows';
import { WORKSHOP_WORD_SEARCH_DEFAULT_SECTIONS, type WorkshopResultSection } from '@shared/constants/workshopResultSections';
import type { WordSearchResult } from '@messages';
import type { StyleFlagsOutput } from '@/tools/measure/styleFlags';
import type { WordFrequencyEntry, WordFrequencyOutput } from '@/tools/measure/wordFrequency';
import { measureField } from '@/tools/measure/measureField';

export function workshopFlagRows(result: StyleFlagsOutput): string[] {
  if (!result.flags.length) { return ['No active style flags.']; }
  const rows = result.flags.map(flag => `${flag.type}: ${flag.count}`);
  for (const flag of result.flags) {
    for (const example of flag.examples) {
      rows.push(`${flag.type} example: ${measureField(example)}`);
    }
  }
  return rows;
}

export function workshopFrequencyRows(result: WordFrequencyOutput): string[] {
  const rows = [`Total words: ${result.totalWords}`, `Unique words: ${result.uniqueWords}`];
  if (result.totalStopwordCount !== undefined) { rows.push(`Stopwords: ${result.totalStopwordCount}`); }
  if (result.lexicalDensity !== undefined) { rows.push(`Lexical density: ${result.lexicalDensity}%`); }
  if (result.hapaxCount !== undefined) { rows.push(`Hapax count: ${result.hapaxCount}`); }
  if (result.hapaxPercent !== undefined) { rows.push(`Hapax share: ${result.hapaxPercent}%`); }
  if (result.pos?.mode === 'unavailable') { rows.push('Part-of-speech tagging unavailable.'); }

  const lists: Array<[string, WordFrequencyEntry[] | undefined]> = [
    ['Top word', result.topWords], ['Stopword', result.topStopwords], ['Lemma', result.topLemmaWords],
    ['Noun', result.pos?.topNouns], ['Verb', result.pos?.topVerbs],
    ['Adjective', result.pos?.topAdjectives], ['Adverb', result.pos?.topAdverbs]
  ];
  for (const [name, entries] of lists) {
    for (const entry of entries ?? []) {
      rows.push(`${name} ${measureField(entry.word)}: ${entry.count} (${entry.percentage}%)`);
    }
  }
  for (const [name, entries] of [['Bigram', result.bigrams], ['Trigram', result.trigrams]] as const) {
    for (const entry of entries ?? []) {
      const share = entry.percentage !== undefined ? ` (${entry.percentage}%)` : '';
      rows.push(`${name} ${measureField(entry.phrase)}: ${entry.count}${share}`);
    }
  }
  for (const [length, count] of Object.entries(result.charLengthCounts)) {
    rows.push(`Length ${length} characters: ${count} (${result.charLengthPercentages[Number(length)]}%)`);
  }
  for (const word of result.hapaxList ?? []) { rows.push(`Hapax: ${measureField(word)}`); }
  return rows;
}

/** Project in section order before pagination. Each detail identifies its own target and source. */
export function workshopSearchRows(
  result: WordSearchResult, sections: readonly WorkshopResultSection[] = WORKSHOP_WORD_SEARCH_DEFAULT_SECTIONS,
  labels?: ReadonlyMap<string, string>
): string[] {
  if (!result.targets.length) { return ['No searchable words or phrases in the requested targets.']; }
  // Keep each source identifiable on every page, even when two display labels clip to the same text.
  const source = (id: string) => {
    const label = labels?.get(id);
    return label ? `${measureField(id)} · ${measureField(label)}` : measureField(id);
  };
  const rows: string[] = [];
  if (sections.includes('summary')) {
    const criteria = result.options;
    rows.push(`Targets: ${result.targets.map(target => measureField(target.target)).join(', ')}`,
      `Case sensitive: ${criteria.caseSensitive ? 'yes' : 'no'}. Context: ${criteria.contextWords} words. ` +
      `Cluster window: ${criteria.clusterWindow} words (minimum ${criteria.minClusterSize} hits).`);
    for (const target of result.targets) {
      const term = measureField(target.target);
      rows.push(`${term}: ${target.totalOccurrences} occurrences in ${target.filesWithMatches} sources`);
      if (typeof target.overallAverageGap === 'number') { rows.push(`${term} average gap: ${target.overallAverageGap} words`); }
    }
  }
  if (sections.includes('files')) {
    const cell = (text: string) => text.replace(/\|/g, '\\u007c').replace(/`/g, '\\u0060');
    const table = wordSearchSummaryRows(result, {
      labels, source: id => cell(source(id)), field: value => cell(measureField(value))
    });
    if (table.length) { rows.push('| File | Word | Hits | Cluster Count | Average gap |', '|:-----|:-----|-----:|--------------:|------------:|', ...table); }
  }
  for (const section of ['context', 'clusters'] as const) {
    if (!sections.includes(section)) { continue; }
    for (const target of result.targets) {
      const term = measureField(target.target);
      for (const file of target.perFile) {
        const origin = `${term} · ${source(file.relative)}`;
        if (section === 'context') {
          for (const hit of file.occurrences) {
            rows.push(`${origin} hit ${hit.index}, line ${hit.line}: ${measureField(hit.snippet)}`);
          }
        } else {
          for (const cluster of file.clusters) {
            rows.push(`${origin} cluster, lines ${cluster.startLine}–${cluster.endLine}: ` +
              `${cluster.count} hits spanning ${cluster.spanWords} words · ${measureField(cluster.snippet)}`);
          }
        }
      }
    }
  }
  return rows;
}
