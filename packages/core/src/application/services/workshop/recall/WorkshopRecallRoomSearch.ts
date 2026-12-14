import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityPrincipal, WorkshopTranscriptRecallRequest } from '@shared/types/workshopCapabilities';
import { workshopCapabilityPageOf } from '../WorkshopCapabilityPaging';
import { workshopSearchNextCall } from './WorkshopRecallPagedCursors';
import type { WorkshopLiveRoomSearch } from './WorkshopLiveRoomSearch';
import { throwIfRecallAborted } from './WorkshopRecallDocumentLoader';
import type { WorkshopRecallSearchResult } from './WorkshopTranscriptRecallResults';
import { parseWorkshopRecallQuery, searchWorkshopRecallDocuments } from './WorkshopTranscriptRecallSearch';
import type { WorkshopRecallScopePort } from './WorkshopTranscriptRecallService';

type SearchRequest = Extract<WorkshopTranscriptRecallRequest, { capability: 'transcript.search' }>;
export type WorkshopRoomSearchRequest = Omit<SearchRequest, 'capability'>;

const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A copyable next call preserving every admitted filter. */
export function workshopRoomSearchContinuation(request: WorkshopRoomSearchRequest & { capability?: 'transcript.search' }, nextPage: number): string {
  const fields = [
    `<query>${xml(request.query)}</query>`, `<scope>${request.scope}</scope>`,
    ...(request.sessionId ? [`<session>${xml(request.sessionId)}</session>`] : []),
    ...(request.personaId ? [`<persona>${xml(request.personaId)}</persona>`] : []),
    ...(request.match ? [`<match>${xml(request.match)}</match>`] : []),
    `<page>${nextPage}</page>`
  ];
  return `<prose-minion-tool-call name="transcript.search">${fields.join('')}</prose-minion-tool-call>`;
}

type Searched = Extract<WorkshopRecallSearchResult, { outcome: 'searched' }>;
function emptySavedSearch(queryText: string): Searched {
  const query = parseWorkshopRecallQuery(queryText);
  const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
  return {
    available: true, outcome: 'searched', queryText, query,
    search: searchWorkshopRecallDocuments([], query, {
      hits: budgets.searchHits, hitsPerSession: budgets.searchHitsPerSession, snippetCharacters: budgets.snippetCharacters
    }),
    page: { from: 0, through: 0, stop: 'end', savedSince: 0, openRoom: 0 },
    bounds: {
      corpusSessions: 0, sessionsSearched: 0, notSearchedBySessionLimit: 0, notSearchedByByteBudget: 0,
      listingTruncated: false, parsedBytes: 0, unreadableBytesCharged: 0, unreadableSessions: 0, cacheHits: 0
    }
  };
}

/** Read this room first; only 'all' opens the ordinary, bounded saved-session corpus. */
export async function searchWorkshopRoom(
  request: WorkshopRoomSearchRequest, scope: 'all' | 'current', gate: WorkshopRecallScopePort,
  room: WorkshopLiveRoomSearch | undefined, reader: WorkshopCapabilityPrincipal | undefined,
  signal: AbortSignal | undefined, readSaved: () => Promise<WorkshopRecallSearchResult>
): Promise<WorkshopRecallSearchResult> {
  throwIfRecallAborted(signal);
  const before = gate.recallScope();
  if (!before.available && (before.reason === 'not-ready' || before.reason === 'workspace-changed')) { return before; }
  const identity = room?.identity();
  const stale = { available: false, reason: 'not-ready' } as const;
  if (identity && before.available && identity.liveSessionId !== before.liveSessionId) { return stale; }
  const page = request.page ?? 1;
  const size = PROMPT_BUDGETS.workshopTranscriptRecall.searchHits;
  const live = room?.read(request.query, reader, page) ?? { hits: [], total: 0 };
  const saved = scope === 'current' ? undefined : before.available ? await readSaved() : before;
  throwIfRecallAborted(signal);
  const after = gate.recallScope();
  if (!after.available && (after.reason === 'not-ready' || after.reason === 'workspace-changed')) { return after; }
  if (before.available !== after.available
    || (before.available && after.available && before.liveSessionId !== after.liveSessionId)
    || (!before.available && !after.available && before.reason !== after.reason)) { return stale; }
  const latest = room?.identity();
  if (identity?.liveSessionId !== latest?.liveSessionId || identity?.roomRevision !== latest?.roomRevision) { return stale; }
  if (saved && !saved.available && (saved.reason === 'not-ready' || saved.reason === 'workspace-changed')) { return saved; }
  const searched = saved?.available && saved.outcome === 'searched' ? saved : emptySavedSearch(request.query);
  const savedRows = searched.search.sessions.flatMap(session => session.hits.map(hit => ({ header: session.header, hit })));
  const total = live.total + savedRows.length;
  const paged = workshopCapabilityPageOf(total, size, page);
  return {
    ...searched,
    roomPage: {
      scope, page, pages: paged.pages, pastEnd: paged.pastEnd, next: paged.next, total,
      ...(paged.next ? { continuation: workshopRoomSearchContinuation(request, paged.next) } : {}),
      // One next call at a time: room pages first, then the saved-only walk past the first window.
      ...(!paged.next && !paged.pastEnd && searched.page.next ? { olderSaved: workshopSearchNextCall(searched.page.next, {
        query: request.query, sessionId: request.sessionId, personaId: request.personaId, match: request.match
      }) } : {}),
      liveTotal: live.total, liveAvailable: room !== undefined, liveHits: live.hits,
      savedRows: savedRows.slice(Math.max(0, paged.start - live.total), Math.max(0, paged.end - live.total)),
      ...(saved && (!saved.available || saved.outcome === 'unknown-session') ? { savedUnavailable: saved } : {})
    }
  };
}
