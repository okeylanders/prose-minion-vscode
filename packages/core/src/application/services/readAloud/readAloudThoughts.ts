/**
 * Lines set in italics as a character's thoughts (ADR 2026-12-29 D5b). A
 * voice sees only the words, so the host says which ones are thought. A pure
 * rule: no model, no call.
 */
import { findDialogueSpans } from '@/utils/dialogueSpans';
import type { SpokenPlace, SpokenText } from './spokenText';

/** Ends like a sentence, a closing mark after it or not. */
const WHOLE_LINE = /[.?!…—–-]["”’')\]]*$/;

/** Where a sentence can begin: at the start, in a new paragraph, or after one that ended. A row's end inside a sentence isn't one. */
const AFTER_ONE = /(?:^|[.?!…]["”’')\]]*\s+|\n[^\S\n]*\n\s*)["“‘'([]*$/;
/** Or led in, by a mark or by thinking: "Alice thought *I shall be late!*" The line then has its own capital. */
const LED_IN = /(?:[,:—–-]\s*|\b(?:thought|thinks?|thinking|wonder(?:s|ed|ing)?|(?:told|asked) (?:my|your|him|her|them)sel(?:f|ves))\s+)["“‘'([]*$/i;
const CAPITAL = /^["“‘'([]*\p{Lu}/u;
/** More than any lead-in needs. */
const BEFORE = 40;

function beginsLine(text: string, { start, end }: SpokenPlace): boolean {
  const before = text.slice(Math.max(0, start - BEFORE), start);
  return AFTER_ONE.test(start > BEFORE ? `x${before}` : before) || (LED_IN.test(before) && CAPITAL.test(text.slice(start, end)));
}

/**
 * An italic run that begins and ends like a sentence is a thought. A title
 * or a stressed word at a sentence's end isn't, and neither is a line someone
 * says aloud.
 */
export function findThoughts({ text, italics }: SpokenText): readonly SpokenPlace[] {
  if (!italics.length) { return []; }
  const spoken = findDialogueSpans(text);
  return italics.filter(run => WHOLE_LINE.test(text.slice(run.start, run.end)) && beginsLine(text, run) &&
    !spoken.some(line => line.start <= run.start && run.end <= line.end));
}
