/**
 * `transcript.search` for one persona turn (ADR 2026-10-05 §1, §5): the
 * service's search, rendered, with what it searched and left unsearched. A
 * search shows snippets, not sessions, so it names no manifest row.
 */

import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { fitWorkshopReadToWindow, workshopReadEvidenceTokens } from '../reads/WorkshopReadWindowFit';
import { WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD, type WorkshopCapabilityResult } from '@shared/types/workshopCapabilities';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import {
  renderWorkshopRecallSearch, renderWorkshopRoomSearchPage, workshopRecallSavedHits
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import { workshopTranscriptRecallRequestSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRequestCopy';
import {
  recallFailedResult, recallRejectedResult,
  recallScanCosts,
  throwIfRecallTurnAborted,
  WorkshopRecallOperationContext,
  WorkshopRecallRequestOf
} from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

export async function runWorkshopRecallSearch(
  recall: Pick<WorkshopTranscriptRecallService, 'search'>,
  context: WorkshopRecallOperationContext,
  request: WorkshopRecallRequestOf<'transcript.search'>,
  window?: CapabilityContextWindow
): Promise<WorkshopCapabilityResult> {
  const result = await recall.search(
    request, context.turn.signal, context.turn.owner
  );
  throwIfRecallTurnAborted(context.turn.signal);
  if (!result.available || result.outcome === 'unknown-session') {
    if (!result.available && (request.scope === 'current' || request.scope === 'all')) {
      const error = result.reason === 'workspace-changed'
        ? 'The workspace changed since the room opened. Reload the extension host to search this conversation.'
        : 'The room is loading or changing. Try this search when it is ready.';
      return { capability: request.capability, status: 'failed', requestSummary: workshopTranscriptRecallRequestSummary(request),
        content: error, error, metadata: { scope: request.scope, outcome: 'unavailable', unavailableReason: result.reason, characters: error.length } };
    }
    const content = renderWorkshopRecallSearch(result, { now: context.now() });
    return recallFailedResult(request, content, result.available
      ? { outcome: 'unknown-session', liveSession: result.liveSession }
      : { outcome: 'unavailable', unavailableReason: result.reason });
  }
  const page = result.roomPage;
  if (page) {
    const pageSize = page.liveHits.length + page.savedRows.length;
    const render = (count: number): WorkshopCapabilityResult => {
      const { content, liveHits, savedHits, ...offsets } = renderWorkshopRoomSearchPage(result, page, count);
      return {
        capability: request.capability, status: 'success', requestSummary: workshopTranscriptRecallRequestSummary(request), content,
        metadata: {
          outcome: 'searched', scope: page.scope, page: page.page, pages: page.pages,
          liveSearchHits: liveHits, ...offsets,
          ...(savedHits.length ? { savedHits } : {}),
          ...(liveHits.length ? { [WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD]: 'live-room-search' } : {}),
          matchedHits: page.liveTotal + result.search.matchedHits, shownHits: count,
          pageRowsOmittedForSpace: pageSize - count, sessionCount: result.bounds.sessionsSearched,
          // The saved walk's own range, as on a saved-only page (amendment 2026-12-09: "for both"; PR #443 review P3-3).
          ...(page.scope === 'all' ? {
            coveredFrom: result.page.from, coveredThrough: result.page.through, stopReason: result.page.stop, savedSince: result.page.savedSince
          } : {}),
          ...recallScanCosts(result.bounds), characters: content.length,
          truncated: count < pageSize || page.pages > 1 || result.search.shownHits < result.search.matchedHits
            || result.bounds.notSearchedBySessionLimit > 0 || result.bounds.notSearchedByByteBudget > 0 || result.bounds.listingTruncated
        }
      };
    };
    if (!window) { return render(pageSize); }
    const fitted = fitWorkshopReadToWindow(size => {
      const outcome = render(size);
      return { size, outcome, tokens: workshopReadEvidenceTokens(outcome) };
    }, pageSize, Math.floor(window.freeInputTokens / 2), 0);
    return fitted.fit?.outcome ?? recallRejectedResult(context, request, 'recall-context-window',
      `There is too little space for this search page. ${pageSize} hits omitted.`, { scope: page.scope, page: page.page, shownHits: 0 });
  }
  const content = renderWorkshopRecallSearch(result, { now: context.now() });
  const { bounds, search } = result;
  // What a go-to link may cite (ADR 2026-12-04 D12): every saved hit the text shows.
  const savedHits = workshopRecallSavedHits(search.sessions.flatMap(({ header, hits }) => hits.map((hit) => ({ header, hit }))));
  const notSearched = bounds.notSearchedBySessionLimit + bounds.notSearchedByByteBudget;
  return {
    capability: request.capability,
    status: 'success',
    requestSummary: workshopTranscriptRecallRequestSummary(request),
    content,
    metadata: {
      outcome: 'searched',
      sessionCount: bounds.sessionsSearched,
      corpusSessions: bounds.corpusSessions,
      coveredFrom: result.page.from, coveredThrough: result.page.through, stopReason: result.page.stop,
      savedSince: result.page.savedSince,
      notSearched,
      matchMode: search.mode ?? 'none',
      matchedHits: search.matchedHits,
      shownHits: search.shownHits,
      ...recallScanCosts(bounds),
      truncated: search.shownHits < search.matchedHits || notSearched > 0 || result.page.savedSince > 0 || bounds.listingTruncated,
      ...(savedHits.length ? { savedHits } : {}),
      characters: content.length
    }
  };
}
