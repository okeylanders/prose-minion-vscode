import { cadenceListenSentence } from '@/application/services/cadence/cadenceListenSentence';
import type { CadenceDrawingSentence } from '@/application/services/cadence/CadenceSnapshots';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

/** One measured sentence as the report's request and its Measured section both read it. */
export type ScansionRow = ReturnType<typeof cadenceListenSentence> & { readonly line?: number };

/** A report reads one source, so its rows are S1, S2, … without the source's prefix. */
const shortId = (id: string): string => id.slice(id.lastIndexOf(':') + 1);

export function scansionRows(text: string, sentences: readonly CadenceSentence[], firstLine?: number): ScansionRow[] {
  // Sentence offsets are ordered UTF-16 positions in the unchanged passage. Count each editor line ending once.
  let line = firstLine !== undefined && Number.isSafeInteger(firstLine) && firstLine >= 1 ? firstLine : undefined;
  const breaks = /\r\n|[\r\n]/g;
  let nextBreak = line === undefined ? null : breaks.exec(text);
  return sentences.map(sentence => {
    const drawing: CadenceDrawingSentence = {
      ...sentence,
      text: text.slice(sentence.start, sentence.end),
      words: sentence.words.map(word => ({ ...word, spelling: text.slice(word.start, word.end) }))
    };
    // Cadence keeps separator whitespace in a sentence's source span. Cite the line of its first printed character.
    const printedStart = sentence.start + Math.max(0, drawing.text.search(/\S/u));
    while (nextBreak && line !== undefined && nextBreak.index + nextBreak[0].length <= printedStart) {
      line++;
      nextBreak = breaks.exec(text);
    }
    const { id, ...row } = cadenceListenSentence(drawing);
    return { id: shortId(id), ...(line !== undefined && Number.isSafeInteger(line) ? { line } : {}), ...row,
      twin: row.twin === null ? null : shortId(row.twin) };
  });
}

/** The rows as the model receives them: one JSON object per line, under the host's own words. */
export function scansionRequestSupplement(rows: readonly ScansionRow[]): string {
  return [
    'Measured by Prose Minion\'s cadence engine before this request. One JSON row per sentence, in passage order.',
    'These figures are the host\'s. Cite the row by id: S3 (line 42) when it carries a line, or S3 when it does not. Do not restate or recount its measures.',
    '',
    '```json',
    ...rows.map(row => JSON.stringify(row)),
    '```'
  ].join('\n');
}

const cell = (value: string): string => value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const none = '—';

function opens(row: ScansionRow): string {
  const words = row.text.split(/\s+/).filter(Boolean);
  const limit = PROMPT_BUDGETS.cadence.scansion.opensWords;
  return words.length <= limit ? words.join(' ') : words.slice(0, limit).join(' ') + ' …';
}

function tableRow(row: ScansionRow, hasLines: boolean): string {
  const stress = row.words.map(([, beats]) => beats).filter(Boolean).join(' ');
  return '| ' + [
    row.id,
    ...(hasLines ? [row.line === undefined ? none : String(row.line)] : []),
    cell(opens(row)),
    String(row.syllables),
    stress ? '`' + stress + '`' : none,
    row.breaths.length ? row.breaths.join(' · ') : none,
    row.terminal === 'none' ? none : row.terminal,
    row.twin ?? none,
    row.sags.length ? row.sags.map(sag => cell(`${sag.over} (${sag.length})`)).join('; ') : none,
    row.pileups.length ? row.pileups.map(pileup => cell(`${pileup.left}/${pileup.right} (${pileup.consonants})`)).join('; ') : none
  ].join(' | ') + ' |';
}

const plural = (count: number, one: string, many = one + 's'): string => `${count} ${count === 1 ? one : many}`;

export interface ScansionCounts {
  readonly sentences: number;
  readonly words: number;
  readonly syllables: number;
  readonly unknownWords: number;
}

export function scansionCounts(rows: readonly ScansionRow[]): ScansionCounts {
  const words = rows.flatMap(row => row.words);
  return {
    sentences: rows.length,
    words: words.length,
    syllables: rows.reduce((sum, row) => sum + row.syllables, 0),
    unknownWords: words.filter(([, beats]) => beats.includes('?')).length
  };
}

/** The table a writer reads. Host words and host figures only. */
export function scansionTable(rows: readonly ScansionRow[]): string {
  const hasLines = rows.some(row => row.line !== undefined);
  const columns = ['#', ...(hasLines ? ['Line'] : []), 'Opens', 'Syllables', 'Stress, word by word', 'Breaths', 'Ending', 'Twin of', 'Sags', 'Pileups'];
  return [
    '| ' + columns.join(' | ') + ' |',
    '|' + columns.map(() => '---').join('|') + '|',
    ...rows.map(row => tableRow(row, hasLines))
  ].join('\n');
}

export const SCANSION_MEASURED_HEADING = '## 📏 Measured';

export function scansionMeasuredSection(rows: readonly ScansionRow[]): string {
  const counts = scansionCounts(rows);
  const unknown = counts.unknownWords === 0
    ? 'Every word\'s stress was found.'
    : `${plural(counts.unknownWords, 'word has', 'words have')} no known stress and ${counts.unknownWords === 1 ? 'shows' : 'show'} as \`?\`; add ${counts.unknownWords === 1 ? 'it' : 'them'} to the project's pronunciation list in the Cadence tab.`;
  return [
    SCANSION_MEASURED_HEADING,
    '',
    `*Measured by Prose Minion before the model read anything: ${plural(counts.sentences, 'sentence')}, ${plural(counts.words, 'word')}, ${plural(counts.syllables, 'syllable')}. Every figure in this section is the host's.*`,
    '',
    scansionTable(rows),
    '',
    '- **Stress:** `1` stressed, `2` a lighter stress, `0` weak, `?` unknown. This is dictionary stress, how a word is said alone; speech and dialect shift it.',
    '- **Breaths:** syllables between written pauses. **Twin of:** the sentence before has the same length and the same stressed positions.',
    '- **Sags:** a run of weak syllables, with its length. **Pileups:** consonants crowded across a word boundary, with their count.',
    `- ${unknown}`
  ].join('\n');
}
