/**
 * The helper's `reading-weight` task (ADR 2026-12-29 D5a): which words a
 * voice should lean on. It returns word numbers and nothing else, so it can
 * neither change a word nor write one. The caller checks each number against
 * the words it numbered.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { helperExactFields, type HelperDecoded, type HelperTaskPolicy } from '@services/helper/HelperTaskPolicy';

export interface ReadingWeightInput {
  /** The passage, each word that may be chosen followed by `{number stress}`, and each marked breath by `{breath}`. */
  readonly passage: string;
  readonly candidates: number;
  readonly most: number;
  /** Stretches with no stressed beat for a while. */
  readonly flat: readonly string[];
  /** Words whose consonants crowd each other. */
  readonly crowded: readonly string[];
  /** A Scansion Report's comments on the passage, when the writer asked for them. */
  readonly report?: string;
}

export interface ReadingWeight { readonly words: readonly number[] }

const BUDGET = PROMPT_BUDGETS.helper['reading-weight'];

export function decodeReadingWeight(root: Readonly<Record<string, unknown>>): HelperDecoded<ReadingWeight> {
  const shape = helperExactFields(root, ['words']);
  if (shape) { return { ok: false, fault: shape }; }
  const { words } = root;
  return Array.isArray(words) && words.every((word): word is number => Number.isSafeInteger(word))
    ? { ok: true, value: { words } } : { ok: false, fault: 'wrong-type' };
}

export const READING_WEIGHT_POLICY: HelperTaskPolicy<ReadingWeightInput, ReadingWeight> = {
  promptSection: 'helper/10-reading-weight.md',
  buildInput: ({ most, passage, flat, crowded, report }) => ({ most, passage, flat: [...flat], crowded: [...crowded], ...(report && { report }) }),
  describeInput: ({ passage, candidates, most, report }) => ({ characters: passage.length + (report?.length ?? 0), words: candidates, most }),
  decode: decodeReadingWeight,
  call: { temperature: 0, outputTokens: BUDGET.outputTokens, responseCharacters: BUDGET.responseCharacters, timeoutMs: 30_000 }
};
