import type { WorkshopTurn } from '@messages';
import { WORKSHOP_SNAPSHOT_TURN_WINDOW } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopLiveRoomSearchReader } from '@/application/services/workshop/WorkshopLiveRoomSearchReader';
import { WorkshopTranscriptRecallService, type WorkshopRecallScope } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { runWorkshopRecallSearch } from '@/application/services/workshop/recall/WorkshopRecallSearchOperation';
import { workshopTranscriptRecallRequestLogSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRequestCopy';
import { isWorkshopLiveSearchHit, type WorkshopCapabilityPrincipal, type WorkshopLiveSearchHit } from '@shared/types/workshopCapabilities';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';
import { fixtureTurn, writerTurn } from '../transcript/workshopTranscriptFixtures';
import { recallLog, recallSession } from './workshopRecallFixtures';
import { workshopReadEvidenceTokens } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import type { WorkshopRoomSearchRequest } from '@/application/services/workshop/recall/WorkshopRecallRoomSearch';

const roomId = 'unfiled-room';
const guest = { kind: 'personaGuest', personaId: 'felix' } as const;
const makeTurns = (length: number) => Array.from({ length }, (_, n) =>
  writerTurn(`turn-${n + 1}`, { content: `River meeting ${n + 1}. ${'context '.repeat(36)}` }));

function fixture(turns: WorkshopTurn[], unavailable?: 'multi-root' | 'no-workspace') {
  const saved = [recallSession({ sessionId: 'raven', title: 'Raven chapter', turns: makeTurns(2) }),
    recallSession({ sessionId: 'other', title: 'Other chapter', turns: [writerTurn('other-1', { content: 'The river bends.' })] })];
  const store = {
    availability: jest.fn(() => ({ available: true } as const)),
    list: jest.fn(async () => ({ truncated: false, sessions: saved.map(s => ({
      sessionId: s.sessionId, updatedAt: s.updatedAt, title: s.title, timezone: 'UTC',
      hostPersonaId: s.summary.hostPersonaId, participantPersonaIds: s.summary.participantPersonaIds, turnCount: s.summary.turnCount
    })) })),
    readNamed: jest.fn(async (id: string) => saved.find(s => s.sessionId === id)),
    listPage: jest.fn(), readPagedSession: jest.fn(), openTodoCorpus: jest.fn()
  };
  const state = { id: roomId, revision: 3, gate: (unavailable
    ? { available: false, reason: unavailable }
    : { available: true, liveSessionId: roomId }) as WorkshopRecallScope };
  const room = { readRoomLedger: jest.fn(() => turns), readRoomRevision: () => state.revision };
  const liveSearch = new WorkshopLiveRoomSearchReader(room, () => state.id);
  const log = recallLog();
  const service = new WorkshopTranscriptRecallService(store, { recallScope: () => state.gate }, log, { liveSearch });
  const turn = { personaId: 'felix' as const, requestId: 'search', owner: guest, signal: new AbortController().signal };
  const run = (request: WorkshopRoomSearchRequest, freeInputTokens?: number, owner: WorkshopCapabilityPrincipal = guest) =>
    runWorkshopRecallSearch(service, { turn: { ...turn, owner }, now: Date.now, log: log.appendLine }, {
      capability: 'transcript.search', ...request
    }, freeInputTokens === undefined ? undefined : { freeInputTokens, contextLength: freeInputTokens,
      requestTokens: 0, outputTokens: 0, headroomTokens: 0 });
  return { state, room, store, run, log };
}

describe('transcript.search scoped to visible live messages', () => {
  it('reads the complete committed room, including an offscreen split reply, and omits destinations, sidecars and attachment text', () => {
    const room = new ScriptedWorkshopRoom().start();
    const old = room.hostMessage('At the bend.', {
      reply: 'At dawn.\n<prose-minion-split/>\nAcross the **café** [table](https://hidden.invalid/secret).',
      attachment: { label: 'secret.txt', content: 'secret attachment' }
    });
    for (let i = 0; i < Math.ceil(WORKSHOP_SNAPSHOT_TURN_WINDOW / 2) + 1; i++) { room.hostMessage('Later question.', { reply: 'Later answer.' }); }
    expect(room.session.getSnapshot().turns.map(t => t.id)).not.toContain(old.id);
    const reader = new WorkshopLiveRoomSearchReader(room.session, () => roomId);
    expect(reader.read('CAFE table', guest, 1)).toMatchObject({ total: 1, hits: [{
      turnId: old.id, ref: `current@${roomId}/${old.id}`, timestamp: old.timestamp,
      speaker: 'Jill', snippet: 'Across the café table.'
    }] });
    expect(reader.read('hidden.invalid', guest, 1)).toEqual({ total: 0, hits: [] });
    expect(reader.read('secret', guest, 1)).toEqual({ total: 0, hits: [] });
    const privateWriter = writerTurn('private', { artifact: 'direct_tool_message', toolId: 'prose', content: 'private river' });
    const target = new WorkshopLiveRoomSearchReader({ readRoomLedger: () => [privateWriter], readRoomRevision: () => 1 }, () => roomId);
    for (const who of [guest, { kind: 'host' } as const, undefined]) {
      expect(target.read('river', who, 1)).toEqual({ total: 0, hits: [] });
    }
  });

  it.each(['no-workspace', 'multi-root'] as const)('serves the live room with %s without saved I/O and qualifies every turn ref', async reason => {
    const { run, store } = fixture(makeTurns(2), reason);
    const current = await run({ scope: 'current', query: 'RIVER' });
    expect(current.metadata).toMatchObject({ scope: 'current', publicationWithheld: 'live-room-search', shownHits: 2 });
    const hits = current.metadata!.liveSearchHits as WorkshopLiveSearchHit[];
    expect(hits.every(isWorkshopLiveSearchHit)).toBe(true);
    expect(isWorkshopLiveSearchHit({ ...hits[0], turnId: hits[1].turnId })).toBe(false);
    expect(isWorkshopLiveSearchHit({ ...hits[0], ref: 'saved/turn-1' })).toBe(false);
    expect(hits.map(hit => hit.ref)).toEqual(['current@unfiled-room/turn-1', 'current@unfiled-room/turn-2']);
    const mixed = await run({ scope: 'all', query: 'river' });
    expect(mixed.metadata!.liveSearchHits).toEqual(hits);
    expect(mixed.content).toContain(`Saved history unavailable (${reason})`);
    expect(store.list).not.toHaveBeenCalled();
    expect(store.readNamed).not.toHaveBeenCalled();
    expect(store.availability).not.toHaveBeenCalled();
  });

  it('pages past two hundred matching turns and follows the live tail directly with ranked, filtered saved rows', async () => {
    const { run, store, room } = fixture(makeTurns(205));
    const req = { scope: 'all', query: 'river', match: 'Raven' } as const;
    const beginning = await run(req);
    expect(beginning.metadata).toMatchObject({ shownHits: 20, pages: 11, page: 1 });
    expect(beginning.content).toContain('<page>2</page>');
    expect(beginning.content).not.toContain('id raven');
    const end = await run({ ...req, page: 11 });
    expect(end.metadata).toMatchObject({ shownHits: 7, pages: 11, page: 11, publicationWithheld: 'live-room-search' });
    expect((end.metadata!.liveSearchHits as WorkshopLiveSearchHit[]).map(h => h.turnId)).toEqual(
      Array.from({ length: 5 }, (_, n) => `turn-${201 + n}`));
    expect(end.content!.indexOf('current@unfiled-room/turn-205')).toBeLessThan(end.content!.indexOf('id raven'));
    expect(end.content).not.toContain('<page>');
    expect(store.readNamed.mock.calls.map(([id]) => id)).toEqual(['raven']);
    const pastEnd = await run({ ...req, page: 12 });
    expect(pastEnd.content).toContain('past the end');
    expect(pastEnd.metadata).toMatchObject({ liveSearchHits: [], shownHits: 0 });
    expect(pastEnd.metadata).not.toHaveProperty('publicationWithheld');
    const before = room.readRoomLedger.mock.calls.length;
    const legacy = await run({ query: 'river' });
    const explicit = await run({ scope: 'saved', query: 'river' });
    expect(explicit.content).toEqual(legacy.content);
    expect(explicit.metadata).toMatchObject({ matchedHits: 3, shownHits: 3, outcome: 'searched' });
    expect(legacy.content).toContain('Other chapter');
    expect(room.readRoomLedger.mock.calls).toHaveLength(before);
  });

  it('skips unaddressable historical turn IDs before counting the result page', async () => {
    const damaged = writerTurn('bad/turn', { content: 'river' });
    const { run } = fixture([damaged, ...makeTurns(20)]);
    const result = await run({ query: 'river', scope: 'current' });
    expect(result.metadata).toMatchObject({ matchedHits: 20, shownHits: 20, pages: 1 });
    expect(result.content).not.toContain('bad/turn');
  });

  it('fits evidence and typed rows together, reports omission, and exposes only the exact live row text span', async () => {
    const { run } = fixture(makeTurns(21));
    const fitted = await run({ scope: 'current', query: 'river' }, 3000);
    expect(fitted.status).toBe('success');
    expect(workshopReadEvidenceTokens(fitted)).toBeLessThanOrEqual(1500);
    const { liveSearchHits, liveSearchRowsStart, liveSearchRowsEnd, pageRowsOmittedForSpace } = fitted.metadata!;
    const hits = liveSearchHits as WorkshopLiveSearchHit[];
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThan(20);
    expect(pageRowsOmittedForSpace).toBe(20 - hits.length);
    const rows = fitted.content!.slice(Number(liveSearchRowsStart), Number(liveSearchRowsEnd)).split('\n');
    expect(rows).toHaveLength(hits.length);
    hits.forEach((hit, i) => expect(rows[i]).toContain(`${hit.ref} · ${hit.snippet}`));
    expect(fitted.content).toContain('omitted for context space. Retry page 1 with more room or narrow the query.');
    expect(fitted.content).toContain('<page>2</page>');
    expect((await run({ scope: 'current', query: 'river' }, 1)).metadata).not.toHaveProperty('liveSearchHits');
  });

  it.each(['id', 'revision', 'workspace'] as const)('discards both sources when the %s changes during a cold saved read', async field => {
    const { run, store, state } = fixture(makeTurns(1));
    store.readNamed.mockImplementationOnce(async () => {
      if (field === 'id') { state.id = 'another-room'; }
      if (field === 'revision') { state.revision++; }
      if (field === 'workspace') { state.gate = { available: false, reason: 'workspace-changed' }; }
      return undefined;
    });
    const result = await run({ scope: 'all', query: 'river' });
    expect(result).toMatchObject({ status: 'failed', metadata: { unavailableReason: field === 'workspace' ? 'workspace-changed' : 'not-ready' } });
    expect(result.content).not.toContain('current@');
    expect(result.metadata).not.toHaveProperty('liveSearchHits');
  });

  it('keeps diagnostics free of the query and snippet even with a match filter', async () => {
    const request = { capability: 'transcript.search', scope: 'all', query: 'private river phrase', match: 'private folder label' } as const;
    const { run, log } = fixture([fixtureTurn('reply', { content: request.query })]);
    await run(request);
    const diagnostic = workshopTranscriptRecallRequestLogSummary(request) + JSON.stringify(log.appendLine.mock.calls);
    expect(diagnostic).toContain('queryChars=20');
    expect(diagnostic).not.toMatch(/private|river|phrase|folder/);
  });
});
