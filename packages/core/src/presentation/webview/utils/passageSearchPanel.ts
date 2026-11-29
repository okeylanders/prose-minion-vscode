/**
 * The Passage Search panel's controls, in words (ADR 2026-11-20 D15). Pure.
 *
 * A control that cannot act stays focusable and says why: each `…Blocked`
 * returns the reason, or undefined when the press may go ahead. The
 * announcement is the one line the panel's live region carries.
 */

import type { PassageSearchReportOutcome, PassageSearchState } from '@hooks/domain/usePassageSearch';
import { passageSearchProgressLine, passageSearchSummary } from '@shared/utils/passageSearchWords';

type PanelState = Pick<PassageSearchState, 'question' | 'plan' | 'run' | 'result' | 'runRefusal' | 'organizeOffer'>;

/** Why Estimate cannot be pressed now; undefined when it can. The scope box always names a scope, so none is asked for. */
export function passageSearchEstimateBlocked(state: Pick<PanelState, 'question' | 'plan' | 'run'>): string | undefined {
  if (state.run.status === 'running') {
    return 'A search is running. Stop it, or wait for it to finish.';
  }
  if (state.question.trim().length === 0) {
    return 'Ask a question to search for first.';
  }
  if (state.plan.status === 'estimating') {
    return 'Estimating…';
  }
  return undefined;
}

/**
 * Whether the shown estimate is for a model Passage Search no longer runs on
 * (PR #323 P3): the model was changed elsewhere (Settings, or the Category
 * Search model it follows), or an estimate asked for just after a pick was
 * planned before the host took the new model. An estimate names its model
 * and Run sends exactly that plan, so such an estimate is dropped, never run
 * beside a selector that names another model. Unknown until the host has
 * said which model the scope runs on.
 */
export function passageSearchEstimateOutdated(plan: PassageSearchState['plan'], effectiveModel: string | undefined): boolean {
  return plan.status === 'planned' && !!effectiveModel && plan.estimate.model !== effectiveModel;
}

/** Why Run cannot be pressed now; undefined when it can. */
export function passageSearchRunBlocked(state: Pick<PanelState, 'plan' | 'run'>): string | undefined {
  if (state.run.status === 'running') {
    return 'A search is running.';
  }
  if (state.plan.status !== 'planned') {
    return 'Estimate the search first. Run sends exactly what was estimated.';
  }
  return undefined;
}

/** Calls read of calls planned, 0 to 1; undefined with no calls planned. Shared by the sidebar's panel and the Workshop's card. */
export function passageSearchCallsShare(calls: { planned: number; done: number } | undefined): number | undefined {
  if (!calls || !(calls.planned > 0)) {
    return undefined;
  }
  return Math.min(1, Math.max(0, calls.done / calls.planned));
}

/**
 * How far a running search has read, 0 to 1: calls answered of calls
 * planned. Undefined when there is no count to draw: before the first
 * progress, while stopping, and for the organizing pass (one call).
 */
export function passageSearchProgressShare(run: PassageSearchState['run']): number | undefined {
  if (run.status !== 'running' || run.stopping || run.kind !== 'search' || !run.progress) {
    return undefined;
  }
  return passageSearchCallsShare(run.progress.calls);
}

/** The live region's line: progress while running, else the newest outcome. */
export function passageSearchAnnouncement(state: PanelState): string {
  if (state.run.status === 'running') {
    if (state.run.stopping) {
      return 'Stopping…';
    }
    if (state.run.kind === 'organize') {
      return 'Organizing the results…';
    }
    return state.run.progress ? passageSearchProgressLine(state.run.progress) : 'Starting the search…';
  }
  if (state.runRefusal) {
    return state.runRefusal;
  }
  if (state.plan.status === 'estimating') {
    return 'Estimating…';
  }
  if (state.plan.status === 'refused') {
    return state.plan.message;
  }
  if (state.plan.status === 'planned') {
    return 'Estimate ready.';
  }
  if (state.result) {
    const summary = passageSearchSummary(state.result);
    return state.result.endedMessage ? `${summary}${summary.endsWith('.') ? '' : '.'} ${state.result.endedMessage}` : summary;
  }
  return '';
}

/** How a Copy or Save ended, in words; a report saved but not opened says both. */
export function passageSearchReportNotice(outcome: PassageSearchReportOutcome): string {
  switch (outcome.status) {
    case 'copied':
      return 'Report copied.';
    case 'saved':
      return outcome.opened ? `Report saved to ${outcome.filePath}.` : `Report saved to ${outcome.filePath}, but it could not be opened.`;
    case 'refused':
      return outcome.message;
  }
}
