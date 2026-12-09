/** One read-only page, with one fresh listing and source-byte allowance. */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopTodoCursor } from '@shared/types/workshopCapabilities';
import { openRoomLeftOutOfWalk, recallableSessions, todoCandidates } from './WorkshopRecallCorpusSelection';
import { loadWorkshopTodoDocument, type WorkshopRecallTodoCorpus } from './WorkshopRecallTodoCorpus';
import { fitWorkshopTodoSession, todoPageTextRoom } from './WorkshopRecallTodoList';
import type { WorkshopRecallDocumentCache } from './WorkshopRecallDocumentCache';
import type { WorkshopRecallOpenScope } from './WorkshopRecallScopeGate';
import type { WorkshopRecallTodoSession, WorkshopRecallTodosRequest, WorkshopRecallTodosResult } from './WorkshopTranscriptRecallResults';

type Page = Extract<WorkshopRecallTodosResult, { outcome: 'todos' }>['page'];

export async function readWorkshopTodoPage(
  request: WorkshopRecallTodosRequest, corpus: WorkshopRecallTodoCorpus, cache: WorkshopRecallDocumentCache,
  scope: WorkshopRecallOpenScope, check: () => void, log: (line: string) => void
): Promise<WorkshopRecallTodosResult> {
  const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
  const chosen = todoCandidates(recallableSessions(corpus.sessions, scope.liveSessionId), request, scope.liveSessionId, budgets.sessionWindow);
  if ('unknown' in chosen) {
    const incomplete = corpus.truncated || corpus.unidentifiedByBudget > 0 || corpus.unidentifiedUnreadable > 0;
    return incomplete && !chosen.unknown.liveSession ? { ...chosen.unknown, incompleteListing: true } : chosen.unknown;
  }
  const { scanned, start, end } = chosen;
  const walk = { start, end, matchMode: request.cursor?.matchMode ?? chosen.match?.mode };
  const status = request.status ?? 'open';
  const notShownByStatus = { open: 0, completed: 0, dismissed: 0 };
  const sessions: WorkshopRecallTodoSession[] = [];
  let notShownBySource = 0;
  let sessionsWithoutMatchingTodos = 0;
  let omittedByItemLimit = 0;
  let omittedForSpace = 0;
  let unreadableSessions = 0;
  let sessionsScanned = 0;
  let cacheHits = 0;
  let notScannedByByteBudget = 0;
  let kept = 0;
  let covered = 0;
  let room = todoPageTextRoom();
  let through = 0;
  let boundary: WorkshopTodoCursor | undefined;
  let stop: Page['stop'] = 'end';
  let hasMore = false;
  const discoveryBytes = corpus.parsedBytes + corpus.unreadableBytesCharged;
  for (const row of scanned) {
    const resume = request.cursor?.partial && request.cursor.after.id === row.key.id ? request.cursor : undefined;
    const after = resume?.after ?? row.key;
    const read = await loadWorkshopTodoDocument(corpus, row.summary, cache, scope, check);
    // A page's first cold read always has the whole allowance less legacy discovery: a file that
    // grew past it reads as unreadable and the page continues after it (#418 P3-2). Only discovery
    // can leave a first read short, which is the 'discovery' stop (the index backfill's to fix).
    if (read.kind === 'budget') {
      notScannedByByteBudget = scanned.length - covered;
      stop = covered === 0 && discoveryBytes > 0 ? 'discovery' : 'bytes';
      hasMore = covered > 0;
      break;
    }
    if (read.kind === 'loaded') {
      sessionsScanned++;
      if (read.cacheHit) { cacheHits++; }
      const { header, todos } = read.document;
      const matching = todos.filter(todo => {
        const source = todo.source.kind === 'tool_report' ? todo.source.toolId : todo.source.personaId;
        if (request.source && request.source !== source) { notShownBySource++; return false; }
        if (status !== 'all' && status !== todo.status) { notShownByStatus[todo.status]++; return false; }
        return true;
      });
      if (!matching.length) { sessionsWithoutMatchingTodos++; }
      const offset = resume?.partial?.version === row.key.time ? resume.partial.offset : 0;
      const available = matching.slice(offset);
      const fit = fitWorkshopTodoSession(header, available, budgets.todoItems - kept, room);
      let count = fit.count;
      if (fit.stop) {
        stop = fit.stop;
        // Keep a whole session together when it can start on the next page.
        if (kept > 0) { count = 0; }
        if (stop === 'space') { omittedForSpace = available.length - count; }
        else { omittedByItemLimit = available.length - count; }
        hasMore = true;
        if (!count) { break; }
        boundary = { ...walk, after, partial: { version: row.key.time, offset: offset + count } };
      }
      if (count) {
        sessions.push({ header, todos: available.slice(0, count) });
        room -= fit.cost;
        kept += count;
      }
    } else {
      unreadableSessions++;
    }
    covered++;
    through = row.position;
    if (hasMore) { break; }
    boundary = { ...walk, after };
    if (kept === budgets.todoItems && covered < chosen.remaining) {
      stop = 'items';
      hasMore = true;
      break;
    }
  }
  if (stop === 'end' && covered < chosen.remaining) {
    stop = chosen.moved ? 'resaved' : 'window';
    hasMore = true;
  }
  const bounds = {
    corpusSessions: chosen.candidates.length, sessionLimit: chosen.sessionLimit, sessionsScanned,
    notScannedBySessionLimit: chosen.outsideRecent + Math.max(0, chosen.remaining - budgets.sessionWindow), notScannedByByteBudget,
    listingTruncated: corpus.truncated, omittedByItemLimit, notShownByStatus, notShownBySource, sessionsWithoutMatchingTodos,
    ...(corpus.unidentifiedByBudget && { unidentifiedByBudget: corpus.unidentifiedByBudget }),
    ...(corpus.unidentifiedUnreadable && { unidentifiedUnreadable: corpus.unidentifiedUnreadable }),
    ...(corpus.unindexedBeyondListing && { unindexedBeyondListing: corpus.unindexedBeyondListing }),
    // Said beside unindexed files past the listing and beside a discovery stop (PR #443 review P2-2, P3-4).
    ...((corpus.unindexedBeyondListing || stop === 'discovery') && {
      indexing: !corpus.indexing.pending && corpus.indexing.unindexable > 0 ? 'unreadable' as const : 'continuing' as const
    }),
    parsedBytes: corpus.parsedBytes, unreadableBytesCharged: corpus.unreadableBytesCharged, unreadableSessions, cacheHits
  };
  const page = {
    from: covered ? scanned[0].position : 0, through, stop, savedSince: chosen.savedSince,
    restarted: chosen.restarted, omittedForSpace,
    openRoom: openRoomLeftOutOfWalk(corpus.sessions.find(session => session.sessionId === scope.liveSessionId),
      { sessionId: request.sessionId, personaId: request.personaId, match: request.match }, request.cursor, end),
    ...(hasMore && boundary && { next: boundary })
  };
  log(`todos status=${status} sessions=${sessionsScanned}/${bounds.corpusSessions} stop=${stop} ` +
    `unreadable=${unreadableSessions} parsedBytes=${bounds.parsedBytes} cacheHits=${cacheHits} ` +
    `unidentified=${corpus.unidentifiedByBudget}+${corpus.unidentifiedUnreadable} unindexedBeyond=${corpus.unindexedBeyondListing} failedBytes=${bounds.unreadableBytesCharged} ` +
    `shown=${kept} omitted=${omittedByItemLimit + omittedForSpace}`);
  return {
    available: true, outcome: 'todos', status, recent: request.recent, sessionId: request.sessionId,
    match: chosen.match, source: request.source, personaId: request.personaId, sessions, bounds, page
  };
}
