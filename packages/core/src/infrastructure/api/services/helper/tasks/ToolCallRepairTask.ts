/**
 * The helper's `tool-call-repair` task (ADR 2026-12-04 D8, amending ADR
 * 2026-11-05): one failed persona request, a trailer frame or a capability
 * call, corrected in form. The Workshop caller checks the correction with
 * the production code before the persona sees it (H2), and the host never
 * runs it (H3).
 *
 * - **Input: plain data, and a skeleton, never values.** The caller builds
 *   the attempt's skeleton: element and attribute names, order and nesting
 *   kept, every free-text value a numbered placeholder (`⟦1⟧`, `⟦2⟧`, …)
 *   whose map the host keeps. This task never sees a value, and imports no
 *   Workshop module (`boundaries.test.ts`).
 * - **Bounded:** the attempt by `attemptCharacters` (never cut inside a
 *   placeholder), the grammar by `grammarCharacters`, at most `names`
 *   names, and the whole request within `inputCharacters`.
 * - **Answer:** `{ "corrected": "…", "whatChanged": "…" }`, exact.
 *   `corrected` is one frame or one envelope in skeleton form, and may span
 *   lines; `whatChanged` is one line. Anything else is a fault, dropped and
 *   logged by its kind.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  helperExactFields,
  helperLine,
  type HelperDecoded,
  type HelperTaskPolicy
} from '@services/helper/HelperTaskPolicy';

/** A frame at a reply's tail, or a `<prose-minion-tool-call>` envelope during the turn. */
export type ToolCallRepairForm = 'trailer' | 'call';

export interface ToolCallRepairInput {
  readonly form: ToolCallRepairForm;
  /** The host's closed word for what was attempted: a trailer's tag, or a capability operation. Never a name the model wrote. */
  readonly name: string;
  /** The failed request's skeleton: every free-text value a numbered placeholder. */
  readonly attempt: string;
  /** The host's fixed phrase for why it failed, never a model's words. */
  readonly reason: string;
  /** The request's section of its persona prompt, as shipped. */
  readonly grammar: string;
  /** The host's nearest configured names (ADR 2026-12-04 D7); may be empty. */
  readonly names: readonly string[];
}

export interface ToolCallRepairSuggestion {
  /** The corrected request, in skeleton form: placeholders as the attempt wrote them. */
  readonly corrected: string;
  /** One line: what changed, naming elements and placeholders, never a value. */
  readonly whatChanged: string;
}

/**
 * The answer's fields, exactly. A later optional `confidence` field (D8,
 * H3's stated future: a confidence-scored auto-send) would be one more
 * optional key read beside these, additive; it is not built.
 */
export const TOOL_CALL_REPAIR_FIELDS = ['corrected', 'whatChanged'] as const;

const BUDGET = PROMPT_BUDGETS.helper['tool-call-repair'];

/** What breaks `whatChanged`'s one line: a control character, or a line or paragraph separator. The field is this task's own. */
const NOT_ONE_LINE = /[\p{Cc}\u2028\u2029]/u;

const PLACEHOLDER_OPEN = '⟦';
const PLACEHOLDER_CLOSE = '⟧';
const PLACEHOLDER = /⟦\d+⟧/g;

/** A string's length as JSON writes it inside quotes: escapes count. */
const jsonLength = (text: string): number => JSON.stringify(text).length - 2;

/**
 * The longest start of `text` within `maxCharacters` UTF-16 code units and
 * `maxJson` characters as JSON, walked by code point, so a surrogate pair
 * is never split.
 */
function fitText(text: string, maxCharacters: number, maxJson = Number.POSITIVE_INFINITY): string {
  let units = 0;
  let json = 0;
  for (const point of text) {
    const cost = jsonLength(point);
    if (units + point.length > maxCharacters || json + cost > maxJson) {
      break;
    }
    units += point.length;
    json += cost;
  }
  return text.slice(0, units);
}

/** The attempt fitted as `fitText` fits, never inside a placeholder: a cut that would split one ends before it. */
function fitAttempt(attempt: string, maxCharacters: number, maxJson = Number.POSITIVE_INFINITY): string {
  const cut = fitText(attempt, maxCharacters, maxJson);
  if (cut.length === attempt.length) {
    return cut;
  }
  const open = cut.lastIndexOf(PLACEHOLDER_OPEN);
  return open > cut.lastIndexOf(PLACEHOLDER_CLOSE) ? cut.slice(0, open) : cut;
}

/** What of the input is sent, each field within its bound and the whole within `inputCharacters`. */
export interface ToolCallRepairSent {
  readonly attempt: string;
  readonly grammar: string;
  readonly names: readonly string[];
}

function toolCallRepairData(input: ToolCallRepairInput, sent: ToolCallRepairSent): Readonly<Record<string, unknown>> {
  return {
    form: input.form,
    name: input.name,
    reason: input.reason,
    attempt: sent.attempt,
    grammar: sent.grammar,
    names: [...sent.names]
  };
}

/**
 * Each field cut to its own bound, then the whole held within
 * `inputCharacters` as JSON (escapes count): the grammar's tail goes first,
 * then names from the end, then the attempt's tail, each cut by exactly
 * what is over. `form`, `name` and `reason` are the host's own short words
 * and go whole.
 */
export function toolCallRepairSent(input: ToolCallRepairInput): ToolCallRepairSent {
  let sent: ToolCallRepairSent = {
    attempt: fitAttempt(input.attempt, BUDGET.attemptCharacters),
    grammar: fitText(input.grammar, BUDGET.grammarCharacters),
    names: input.names.slice(0, BUDGET.names)
  };
  const over = () => JSON.stringify(toolCallRepairData(input, sent)).length - BUDGET.inputCharacters;
  if (over() > 0) {
    sent = { ...sent, grammar: fitText(sent.grammar, sent.grammar.length, jsonLength(sent.grammar) - over()) };
  }
  while (over() > 0 && sent.names.length > 0) {
    sent = { ...sent, names: sent.names.slice(0, -1) };
  }
  if (over() > 0) {
    sent = { ...sent, attempt: fitAttempt(sent.attempt, sent.attempt.length, jsonLength(sent.attempt) - over()) };
  }
  return sent;
}

export function buildToolCallRepairInput(input: ToolCallRepairInput): Readonly<Record<string, unknown>> {
  return toolCallRepairData(input, toolCallRepairSent(input));
}

/** Counts of what is sent, for the log line: never a name, a phrase or any of the skeleton's text. */
export function describeToolCallRepairInput(input: ToolCallRepairInput): Readonly<Record<string, number>> {
  const sent = toolCallRepairSent(input);
  /* eslint-disable @typescript-eslint/naming-convention -- the log line prints each key as its count's words ("240 attempt characters"). */
  return {
    'attempt characters': sent.attempt.length,
    'attempt characters left out': input.attempt.length - sent.attempt.length,
    placeholders: sent.attempt.match(PLACEHOLDER)?.length ?? 0,
    'grammar characters': sent.grammar.length,
    names: sent.names.length
  };
  /* eslint-enable @typescript-eslint/naming-convention */
}

/** `corrected`: text, not empty once trimmed, within `responseCharacters`; it may span lines. Never clipped. */
function correctedRequest(value: unknown): HelperDecoded<string> {
  if (typeof value !== 'string') {
    return { ok: false, fault: 'wrong-type' };
  }
  const text = value.trim();
  if (text === '') {
    return { ok: false, fault: 'empty-field' };
  }
  if (text.length > BUDGET.responseCharacters) {
    return { ok: false, fault: 'over-bound' };
  }
  return { ok: true, value: text };
}

export function decodeToolCallRepair(root: Readonly<Record<string, unknown>>): HelperDecoded<ToolCallRepairSuggestion> {
  const shape = helperExactFields(root, TOOL_CALL_REPAIR_FIELDS);
  if (shape) {
    return { ok: false, fault: shape };
  }
  const corrected = correctedRequest(root.corrected);
  if (!corrected.ok) {
    return corrected;
  }
  const whatChanged = helperLine(root.whatChanged, BUDGET.whatChangedCharacters, NOT_ONE_LINE);
  if (!whatChanged.ok) {
    return whatChanged;
  }
  return { ok: true, value: { corrected: corrected.value, whatChanged: whatChanged.value } };
}

export const TOOL_CALL_REPAIR_POLICY: HelperTaskPolicy<ToolCallRepairInput, ToolCallRepairSuggestion> = {
  promptSection: 'helper/10-tool-call-repair.md',
  buildInput: buildToolCallRepairInput,
  describeInput: describeToolCallRepairInput,
  decode: decodeToolCallRepair,
  call: {
    temperature: 0,
    outputTokens: BUDGET.outputTokens,
    responseCharacters: BUDGET.responseCharacters,
    timeoutMs: 15_000
  }
};
