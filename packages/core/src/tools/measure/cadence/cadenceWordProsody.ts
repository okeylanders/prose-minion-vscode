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
  const spelling = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-‐'’][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*|['‘’]/gu;
  // Ignore word-internal apostrophes. Group one identifies a possible closer, including one after punctuation.
  const quoteMarks = text.matchAll(/(?<![\p{L}\p{M}\p{N}])['‘](?=\S)|(['’])(?![\p{L}\p{M}\p{N}])/gu);
  let nextQuote = quoteMarks.next();
  const words: TaggedWord[] = [];
  let cursor = 0;
  let singleQuoted = false;
  for (let match = spelling.exec(text); match; match = spelling.exec(text)) {
    const start = match.index;
    const surface = match[0];
    if (surface === "'" || surface === '‘' || surface === '’') {
      singleQuoted = surface === '‘' || (surface === "'" && !singleQuoted && /\S/.test(text.charAt(spelling.lastIndex)));
      continue;
    }
    while (cursor < tokens.length && tokens[cursor].offset! < start) {
      cursor++;
    }
    const first = tokens[cursor];
    const tag = first && first.offset! < spelling.lastIndex ? first : undefined;
    if (/s$/i.test(surface) && /['’]/.test(text.charAt(spelling.lastIndex))) {
      while (!nextQuote.done && nextQuote.value.index! <= spelling.lastIndex) {
        nextQuote = quoteMarks.next();
      }
      let afterMark = cursor;
      while (afterMark < tokens.length && tokens[afterMark].offset! <= spelling.lastIndex) {
        afterMark++;
      }
      // A later apostrophe can itself be possessive. Inside quotes, look for a noun with a following noun phrase.
      const possessivePhrase = tag?.pos.startsWith('NN') && /^(?:NN|JJ|CD|VBG|VBN)/.test(tokens[afterMark]?.pos ?? '');
      if (!singleQuoted || (nextQuote.value?.[1] && possessivePhrase)) {
        spelling.lastIndex++;
      }
    }
    const end = spelling.lastIndex;
    const key = normalizeCadenceWord(text.slice(start, end));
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

function chooseVariant(key: string, pos: string, variants: readonly CadencePronunciation[]): CadencePronunciation | undefined {
  const pair = HETERONYMS.get(key);
  const pattern = pair && (/^VB/.test(pos) ? pair[1] : /^(NN|JJ)/.test(pos) ? pair[0] : undefined);
  return (pattern && variants.find(variant => variant.stress === pattern)) || variants[0];
}

type KnownPronunciation = CadencePronunciation & { readonly origin: 'project' | 'dictionary' };

function lookup(key: string, pos: string, dictionary: CadenceDictionary, overrides: ReadonlyMap<string, CadencePronunciation>): KnownPronunciation | undefined {
  // Plural possessives keep their trailing apostrophe and stay unknown.
  if (key.endsWith("'")) { return undefined; }
  const override = overrides.get(key);
  if (override) { return { ...override, origin: 'project' }; }
  const entry = chooseVariant(key, pos, dictionary.get(key) ?? []);
  return entry && { ...entry, origin: 'dictionary' };
}

function compound(key: string, dictionary: CadenceDictionary, overrides: ReadonlyMap<string, CadencePronunciation>): KnownPronunciation | undefined {
  if (!key.includes('-')) { return undefined; }
  let stress = '';
  let initial = 0;
  let final = 0;
  let lastPhoneme: string | undefined;
  let origin: KnownPronunciation['origin'] = 'dictionary';
  for (const part of key.split('-')) {
    const entry = lookup(part, '', dictionary, overrides);
    if (!entry) { return undefined; }
    if (entry.origin === 'project') { origin = 'project'; }
    // Vowel-free parts extend the same consonant run across the hyphen.
    if (!stress) { initial += entry.initial; }
    final = entry.stress ? entry.final : final + entry.final;
    lastPhoneme = entry.lastPhoneme;
    stress += entry.stress;
  }
  return { stress, initial, final, lastPhoneme, origin };
}

const SIBILANTS = new Set(['S', 'Z', 'SH', 'ZH', 'CH', 'JH']);

function derivePronunciation(word: TaggedWord, dictionary: CadenceDictionary, overrides: ReadonlyMap<string, CadencePronunciation>): Omit<KnownPronunciation, 'lastPhoneme'> | undefined {
  if (!word.key.endsWith("'s")) { return compound(word.key, dictionary, overrides); }
  const key = word.key.slice(0, -2);
  const base = lookup(key, word.pos, dictionary, overrides) ?? compound(key, dictionary, overrides);
  // A stress-only project entry supplies no final sound from which to infer an extra beat or consonant.
  if (!base?.lastPhoneme) { return base; }
  if (SIBILANTS.has(base.lastPhoneme)) {
    return { origin: base.origin, stress: base.stress + '0', initial: base.initial, final: 1 };
  }
  return { origin: base.origin, stress: base.stress, initial: base.stress ? base.initial : base.initial + 1, final: base.final + 1 };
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
    const exact = lookup(key, word.pos, dictionary, overrides);
    const pronunciation = exact ?? derivePronunciation(word, dictionary, overrides);
    if (!pronunciation) {
      // A numeral can have several spoken readings even when the spelling heuristic returns zero.
      const beats = Math.max(1, syllable(key));
      return { start, end, stress: '?'.repeat(beats), origin: 'fallback', initial: 0, final: 0 };
    }
    const { initial, final } = pronunciation;
    const stress = exact?.origin === 'dictionary' && isLight(word, index, words) ? '0'.repeat(pronunciation.stress.length) : pronunciation.stress;
    return { start, end, stress, origin: pronunciation.origin, initial, final };
  });
}
