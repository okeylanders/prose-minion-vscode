/**
 * Which sections a fast entry is missing, and why, in host words (ADR
 * 2026-07-10, addendum 2026-12-22b T10). Shown beside the entry, never in
 * the text that is saved: a section the model never wrote is not a lookup.
 */

/** A block that came back with none of the model's words. Its ceiling is fixed, so Max Tokens can't help. */
export const DICTIONARY_BLOCK_NO_REPLY =
  'The model wrote nothing, most likely because it spent its whole reply thinking. Lower its Reasoning in the model picker, or choose another model.';

export interface DictionaryMissingBlock {
  readonly blockName: string;
  readonly error: string;
}

const title = (blockName: string): string => {
  const words = blockName.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Undefined when nothing is missing. Sections that failed for one reason share its line. */
export function dictionaryMissingSectionsNote(missing: readonly DictionaryMissingBlock[], total: number): string | undefined {
  if (missing.length === 0) {
    return undefined;
  }
  const byReason = new Map<string, string[]>();
  for (const { blockName, error } of missing) {
    byReason.set(error, [...(byReason.get(error) ?? []), title(blockName)]);
  }
  const lines = [...byReason].map(([reason, names]) => `${names.join(', ')}: ${/[.!?]$/.test(reason) ? reason : `${reason}.`}`);
  return `${missing.length} of ${total} sections ${missing.length === 1 ? 'is' : 'are'} missing. ${lines.join(' ')}`;
}
