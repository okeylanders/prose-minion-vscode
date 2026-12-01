import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

/** Bound the original field in code points, before encoding it as text inside a single evidence row. */
export function measureField(text: string): string {
  const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;
  let bounded = text;
  if (text.length > limit) {
    const characters: string[] = [];
    for (const character of text) {
      if (characters.length === limit) {
        characters[limit - 1] = '…';
        bounded = characters.join('');
        break;
      }
      characters.push(character);
    }
  }
  if (/^[\p{L}\p{N}][\p{L}\p{N} '’-]*$/u.test(bounded)) {
    return bounded;
  }
  // JSON escapes C0 controls, quotes, and backslashes. Also escape XML delimiters,
  // Unicode line separators and direction controls so a value cannot manufacture a row or call.
  return JSON.stringify(bounded).replace(/[<>&\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g,
    character => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));
}
