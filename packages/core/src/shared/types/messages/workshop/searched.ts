/**
 * The Material tab's Searched well (ADR 2026-11-03 D11; feature #57, S1–S4):
 * each search a persona ran, in the order it ran.
 *
 * - **Derived host-side from the whole ledger, never stored.** The snapshot
 *   carries it; no session field changes, so an older session lists its
 *   searches too.
 * - **Only searches that ran:** a Passage or Category Search with its
 *   delivery receipt, a session search whose card searched. Never a file or
 *   catalog search.
 * - **Display-safe:** the ask is one line the host already cut; the full
 *   text stays on the card.
 */

import type { WorkshopPersonaId } from './participants';

export const WORKSHOP_SEARCHED_KINDS = ['passage-search', 'category-search', 'session-search'] as const;
export type WorkshopSearchedKind = typeof WORKSHOP_SEARCHED_KINDS[number];

/** Display bounds: the newest rows the snapshot carries, and the ask's length before its ellipsis. */
export const WORKSHOP_SEARCHED_LIMITS = { rows: 100, askCharacters: 120 } as const;

/**
 * Where a session search looked: saved sessions (the default), this
 * conversation alone, or both. `sessions` counts saved sessions only.
 */
export const WORKSHOP_SEARCHED_SESSION_SCOPES = ['saved', 'current', 'all'] as const;
export type WorkshopSearchedSessionScope = typeof WORKSHOP_SEARCHED_SESSION_SCOPES[number];

/** What a row's kind found, in the counts its card keeps. */
export type WorkshopSearchedFound =
  | { kind: 'passage-search'; instances: number; files: number }
  | { kind: 'category-search'; words: number; occurrences: number; files: number }
  | { kind: 'session-search'; scope: WorkshopSearchedSessionScope; hits: number; sessions: number };

export type WorkshopSearchedRow = WorkshopSearchedFound & {
  /** The card: the reply that asked for a paid search, or the session search's own card. */
  turnId: string;
  /** The question, the category, or the session search's request summary: one line, cut with "…". */
  ask: string;
  /** Epoch ms when it ran. */
  at: number;
  personaId: WorkshopPersonaId;
  /** Deterministic display label; never model-generated. */
  byLabel: string;
  /** True when the same snapshot's `turns` holds the card. */
  inWindow: boolean;
};

export interface WorkshopSearchedSummary {
  /** Oldest first; at most `WORKSHOP_SEARCHED_LIMITS.rows`, the newest. */
  rows: WorkshopSearchedRow[];
  /** Earlier searches past the bound. */
  omitted: number;
}
