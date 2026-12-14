/**
 * One page of a saved-session search (ADR 2026-10-05 §4–§5, amendment
 * 2026-12-09). A page reads a fresh listing, takes the sessions after the
 * cursor, newest first, and opens them until the session window or the
 * search's source-byte budget stops it, whichever comes first. The next page
 * starts at the first session this one did not open. Hits stay ranked within
 * the page. Sessions saved since the walk began are counted, never walked.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopRecallDocumentLoader } from './WorkshopRecallDocumentLoader';
import type { WorkshopRecallOpenScope } from './WorkshopRecallScopeGate';
import { matchedSessions, narrowedSessions, openRoomLeftOutOfWalk } from './WorkshopRecallCorpusSelection';
import { walkRecallSessions } from './WorkshopRecallSessionCursor';
import type { WorkshopRecallSearchPageInfo, WorkshopRecallSearchResult } from './WorkshopTranscriptRecallResults';
import { parseWorkshopRecallQuery, searchWorkshopRecallDocuments } from './WorkshopTranscriptRecallSearch';
import type { WorkshopRoomSearchRequest } from './WorkshopRecallRoomSearch';
import type { WorkshopRecallSessionSummary } from './WorkshopRecallPorts';

export interface WorkshopRecallSearchCorpus {
  readonly scope: WorkshopRecallOpenScope;
  /** Recallable, newest first, the live room excluded. */
  readonly sessions: readonly WorkshopRecallSessionSummary[];
  readonly listingTruncated: boolean;
  /** The open room's own listing row, when it is a saved session. */
  readonly openRoom?: WorkshopRecallSessionSummary;
}

export async function readWorkshopSearchPage(
  request: WorkshopRoomSearchRequest, corpus: WorkshopRecallSearchCorpus, loader: WorkshopRecallDocumentLoader,
  signal: AbortSignal | undefined, log: (line: string) => void
): Promise<WorkshopRecallSearchResult> {
  const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
  const narrowed = narrowedSessions(corpus.sessions, request, corpus.scope.liveSessionId);
  if ('unknown' in narrowed) {
    return narrowed.unknown;
  }
  const { sessions: candidates, match } = matchedSessions(narrowed.sessions, request.match, request.cursor?.matchMode);
  const walk = walkRecallSessions(corpus.sessions, candidates, request.cursor);
  const window = walk.tail.slice(0, budgets.sessionWindow);
  const loaded = await loader.loadAll(window.map(row => row.summary), budgets.searchSourceBytes, corpus.scope, signal, { prefix: true });
  const covered = loaded.outcomes.length;
  const query = parseWorkshopRecallQuery(request.query);
  const search = searchWorkshopRecallDocuments(loaded.documents, query, {
    hits: budgets.searchHits,
    hitsPerSession: budgets.searchHitsPerSession,
    snippetCharacters: budgets.snippetCharacters
  });
  const last = window[covered - 1];
  const stop: WorkshopRecallSearchPageInfo['stop'] = covered < window.length ? 'bytes' : window.length < walk.tail.length ? 'window' : 'end';
  const matchMode = request.cursor?.matchMode ?? match?.mode;
  const page: WorkshopRecallSearchPageInfo = {
    from: covered ? window[0].position : 0,
    through: last?.position ?? 0,
    stop,
    savedSince: walk.savedSince,
    openRoom: openRoomLeftOutOfWalk(corpus.openRoom, request, request.cursor),
    ...(stop !== 'end' && last && {
      next: { ...(matchMode && { matchMode }), start: walk.start, after: last.key }
    })
  };
  const bounds = {
    corpusSessions: candidates.length,
    sessionsSearched: loaded.documents.length,
    notSearchedBySessionLimit: walk.tail.length - window.length,
    notSearchedByByteBudget: loaded.notReadByByteBudget,
    listingTruncated: corpus.listingTruncated,
    ...loaded.cost
  };
  log(
    `search terms=${query.terms.length} mode=${search.mode ?? 'none'} ` +
    `sessions=${bounds.sessionsSearched}/${bounds.corpusSessions} covered=${page.from}-${page.through} stop=${stop} ` +
    `savedSince=${page.savedSince} notSearched=${bounds.notSearchedBySessionLimit}+${bounds.notSearchedByByteBudget} ` +
    `unreadable=${bounds.unreadableSessions} parsedBytes=${bounds.parsedBytes} ` +
    `unreadableCharge=${bounds.unreadableBytesCharged} ` +
    `cacheHits=${bounds.cacheHits} hits=${search.shownHits}/${search.matchedHits}`
  );
  return {
    available: true,
    outcome: 'searched',
    queryText: request.query,
    query,
    ...(request.personaId ? { personaId: request.personaId } : {}),
    ...(request.sessionId !== undefined ? { sessionId: request.sessionId } : {}),
    ...(request.match !== undefined ? { match: request.match } : {}),
    search,
    page,
    bounds
  };
}
