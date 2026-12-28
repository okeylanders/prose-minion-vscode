/**
 * Saved reports' words, shared by the Assistant's per-file browser and the
 * Workshop's Reports tab (ADR 2026-12-15 D3, D5; addendum R10, R11), so the
 * two never word a standing, a session reason or a cost differently.
 *
 * `savedReportCostWords` is the one place a saved report's cost line is
 * drawn. A row with a call on the writer's own key reads the host's words
 * from its stored charges (#88, ADR 2026-11-29 D6e); any other row reads its
 * OpenRouter figure through `formatUsd`, as D6 did.
 *
 * Pure.
 */

import type { WorkshopReportSessionReason, WorkshopReportStanding } from '@messages';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { formatUsd, type InferenceCostView } from '@shared/utils/inferenceCost';

/** D3's standing words. */
export const SAVED_REPORT_STANDING_WORDS: Readonly<Record<WorkshopReportStanding, string>> = {
  current: 'Current',
  unsaved: 'From unsaved text',
  earlier: 'From an earlier version',
  unavailable: 'Saved source unavailable'
};

/** Why reports stay in this window, after "Session only." (#81's sentences). */
export const SAVED_REPORT_SESSION_HINT: Readonly<Record<WorkshopReportSessionReason, string>> = {
  folders: 'Open a single project folder to keep new reports on disk.',
  remote: 'Remote workspaces keep reports in this window.',
  linked: 'The project path contains a link. Open its real folder to keep new reports on disk.',
  volume: 'Prose Minion couldn’t verify safe storage on this drive.',
  provider: 'This workspace doesn’t support safe report storage.'
};

export const SAVED_REPORT_ORIGIN_WORDS = { assistant: 'Assistant', workshop: 'Workshop', batch: 'Batch' } as const;

/** A saved report's cost: whose key paid, OpenRouter's charge, or that it isn't known. */
export function savedReportCostWords(row: { readonly costUsd?: number; readonly cost?: InferenceCostView }): string {
  if (row.cost?.byok) {
    return row.cost.text;
  }
  return row.costUsd === undefined ? INFERENCE_COST_WORDS.costUnavailable : formatUsd(row.costUsd);
}

const readAt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The Excerpt and Context a saved copy opens with: a saved report keeps neither, so they say what it read and when. */
export function savedReportExportHeader(
  row: { readonly createdAt: string; readonly selection?: { startLine: number; endLine: number } }
): { excerpt: string; context: string } {
  return {
    excerpt: `${savedReportSpanWords(row.selection)}, as read on ${readAt.format(new Date(row.createdAt))}. The saved report doesn’t keep the text itself.`,
    context: '(The saved report doesn’t keep the context it was given.)'
  };
}

/** Whole file, or the lines the report read. */
export function savedReportSpanWords(selection: { startLine: number; endLine: number } | undefined): string {
  if (!selection) {
    return 'Whole file';
  }
  return selection.startLine === selection.endLine
    ? `Line ${selection.startLine}` : `Lines ${selection.startLine}–${selection.endLine}`;
}
