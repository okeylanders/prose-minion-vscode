import { syllable } from 'syllable';
import { tagTextTokens } from '../wordFrequency';
import type { CadenceDictionary, CadencePronunciation } from './CadenceDictionary';
import { normalizeCadenceWord } from './cadencePronunciations';

interface TaggedWord {
  readonly start: number;
  readonly end: number;
  readonly key: string;
  readonly pos: string;
  readonly head: string;
}

export interface CadenceWord {
  readonly start: number;
  readonly end: number;
  readonly stress: string;
  readonly origin: 'dictionary' | 'project' | 'fallback';
}

export interface SoundedWord extends CadenceWord {
  readonly initial: number;
  readonly final: number;
}

/** A contraction or hyphenated name has one pronunciation even when the tagger splits it.
 * Replacing the curly apostrophe keeps every UTF-16 offset into the original source.
 */
export function cadenceTaggedWords(text: string): TaggedWord[] {
  const tokens = tagTextTokens(text.replace(/’/g, "'")).filter(token => token.offset !== undefined);
  const spelling = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-'’][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;
  const words: TaggedWord[] = [];
  let cursor = 0;
  for (let match = spelling.exec(text); match; match = spelling.exec(text)) {
    const start = match.index;
    const end = start + match[0].length;
    while (cursor < tokens.length && tokens[cursor].offset! < start) {
      cursor++;
    }
    const first = tokens[cursor];
    const tag = first && first.offset! < end ? first : undefined;
    const key = normalizeCadenceWord(match[0]);
    words.push({ start, end, key, pos: tag?.pos ?? '', head: tag?.normal ?? key });
  }
  return words;
}

// CMU numbers alternative pronunciations without labeling their part of speech.
// Select only a pattern attested in the entry. In each pair the noun/adjective comes first.
const HETERONYMS: ReadonlyMap<string, readonly [string, string]> = new Map([
  ['conduct', ['10', '01']], ['conflict', ['10', '01']], ['contest', ['10', '01']],
  ['contract', ['12', '01']], ['convert', ['10', '01']], ['extract', ['12', '01']],
  ['increase', ['12', '21']], ['object', ['10', '01']], ['permit', ['12', '01']],
  ['present', ['10', '01']], ['produce', ['10', '01']], ['project', ['10', '01']],
  ['record', ['10', '01']], ['refuse', ['12', '01']], ['suspect', ['12', '01']]
]);

function chooseVariant(word: TaggedWord, variants: readonly CadencePronunciation[]): CadencePronunciation | undefined {
  const pair = HETERONYMS.get(word.key);
  const pattern = pair && (/^VB/.test(word.pos) ? pair[1] : /^(NN|JJ)/.test(word.pos) ? pair[0] : undefined);
  return (pattern && variants.find(variant => variant.stress === pattern)) || variants[0];
}

const LIGHT_TAGS = new Set(['DT', 'PDT', 'WDT', 'IN', 'TO', 'PRP', 'PRP$', 'WP', 'WP$', 'CC', 'EX']);
const BE = new Set(['am', 'are', 'be', 'been', 'being', 'is', 'was', 'were']);
const HAVE = new Set(['had', 'has', 'have', 'having']);
const DO = new Set(['did', 'do', 'does']);

/** Look at the auxiliary's complement (also after an inverted pronoun and/or adverb).
 * The ordinary lexical verb in "has tea" or "do it" keeps its dictionary stress.
 */
function isLight(word: TaggedWord, index: number, words: readonly TaggedWord[]): boolean {
  if (LIGHT_TAGS.has(word.pos)) {
    return true;
  }
  if (word.pos === 'MD') {
    // wink sometimes tags the noun in "a can" as a modal.
    return !['DT', 'PRP$'].includes(words[index - 1]?.pos);
  }
  if (!word.pos.startsWith('VB') || !(BE.has(word.head) || HAVE.has(word.head) || DO.has(word.head))) {
    return false;
  }
  let next = index + 1;
  if (words[next]?.pos === 'PRP') {
    next++;
  }
  while (words[next]?.pos.startsWith('RB')) {
    next++;
  }
  const complement = words[next]?.pos;
  if (BE.has(word.head)) {
    return complement === 'VBG' || complement === 'VBN';
  }
  if (HAVE.has(word.head)) {
    return complement === 'VBN';
  }
  return complement === 'VB' || complement === 'VBP';
}

export function soundCadenceWords(
  words: readonly TaggedWord[], dictionary: CadenceDictionary, overrides: ReadonlyMap<string, CadencePronunciation>
): SoundedWord[] {
  return words.map((word, index) => {
    const { start, end, key } = word;
    const override = overrides.get(key);
    const pronunciation = override ?? chooseVariant(word, dictionary.get(key) ?? []);
    if (!pronunciation) {
      // A numeral can have several spoken readings even when the spelling heuristic returns zero.
      const beats = Math.max(1, syllable(key));
      return { start, end, stress: '?'.repeat(beats), origin: 'fallback', initial: 0, final: 0 };
    }
    const { initial, final } = pronunciation;
    const stress = !override && isLight(word, index, words) ? '0'.repeat(pronunciation.stress.length) : pronunciation.stress;
    return { start, end, stress, origin: override ? 'project' : 'dictionary', initial, final };
  });
}
