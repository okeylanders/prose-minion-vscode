import { WorkshopPaidRunActions, useWorkshopPaidEstimate } from '@components/workshop/WorkshopPaidRunActions';
/**
 * A persona's paid-search request (ADR 2026-11-20 D19–D21), rendered by
 * `WorkshopTurnBubble` under the reply beside its other cards. Category
 * Search and Passage Search share the actions; the host projects their views.
 *
 * - **Pending:** the question, where it would look, and the price: the
 *   count of calls first, then the estimate, then the model, ending with
 *   what the price covers. **Run** and **Cancel**. Nothing is sent to a
 *   model until Run.
 * - **Running:** progress and **Stop**.
 * - **Ready:** what was found, **Send to <persona>** (or **Send partial
 *   results to <persona>** for a search that did not read everything),
 *   **Open report** and **Discard**.
 * - **Delivered:** what was found and how much of it the persona was sent,
 *   and **Open report** while this window still holds it.
 * - **Cancelled:** "Cancelled."
 *
 * Every press posts ids only, through the controls. The host's words for an
 * outcome sit beside the card in one status line, announced once.
 */

import { WORKSHOP_CATEGORY_DEFAULT_SECTIONS } from '@shared/constants/workshopResultSections';
import * as React from 'react';
import { PassageSearchProgressBar } from '@components/search/passage/PassageSearchProgressBar';
import { passageSearchCallsShare } from '@utils/passageSearchPanel';
import type {
  WorkshopCategorySearchCounts,
  WorkshopPassageSearchCounts,
  WorkshopPassageSearchAction,
  WorkshopPassageSearchProgress,
  WorkshopPassageSearchScope,
  WorkshopTurn
} from '@messages';
import { THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';
import { PASSAGE_SEARCH_RETRY_COST_NOTE, passageSearchChangedFilesLine, passageSearchRetryLabel, passageSearchUnsearchedLines } from '@shared/utils/passageSearchWords';
import { workshopCategorySearchCountsWords } from '@shared/constants/workshopCategorySearchWords';
import { workshopPassageSearchPlaceWords } from '@shared/utils/workshopPassageSearchPlaces';
import {
  WORKSHOP_PASSAGE_SEARCH_CANCELLED,
  WORKSHOP_PASSAGE_SEARCH_ORGANIZE_NOTE,
  WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS,
  WORKSHOP_PASSAGE_SEARCH_RUN_NOTE,
  workshopPassageSearchCountsWords,
  workshopPassageSearchEstimateLine,
  workshopPassageSearchPriceScope
} from '@shared/constants/workshopPassageSearchWords';
import type { WorkshopPassageSearchEstimateState } from '@hooks/domain/workshop/useWorkshopPassageSearch';

export interface WorkshopPassageSearchControls {
  estimates: ReadonlyMap<string, WorkshopPassageSearchEstimateState>;
  busy: ReadonlyMap<string, WorkshopPassageSearchAction>;
  progress: ReadonlyMap<string, WorkshopPassageSearchProgress>;
  feedback: ReadonlyMap<string, string>;
  /** The cards whose Stop was pressed and not yet settled. Absent: none. A card is `busy` with `run` for its whole search, so this is kept apart. */
  stopping?: ReadonlySet<string>;
  /** True while the room's mutation lock is held. */
  locked: boolean;
  onEstimate: (turnId: string, again?: boolean, retryFailed?: true) => void;
  onRun: (turnId: string, retryFailed?: true) => void;
  onStop: (turnId: string) => void;
  onCancel: (turnId: string) => void;
  onSend: (turnId: string) => void;
  onDiscard: (turnId: string) => void;
  onOpenReport: (turnId: string) => void;
}

/** The host's line where a search's results were delivered: the writer wrote nothing, so it is drawn as a room line, never a bubble. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopPassageSearchResultsLine: React.FC<{ turn: WorkshopTurn; identity: Record<string, string> }> = ({ turn, identity }) => (
  <div className="pm-ws-revision-divider pm-ws-offer-request" {...identity} tabIndex={-1}>
    <span>{turn.content}</span>
  </div>
);

/** "Chapters, matching Drafts/chapter-4.*.md; Characters: jasper.md; the excerpt": where a search would look, as the card names it (S45). */
export function workshopPassageSearchScopeWords(scopes: readonly WorkshopPassageSearchScope[]): string {
  return workshopPassageSearchPlaceWords(scopes);
}

/** "Reading 7 of 23 · 5 found". */
export function workshopPassageSearchProgressWords(progress: WorkshopPassageSearchProgress | undefined): string {
  return progress ? `Reading ${progress.done} of ${progress.planned} · ${progress.found} found` : 'Starting the search…';
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopPaidSearchCard: React.FC<{ turn: WorkshopTurn; controls: WorkshopPassageSearchControls }> = ({ turn, controls }) => {
  const category = turn.categorySearchRequest;
  const card = category ?? turn.passageSearchRequest;
  const view = card?.view ?? { status: 'pending' as const };
  const pending = card !== undefined && view.status === 'pending';
  const { onEstimate } = controls;
  useWorkshopPaidEstimate(turn.id, pending && !view.authorLeft, onEstimate);
  if (!card) {
    return null;
  }
  const persona = turn.personaLabel ?? 'the persona';
  const searchLabel = category ? 'Category search' : 'Passage search';
  const summarize = (counts: WorkshopCategorySearchCounts | WorkshopPassageSearchCounts) =>
    'words' in counts ? workshopCategorySearchCountsWords(counts) : workshopPassageSearchCountsWords(counts);
  const completedWords = view.status === 'ready' || view.status === 'delivered' ? summarize(view.counts) : undefined;
  const price = controls.estimates.get(turn.id);
  const estimate = price?.retryFailed ? undefined : price;
  const retryPrice = price?.retryFailed ? price : undefined;
  const passageView = category ? undefined : turn.passageSearchRequest?.view;
  const unsearched = passageView?.status === 'ready' || passageView?.status === 'delivered' ? passageView.unsearched : undefined;
  const missing = unsearched?.reduce((sum, file) => sum + file.chunks.planned - file.chunks.answered, 0) ?? 0;
  const missingLines = passageSearchUnsearchedLines(unsearched).map(line => <div key={line} className="pm-cps-applied">{line}</div>);
  const waiting = controls.busy.get(turn.id);
  const disabled = controls.locked || waiting !== undefined;
  const note = controls.feedback.get(turn.id);
  // Category completions repeat the summary in their live feedback. Keep it
  // announced once while leaving only any distinct outcome visible.
  const displayedNote = category && completedWords && note?.startsWith(completedWords)
    ? note.slice(completedWords.length).trim() : note;
  const progress = controls.progress.get(turn.id) ?? (view.status === 'running' ? view.progress : undefined);
  const stopPressed = controls.stopping?.has(turn.id) === true;
  const button = (label: string, onClick: () => void, off = disabled) => (
    <button type="button" className="settings-button" onClick={onClick} aria-disabled={off || undefined} disabled={off}>{label}</button>
  );
  const body = (() => {
    switch (view.status) {
      case 'cancelled':
        return <div className="pm-cps-applied">{WORKSHOP_PASSAGE_SEARCH_CANCELLED}</div>;
      case 'running':
        return (
          <>
            {/* The sidebar's drawing: the line centered over a bar of calls read. Once Stop is pressed the bar only moves. */}
            <PassageSearchProgressBar
              line={stopPressed ? 'Stopping…' : category
                ? progress ? `Checking ${progress.done} of ${progress.planned} · ${progress.found} found` : 'Starting the search…'
                : workshopPassageSearchProgressWords(progress)}
              share={stopPressed ? undefined : passageSearchCallsShare(progress)}
            />
            <div className="pm-cps-actions"><WorkshopPaidRunActions onStop={() => controls.onStop(turn.id)} /></div>
          </>
        );
      case 'ready':
        return (
          <>
            <div className="pm-cps-applied">{completedWords}</div>
            {missingLines}
            {retryPrice?.loading && <div className="pm-cps-applied">Working out the price for the missing reads…</div>}
            {retryPrice?.refusal && <div className="pm-cps-applied">{retryPrice.refusal}</div>}
            {retryPrice?.estimate && <div className="pm-cps-applied">
              {workshopPassageSearchEstimateLine(retryPrice.estimate)}. {THINKING_PRICE_NOTE} {PASSAGE_SEARCH_RETRY_COST_NOTE}
              {retryPrice.estimate.changedFiles && <div>{passageSearchChangedFilesLine(retryPrice.estimate.changedFiles)}</div>}
            </div>}
            {view.sending
              ? <div className="pm-cps-applied">Sending the results to {persona}…</div>
              : (
                <div className="pm-cps-actions">
                  {view.authorLeft
                    ? <span className="pm-cps-status">{WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['author-left']}</span>
                    : button(view.partial ? `Send partial results to ${persona}` : `Send to ${persona}`, () => controls.onSend(turn.id))}
                  {missing > 0 && !view.authorLeft && button(
                    passageSearchRetryLabel(missing, retryPrice?.estimate),
                    () => retryPrice?.estimate ? controls.onRun(turn.id, true) : controls.onEstimate(turn.id, true, true),
                    disabled || retryPrice?.loading === true
                  )}
                  {button('Open report', () => controls.onOpenReport(turn.id))}
                  {button('Discard', () => controls.onDiscard(turn.id))}
                </div>
              )}
          </>
        );
      case 'delivered': {
        const found = 'words' in view.counts ? view.counts.words : view.counts.instances;
        return (
          <>
            <div className="pm-cps-applied">
              {completedWords}{' '}
              {view.shown < found
                ? `${persona} was sent ${view.shown} of ${found} ${category ? 'matching terms' : 'instances'}; the report has them all.`
                : `Sent to ${persona}.`}
            </div>
            {missingLines}
            <div className="pm-cps-actions">
              {view.reportHeld
                ? button('Open report', () => controls.onOpenReport(turn.id))
                : <span className="pm-cps-status">{WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['not-held']}</span>}
            </div>
          </>
        );
      }
      default:
        return (
          <>
            {view.authorLeft && <div className="pm-cps-applied">{WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS['author-left']}</div>}
            {!view.authorLeft && (!estimate || estimate.loading) && <div className="pm-cps-applied">Working out the price…</div>}
            {!view.authorLeft && estimate?.refusal !== undefined && <div className="pm-cps-applied">{estimate.refusal}</div>}
            {!view.authorLeft && estimate?.estimate && (
              <div className="pm-cps-applied">
                <div>{workshopPassageSearchEstimateLine(estimate.estimate)}</div>
                <div>{THINKING_PRICE_NOTE}</div>
                {estimate.estimate.leftOut && <div>{estimate.estimate.leftOut}</div>}
                <div>
                  {estimate.estimate.organizes ? `${WORKSHOP_PASSAGE_SEARCH_ORGANIZE_NOTE} ` : ''}
                  {workshopPassageSearchPriceScope(persona)}
                </div>
                {category ? <div>{WORKSHOP_PASSAGE_SEARCH_RUN_NOTE}</div> : <>
                  <div>{PASSAGE_SEARCH_RETRY_COST_NOTE}</div>
                  <div>Closing the window releases its held results.</div>
                </>}
              </div>
            )}
            <div className="pm-cps-actions">
              <WorkshopPaidRunActions
                disabled={disabled} starting={waiting === 'run'}
                onRun={!view.authorLeft && estimate?.estimate ? () => controls.onRun(turn.id) : undefined}
                onEstimate={!view.authorLeft && estimate?.refusal !== undefined ? () => controls.onEstimate(turn.id, true) : undefined}
                onCancel={() => controls.onCancel(turn.id)}
              />
            </div>
          </>
        );
    }
  })();
  return (
    <section className={`pm-cps-sheet pm-ws-paid-search-card${category ? '' : ' pm-ws-passage-search-card'}`}
      aria-label={`${searchLabel} ${persona} asked for`}>
      <div className="pm-cps-applies">{searchLabel}: {'category' in card ? card.category : card.question}</div>
      <div className="pm-cps-applied">Where: {workshopPassageSearchScopeWords(card.scopes)}</div>
      {category && <div className="pm-cps-applied">
        <span>Options: {category.relevance} · {category.ngramMode} · {category.wordLimit.toLocaleString()} terms at most</span>
      </div>}
      {category && <div className="pm-cps-applied">
        Sections for {persona} · {(category.sections ?? WORKSHOP_CATEGORY_DEFAULT_SECTIONS).join(', ')}
      </div>}
      {body}
      {note && <div className={displayedNote ? 'pm-cps-status' : 'pm-ws-visually-hidden'} role="status">{displayedNote || note}</div>}
    </section>
  );
};

export { WorkshopPaidSearchCard as WorkshopPassageSearchCard };
