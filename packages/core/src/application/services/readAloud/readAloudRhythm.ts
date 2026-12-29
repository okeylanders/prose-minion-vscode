/**
 * How a voice model is given the rhythm Cadence measured (ADR 2026-12-29
 * D5a). Pure. Code places the breaths, since they are measured. A small model
 * only numbers the words to lean on, and code writes what is sent, so nothing
 * a model wrote ever reaches the voice.
 *
 * Marks and capitals go into the copy that is sent, never the document.
 */
import type { SpeechModel } from '@/infrastructure/api/speech/SpeechCatalog';
import type { ReadingWeightInput } from '@services/helper/tasks/ReadingWeightTask';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { spokenAt, type SpokenPlace as Place, type SpokenText } from './spokenText';

const bounds = PROMPT_BUDGETS.readAloud.rhythm;

/** Offsets are in the passage, as Cadence measured it. */
export interface RhythmSentence {
  readonly words: readonly { readonly start: number; readonly end: number; readonly stress: string }[];
  readonly breaths: readonly { readonly start: number; readonly end: number; readonly syllables: number }[];
  readonly pileups: readonly { readonly leftStart: number; readonly rightEnd: number }[];
  readonly sags: readonly { readonly start: number; readonly length: number }[];
}

export type DirectionCarrier = 'marks' | 'notes';

/** These act on `[pause]` in the text (listening calls 12 and 13; their own pages for the others). */
const TAKES_MARKS: ReadonlySet<string> = new Set(['elevenlabs/eleven-v4', 'elevenlabs/eleven-v4-turbo', 'elevenlabs/eleven-v3']);

/** How a model can be directed, or undefined when it reads the words as they are. */
export function directionCarrier({ id, instructions }: Pick<SpeechModel, 'id' | 'instructions'>): DirectionCarrier | undefined {
  return TAKES_MARKS.has(id) ? 'marks' : instructions ? 'notes' : undefined;
}

/** A stretch of the copy that is sent, and what takes its place. */
export interface Mark extends Place { readonly text: string }
interface Breath extends Place { readonly at: number; readonly mark: string; readonly syllables: number }

export interface ReadAloudRhythm {
  readonly carrier: DirectionCarrier;
  readonly breaths: readonly Breath[];
  /** The words that may be weighted. The first is number 1. */
  readonly candidates: readonly Place[];
  /** What the model that picks them reads. */
  readonly ask: ReadingWeightInput;
}

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** After a word's own punctuation and closing quotes: at the next space, or before the next word when none stands between. */
function breathAt(text: string, word: Place, next: Place): Pick<Breath, 'at' | 'mark'> {
  const space = text.slice(word.end, next.start).search(/\s/);
  return space === -1 ? { at: next.start, mark: ' [pause] ' } : { at: word.end + space, mark: ' [pause]' };
}

/** Undefined when the passage has neither a breath to mark nor a word to weight. */
export function planRhythm(spoken: SpokenText, sentences: readonly RhythmSentence[], words: number, carrier: DirectionCarrier, report?: string): ReadAloudRhythm | undefined {
  const { text } = spoken;
  const find = (source: number) => spokenAt(spoken, source);
  const breaths: Breath[] = [];
  const candidates: Place[] = [];
  const labels = new Map<number, string>();
  const flat: { text: string; length: number }[] = [];
  const crowded: string[] = [];
  for (const sentence of sentences) {
    const placed = sentence.words.map(word => {
      const [start, last] = [find(word.start), find(word.end - 1)];
      return start === undefined || last === undefined || last < start ? undefined : { start, end: last + 1 };
    });
    let left = sentence.breaths.reduce((sum, { syllables }) => sum + syllables, 0);
    let since = 0;
    let at = 0;
    for (const breath of sentence.breaths) {
      since += breath.syllables;
      left -= breath.syllables;
      while (at < sentence.words.length && sentence.words[at].end <= breath.end) { at++; }
      const [word, next] = [placed[at - 1], placed[at]];
      // A short tail, such as a speech tag, is said in the same breath.
      if (since < bounds.breathSyllables || left < bounds.tailSyllables || !word || !next) { continue; }
      breaths.push({ ...word, ...breathAt(text, word, next), syllables: since });
      since = 0;
    }
    const beats = sentence.words.flatMap(({ stress }, index) => Array.from(stress, () => index));
    placed.forEach((word, index) => {
      if (!word) { return; }
      const said = text.slice(word.start, word.end);
      const { stress } = sentence.words[index];
      // Weak words, single letters and words the writer already set in capitals are left alone.
      if (/^0*$/.test(stress) || said.length < 2 || said === said.toLocaleUpperCase('en-US')) { return; }
      candidates.push(word);
      labels.set(word.end, `{${candidates.length} ${stress}}`);
    });
    for (const { start, length } of sentence.sags) {
      const [from, to] = [placed[beats[start - 1]], placed[beats[start + length - 2]]];
      if (from && to) { flat.push({ text: oneLine(text.slice(from.start, to.end)), length }); }
    }
    for (const { leftStart, rightEnd } of sentence.pileups) {
      const [from, to] = [find(leftStart), find(rightEnd - 1)];
      if (from !== undefined && to !== undefined) { crowded.push(oneLine(text.slice(from, to + 1))); }
    }
  }
  if (!breaths.length && !candidates.length) { return undefined; }
  const most = Math.min(Math.max(1, Math.floor(words / bounds.wordsPerWeight)), candidates.length, carrier === 'notes' ? bounds.notePlaces / 2 : Infinity);
  // A long list of notes isn't followed well, so only the longest breaths are asked for.
  const kept = carrier === 'marks' || breaths.length <= bounds.notePlaces - most ? breaths
    : [...breaths].sort((a, b) => b.syllables - a.syllables).slice(0, bounds.notePlaces - most).sort((a, b) => a.at - b.at);
  for (const { end } of kept) { labels.set(end, `${labels.get(end) ?? ''}{breath}`); }
  let passage = '';
  let from = 0;
  for (const [end, label] of [...labels].sort((a, b) => a[0] - b[0])) {
    passage += text.slice(from, end) + label;
    from = end;
  }
  return {
    carrier, breaths: kept, candidates,
    ask: {
      // A model that takes notes is given the report itself.
      ...(report && carrier === 'marks' && { report }),
      passage: passage + text.slice(from), candidates: candidates.length, most,
      flat: flat.sort((a, b) => b.length - a.length).slice(0, bounds.stretches).map(stretch => stretch.text), crowded: crowded.slice(0, bounds.stretches)
    }
  };
}

/** Only real, distinct numbers count. Past the asked-for share they are thinned evenly, never from one end. */
export function checkedPicks({ candidates, ask: { most } }: ReadAloudRhythm, picks: readonly number[]): readonly number[] {
  const real = [...new Set(picks)].filter(pick => Number.isInteger(pick) && pick >= 1 && pick <= candidates.length).sort((a, b) => a - b);
  return real.length <= most ? real : Array.from({ length: most }, (_, index) => real[Math.floor(index * real.length / most)]);
}

/** Words alone, so one is found wherever it stands. */
const wordsOnly = (text: string): string => text.replace(/[^\p{L}\p{N}'’-]+/gu, ' ').trim();

/** The shortest run of words ending here that the text holds once, so a note points at one place. */
function phraseAt(text: string, all: string, { start, end }: Place): string {
  let phrase = wordsOnly(text.slice(start, end));
  let from = start;
  const repeats = () => all.indexOf(` ${phrase} `) !== all.lastIndexOf(` ${phrase} `);
  for (let extra = 0; extra < bounds.phraseWords && repeats(); extra++) {
    const before = /[\p{L}\p{N}'’-]+[^\p{L}\p{N}'’-]*$/u.exec(text.slice(Math.max(0, from - 80), from));
    if (!before) { break; }
    from -= before[0].length;
    phrase = wordsOnly(text.slice(from, end));
  }
  return phrase;
}

/** The breaths and the weights as notes, for a model that takes them beside the text. */
export function rhythmNotes(text: string, { breaths, candidates }: ReadAloudRhythm, picks: readonly number[]): string[] {
  const all = ` ${wordsOnly(text)} `;
  const phrase = (place: Place) => phraseAt(text, all, place);
  const weighted = picks.map(pick => candidates[pick - 1]);
  return [
    ...(breaths.length > 0 ? [`Take a full breath after each of these words: ${breaths.map(place => `"${phrase(place)}"`).join(', ')}.`] : []),
    ...(weighted.length > 0 ? [`Give extra weight to these words: ${weighted.map(place => {
      const [word, found] = [wordsOnly(text.slice(place.start, place.end)), phrase(place)];
      return word === found ? `"${word}"` : `"${word}" in "${found}"`;
    }).join(', ')}.`] : [])
  ];
}

/** The same, as changes to the copy that is sent. */
export function rhythmMarks(text: string, { breaths, candidates }: ReadAloudRhythm, picks: readonly number[]): Mark[] {
  return [
    ...breaths.map(({ at, mark }) => ({ start: at, end: at, text: mark })),
    ...picks.map(pick => candidates[pick - 1]).map(({ start, end }) => ({ start, end, text: text.slice(start, end).toLocaleUpperCase('en-US') }))
  ];
}
