/**
 * A failed request's skeleton for the helper, and the refill of its answer
 * (ADR 2026-12-04 D8; PR #387's review, Astra P2). Pure.
 *
 * - **Shape kept, values dropped.** Element and attribute names, their order
 *   and nesting are kept, so the helper can fix a tag, a misplaced or missing
 *   element, a wrong nesting. Every text value and attribute value becomes a
 *   numbered placeholder, `⟦1⟧`, `⟦2⟧`, …; the host keeps the map.
 * - **Only listed slots stay visible:** a kind's closed words, groups and
 *   paths (`WORKSHOP_REPAIR_VISIBLE_SLOTS`), and only as one line within
 *   `visibleValueCharacters`. Anything else is a placeholder, so a question,
 *   a category, a pattern or a quote never reaches the helper.
 * - **A frame that does not parse into elements gets no skeleton** (no
 *   guessing what is a value): text holding `<` that is no tag, a tag closed
 *   out of order, anything outside the one root element.
 * - **The refill is strict.** The answer is parsed the same way. Each text or
 *   attribute value must be a known placeholder, used once, or a value in a
 *   visible slot that passes the same rule; anything else (an invented value,
 *   a placeholder used twice or never issued, a visible slot turned into
 *   free text) refuses the answer. Placeholders go back as the persona wrote
 *   them, character references and all.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopTrailerWarningKind } from '@messages';

/** What stays visible: element names whose text, and `element@attribute` pairs whose value, a closed list names. */
export interface WorkshopRepairVisibleSlots {
  readonly text: readonly string[];
  readonly attributes: readonly string[];
}

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the warning's kebab-case kinds. */
/** Per kind the helper may be asked about: the slots beside its codec that hold groups, paths and closed words. */
export const WORKSHOP_REPAIR_VISIBLE_SLOTS: Readonly<Partial<Record<WorkshopTrailerWarningKind, WorkshopRepairVisibleSlots>>> = Object.freeze({
  'passage-search': { text: ['group', 'path'], attributes: ['path@group'] },
  'category-search': { text: ['group', 'path', 'relevance', 'ngram-mode', 'word-limit'], attributes: ['path@group'] }
});
/* eslint-enable @typescript-eslint/naming-convention */

export interface WorkshopRepairSkeleton {
  /** The request with its values as placeholders: all the helper sees of it. */
  readonly skeleton: string;
  /** Placeholder `⟦n⟧`'s value, as written, at index `n - 1`. */
  readonly values: readonly string[];
  /** Characters of value text the placeholders hide, for the log's counts. */
  readonly hiddenCharacters: number;
}

type Token =
  | { readonly kind: 'open'; readonly name: string; readonly attributes: readonly (readonly [string, string])[]; readonly selfClosing: boolean }
  | { readonly kind: 'close'; readonly name: string }
  | { readonly kind: 'text'; readonly text: string };

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9_-]*)((?:\s+[A-Za-z][A-Za-z0-9_-]*\s*=\s*"[^"]*")*)\s*(\/?)>/y;
const ATTRIBUTE = /\s+([A-Za-z][A-Za-z0-9_-]*)\s*=\s*"([^"]*)"/g;
const PLACEHOLDER = /^⟦([1-9][0-9]{0,3})⟧$/;

/** The request as tokens, or undefined when it is not one well-formed element. */
function tokenize(text: string): Token[] | undefined {
  const tokens: Token[] = [];
  const source = text.trim();
  let at = 0;
  while (at < source.length) {
    const lt = source.indexOf('<', at);
    if (lt !== at) {
      const end = lt < 0 ? source.length : lt;
      tokens.push({ kind: 'text', text: source.slice(at, end) });
      at = end;
      continue;
    }
    TAG.lastIndex = at;
    const tag = TAG.exec(source);
    if (!tag || (tag[1] === '/' && (tag[3] || tag[4]))) {
      return undefined;
    }
    if (tag[1] === '/') {
      tokens.push({ kind: 'close', name: tag[2] });
    } else {
      const attributes = [...tag[3].matchAll(ATTRIBUTE)].map((found) => [found[1], found[2]] as const);
      tokens.push({ kind: 'open', name: tag[2], attributes, selfClosing: tag[4] === '/' });
    }
    at = TAG.lastIndex;
  }
  // One root element, every element closed in order, nothing outside it.
  const stack: string[] = [];
  for (const [index, token] of tokens.entries()) {
    const atRoot = stack.length === 0;
    if (atRoot && (index > 0 || token.kind !== 'open')) {
      return undefined;
    }
    if (token.kind === 'open' && !token.selfClosing) {
      stack.push(token.name);
    } else if (token.kind === 'close' && stack.pop() !== token.name) {
      return undefined;
    } else if (token.kind === 'open' && atRoot) {
      return undefined;
    }
  }
  return stack.length === 0 ? tokens : undefined;
}

function visibleValue(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0
    && trimmed.length <= PROMPT_BUDGETS.workshopTrailerRepair.visibleValueCharacters
    && !/[\n\r\u0000-\u001f\u007f-\u009f⟦⟧]/u.test(trimmed);
}

const slotOf = (slots: WorkshopRepairVisibleSlots, element: string, attribute?: string): boolean =>
  attribute === undefined ? slots.text.includes(element.toLowerCase()) : slots.attributes.includes(`${element.toLowerCase()}@${attribute.toLowerCase()}`);

function render(tokens: readonly Token[], value: (raw: string, element: string, attribute?: string) => string | undefined): string | undefined {
  const out: string[] = [];
  const stack: string[] = [];
  for (const token of tokens) {
    if (token.kind === 'text') {
      if (token.text.trim().length === 0) {
        out.push(token.text);
        continue;
      }
      const shown = value(token.text, stack[stack.length - 1] ?? '');
      if (shown === undefined) {
        return undefined;
      }
      out.push(shown);
    } else if (token.kind === 'close') {
      stack.pop();
      out.push(`</${token.name}>`);
    } else {
      const attributes: string[] = [];
      for (const [name, raw] of token.attributes) {
        const shown = value(raw, token.name, name);
        if (shown === undefined) {
          return undefined;
        }
        attributes.push(` ${name}="${shown}"`);
      }
      out.push(`<${token.name}${attributes.join('')}${token.selfClosing ? '/' : ''}>`);
      if (!token.selfClosing) {
        stack.push(token.name);
      }
    }
  }
  return out.join('');
}

/** The skeleton of a kept frame or call, or undefined when it does not parse into elements. */
export function buildWorkshopRepairSkeleton(text: string, slots: WorkshopRepairVisibleSlots): WorkshopRepairSkeleton | undefined {
  const tokens = tokenize(text);
  if (!tokens) {
    return undefined;
  }
  const values: string[] = [];
  let hiddenCharacters = 0;
  const skeleton = render(tokens, (raw, element, attribute) => {
    if (slotOf(slots, element, attribute) && visibleValue(raw)) {
      return raw;
    }
    values.push(raw);
    hiddenCharacters += raw.length;
    return `⟦${values.length}⟧`;
  });
  return skeleton === undefined ? undefined : { skeleton, values, hiddenCharacters };
}

/** The helper's corrected skeleton with the persona's values put back, or undefined when the answer breaks the refill's rules. */
export function refillWorkshopRepairSkeleton(
  corrected: string,
  attempt: WorkshopRepairSkeleton,
  slots: WorkshopRepairVisibleSlots
): string | undefined {
  const tokens = tokenize(corrected);
  if (!tokens) {
    return undefined;
  }
  const used = new Set<number>();
  return render(tokens, (raw, element, attribute) => {
    const placeholder = PLACEHOLDER.exec(raw.trim());
    if (placeholder) {
      const index = Number(placeholder[1]) - 1;
      if (index >= attempt.values.length || used.has(index)) {
        return undefined;
      }
      used.add(index);
      return attempt.values[index];
    }
    return slotOf(slots, element, attribute) && visibleValue(raw) ? raw : undefined;
  });
}
