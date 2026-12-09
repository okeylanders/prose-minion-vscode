import { PROMPT_BUDGETS } from '../constants/promptBudgets';

export type WorkshopCadenceView = 'summary' | 'sentences' | 'words';

/** Check the selection's form before the host resolves it against a particular scan. */
export function workshopCadenceSentenceSelectionFault(view: WorkshopCadenceView | undefined, sentences: readonly string[] | undefined):
  'missing-cadence-sentences' | 'invalid-sentence-selection' | 'oversized-input' | 'unexpected-field' | undefined {
  if (view !== 'words') {
    return sentences === undefined ? undefined : 'unexpected-field';
  }
  if (!sentences?.length) {
    return 'missing-cadence-sentences';
  }
  if (sentences.length > PROMPT_BUDGETS.workshopMeasure.cadenceSentences) {
    return 'oversized-input';
  }
  if (new Set(sentences).size !== sentences.length) {
    return 'invalid-sentence-selection';
  }
  for (const id of sentences) {
    const match = /^F([1-9]\d{0,15}):S([1-9]\d{0,15})$/.exec(id);
    if (!match || !Number.isSafeInteger(Number(match[1])) || !Number.isSafeInteger(Number(match[2]))) {
      return 'invalid-sentence-selection';
    }
  }
  return undefined;
}
