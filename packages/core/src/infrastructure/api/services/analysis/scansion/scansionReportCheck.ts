import { CADENCE_COUNT_WORDS } from '@services/cadenceListen/cadenceListenPhrasing';
import { closesFence, parseFenceOpener, type FenceDelimiter } from '@/utils/markdownFences';

/**
 * The report is free markdown, so this is a light check and never a fence
 * (the Scansion addendum, SR7): it counts lines of the model's prose that
 * appear to state a measure, and removes nothing. English only. It can miss
 * a restated figure, and can count a line about the scene's own numbers.
 */
const MEASURE_NOUNS = [
  'syllable', 'syllables', 'beat', 'beats', 'stress', 'stresses', 'breath', 'breaths',
  'consonant', 'consonants', 'foot', 'feet', 'sag', 'sags', 'pileup', 'pileups'
];
const nouns = MEASURE_NOUNS.join('|');
const counted = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\p{Nd}+|${CADENCE_COUNT_WORDS.join('|')})[\\s-]+(?:\\p{L}+[\\s-]+)?(?:${nouns})(?![\\p{L}\\p{N}])`, 'iu'
);
// A stress map as the Measured table writes one: marks grouped by word, groups set apart by space.
// A lone number made of these digits (a year, a distance) is not one.
const stressMap = /(?<![\p{L}\p{N}])[012?]+(?:[ \t]+[012?]+){2,}(?![\p{L}\p{N}])/u;

/**
 * Fenced blocks are the model's revised prose, where a number belongs to the
 * story. A fence opens and closes by CommonMark's delimiter rule (the shared
 * helpers), so a `~~~` line inside a backtick fence is its text. `unclosed`
 * is true when the report ends inside its last block: a reply that was
 * stopped or cut off there.
 */
export function scansionFencedBlocks(markdown: string): { prose: string; blocks: string[]; unclosed: boolean } {
  const blocks: string[] = [];
  const prose: string[] = [];
  let open: { opener: FenceDelimiter; lines: string[] } | undefined;
  for (const line of markdown.split('\n')) {
    if (open) {
      if (closesFence(line, open.opener)) { blocks.push(open.lines.join('\n')); open = undefined; } else { open.lines.push(line); }
      continue;
    }
    const opener = parseFenceOpener(line);
    if (opener) { open = { opener, lines: [] }; } else { prose.push(line); }
  }
  if (open) { blocks.push(open.lines.join('\n')); }
  return { prose: prose.join('\n'), blocks, unclosed: open !== undefined };
}

export function scansionStatedMeasureLines(markdown: string): number {
  return scansionFencedBlocks(markdown).prose.split('\n')
    .filter(line => {
      const prose = line.replace(/\bline[ \t]+\p{Nd}+\b/giu, '');
      return counted.test(prose) || stressMap.test(prose);
    }).length;
}

export function scansionStatedMeasureNote(lines: number): string {
  if (lines === 0) { return ''; }
  const what = lines === 1 ? '1 line of this report appears' : `${lines} lines of this report appear`;
  return `> **A note from Prose Minion:** ${what} to state a count or a stress pattern in the model's own words. ` +
    'Models miscount sound. The figures under **Measured** and **Measured revisions** are the host\'s, and are the ones to go by.';
}
