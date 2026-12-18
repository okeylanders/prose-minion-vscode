/**
 * The Save and Export sheets' name line and the topics field, as pure state
 * (design "The name line", "Summary" and states 1–8; ADR 2026-12-04 D2,
 * D7). The sheets hold these; the hook only carries requests and answers.
 *
 * - **Touched** (design Q2): any typing key but Tab, Enter or Escape, a
 *   paste, a cut or a pointer press. A draft lands in an untouched name
 *   field; a touched one gets the suggestion offered beside it.
 * - **The writer's words are never written over.** A draft lands in an empty
 *   topics box or over a machine's own text; beside the writer's text it is
 *   offered (state 5). Editing a draft by one character makes it the
 *   writer's, as the host also decides at save.
 * - **Draft again on a helper's text** clears the box while it runs, and the
 *   text comes back if the call fails.
 */

import type {
  WorkshopSessionDraftOutcome,
  WorkshopSessionDraftReason,
  WorkshopSessionDraftStatus,
  WorkshopSessionTopics,
  WorkshopTurn
} from '@messages';
import { workshopSessionDraftStatus } from '@shared/utils/workshopSessionDraft';
import { workshopTopicsProvenance } from '@utils/workshop/workshopSessionSummaryView';

// ---- The name line ---------------------------------------------------------

export interface WorkshopNameDraftState {
  /** The default name (N1, N2): Undo puts it back. */
  readonly fallback: string;
  readonly value: string;
  readonly touched: boolean;
  readonly drafting: boolean;
  /** The helper's name, once it has landed or been offered. */
  readonly suggestion?: string;
  /** The field holds the suggestion (Undo); otherwise it is offered (Use it). */
  readonly landed: boolean;
}

export function workshopNameDraftOpened(fallback: string, drafting: boolean): WorkshopNameDraftState {
  return { fallback, value: fallback, touched: false, drafting, landed: false };
}

export function workshopNameDraftTyped(state: WorkshopNameDraftState, value: string): WorkshopNameDraftState {
  return { ...state, value, touched: true };
}

export function workshopNameDraftTouched(state: WorkshopNameDraftState): WorkshopNameDraftState {
  return state.touched ? state : { ...state, touched: true };
}

/** Whether a key press in the name field counts as touching it (design Q2). */
export function workshopNameKeyTouches(key: string): boolean {
  return key !== 'Tab' && key !== 'Enter' && key !== 'Escape' && key !== 'Shift';
}

export function workshopNameDraftLanded(state: WorkshopNameDraftState, name: string): WorkshopNameDraftState {
  return state.touched
    ? { ...state, drafting: false, suggestion: name, landed: false }
    : { ...state, drafting: false, value: name, suggestion: name, landed: true };
}

/** No name came back (failed, off, named, nothing to draft, stopped): the line goes quiet. */
export function workshopNameDraftSettled(state: WorkshopNameDraftState): WorkshopNameDraftState {
  return state.drafting ? { ...state, drafting: false } : state;
}

export function workshopNameDraftUndone(state: WorkshopNameDraftState): WorkshopNameDraftState {
  return { ...state, value: state.fallback, landed: false };
}

export function workshopNameDraftUsed(state: WorkshopNameDraftState): WorkshopNameDraftState {
  return state.suggestion === undefined ? state : { ...state, value: state.suggestion, landed: true };
}

export type WorkshopNameLine =
  | { readonly kind: 'none' }
  | { readonly kind: 'drafting'; readonly words: string }
  | { readonly kind: 'landed'; readonly words: string; readonly control: string; readonly controlName: string }
  | { readonly kind: 'offered'; readonly words: string; readonly name: string; readonly control: string; readonly controlName: string };

export function workshopNameLine(state: WorkshopNameDraftState): WorkshopNameLine {
  if (state.drafting) {
    return { kind: 'drafting', words: 'Suggesting a name…' };
  }
  if (state.suggestion === undefined) {
    return { kind: 'none' };
  }
  return state.landed && state.value === state.suggestion
    ? { kind: 'landed', words: 'Name suggested by the helper.', control: 'Undo', controlName: 'Undo the suggested name' }
    : { kind: 'offered', words: 'Suggested:', name: state.suggestion, control: 'Use it', controlName: 'Use the suggested name' };
}

// ---- The topics field ------------------------------------------------------

export type WorkshopTopicsSettled = 'failed' | 'nothing-to-draft' | WorkshopSessionDraftReason;

function draftReason(reason: Exclude<WorkshopTopicsSettled, 'failed'>): string {
  switch (reason) {
    case 'private-only': return 'Only private messages with an instrument so far. The helper skips those messages.';
    case 'runs-only': return 'No public reply to your Tools run yet. Try again after a report or a persona’s reply.';
    case 'needs-writer': return 'Send a message to a persona or run a tool to start a draft.';
    case 'needs-reply': return 'Try again after a persona replies or a tool returns a report.';
    case 'empty': return 'Send a message to a persona or run a tool, then wait for a reply.';
    case 'nothing-to-draft': return 'Nothing to draft from yet. The helper needs a public message or Tools run and a reply.';
  }
}

export interface WorkshopTopicsFieldState {
  readonly text: string;
  /** The topics as the host holds them, or the last draft that landed here: text equal to it keeps its provenance. */
  readonly held?: WorkshopSessionTopics;
  readonly drafting: boolean;
  /** A helper's text cleared for Draft again, brought back if the call fails. */
  readonly restore?: string;
  readonly settled?: WorkshopTopicsSettled;
  /** A draft beside the writer's own words (state 5). */
  readonly offer?: WorkshopSessionTopics;
  /** The provenance line speaks only while a draft runs or has just settled. */
  readonly announce: boolean;
}

export function workshopTopicsOpened(
  held: WorkshopSessionTopics | undefined,
  drafting = false,
  status?: WorkshopSessionDraftStatus
): WorkshopTopicsFieldState {
  const explain = !held && !drafting && (status === 'private-only' || status === 'runs-only');
  return { text: held?.text ?? '', ...(held ? { held } : {}), drafting, announce: drafting, ...(explain ? { settled: status } : {}) };
}

function holdsMachineText(state: WorkshopTopicsFieldState): boolean {
  return state.held !== undefined && state.held.by !== 'writer' && state.text.trim() === state.held.text;
}

export function workshopTopicsTyped(state: WorkshopTopicsFieldState, text: string): WorkshopTopicsFieldState {
  const { settled: _settled, restore: _restore, ...rest } = state;
  return { ...rest, text, announce: false };
}

export function workshopTopicsDraftAsked(state: WorkshopTopicsFieldState): WorkshopTopicsFieldState {
  const { settled: _settled, offer: _offer, ...rest } = state;
  return holdsMachineText(state)
    ? { ...rest, text: '', restore: state.text, drafting: true, announce: true }
    : { ...rest, drafting: true, announce: true };
}

export function workshopTopicsDraftLanded(state: WorkshopTopicsFieldState, topics: WorkshopSessionTopics): WorkshopTopicsFieldState {
  const { restore: _restore, settled: _settled, ...rest } = state;
  if (state.text.trim() === '' || holdsMachineText(state)) {
    return { ...rest, text: topics.text, held: topics, drafting: false, announce: true };
  }
  return { ...rest, offer: topics, drafting: false, announce: true };
}

export function workshopTopicsDraftSettled(
  state: WorkshopTopicsFieldState,
  outcome: Exclude<WorkshopSessionDraftOutcome, 'drafted'> | 'stopped',
  reason?: WorkshopSessionDraftReason
): WorkshopTopicsFieldState {
  if (!state.drafting) {
    return state;
  }
  const { restore, settled: _settled, ...rest } = state;
  const text = state.text === '' && restore !== undefined ? restore : state.text;
  const settled: WorkshopTopicsSettled | undefined = outcome === 'failed' || outcome === 'refused'
    ? 'failed'
    : outcome === 'nothing-to-draft' ? reason ?? 'nothing-to-draft' : undefined;
  return { ...rest, text, drafting: false, ...(settled ? { settled } : {}), announce: settled !== undefined };
}

export function workshopTopicsOfferUsed(state: WorkshopTopicsFieldState): WorkshopTopicsFieldState {
  if (!state.offer) {
    return state;
  }
  const { offer, ...rest } = state;
  return { ...rest, text: offer.text, held: offer, announce: false };
}

export function workshopTopicsOfferKept(state: WorkshopTopicsFieldState): WorkshopTopicsFieldState {
  const { offer: _offer, ...rest } = state;
  return rest;
}

export type WorkshopTopicsControl = 'draft-again' | 'suggest' | 'try-again';

export const WORKSHOP_TOPICS_CONTROL_WORDS: Readonly<Record<WorkshopTopicsControl, string>> = {
  'draft-again': 'Draft again',
  suggest: 'Suggest a draft',
  'try-again': 'Try again'
};

export interface WorkshopTopicsLine {
  readonly words?: string;
  readonly control?: WorkshopTopicsControl;
  readonly placeholder: string;
}

export const WORKSHOP_TOPICS_PLACEHOLDER = 'What was this session about? Optional.';

/** The provenance line under the topics box, its control, and the box's placeholder (design table "Summary"). */
export function workshopTopicsLine(state: WorkshopTopicsFieldState, roomTurns: number): WorkshopTopicsLine {
  const placeholder = state.drafting && state.text === '' ? 'Drafting topics…' : WORKSHOP_TOPICS_PLACEHOLDER;
  if (state.drafting) {
    return { words: 'The helper is drafting the topics from a few of this session’s messages.', placeholder };
  }
  if (state.settled === 'failed') {
    return { words: 'Couldn’t draft the topics.', control: 'try-again', placeholder };
  }
  if (state.settled) {
    return { words: draftReason(state.settled), control: 'suggest', placeholder };
  }
  const text = state.text.trim();
  if (state.held && text === state.held.text) {
    return {
      words: workshopTopicsProvenance(state.held, roomTurns),
      control: state.held.by === 'writer' ? 'suggest' : 'draft-again',
      placeholder
    };
  }
  return text ? { words: 'Written by you.', control: 'suggest', placeholder } : { control: 'suggest', placeholder };
}

// ---- When a sheet asks on opening ------------------------------------------

/** Prefer the full ledger when the thread is windowed. Older snapshots carry only the visible turns. */
export function workshopTurnsHoldExchange(turns: readonly WorkshopTurn[], status?: WorkshopSessionDraftStatus): boolean {
  return (status ?? workshopSessionDraftStatus(turns)) === 'ready';
}
