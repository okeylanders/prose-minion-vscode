/**
 * The helper's `session-draft` task (ADR 2026-11-05 amendment D7): one call
 * returns the middle of a Workshop session's name (#3) and its Topics
 * discussed (#18). Code chooses and projects the messages it reads, lists
 * the changes the host already counted, and builds the name from the
 * excerpt's file name and the room's start date: the model never writes
 * either fact.
 *
 * - `nameSummary`: one line, 1–10 words, within `nameSummaryCharacters`, and
 *   no date (no four-digit year, no month name beside a number).
 * - `topics`: one line, within the summary's own bound
 *   (`PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters`).
 *
 * A fault drops the answer, named by its kind, never repaired.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { PROJECT_MEMORY_NOT_ONE_LINE } from '@shared/types/projectMemory';
import {
  helperExactFields,
  helperLine,
  type HelperDecoded,
  type HelperTaskPolicy
} from '@services/helper/HelperTaskPolicy';

/** One message as the helper reads it: who wrote it, and its projected text. */
export interface SessionDraftMessage {
  readonly from: 'writer' | 'persona' | 'tool';
  /** The persona's display name, for a persona's message. */
  readonly persona?: string;
  readonly text: string;
}

export interface SessionDraftInput {
  /** Already chosen, projected and cut by the caller (`WorkshopSessionDraftInput`), in ledger order. */
  readonly messages: readonly SessionDraftMessage[];
  /** The host's own Changes performed lines, so the topics don't repeat them. */
  readonly changes: readonly string[];
}

export interface SessionDraft {
  readonly nameSummary: string;
  readonly topics: string;
}

export const SESSION_DRAFT_FIELDS = ['nameSummary', 'topics'] as const;
export const SESSION_DRAFT_NAME_WORDS = { min: 1, max: 10 } as const;

const BUDGET = PROMPT_BUDGETS.helper['session-draft'];
const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december';
const YEAR = /\b(1[5-9]|2\d)\d{2}\b/;
const MONTH_BESIDE_NUMBER = new RegExp(`\\b(${MONTHS})\\.?\\s+\\d{1,2}\\b|\\b\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})\\b`, 'i');

/** Whether a name's middle names a date: code adds the room's own. */
export function sessionDraftHoldsDate(text: string): boolean {
  return YEAR.test(text) || MONTH_BESIDE_NUMBER.test(text);
}

export function decodeSessionDraft(root: Readonly<Record<string, unknown>>): HelperDecoded<SessionDraft> {
  const shape = helperExactFields(root, SESSION_DRAFT_FIELDS);
  if (shape) {
    return { ok: false, fault: shape };
  }
  const nameSummary = helperLine(root.nameSummary, BUDGET.nameSummaryCharacters, PROJECT_MEMORY_NOT_ONE_LINE);
  if (!nameSummary.ok) {
    return nameSummary;
  }
  const words = nameSummary.value.split(/\s+/).filter(Boolean).length;
  if (words < SESSION_DRAFT_NAME_WORDS.min || words > SESSION_DRAFT_NAME_WORDS.max) {
    return { ok: false, fault: 'word-count' };
  }
  if (sessionDraftHoldsDate(nameSummary.value)) {
    return { ok: false, fault: 'holds-a-date' };
  }
  const topics = helperLine(root.topics, PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters, PROJECT_MEMORY_NOT_ONE_LINE);
  if (!topics.ok) {
    return topics;
  }
  return { ok: true, value: { nameSummary: nameSummary.value, topics: topics.value } };
}

export function buildSessionDraftInput(input: SessionDraftInput): Readonly<Record<string, unknown>> {
  return {
    messages: input.messages.map((message) => ({
      from: message.from,
      ...(message.persona ? { persona: message.persona } : {}),
      text: message.text.slice(0, BUDGET.turnCharacters)
    })),
    changes: [...input.changes]
  };
}

export const SESSION_DRAFT_POLICY: HelperTaskPolicy<SessionDraftInput, SessionDraft> = {
  promptSection: 'helper/10-session-draft.md',
  buildInput: buildSessionDraftInput,
  describeInput: (input) => ({
    messages: input.messages.length,
    characters: input.messages.reduce((sum, message) => sum + Math.min(message.text.length, BUDGET.turnCharacters), 0),
    changes: input.changes.length
  }),
  decode: decodeSessionDraft,
  call: {
    temperature: 0,
    outputTokens: BUDGET.outputTokens,
    responseCharacters: BUDGET.responseCharacters,
    timeoutMs: 20_000
  }
};
