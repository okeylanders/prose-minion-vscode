import { CADENCE_PRONUNCIATION_LIMITS } from '@shared/constants/cadencePronunciationLimits';
import { proofreadWordKey } from '@/utils/proofread/proofreadWordList';
import type { CadencePronunciation } from './CadenceDictionary';

/** Lookup and setting keys share Proofread's Unicode, case and apostrophe rules. */
export const normalizeCadenceWord = (word: string): string => proofreadWordKey(word).replace(/‐/g, '-');

export { CADENCE_PRONUNCIATION_LIMITS } from '@shared/constants/cadencePronunciationLimits';

const NAME = /^\p{L}[\p{L}\p{M}]*(?:[-']\p{L}[\p{L}\p{M}]*)*$/u;
const VOWEL = /^(?:AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)([012])$/;
const CONSONANT = /^(?:B|CH|D|DH|F|G|HH|JH|K|L|M|N|NG|P|R|S|SH|T|TH|V|W|Y|Z|ZH)$/;

export function isCadencePronunciationName(name: string): boolean {
  const key = normalizeCadenceWord(name);
  return [...key].length <= CADENCE_PRONUNCIATION_LIMITS.nameCharacters && NAME.test(key);
}

/** A stress-only reading owns its beats but supplies no consonant sounds. */
export function parseCadencePronunciation(value: unknown): CadencePronunciation | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const phones = value.trim().split(/\s+/u, CADENCE_PRONUNCIATION_LIMITS.phonemes + 1);
  if (phones.length > CADENCE_PRONUNCIATION_LIMITS.phonemes) {
    return undefined;
  }
  if (phones.every(token => /^[012]$/.test(token))) {
    return { stress: phones.join(''), initial: 0, final: 0 };
  }
  let stress = '';
  let initial = 0;
  let final = 0;
  for (const phone of phones) {
    const vowel = VOWEL.exec(phone);
    if (vowel) {
      stress += vowel[1];
      final = 0;
    } else if (CONSONANT.test(phone)) {
      if (!stress) {
        initial++;
      }
      final++;
    } else {
      return undefined;
    }
  }
  return stress ? { stress, initial, final, lastPhoneme: phones[phones.length - 1] } : undefined;
}

/** At scan time, take the first valid pronunciation of each key within the workspace list. */
export function parseCadenceOverrides(raw: unknown): ReadonlyMap<string, CadencePronunciation> {
  const entries = new Map<string, CadencePronunciation>();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return entries;
  }
  let inspected = 0;
  for (const key in raw) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) {
      continue;
    }
    if (++inspected > CADENCE_PRONUNCIATION_LIMITS.entries) {
      break;
    }
    const name = normalizeCadenceWord(key);
    if (!isCadencePronunciationName(name) || entries.has(name)) {
      continue;
    }
    const pronunciation = parseCadencePronunciation((raw as Record<string, unknown>)[key]);
    if (pronunciation) {
      entries.set(name, pronunciation);
    }
  }
  return entries;
}
