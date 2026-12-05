/**
 * A failed request's skeleton for the helper, and the refill of its answer
 * (ADR 2026-12-04 D8; PR #387's review, Astra P2; PR #417's review, Astra P2
 * and P3-4). Pure.
 *
 * - **Shape kept, values dropped.** Element and attribute names, their order
 *   and nesting are kept, so the helper can fix a tag, a misplaced or missing
 *   element, a wrong nesting. Every text value and attribute value becomes a
 *   numbered placeholder, `⟦1⟧`, `⟦2⟧`, …; the host keeps the map.
 * - **A value stays visible only when it is checked, never by its slot's
 *   name alone** (PR #417 Astra P2). A slot lists the check its value must
 *   pass: a configured group name from the closed list, a count, a closed
 *   word, the operation's own name, or one of the host's nearest names. A
 *   value that fails is a placeholder, so a question, a category, a pattern,
 *   a path, an id or a quote never reaches the helper, whatever element the
 *   persona put it in.
 * - **A frame that does not parse into elements gets no skeleton** (no
 *   guessing what is a value): text holding `<` that is no tag, a tag closed
 *   out of order, anything outside the one root element.
 * - **The refill holds every value** (P3-4). The answer is parsed the same
 *   way. Each placeholder must be used once; a value in a slot must pass
 *   that slot's check and be one the attempt itself showed or one of the
 *   host's names. A placeholder may be left out only where it stood in a
 *   checked slot and a host name took its place (a misspelled group
 *   replaced by the nearest configured one), never a filter or a question
 *   dropped. Anything else refuses the answer. Placeholders go back as the
 *   persona wrote them, character references and all.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CATEGORY_RELEVANCE_OPTIONS, CATEGORY_WORD_LIMIT_OPTIONS, NGRAM_MODE_OPTIONS, type WorkshopTrailerWarningKind } from '@messages';
import { isContextPathGroup } from '@shared/types/context';

/** The check a value must pass to stay visible to the helper. */
export type WorkshopRepairSlotCheck = (value: string) => boolean;

/** What stays visible: element names whose text, and `element@attribute` pairs whose value, pass the check beside them. */
export interface WorkshopRepairVisibleSlots {
  readonly text: Readonly<Record<string, WorkshopRepairSlotCheck>>;
  readonly attributes: Readonly<Record<string, WorkshopRepairSlotCheck>>;
}

/** A configured group name, from the closed list: never the writer's text. */
export const workshopRepairGroupName: WorkshopRepairSlotCheck = (value) => isContextPathGroup(value);
/** A configured group name, or `excerpt` where a call names the excerpt as a group. */
export const workshopRepairGroupOrExcerpt: WorkshopRepairSlotCheck = (value) => value === 'excerpt' || isContextPathGroup(value);
/** A count: digits only. */
export const workshopRepairCount: WorkshopRepairSlotCheck = (value) => /^[0-9]{1,9}$/.test(value);
/** One of a closed list of words. */
export const workshopRepairOneOf = (words: readonly (string | number)[]): WorkshopRepairSlotCheck =>
  (value) => words.some((word) => String(word) === value);
/** One of the host's nearest configured names (D7): the only way a new value enters an answer. */
export const workshopRepairHostName = (names: readonly string[]): WorkshopRepairSlotCheck => (value) => names.includes(value);
const either = (...checks: WorkshopRepairSlotCheck[]): WorkshopRepairSlotCheck => (value) => checks.some((check) => check(value));

/**
 * Per kind the helper may be asked about: the slots beside its codec that
 * hold groups, closed words and counts, and (from the host's nearest names,
 * D7) a configured path. A path the persona wrote is never shown.
 */
/* eslint-disable @typescript-eslint/naming-convention -- keyed by XML element and attribute names. */
export function workshopTrailerRepairSlots(kind: WorkshopTrailerWarningKind, names: readonly string[]): WorkshopRepairVisibleSlots | undefined {
  const near = workshopRepairHostName(names);
  const places = {
    text: { group: either(workshopRepairGroupName, near), path: near },
    attributes: { 'path@group': workshopRepairGroupName }
  };
  switch (kind) {
    case 'passage-search':
      return places;
    case 'category-search':
      return {
        text: {
          ...places.text,
          relevance: workshopRepairOneOf(CATEGORY_RELEVANCE_OPTIONS),
          'ngram-mode': workshopRepairOneOf(NGRAM_MODE_OPTIONS),
          'word-limit': workshopRepairOneOf(CATEGORY_WORD_LIMIT_OPTIONS)
        },
        attributes: places.attributes
      };
    default:
      return undefined;
  }
}
/* eslint-enable @typescript-eslint/naming-convention */

export interface WorkshopRepairSkeleton {
  /** The request with its values as placeholders: all the helper sees of it. */
  readonly skeleton: string;
  /** Placeholder `⟦n⟧`'s value, as written, at index `n - 1`. */
  readonly values: readonly string[];
  /** Whether placeholder `⟦n⟧` stood in a checked slot (its value failed the check), so a host name may take its place. */
  readonly replaceable: readonly boolean[];
  /** The values the skeleton showed, each checked: the only ones an answer may repeat besides the host's names. */
  readonly shown: readonly string[];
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

/** The check a slot's value must pass, or undefined when the slot is never shown. */
function slotCheck(slots: WorkshopRepairVisibleSlots, element: string, attribute?: string): WorkshopRepairSlotCheck | undefined {
  const key = attribute === undefined ? element.toLowerCase() : `${element.toLowerCase()}@${attribute.toLowerCase()}`;
  const table = attribute === undefined ? slots.text : slots.attributes;
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** A value shown only when its slot lists a check and the value, trimmed, passes it. */
function checkedValue(slots: WorkshopRepairVisibleSlots, raw: string, element: string, attribute?: string): string | undefined {
  const check = slotCheck(slots, element, attribute);
  const value = raw.trim();
  return check && visibleValue(raw) && check(value) ? value : undefined;
}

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
  const replaceable: boolean[] = [];
  const shown: string[] = [];
  let hiddenCharacters = 0;
  const skeleton = render(tokens, (raw, element, attribute) => {
    const checked = checkedValue(slots, raw, element, attribute);
    if (checked !== undefined) {
      shown.push(checked);
      return raw;
    }
    values.push(raw);
    replaceable.push(slotCheck(slots, element, attribute) !== undefined);
    hiddenCharacters += raw.length;
    return `⟦${values.length}⟧`;
  });
  return skeleton === undefined ? undefined : { skeleton, values, replaceable, shown, hiddenCharacters };
}

/**
 * The helper's corrected skeleton with the persona's values put back, or
 * undefined when the answer breaks the refill's rules: a placeholder used
 * twice or never issued, a value no check admits or that neither the
 * attempt showed nor the host named, a placeholder left out that no host
 * name took the place of.
 */
export function refillWorkshopRepairSkeleton(
  corrected: string,
  attempt: WorkshopRepairSkeleton,
  slots: WorkshopRepairVisibleSlots,
  names: readonly string[] = []
): string | undefined {
  const tokens = tokenize(corrected);
  if (!tokens) {
    return undefined;
  }
  const used = new Set<number>();
  let named = 0;
  const refilled = render(tokens, (raw, element, attribute) => {
    const placeholder = PLACEHOLDER.exec(raw.trim());
    if (placeholder) {
      const index = Number(placeholder[1]) - 1;
      if (index >= attempt.values.length || used.has(index)) {
        return undefined;
      }
      used.add(index);
      return attempt.values[index];
    }
    const checked = checkedValue(slots, raw, element, attribute);
    if (checked === undefined) {
      return undefined;
    }
    if (attempt.shown.includes(checked)) {
      return raw;
    }
    if (names.includes(checked)) {
      named += 1;
      return raw;
    }
    return undefined;
  });
  if (refilled === undefined) {
    return undefined;
  }
  const left = attempt.values.map((_, index) => index).filter((index) => !used.has(index));
  return left.every((index) => attempt.replaceable[index]) && left.length <= named ? refilled : undefined;
}
