import {
  CRAFT_FLAG_FORBIDDEN_FORMS, CRAFT_FLAG_FORBIDDEN_PHRASES, CRAFT_FLAG_IMPERATIVE_OPENERS,
  craftFlagPhrasingFault, type CraftFlagPhrasingFault
} from '@/utils/craftFlags/craftFlagPhrasing';

/** The English lists in the Listen contract. A listed opener can also be an innocent description. */
export const CADENCE_COUNT_WORDS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
  'thirty', 'forty', 'fifty', 'dozen', 'single', 'both', 'couple', 'pair', 'half', 'double', 'triple'
];
export const CADENCE_MEASURE_NOUNS = [
  'syllable', 'syllables', 'beat', 'beats', 'stress', 'stresses', 'breath', 'breaths', 'pause', 'pauses',
  'consonant', 'consonants', 'word', 'words', 'foot', 'feet', 'sag', 'sags', 'pileup', 'pileups', 'twin', 'twins'
];
export const CADENCE_FORBIDDEN_FORMS = [...CRAFT_FLAG_FORBIDDEN_FORMS,
  'mistake', 'mistakes', 'error', 'errors', 'flaw', 'flaws', 'flawed', 'clumsy', 'clumsily', 'awkward', 'awkwardly',
  'sloppy', 'lazy', 'incorrect', 'incorrectly', 'improper', 'improperly', 'beautiful', 'beautifully', 'brilliant',
  'brilliantly', 'masterful', 'masterfully', 'perfect', 'perfectly', 'excellent', 'lovely', 'wonderful', 'wonderfully',
  'superb', 'superbly'
];
export const CADENCE_FORBIDDEN_PHRASES = CRAFT_FLAG_FORBIDDEN_PHRASES;
export const CADENCE_IMPERATIVE_OPENERS = [...CRAFT_FLAG_IMPERATIVE_OPENERS,
  'break', 'close', 'end', 'join', 'land', 'lengthen', 'move', 'open', 'place', 'put', 'shift', 'shorten', 'slow', 'split'
];

const forbidden = new Set(CADENCE_FORBIDDEN_FORMS);
const openers = new Set(CADENCE_IMPERATIVE_OPENERS);
const countPhrase = new RegExp(`(?<![\\p{L}\\p{N}])(?:${CADENCE_COUNT_WORDS.join('|')})[\\s-]+(?:\\p{L}+[\\s-]+)?(?:${CADENCE_MEASURE_NOUNS.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
const map = /(?<![\p{L}\p{N}])[012?x/\\](?:[ \t]*[012?x/\\]){2,}(?![\p{L}\p{N}])/iu;

export function cadenceListenPhrasingFault(text: string): CraftFlagPhrasingFault | undefined {
  return craftFlagPhrasingFault(text, forbidden, openers) ??
    (countPhrase.test(text) || map.test(text) ? 'figure' : undefined);
}

/** Passage-level editorial prose can describe an awkward silence or a cut. Its figures still belong to the host. */
export function cadenceListenReportFault(text: string): CraftFlagPhrasingFault | undefined {
  // Report quotations are verified against the section's cited sentences by the decoder.
  return /\p{Nd}/u.test(text) || countPhrase.test(text) || map.test(text) ? 'figure' : undefined;
}

/** A suggested sentence is prose the model offers. It has only the quote and digit fences. */
export const cadenceLineForbidden = (text: string): boolean => /[\p{Nd}"“”„«»]/u.test(text);
