import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { todoCandidates } from './WorkshopRecallCorpusSelection';
import type { WorkshopRecallDocument, WorkshopRecallTodo } from './WorkshopRecallDocument';
import type { WorkshopRecallDocumentCache } from './WorkshopRecallDocumentCache';
import type { WorkshopRecallOpenScope } from './WorkshopRecallScopeGate';
import { loadWorkshopTodoDocument, type WorkshopRecallTodoCorpus } from './WorkshopRecallTodoCorpus';
import {
  decodeWorkshopTodoCursor, workshopTodoContinuation, workshopTodoContinuationCharacters
} from './WorkshopRecallTodoCursor';
import { workshopTodoPageTextRoom, workshopTodoSessionTextCosts } from './WorkshopRecallTodoList';
import type {
  WorkshopRecallTodoPage, WorkshopRecallTodoSession, WorkshopRecallTodosRequest, WorkshopRecallTodosResult
} from './WorkshopTranscriptRecallResults';

export async function readWorkshopTodoPage(
  request: WorkshopRecallTodosRequest,
  corpus: WorkshopRecallTodoCorpus,
  scope: WorkshopRecallOpenScope,
  cache: WorkshopRecallDocumentCache,
  check: () => void,
  renderAt: number,
  now: () => number,
  log: (line: string) => void
): Promise<WorkshopRecallTodosResult> {
  const started = now();
  const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
  const { recent } = request;
  if (recent !== undefined && (request.sessionId !== undefined || !Number.isSafeInteger(recent) || recent < 1 || recent > budgets.sessionWindow)) {
    throw new Error(`Invalid session-recall recent count ${recent}; it must be 1-${budgets.sessionWindow}, without a session.`);
  }
  const cursor = request.page === undefined ? undefined : decodeWorkshopTodoCursor(request.page, request);
  if (request.page !== undefined && cursor === undefined) {
    throw new Error('To-do continuation must be validated before recall.');
  }
  const chosen = todoCandidates(corpus.sessions, request, scope.liveSessionId, cursor, started);
  if ('unknown' in chosen) {
    const incomplete = corpus.truncated || corpus.unidentifiedByBudget > 0 || corpus.unidentifiedUnreadable > 0;
    return incomplete && !chosen.unknown.liveSession ? { ...chosen.unknown, incompleteListing: true } : chosen.unknown;
  }
  const { ordered, pending, match, savedSinceStart, resumed, versionChanged, moved, recentExcluded, walk } = chosen;
  const status = request.status ?? 'open';
  const counts = { open: 0, completed: 0, dismissed: 0 };
  let notShownBySource = 0;
  let sessionsWithoutMatchingTodos = 0;
  let sessionsScanned = 0;
  let unreadableSessions = 0;
  let cacheHits = 0;
  let omittedByItemLimit = 0;
  let kept = 0;
  let deferredForSpace = 0;
  let room = workshopTodoPageTextRoom(workshopTodoContinuationCharacters(request));
  const sessions: WorkshopRecallTodoSession[] = [];
  let covered = 0;
  let stop: WorkshopRecallTodoPage['stop'];
  let next = cursor;

  for (const entry of pending) {
    if (covered === budgets.sessionWindow) {
      stop = 'session-window';
      break;
    }
    const { summary, key } = entry;
    const movedEntry = moved && entry === resumed;
    const anchor = movedEntry ? cursor!.anchor : key;
    const loaded = await loadWorkshopTodoDocument(corpus, summary, cache, scope, check);
    if (loaded.kind === 'budget' && covered > 0) {
      stop = 'reading-budget';
      break;
    }
    if (loaded.kind !== 'loaded') {
      // Legacy discovery can leave too little room even on a fresh page.
      // Disclose and pass a blocked first row so a continuation always advances.
      unreadableSessions++;
      covered++;
      next = { ...walk, anchor };
      continue;
    }

    const offset = entry === resumed && !versionChanged ? cursor?.offset ?? 0 : 0;
    const { matching, byStatus, bySource } = filteredTodos(loaded.document, request.source, status);
    const items = matching.slice(offset);
    const remaining = budgets.todoItems - kept;
    const { header } = loaded.document;
    const costs = workshopTodoSessionTextCosts(header, items.slice(0, remaining), renderAt);
    let fit = 0;
    while (fit < costs.items.length && costs.header + costs.items[fit] <= room) {
      fit++;
    }
    const partial = fit < items.length;
    if (partial) {
      stop = items.length > remaining && fit === remaining ? 'item-limit' : 'text-limit';
      if (stop === 'item-limit') {
        omittedByItemLimit = items.length - (kept === 0 ? fit : 0);
      }
      if (stop === 'text-limit') {
        deferredForSpace = items.length - (kept === 0 ? fit : 0);
      }
      if (kept > 0) {
        break;
      }
    }
    covered++;
    sessionsScanned++;
    cacheHits += Number(loaded.cacheHit);
    if (offset === 0) {
      counts.open += byStatus.open;
      counts.completed += byStatus.completed;
      counts.dismissed += byStatus.dismissed;
      notShownBySource += bySource;
      sessionsWithoutMatchingTodos += Number(matching.length === 0);
    }
    if (fit > 0) {
      sessions.push({ header, todos: items.slice(0, fit) });
      kept += fit;
      room -= costs.header + costs.items[fit - 1];
    }
    next = { ...walk, anchor, ...(partial && { offset: offset + fit, ...(movedEntry && { version: key.at }) }) };
    if (partial) {
      break;
    }
  }

  const continuation = stop !== undefined ? next : undefined;
  // When a partial session moved, list its position separately from the following contiguous range.
  const separateResume = moved && covered > 1;
  const from = covered > 0 ? ordered.indexOf(separateResume ? pending[1] : pending[0]) + 1 : 0;
  const to = covered > 0 ? ordered.indexOf(pending[covered - 1]) + 1 : 0;
  const page: WorkshopRecallTodoPage = {
    from, to, total: ordered.length, savedSinceStart,
    ...(separateResume && { resumedPosition: ordered.indexOf(pending[0]) + 1 }),
    restartedSession: versionChanged, deferredForSpace, ...(stop && { stop }),
    ...(continuation && { nextCall: workshopTodoContinuation(request, continuation) })
  };
  const bounds = {
    corpusSessions: ordered.length,
    sessionLimit: request.recent ?? budgets.sessionWindow,
    sessionsScanned,
    notScannedBySessionLimit: request.recent !== undefined ? recentExcluded
      : stop === 'session-window' ? pending.length - covered : 0,
    notScannedByByteBudget: stop === 'reading-budget' ? pending.length - covered : 0,
    listingTruncated: corpus.truncated,
    ...(corpus.unidentifiedByBudget && { unidentifiedByBudget: corpus.unidentifiedByBudget }),
    ...(corpus.unidentifiedUnreadable && { unidentifiedUnreadable: corpus.unidentifiedUnreadable }),
    omittedByItemLimit, notShownByStatus: counts, notShownBySource, sessionsWithoutMatchingTodos,
    parsedBytes: corpus.parsedBytes, unreadableBytesCharged: corpus.unreadableBytesCharged, unreadableSessions, cacheHits
  };
  log(`todos status=${status} sessions=${sessionsScanned}/${ordered.length} stop=${stop ?? 'end'} ` +
    `unreadable=${unreadableSessions} parsedBytes=${corpus.parsedBytes} cacheHits=${cacheHits} ` +
    `unidentified=${corpus.unidentifiedByBudget}+${corpus.unidentifiedUnreadable} failedBytes=${corpus.unreadableBytesCharged} ` +
    `shown=${kept} omitted=${omittedByItemLimit} savedSinceStart=${savedSinceStart} durationMs=${now() - started}`);
  return {
    available: true, outcome: 'todos', status, sessions, bounds, page,
    ...(request.recent !== undefined && { recent: request.recent }),
    ...(request.sessionId !== undefined && { sessionId: request.sessionId }),
    ...(request.source && { source: request.source }),
    ...(request.personaId && { personaId: request.personaId }),
    ...(match && { match })
  };
}

function filteredTodos(document: WorkshopRecallDocument, source: WorkshopRecallTodosRequest['source'], status: NonNullable<WorkshopRecallTodosRequest['status']>) {
  const matching: WorkshopRecallTodo[] = [];
  const byStatus = { open: 0, completed: 0, dismissed: 0 };
  let bySource = 0;
  for (const todo of document.todos) {
    const sourceId = todo.source.kind === 'tool_report' ? todo.source.toolId : todo.source.personaId;
    if (source !== undefined && source !== sourceId) {
      bySource++;
    } else if (status !== 'all' && todo.status !== status) {
      byStatus[todo.status]++;
    } else {
      matching.push(todo);
    }
  }
  return { matching, byStatus, bySource };
}
