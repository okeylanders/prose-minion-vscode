import { measureSentences } from '../measureSentences';
import type { CadenceDictionary, CadencePronunciation } from './CadenceDictionary';
import { cadenceTaggedWords, soundCadenceWords, type CadenceWord, type SoundedWord } from './cadenceWordProsody';

export interface CadenceSentence {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly syllables: number;
  readonly stress: string;
  readonly words: readonly CadenceWord[];
  readonly twin: string | null;
  /** A sag's start is the one-based syllable ordinal in this sentence. */
  readonly sags: readonly { start: number; length: number }[];
  readonly terminal: 'stressed' | 'weak' | 'unknown' | 'none';
  readonly breaths: readonly { start: number; end: number; syllables: number }[];
  /** UTF-16 source offsets: each word is [start,end). */
  readonly pileups: readonly { leftStart: number; leftEnd: number; rightStart: number; rightEnd: number; consonants: number }[];
}

/** A fallback breaks a known weak run even when the counter gave it zero syllables. */
function weakRuns(words: readonly CadenceWord[]): CadenceSentence['sags'] {
  const runs: { start: number; length: number }[] = [];
  let at = 0;
  let consecutive = 0;
  const finish = () => {
    if (consecutive >= 3) {
      runs.push({ start: at - consecutive + 1, length: consecutive });
    }
    consecutive = 0;
  };
  for (const word of words) {
    if (word.origin === 'fallback') {
      finish();
      at += word.stress.length;
      continue;
    }
    for (const beat of word.stress) {
      if (beat === '0') {
        consecutive++;
      } else {
        finish();
      }
      at++;
    }
  }
  finish();
  return runs;
}

/** All comparisons belong to this one frozen source, before Workshop row fitting. */
export function scanCadenceSource(
  text: string, sourceOrdinal: number, dictionary: CadenceDictionary, overrides: ReadonlyMap<string, CadencePronunciation>
): CadenceSentence[] {
  const tagged = cadenceTaggedWords(text);
  let cursor = 0;
  let preceding: { id: string; signature: string } | undefined;
  return measureSentences(text, sourceOrdinal).map(sentence => {
    const sounded: CadenceWord[] = [];
    const pileups: { leftStart: number; leftEnd: number; rightStart: number; rightEnd: number; consonants: number }[] = [];
    const breaths = sentence.pauses.map(({ start, end }) => {
      while (cursor < tagged.length && tagged[cursor].start < start) {
        cursor++;
      }
      const begin = cursor;
      while (cursor < tagged.length && tagged[cursor].end <= end) {
        cursor++;
      }
      const words = soundCadenceWords(tagged.slice(begin, cursor), dictionary, overrides);
      let syllables = 0;
      let left: SoundedWord | undefined;
      for (const word of words) {
        syllables += word.stress.length;
        sounded.push({ start: word.start, end: word.end, stress: word.stress, origin: word.origin });
        if (left && left.final > 0 && word.initial > 0 && left.final + word.initial >= 3) {
          pileups.push({
            leftStart: left.start, leftEnd: left.end, rightStart: word.start, rightEnd: word.end,
            consonants: left.final + word.initial
          });
        }
        left = word;
      }
      return { start, end, syllables };
    });
    const stress = sounded.map(word => word.stress).join('');
    const signature = stress && sounded.every(word => word.origin !== 'fallback') ? stress.replace(/2/g, '1') : '';
    const twin = signature && preceding?.signature === signature ? preceding.id : null;
    preceding = { id: sentence.id, signature };
    const last = stress.slice(-1);
    let terminal: CadenceSentence['terminal'] = 'none';
    if (sounded[sounded.length - 1]?.origin === 'fallback' || last === '?') {
      terminal = 'unknown';
    } else if (last) {
      terminal = last === '0' ? 'weak' : 'stressed';
    }
    return {
      id: sentence.id, start: sentence.start, end: sentence.end,
      syllables: stress.length, stress, words: sounded, twin, sags: weakRuns(sounded), terminal, breaths, pileups
    };
  });
}
