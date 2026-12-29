/**
 * Lines set in italics as a character's thoughts (ADR 2026-12-29 D5b). A
 * voice sees only the words, so the host says which ones are thought. A pure
 * rule: no model, no call.
 */
import { findDialogueSpans } from '@/utils/dialogueSpans';
import type { SpokenPlace, SpokenText } from './spokenText';

/** Ends like a sentence, a closing mark after it or not. */
const WHOLE_LINE = /[.?!…—–-]["”’')\]]*$/;

/**
 * An italic run that ends like a sentence is a thought. A title or one
 * stressed word isn't, and neither is a line someone says aloud.
 */
export function findThoughts({ text, italics }: SpokenText): readonly SpokenPlace[] {
  if (!italics.length) { return []; }
  const spoken = findDialogueSpans(text);
  return italics.filter(({ start, end }) => WHOLE_LINE.test(text.slice(start, end)) &&
    !spoken.some(line => line.start <= start && end <= line.end));
}
