/** A to-do listing and the named snapshots it can read under this call's single source-byte allowance. */
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { buildWorkshopRecallDocument, type WorkshopRecallDocument } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import type { WorkshopRecallDocumentCache } from '@/application/services/workshop/recall/WorkshopRecallDocumentCache';
import type { WorkshopRecallReadScope } from '@/application/services/workshop/recall/WorkshopRecallDocumentLoader';
import type { WorkshopRecallSessionSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';

export type WorkshopRecallTodoFileRead =
  | { kind: 'loaded'; session: WorkshopPersistedSessionV2 }
  | { kind: 'unreadable' | 'budget' };

export interface WorkshopRecallTodoCorpus {
  readonly sessions: readonly WorkshopRecallSessionSummary[];
  readonly truncated: boolean;
  /** Files with no usable index whose identity could not be determined. */
  readonly unidentifiedByBudget: number;
  readonly unidentifiedUnreadable: number;
  /** Older files whose identities could overlap the listing. Withhold uncertain IDs. */
  readonly uncheckedOverflowFiles?: number;
  /** Actual snapshot bytes decoded, including legacy discovery. These totals advance during read(). */
  readonly parsedBytes: number;
  readonly unreadableBytesCharged: number;
  /** A file name only for an unambiguous listed id. Never supplied by the request. */
  sourceOf(sessionId: string): { fileName: string; decodedForListing: boolean } | undefined;
  read(summary: WorkshopRecallSessionSummary): Promise<WorkshopRecallTodoFileRead>;
}

export async function loadWorkshopTodoDocuments(
  corpus: WorkshopRecallTodoCorpus,
  summaries: readonly WorkshopRecallSessionSummary[],
  cache: WorkshopRecallDocumentCache,
  scope: WorkshopRecallReadScope,
  check: () => void
) {
  const documents: WorkshopRecallDocument[] = [];
  let cacheHits = 0;
  let unreadableSessions = 0;
  let notReadByByteBudget = 0;
  for (const summary of summaries) {
    check();
    const source = corpus.sourceOf(summary.sessionId);
    if (source === undefined) {
      cache.forgetSession(summary.sessionId);
      unreadableSessions++;
      continue;
    }
    // A legacy listing already holds the authoritative snapshot. Prefer that read even if
    // the file was manually edited without changing its embedded update stamp.
    const cached = source.decodedForListing ? undefined : cache.get(summary.sessionId, summary.updatedAt, source.fileName);
    if (cached) {
      documents.push(cached);
      cacheHits++;
      continue;
    }
    const read = await corpus.read(summary);
    check();
    if (read.kind === 'budget') {
      notReadByByteBudget++;
    } else if (read.kind === 'loaded') {
      const document = buildWorkshopRecallDocument(read.session);
      cache.remember(document, scope.generation, source.fileName);
      documents.push(document);
    } else {
      unreadableSessions++;
    }
  }
  return { documents, cacheHits, unreadableSessions, notReadByByteBudget };
}
