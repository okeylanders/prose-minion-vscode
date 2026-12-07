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
  /** Actual snapshot bytes decoded, including legacy discovery. These totals advance during read(). */
  readonly parsedBytes: number;
  readonly unreadableBytesCharged: number;
  /** A file name only for an unambiguous listed id. Never supplied by the request. */
  sourceOf(sessionId: string): { fileName: string; decodedForListing: boolean } | undefined;
  read(summary: WorkshopRecallSessionSummary): Promise<WorkshopRecallTodoFileRead>;
}

/** A cached projection spends no source bytes. Legacy discovery already decoded its snapshot. */
export async function loadWorkshopTodoDocument(
  corpus: WorkshopRecallTodoCorpus,
  summary: WorkshopRecallSessionSummary,
  cache: WorkshopRecallDocumentCache,
  scope: WorkshopRecallReadScope,
  check: () => void
): Promise<{ kind: 'loaded'; document: WorkshopRecallDocument; cacheHit: boolean } | { kind: 'unreadable' | 'budget' }> {
  check();
  const source = corpus.sourceOf(summary.sessionId);
  if (source === undefined) {
    cache.forgetSession(summary.sessionId);
    return { kind: 'unreadable' };
  }
  const cached = source.decodedForListing ? undefined : cache.get(summary.sessionId, summary.updatedAt, source.fileName);
  if (cached) {
    return { kind: 'loaded', document: cached, cacheHit: true };
  }
  const read = await corpus.read(summary);
  check();
  if (read.kind !== 'loaded') {
    return read;
  }
  const document = buildWorkshopRecallDocument(read.session);
  cache.remember(document, scope.generation, source.fileName);
  return { kind: 'loaded', document, cacheHit: false };
}
