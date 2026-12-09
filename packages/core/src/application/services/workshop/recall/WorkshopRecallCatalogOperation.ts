/**
 * `transcript.catalog` for one persona turn (ADR 2026-10-05 §1, D8): the
 * service's catalog, rendered, with the counts its card records. A catalog
 * puts no session in context, so it names no manifest row.
 */

import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { fitWorkshopReadToWindow, workshopReadEvidenceTokens } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import type { WorkshopCapabilityResult } from '@shared/types/workshopCapabilities';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { renderWorkshopRecallCatalog } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import { workshopTranscriptRecallRequestSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRequestCopy';
import {
  recallFailedResult,
  recallRejectedResult,
  throwIfRecallTurnAborted,
  WorkshopRecallOperationContext,
  WorkshopRecallRequestOf
} from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

export async function runWorkshopRecallCatalog(
  recall: Pick<WorkshopTranscriptRecallService, 'catalog'>,
  context: WorkshopRecallOperationContext,
  request: WorkshopRecallRequestOf<'transcript.catalog'>,
  window?: CapabilityContextWindow
): Promise<WorkshopCapabilityResult> {
  const result = await recall.catalog({ personaId: request.personaId, match: request.match, cursor: request.cursor }, context.turn.signal);
  throwIfRecallTurnAborted(context.turn.signal);
  const options = { now: context.now() };
  if (!result.available) {
    return recallFailedResult(request, renderWorkshopRecallCatalog(result, options), { outcome: 'unavailable', unavailableReason: result.reason });
  }

  const { sessions, matchingSessions, listingTruncated, walk } = result;
  const render = (count: number): WorkshopCapabilityResult => {
    // The next page starts after the last row that fit, whichever bound stopped this one (amendment 2026-12-09).
    const content = renderWorkshopRecallCatalog(result, options, count);
    const hasMore = count < walk.remaining;
    return {
      capability: request.capability,
      status: 'success',
      requestSummary: workshopTranscriptRecallRequestSummary(request),
      content,
      metadata: {
        outcome: 'catalog',
        sessionCount: count,
        // The sessions the text names, for a go-to link's session alone (ADR 2026-12-04 D12).
        ...(count > 0 ? { sessionIds: sessions.slice(0, count).map((session) => session.sessionId) } : {}),
        matchingSessions,
        coveredFrom: count ? walk.from : 0,
        coveredThrough: count ? walk.from + count - 1 : 0,
        stopReason: count < sessions.length ? 'space' : hasMore ? 'window' : 'end',
        savedSince: walk.savedSince,
        omittedSessions: walk.remaining - count,
        ...(result.match ? { matchMode: result.match.mode ?? 'none' } : {}),
        listingTruncated,
        truncated: hasMore || walk.savedSince > 0 || listingTruncated,
        characters: content.length
      }
    };
  };

  if (!window) { return render(sessions.length); }
  const fitted = fitWorkshopReadToWindow(size => {
    const outcome = render(size);
    return { size, outcome, tokens: workshopReadEvidenceTokens(outcome) };
  // A page that fits no row is refused and writes no cursor (amendment 2026-12-09; PR #443 review P3-1),
  // so a continued page never loses its place. An empty catalog still says so.
  }, sessions.length, Math.floor(window.freeInputTokens / 2), Math.min(1, sessions.length));
  if (fitted.fit) { return fitted.fit.outcome; }

  return recallRejectedResult(context, request, 'recall-context-window',
    `The room has too little space for the catalog. ${matchingSessions} matching sessions omitted.` +
      (listingTruncated ? ' More files were not listed.' : ''),
    { sessionCount: 0, matchingSessions, omittedSessions: matchingSessions, listingTruncated, truncated: matchingSessions > 0 || listingTruncated });
}
