/**
 * Saved reports' words, shared by the Assistant's per-file browser and the
 * Workshop's Reports tab (ADR 2026-12-15 D3, D5; addendum R10, R11), so the
 * two never word a standing, a session reason or a cost differently.
 *
 * `savedReportCostWords` is the one place a saved report's cost line is
 * drawn: lane B's cost-words helper (BYOK, #88) replaces its body.
 *
 * Pure.
 */

import type { WorkshopReportSessionReason, WorkshopReportStanding } from '@messages';

const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });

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

/** A saved report's cost: the provider's charge, or that it isn't known. The one call site lane B swaps. */
export function savedReportCostWords(costUsd: number | undefined): string {
  if (costUsd === undefined) {
    return 'Cost unavailable';
  }
  return costUsd > 0 && costUsd < 0.0001 ? '<$0.0001' : price.format(costUsd);
}

/** Whole file, or the lines the report read. */
export function savedReportSpanWords(selection: { startLine: number; endLine: number } | undefined): string {
  if (!selection) {
    return 'Whole file';
  }
  return selection.startLine === selection.endLine
    ? `Line ${selection.startLine}` : `Lines ${selection.startLine}–${selection.endLine}`;
}
