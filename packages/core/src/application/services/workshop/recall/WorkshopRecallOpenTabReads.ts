/**
 * The open tabs a `transcript.read` names (ADR 2026-10-05, amendment
 * 2026-12-29 T3), read from their rooms through recall's port. Each resolves
 * by the same planning as a saved session: its ranges, the last messages, or
 * the whole record from turn 1.
 */

import { isWorkshopOpenTabId } from '@shared/utils/workshopOpenTabRef';
import { readOfDocument, type WorkshopRecallPlannedRead } from '@/application/services/workshop/recall/WorkshopRecallCorpusSelection';
import type { WorkshopRecallOpenTabs } from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import type {
  WorkshopRecallReadBounds,
  WorkshopRecallSessionRead,
  WorkshopRecallUnavailable
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';

/** The bounds of a read that named no saved session. */
export const NO_SAVED_READS: WorkshopRecallReadBounds = Object.freeze({
  notReadByByteBudget: 0, listingTruncated: false, unreadableSessions: 0, parsedBytes: 0, unreadableBytesCharged: 0, cacheHits: 0
});

export function readOpenTabs(planned: readonly WorkshopRecallPlannedRead[], tabs: WorkshopRecallOpenTabs | undefined): {
  /** The asking tab may read no other now; the whole call is refused. */
  readonly unavailable?: WorkshopRecallUnavailable;
  /** What each tab named gave, by the id the request wrote. */
  readonly reads: ReadonlyMap<string, WorkshopRecallSessionRead>;
  readonly opened: number;
} {
  const named = planned.filter(({ sessionId }) => isWorkshopOpenTabId(sessionId));
  const unavailable = named.length > 0 ? tabs?.unavailable() : undefined;
  const reads = new Map<string, WorkshopRecallSessionRead>();
  if (unavailable) {
    return { unavailable, reads, opened: 0 };
  }
  let opened = 0;
  for (const wanted of named) {
    const tab = tabs?.read(wanted.sessionId) ?? { kind: 'unread' as const, reason: 'not-open' as const };
    if (tab.kind === 'unread') {
      reads.set(wanted.sessionId, { outcome: 'tab-unavailable', sessionId: wanted.sessionId, reason: tab.reason });
    } else {
      opened += 1;
      reads.set(wanted.sessionId, readOfDocument(tab.record, wanted, false));
    }
  }
  return { reads, opened };
}
