/**
 * The warning's view, derived from a reply's `trailerOutcomes` for each turn
 * the host posts (ADR 2026-12-04 D1; #71's design). Pure; never stored.
 *
 * - **Which outcomes warn** (H8): every `trailerOutcomes` side, so every
 *   kind but reactions and edit offers, which have no side. Every dropped
 *   reason warns. Highlights warn on a rejected set, except one the writer
 *   declined (`skipped`); a set's dropped places are its summary's to count.
 *   A refused file-edit card, a context-paths card's refused patterns and a
 *   to-do row's later write state never warn: each draws already.
 * - **Try again is offered** unless one of the design's Dismiss-only states
 *   holds, checked in this order: the reply's author left the room; the
 *   room moved on (a message or tool run after the reply, H9, but never
 *   this reply's own Try again ask); no row can
 *   be asked for again, because each was dropped as its kind was turned off
 *   (`turned-off`) or is highlights alone (`not-retryable`).
 * - **Dismissed is no view** (D2).
 * - **Codes and counts only.** The record holds no frame's text, so the
 *   view cannot carry one.
 */

import type {
  WorkshopTrailerWarningKind,
  WorkshopTrailerWarningRetry,
  WorkshopTrailerWarningRow,
  WorkshopTrailerWarningView,
  WorkshopTurn
} from '@messages';
import type { WorkshopTrailerDrop, WorkshopTrailerDropReason, WorkshopTrailerOutcomes } from '@shared/types/workshopTrailerOutcomes';

/** The room facts the view reads, when a room is known. */
export interface WorkshopTrailerWarningRoom {
  /** The full ledger, not the snapshot's window. */
  readonly ledger: () => readonly WorkshopTurn[];
  /** Whether the persona who wrote this reply is still in the room, as host or guest. */
  readonly authorPresent: (turn: WorkshopTurn) => boolean;
}

type DropSide = { readonly dropped: readonly WorkshopTrailerDrop<WorkshopTrailerDropReason>[] } | undefined;

export function workshopTrailerWarningView(turn: WorkshopTurn, room?: WorkshopTrailerWarningRoom): WorkshopTrailerWarningView | undefined {
  const outcomes = turn.trailerOutcomes;
  if (!outcomes || turn.trailerWarningDismissed || turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest')) {
    return undefined;
  }
  const rows = warningRows(outcomes);
  if (rows.length === 0) {
    return undefined;
  }
  return { rows, retry: retryOf(turn, rows, room) };
}

/** The rows in the design's order: one a kind with a drop that warns. */
function warningRows(outcomes: WorkshopTrailerOutcomes): WorkshopTrailerWarningRow[] {
  const rows: WorkshopTrailerWarningRow[] = [];
  const add = (kind: Exclude<WorkshopTrailerWarningKind, 'highlights'>, kept: number, side: DropSide, link: { saved?: true; tab?: true } = {}): void => {
    if (side && side.dropped.length > 0) {
      rows.push({ kind, kept, reasons: side.dropped.map(({ reason, count }) => ({ reason, count })), ...(link.saved ? { saved: true as const } : {}), ...(link.tab ? { tab: true as const } : {}) });
    }
  };
  add('passage-search', outcomes.passageSearch?.cards ?? 0, outcomes.passageSearch);
  add('category-search', outcomes.categorySearch?.cards ?? 0, outcomes.categorySearch);
  if (outcomes.reportBatch) {
    add('report-batch', outcomes.reportBatch.cards, { dropped: outcomes.reportBatch.dropped.filter(({ reason }) => reason !== 'wrong-run') });
  }
  if (outcomes.readAloud) {
    add('read-aloud', outcomes.readAloud.cards, { dropped: outcomes.readAloud.dropped.filter(({ reason }) => reason !== 'wrong-run') });
  }
  const draftEdit = outcomes.draftEditRun;
  if (draftEdit) {
    add('draft-edit-run', draftEdit.cards, { dropped: draftEdit.dropped.filter(({ reason }) => reason !== 'wrong-run') });
  }
  add('file-edit', (outcomes.fileEdits?.cards ?? 0) + (outcomes.fileEdits?.refused ?? 0), outcomes.fileEdits);
  add('memory', outcomes.memory?.cards ?? 0, outcomes.memory);
  add('locations', outcomes.locations?.cards ?? 0, outcomes.locations);
  add('todos', outcomes.todos?.changes ?? 0, outcomes.todos);
  add('go-to', outcomes.goTo?.kept ?? 0, outcomes.goTo, outcomes.goTo);
  // A suggestion in a fixed-format run (`wrong-run`) is the host's rule, told only to the persona: the writer
  // could ask for nothing again, since such an answer keeps no frames (addendum 2026-12-09, N5; PR #435 P3-1).
  const nextPrompt = outcomes.nextPrompt && { dropped: outcomes.nextPrompt.dropped.filter(({ reason }) => reason !== 'wrong-run') };
  add('next-prompt', outcomes.nextPrompt?.kept ?? 0, nextPrompt);
  const highlights = outcomes.highlights;
  // A set the writer declined is the writer's choice, never a drop to warn about.
  const rejected = highlights?.rejected.filter(({ reason }) => reason !== 'skipped') ?? [];
  if (highlights && rejected.length > 0) {
    rows.push({
      kind: 'highlights',
      kept: highlights.placed > 0 || highlights.closed > 0 ? 1 : 0,
      reasons: rejected.map(({ reason, count }) => ({ reason, count }))
    });
  }
  return rows;
}

function retryOf(turn: WorkshopTurn, rows: readonly WorkshopTrailerWarningRow[], room: WorkshopTrailerWarningRoom | undefined): WorkshopTrailerWarningRetry {
  if (room && !room.authorPresent(turn)) {
    return 'author-left';
  }
  if (room && roomMovedOn(turn, room.ledger())) {
    return 'not-latest';
  }
  if (rows.some(workshopTrailerWarningRowRetryable)) {
    return 'offered';
  }
  return rows.some((row) => row.kind !== 'highlights') ? 'turned-off' : 'not-retryable';
}

/**
 * Whether Try again can ask for a row's requests (D5): not highlights (a set
 * is placed against the writer's own message), and not a row dropped only
 * because its kind was off.
 */
export function workshopTrailerWarningRowRetryable(row: WorkshopTrailerWarningRow): boolean {
  return row.kind !== 'highlights' && row.reasons.some(({ reason }) => reason !== 'off');
}

/**
 * A writer message, a persona reply or a tool run after the reply (H9);
 * dividers and receipts don't count. Nor does this reply's own Try again
 * ask (D6, PR #417 review P2-1): it is recorded before the run, so while
 * the retry runs the warning keeps its Try again, reading "Asking …
 * again…". The answer, recorded only when it commits, does move the room
 * on: a trailer-only answer's own warning then replaces this one in the
 * bubble (D6), so one reply is never asked again twice.
 *
 * A capability card doesn't count by itself: it belongs to a run, whose
 * message or reply counts. One left by a Try again that was stopped or
 * rolled back would otherwise take the button with it.
 */
function roomMovedOn(turn: WorkshopTurn, ledger: readonly WorkshopTurn[]): boolean {
  const at = ledger.findIndex((candidate) => candidate.id === turn.id);
  return at >= 0 && ledger.slice(at + 1).some((later) => later.kind !== 'divider' && later.participant !== 'session' && !later.capability
    && later.trailerRetryRequest?.sourceTurnId !== turn.id);
}
