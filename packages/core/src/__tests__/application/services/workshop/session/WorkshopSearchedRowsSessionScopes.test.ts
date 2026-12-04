/**
 * The Searched well over real `transcript.search` results (PR #397 F1, F3):
 * each scope's metadata comes from the real operation, recall service and
 * live-room reader, then is projected as the well projects it. A search of
 * this conversation names no saved-session count; `all` names both; a
 * room search's later pages are not rows. Made-up text: Alice.
 */

import type { WorkshopTurn } from '@messages';
import { workshopSearchedRows } from '@/application/services/workshop/session/WorkshopSearchedRows';
import { WorkshopLiveRoomSearchReader } from '@/application/services/workshop/WorkshopLiveRoomSearchReader';
import { WorkshopTranscriptRecallService, type WorkshopRecallScope } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { runWorkshopRecallSearch } from '@/application/services/workshop/recall/WorkshopRecallSearchOperation';
import type { WorkshopRoomSearchRequest } from '@/application/services/workshop/recall/WorkshopRecallRoomSearch';
import { workshopSearchedFoundLine } from '@/presentation/webview/utils/workshop/searchedWell';
import { writerTurn } from '../transcript/workshopTranscriptFixtures';
import { recallLog, recallSession } from '../recall/workshopRecallFixtures';

const roomId = 'alice-room';
const host = { kind: 'host' } as const;

function recall(liveTurns: WorkshopTurn[]) {
  const saved = [recallSession({ sessionId: 'hall', title: 'The hall', turns: [writerTurn('hall-1', { content: 'Alice cries a pool of tears.' })] })];
  const store = {
    availability: jest.fn(() => ({ available: true } as const)),
    list: jest.fn(async () => ({ truncated: false, sessions: saved.map(s => ({
      sessionId: s.sessionId, updatedAt: s.updatedAt, title: s.title, timezone: 'UTC',
      hostPersonaId: s.summary.hostPersonaId, participantPersonaIds: s.summary.participantPersonaIds, turnCount: s.summary.turnCount
    })) })),
    readNamed: jest.fn(async (id: string) => saved.find(s => s.sessionId === id)),
    listPage: jest.fn(), readPagedSession: jest.fn(), openTodoCorpus: jest.fn()
  };
  const gate: WorkshopRecallScope = { available: true, liveSessionId: roomId };
  const room = { readRoomLedger: () => liveTurns, readRoomRevision: () => 1 };
  const log = recallLog();
  const service = new WorkshopTranscriptRecallService(store, { recallScope: () => gate }, log,
    { liveSearch: new WorkshopLiveRoomSearchReader(room, () => roomId) });
  return (request: WorkshopRoomSearchRequest | { query: string }) => runWorkshopRecallSearch(service, {
    turn: { personaId: 'jill', requestId: 'search', owner: host, signal: new AbortController().signal },
    now: Date.now, log: log.appendLine
  }, { capability: 'transcript.search', ...request } as never);
}

const card = (id: string, at: number, result: Awaited<ReturnType<ReturnType<typeof recall>>>): WorkshopTurn => ({
  id, role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: 'transcript_search', content: result.content ?? '',
  timestamp: at, excerptVersion: 0,
  capability: {
    operation: 'transcript.search', status: result.status, requestSummary: result.requestSummary,
    requestedByPersonaId: 'jill', invokedBy: host, ...(result.metadata ? { metadata: result.metadata } : {})
  }
});

const live = Array.from({ length: 4 }, (_, n) => writerTurn(`turn-${n + 1}`, { content: `Alice weeps by the pool, time ${n + 1}.` }));

describe('Searched rows from real session-search results', () => {
  it('names this conversation, not "0 sessions", for a search of it', async () => {
    const run = recall(live);
    const turns = [card('c1', 10, await run({ scope: 'current', query: 'pool' }))];
    const [row] = workshopSearchedRows(turns, new Set(['c1'])).rows;
    expect(row).toMatchObject({ kind: 'session-search', scope: 'current', hits: 4 });
    expect(workshopSearchedFoundLine(row)).toBe('4 hits in this conversation');
  });

  it('names both this conversation and the saved sessions for an all-scope search', async () => {
    const run = recall(live);
    const turns = [card('c1', 10, await run({ scope: 'all', query: 'pool' }))];
    const [row] = workshopSearchedRows(turns, new Set(['c1'])).rows;
    expect(row).toMatchObject({ kind: 'session-search', scope: 'all', hits: 5, sessions: 1 });
    expect(workshopSearchedFoundLine(row)).toBe('5 hits in this conversation and 1 saved session');
  });

  it('counts saved sessions for a default (saved) search', async () => {
    const run = recall(live);
    const turns = [card('c1', 10, await run({ query: 'pool' }))];
    const [row] = workshopSearchedRows(turns, new Set(['c1'])).rows;
    expect(row).toMatchObject({ kind: 'session-search', scope: 'saved', hits: 1, sessions: 1 });
    expect(workshopSearchedFoundLine(row)).toBe('1 hit in 1 session');
  });

  it('lists a room search once, however many pages its continuations read', async () => {
    const many = Array.from({ length: 205 }, (_, n) => writerTurn(`turn-${n + 1}`, { content: `Alice by the pool ${n + 1}. ${'tears '.repeat(30)}` }));
    const run = recall(many);
    const first = await run({ scope: 'current', query: 'pool' });
    expect(first.metadata).toMatchObject({ page: 1 });
    expect(first.metadata!.pages as number).toBeGreaterThan(1);
    const second = await run({ scope: 'current', query: 'pool', page: 2 } as WorkshopRoomSearchRequest);
    expect(second.metadata).toMatchObject({ page: 2 });
    const turns = [card('c1', 10, first), card('c2', 20, second)];
    expect(workshopSearchedRows(turns, new Set(['c1', 'c2'])).rows.map(row => row.turnId)).toEqual(['c1']);
  });
});
