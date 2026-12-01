import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { countWords } from '@/utils/textUtils';
import { measureField } from './measureField';
import { proseSentenceSpans } from './passageProseStats';

/** UTF-16 offsets into the original source; end is exclusive, including for the last pause. */
export interface MeasurePause {
  readonly start: number;
  readonly end: number;
  readonly words: number;
}

export interface MeasuredSentence extends MeasurePause {
  readonly id: string;
  readonly pauses: readonly MeasurePause[];
}

/** A punctuation-only token (often the closing quote before a speech tag) has no spoken length. */
function pauseWithin(text: string, start: number, end: number): MeasurePause | undefined {
  const stretch = text.slice(start, end);
  let first: number | undefined;
  let last = 0;
  let words = 0;
  const tokens = /\S+/gu;
  for (let token = tokens.exec(stretch); token; token = tokens.exec(stretch)) {
    if (!/[\p{L}\p{N}\p{S}]/u.test(token[0])) {
      continue;
    }
    first ??= start + token.index;
    last = start + token.index + token[0].length;
    words++;
  }
  return first === undefined ? undefined : { start: first, end: last, words };
}

/** Use the prose-stats boundary rule, protecting decimal points for the measurement table.
 * A single UTF-16 code unit stands for each protected dot during both boundary walks.
 * All measurements and quoted slices use the original source.
 */
export function measureSentences(text: string, sourceOrdinal: number): MeasuredSentence[] {
  const boundaryText = text.replace(/(?<=\p{Nd})\.(?=\p{Nd})/gu, '·');
  return proseSentenceSpans(boundaryText).map(({ start, end }, index) => {
    const sentence = text.slice(start, end);
    const pauses: MeasurePause[] = [];
    let from = start;
    const marks = boundaryText.slice(start, end);
    const stops = /[,;…–—.!?]+|-{2,}/gu;
    for (let stop = stops.exec(marks); stop; stop = stops.exec(marks)) {
      const boundary = start + stop.index;
      const pause = pauseWithin(text, from, boundary);
      if (pause) {
        pauses.push(pause);
      }
      from = boundary + stop[0].length;
    }
    const tail = pauseWithin(text, from, end);
    if (tail) {
      pauses.push(tail);
    }
    return { id: `F${sourceOrdinal}:S${index + 1}`, start, end, words: countWords(sentence), pauses };
  });
}

/** Keep each list field within the display budget and every pause count available to a later page. */
export function measureSentenceRows(text: string, sourceOrdinal: number): string[] {
  return measureSentences(text, sourceOrdinal).flatMap(sentence => {
    const { id, pauses } = sentence;
    const quote = measureField(text.slice(sentence.start, sentence.end).trim());
    const header = `${id} · words ${sentence.words} · excerpt: ${quote}`;
    if (!pauses.length) {
      return [`${header} · pauses (words): none`];
    }
    const rows: string[] = [];
    let first = 0;
    let counts = '';
    for (let i = 0; i < pauses.length; i++) {
      const count = String(pauses[i].words);
      if (counts && counts.length + 2 + count.length > PROMPT_BUDGETS.workshopMeasure.textCharacters) {
        rows.push(`${first ? id : header} · pauses ${first + 1}–${i} of ${pauses.length} (words): ${counts}`);
        first = i;
        counts = '';
      }
      counts += counts ? ', ' + count : count;
    }
    rows.push(first
      ? `${id} · pauses ${first + 1}–${pauses.length} of ${pauses.length} (words): ${counts}`
      : `${header} · pauses (words): ${counts}`);
    return rows;
  });
}
