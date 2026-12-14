/**
 * `transcript.search` and `transcript.catalog` page by sessions (ADR
 * 2026-10-05, amendment 2026-12-09; feature #55 SP1–SP5): each page is the
 * next run of sessions up to the window or the byte budget, the next page
 * starts at the first session the last one did not open, the cursor is a
 * keyset checked against a fresh listing, and a session saved since the walk
 * began is disclosed, never silently skipped. Every next call decodes as
 * written and makes progress.
 */
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WorkshopTranscriptRecallCapability } from '@/application/services/workshop/recall/WorkshopTranscriptRecallCapability';
import {
  WorkshopTranscriptRecallService,
  type WorkshopRecallCorpusPort,
  type WorkshopRecallSessionSummary
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityResult, WorkshopTranscriptRecallRequest } from '@shared/types/workshopCapabilities';
import { recallLog, recallSession } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import { writerTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';

const codec = new WorkshopCapabilityXmlCodec();
const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
const BASE = Date.parse('2026-09-01T12:00:00.000Z');

/** Session `n` is newer than session `n - 1`; `filler` pads its one message. */
const numbered = (n: number, filler = 0): WorkshopPersistedSessionV2 => recallSession({
  sessionId: `alice-${String(n).padStart(3, '0')}`,
  title: `Alice and the Rabbit, take ${n}`,
  updatedAt: new Date(BASE + n * 3_600_000).toISOString(),
  turns: [writerTurn(`t-${n}`, { content: `The lantern flickers in take ${n}. ${'tea '.repeat(filler)}` })]
});

const summaryOf = (session: WorkshopPersistedSessionV2): WorkshopRecallSessionSummary => ({
  sessionId: session.sessionId, title: session.title, updatedAt: session.updatedAt, timezone: session.temporal.timezone,
  hostPersonaId: session.summary.hostPersonaId, participantPersonaIds: [...session.summary.participantPersonaIds],
  turnCount: session.summary.turnCount
});

class PagedCorpus implements WorkshopRecallCorpusPort {
  readonly reads: string[] = [];
  constructor(readonly sessions: WorkshopPersistedSessionV2[]) {}
  availability() { return { available: true } as const; }
  async list() { return { sessions: this.sessions.map(summaryOf), truncated: false }; }
  async readNamed(sessionId: string) {
    this.reads.push(sessionId);
    const found = this.sessions.find(session => session.sessionId === sessionId);
    return found && JSON.parse(JSON.stringify(found)) as WorkshopPersistedSessionV2;
  }
  /** Save a session again: it moves to the front of the walk. */
  resave(sessionId: string, at: number): void {
    const index = this.sessions.findIndex(session => session.sessionId === sessionId);
    this.sessions[index] = { ...this.sessions[index], updatedAt: new Date(at).toISOString() };
  }
  openTodoCorpus(): never { throw new Error('Unexpected to-do scan'); }
  listPage(): never { throw new Error('Unexpected page walk'); }
  readPagedSession(): never { throw new Error('Unexpected page read'); }
}

const windowOf = (freeInputTokens: number): CapabilityContextWindow => ({
  contextLength: 200_000, requestTokens: 200_000 - freeInputTokens - 20_000, outputTokens: 10_000, headroomTokens: 10_000, freeInputTokens
});

function setUp(sessions: WorkshopPersistedSessionV2[], overrides: Partial<typeof budgets> = {}) {
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, ...overrides });
  const corpus = new PagedCorpus(sessions);
  const log = recallLog();
  const room = { liveSessionId: 'live-room' };
  const service = new WorkshopTranscriptRecallService(corpus, { recallScope: () => ({ available: true, liveSessionId: room.liveSessionId }) }, log);
  const capability = new WorkshopTranscriptRecallCapability(service, log, {
    requestId: 'paging', personaId: 'jill', signal: new AbortController().signal
  }, () => BASE);
  return { corpus, log, service, capability, room };
}

/** The whole next call the result ends with, if any. */
const nextCall = (content: string, operation: string): string | undefined =>
  content.match(new RegExp(`<prose-minion-tool-call name="${operation.replace('.', '\\.')}">.*</prose-minion-tool-call>$`))?.[0];

/**
 * Follow every next call to the end, as a persona would: each must decode as
 * written, repeat the first request's filters, never repeat, and end.
 */
async function follow(
  capability: WorkshopTranscriptRecallCapability, first: WorkshopTranscriptRecallRequest,
  window?: CapabilityContextWindow, between?: (page: number) => void
): Promise<WorkshopCapabilityResult[]> {
  const pages: WorkshopCapabilityResult[] = [];
  const seen = new Set<string>();
  let request = first;
  for (;;) {
    const result = await capability.fulfill(request, window);
    pages.push(result);
    const next = nextCall(result.content ?? '', first.capability);
    if (!next) { return pages; }
    expect(seen.has(next)).toBe(false);
    expect(seen.size).toBeLessThan(50);
    seen.add(next);
    const decoded = codec.inspect(next);
    if (decoded.kind !== 'request') { throw new Error(`Undecodable next call: ${next}`); }
    const { cursor: _cursor, ...filters } = decoded.request as WorkshopTranscriptRecallRequest & { cursor?: unknown };
    expect(filters).toEqual(first);
    // An edited copy is refused, never read loosely.
    expect(codec.inspect(next.replace('<cursor>', '<cursor>1'))).toMatchObject({ kind: 'invalid', reason: 'invalid-continuation' });
    between?.(pages.length);
    request = decoded.request as WorkshopTranscriptRecallRequest;
  }
}

const searchedIds = (pages: readonly WorkshopCapabilityResult[]) =>
  pages.flatMap(page => [...(page.content ?? '').matchAll(/ · id (alice-\d+) · saved /g)].map(match => match[1]));
const catalogIds = (pages: readonly WorkshopCapabilityResult[]) =>
  pages.flatMap(page => [...(page.content ?? '').matchAll(/^\d+\. .* · id (alice-\d+)$/gm)].map(match => match[1]));
const newestFirst = (count: number) => Array.from({ length: count }, (_, index) => numbered(count - index).sessionId);

afterEach(() => jest.restoreAllMocks());

describe('transcript.search pages by sessions', () => {
  it('continues past the session window with no session searched twice or skipped', async () => {
    const sessions = Array.from({ length: 8 }, (_, index) => numbered(index + 1));
    const { corpus, capability } = setUp(sessions, { sessionWindow: 3, searchHitsPerSession: 1 });
    const pages = await follow(capability, { capability: 'transcript.search', query: 'lantern' });

    expect(pages.map(page => page.metadata?.sessionCount)).toEqual([3, 3, 2]);
    expect(pages.map(page => [page.metadata?.coveredFrom, page.metadata?.coveredThrough, page.metadata?.stopReason]))
      .toEqual([[1, 3, 'window'], [4, 6, 'window'], [7, 8, 'end']]);
    expect(pages[0].content).toContain('Searched sessions 1–3 of 8 saved, newest first; the current session is never searched. Stopped at the session window.');
    expect(pages[0].content).toContain('To search older sessions, follow this call exactly as written:');
    expect(pages[2].content).not.toContain('<cursor>');
    expect(searchedIds(pages)).toEqual(newestFirst(8));
    expect([...corpus.reads].sort()).toEqual(newestFirst(8).sort());
  });

  it('continues from the first session the reading budget did not open, not from the next window', async () => {
    // Fourteen sessions of about 11 KB with a 57 KB budget: the 147 × 1.1 MB case, scaled.
    const sessions = Array.from({ length: 14 }, (_, index) => numbered(index + 1, 2_700));
    const { capability } = setUp(sessions, { searchSourceBytes: 57 * 1024 });
    const pages = await follow(capability, { capability: 'transcript.search', query: 'lantern' });

    expect(pages.every(page => page.metadata?.stopReason === 'bytes' || page === pages.at(-1))).toBe(true);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    expect(pages[0].content).toContain('Stopped at the reading budget.');
    // Each page starts exactly where the last one stopped.
    pages.slice(1).forEach((page, index) =>
      expect(page.metadata?.coveredFrom).toBe(Number(pages[index].metadata?.coveredThrough) + 1));
    expect(searchedIds(pages)).toEqual(newestFirst(14));
  });

  it('discloses a session saved between pages and never repeats it', async () => {
    const sessions = Array.from({ length: 6 }, (_, index) => numbered(index + 1));
    const { corpus, capability } = setUp(sessions, { sessionWindow: 2 });
    const pages = await follow(capability, { capability: 'transcript.search', query: 'lantern' }, undefined, (page) => {
      // After page one, the oldest session is saved again: it moves ahead of the walk's start.
      if (page === 1) { corpus.resave(numbered(1).sessionId, BASE + 100 * 3_600_000); }
    });

    expect(searchedIds(pages)).toEqual(newestFirst(6).slice(0, 5));
    expect(pages[1].content).toContain('1 session was saved after this search began; ask again from the start to include it.');
    expect(pages[1].metadata).toMatchObject({ savedSince: 1, truncated: true });
  });

  it('keeps the first page’s session match rule and filters on every page', async () => {
    const sessions = Array.from({ length: 5 }, (_, index) => numbered(index + 1));
    const { capability } = setUp(sessions, { sessionWindow: 2 });
    const first = { capability: 'transcript.search', query: 'lantern', match: 'Rabbit & take', personaId: 'jill' } as const;
    const pages = await follow(capability, first);
    expect(searchedIds(pages)).toEqual(newestFirst(5));
    expect(nextCall(pages[0].content!, 'transcript.search')).toContain('<match>Rabbit &amp; take</match>');
  });

  it('hands an all-scope search on to the saved walk only on its last room page', async () => {
    const sessions = Array.from({ length: 4 }, (_, index) => numbered(index + 1));
    const { capability } = setUp(sessions, { sessionWindow: 2 });
    const result = await capability.fulfill({ capability: 'transcript.search', query: 'lantern', scope: 'all' });
    expect(result.content).toContain('Older saved sessions were not searched. To search them, follow this call exactly as written:');
    // The card records the saved walk's range, as a saved-only page does (PR #443 review P3-3).
    expect(result.metadata).toMatchObject({ scope: 'all', coveredFrom: 1, coveredThrough: 2, stopReason: 'window', savedSince: 0 });
    const next = nextCall(result.content!, 'transcript.search')!;
    expect(next).not.toContain('<scope>');
    expect(codec.inspect(next)).toMatchObject({ kind: 'request', request: { capability: 'transcript.search', query: 'lantern' } });
    const older = await capability.fulfill((codec.inspect(next) as { request: WorkshopTranscriptRecallRequest }).request);
    expect(searchedIds([older])).toEqual(newestFirst(4).slice(2));
  });

  it('refuses a cursor beside an open-room scope, and one copied from another call', async () => {
    const sessions = Array.from({ length: 4 }, (_, index) => numbered(index + 1));
    const { capability } = setUp(sessions, { sessionWindow: 2 });
    const first = await capability.fulfill({ capability: 'transcript.search', query: 'lantern' });
    const token = /<cursor>([^<]+)<\/cursor>/.exec(first.content!)![1];
    for (const scope of ['current', 'all']) {
      expect(codec.inspect(`<prose-minion-tool-call name="transcript.search"><query>lantern</query><scope>${scope}</scope><cursor>${token}</cursor></prose-minion-tool-call>`))
        .toMatchObject({ kind: 'invalid', reason: 'conflicting-scope', field: 'cursor' });
    }
    expect(codec.inspect(`<prose-minion-tool-call name="transcript.search"><query>lighthouse</query><cursor>${token}</cursor></prose-minion-tool-call>`))
      .toMatchObject({ kind: 'invalid', reason: 'invalid-continuation' });
    expect(codec.inspect(`<prose-minion-tool-call name="transcript.catalog"><cursor>${token}</cursor></prose-minion-tool-call>`))
      .toMatchObject({ kind: 'invalid', reason: 'invalid-continuation', operation: 'transcript.catalog' });
  });

  it('logs counts only: no query, title or session id', async () => {
    const sessions = Array.from({ length: 3 }, (_, index) => numbered(index + 1));
    const { log, capability } = setUp(sessions, { sessionWindow: 2 });
    await follow(capability, { capability: 'transcript.search', query: 'lantern', match: 'Rabbit' });
    const lines = log.appendLine.mock.calls.map(([line]) => String(line)).filter(line => line.includes('search '));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toMatch(/lantern|Rabbit|alice-/);
    }
  });
});

describe('transcript.catalog pages by sessions', () => {
  it('continues past the session window with every session listed once, numbered by its place', async () => {
    const sessions = Array.from({ length: 7 }, (_, index) => numbered(index + 1));
    const { capability } = setUp(sessions, { sessionWindow: 3 });
    const pages = await follow(capability, { capability: 'transcript.catalog' });

    expect(pages.map(page => page.metadata?.sessionCount)).toEqual([3, 3, 1]);
    expect(catalogIds(pages)).toEqual(newestFirst(7));
    expect(pages[1].content).toMatch(/^4\. “Alice and the Rabbit, take 4”/m);
    expect(pages[1].content).toContain('Sessions 4–6 of 7, newest first. Stopped at the session window.');
    expect(pages[2].content).not.toContain('<cursor>');
  });

  it('continues after the last row that fit the room when space stops a page first', async () => {
    const sessions = Array.from({ length: 12 }, (_, index) => numbered(index + 1));
    const { capability } = setUp(sessions);
    const pages = await follow(capability, { capability: 'transcript.catalog', match: 'Rabbit' }, windowOf(900));

    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].metadata?.stopReason).toBe('space');
    expect(pages[0].content).toContain('Stopped where the room ran out of space.');
    expect(catalogIds(pages)).toEqual(newestFirst(12));
  });

  it('discloses a session saved between pages', async () => {
    const sessions = Array.from({ length: 4 }, (_, index) => numbered(index + 1));
    const { corpus, capability } = setUp(sessions, { sessionWindow: 2 });
    const pages = await follow(capability, { capability: 'transcript.catalog', personaId: 'jill' }, undefined, () =>
      corpus.resave(numbered(4).sessionId, BASE + 100 * 3_600_000));
    expect(catalogIds(pages)).toEqual(newestFirst(4));
    expect(pages[1].content).toContain('1 session was saved after this list began. Ask again from the start to include it.');
  });
});

describe('a session that becomes the open room between pages (#418 P3-3)', () => {
  it.each(['transcript.search', 'transcript.catalog'] as const)('%s says it is not listed, and lists the rest once', async (operation) => {
    const sessions = Array.from({ length: 4 }, (_, index) => numbered(index + 1));
    const { capability, room } = setUp(sessions, { sessionWindow: 2 });
    const first = operation === 'transcript.search'
      ? { capability: operation, query: 'lantern' } as const
      : { capability: operation } as const;
    const pages = await follow(capability, first, undefined, () => { room.liveSessionId = numbered(1).sessionId; });
    const ids = operation === 'transcript.search' ? searchedIds(pages) : catalogIds(pages);
    expect(ids).toEqual(newestFirst(4).slice(0, 3));
    expect(pages[0].content).not.toContain('open as this room');
    expect(pages[1].content).toContain('The session open as this room is never listed; it is the conversation you are in.');
  });
});

