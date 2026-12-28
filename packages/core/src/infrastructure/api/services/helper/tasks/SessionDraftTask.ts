/**
 * The helper's `session-draft` task (ADR 2026-11-05 amendment D7): one call
 * returns the middle of a Workshop session's name (#3) and its Topics
 * discussed (#18). Code chooses and projects the messages it reads, lists
 * the changes the host already counted, and builds the name from the
 * excerpt's file name and the room's start date: the model is asked for
 * neither.
 *
 * - `nameSummary`: one line within `nameSummaryCharacters`. What it says is
 *   never judged: its length in words is the prompt's ask, and a date is fine,
 *   since the writer sees the name before anything is saved and can change it.
 * - `topics`: one line, within the summary's own bound
 *   (`PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters`).
 *
 * A name that can't be used is left out alone, its fault named (`nameFault`),
 * and the topics are kept. Any other fault drops the answer. Nothing is repaired.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { PROJECT_MEMORY_NOT_ONE_LINE } from '@shared/types/projectMemory';
import {
  helperExactFields,
  helperLine,
  type HelperDecoded,
  type HelperReplyFault,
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
  /** Absent when the reply's name could not be used; the default name stays. */
  readonly nameSummary?: string;
  /** Why the name was left out, for the log. Present exactly when `nameSummary` is absent. */
  readonly nameFault?: HelperReplyFault;
  readonly topics: string;
}

export const SESSION_DRAFT_FIELDS = ['nameSummary', 'topics'] as const;

const BUDGET = PROMPT_BUDGETS.helper['session-draft'];

export function decodeSessionDraft(root: Readonly<Record<string, unknown>>): HelperDecoded<SessionDraft> {
  // The name is read apart, so a missing one costs only itself.
  const shape = helperExactFields({ nameSummary: undefined, ...root }, SESSION_DRAFT_FIELDS);
  if (shape) {
    return { ok: false, fault: shape };
  }
  const topics = helperLine(root.topics, PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters, PROJECT_MEMORY_NOT_ONE_LINE);
  if (!topics.ok) {
    return topics;
  }
  const name: HelperDecoded<string> = root.nameSummary === undefined
    ? { ok: false, fault: 'missing-field' }
    : helperLine(root.nameSummary, BUDGET.nameSummaryCharacters, PROJECT_MEMORY_NOT_ONE_LINE);
  return {
    ok: true,
    value: { ...(name.ok ? { nameSummary: name.value } : { nameFault: name.fault }), topics: topics.value }
  };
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
