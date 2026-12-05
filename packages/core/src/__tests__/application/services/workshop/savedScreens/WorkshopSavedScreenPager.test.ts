/**
 * The saved-item screens' pages (ADR 2026-12-04 D3), with the To-dos tab's rows: saved sessions' to-dos, a
 * page at a time, through the store's paged walk.
 * - rows are the writer's to-dos whole (finding, original wording, who
 *   closed one), `stale` against the excerpt version the session ended on;
 * - the open room is left out, under every id that names it;
 * - an id two files claim is reported ambiguous, across pages too, never read;
 * - every file is accounted for; a lock and another tab's ownership ride along;
 * - a page whose scope moved is refused, and logs carry counts only.
 * *Alice*, made-up ids.
 */

import { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import { WORKSHOP_TODO_SCREEN_ROWS } from '@/application/services/workshop/savedScreens/WorkshopTodoScreenRows';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopStoredTodoItemV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import type { WorkshopSessionRecallScope } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { WorkshopSessionPage, WorkshopSessionPageEntry } from '@/infrastructure/storage/WorkshopSessionStorePage';
import type { WorkshopStoredSessionSummary } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { bookmarkedCheckpoint } from '@/__tests__/application/services/workshop/recall/workshopBookmarkBrowserFixtures';

const TODO_TEXT = 'ZZQ-TODO-Let the White Rabbit check his watch once more.';
const FINDING = 'ZZQ-FINDING-The watch scene runs long.';
const TITLE = 'ZZQ-TITLE';

function todo(id: string, status: WorkshopStoredTodoItemV1['status'], excerptVersion: number, extra: Partial<WorkshopStoredTodoItemV1> = {}): WorkshopStoredTodoItemV1 {
  return {
    id,
    text: `${TODO_TEXT} ${id}`,
    status,
    source: { kind: 'host_turn', turnId: 'turn-1', participantLabel: 'Jill', personaId: 'jill', findingKey: 'f-1', findingText: FINDING, excerptVersion },
    createdAt: 10,
    ...extra
  };
}

function withTodos(sessionId: string, todos: WorkshopStoredTodoItemV1[], excerptVersion = 2): WorkshopPersistedSessionV2 {
  const base = bookmarkedCheckpoint(sessionId, `${TITLE} ${sessionId}`);
  return {
    ...base,
    workshop: { ...base.workshop, todos, revisions: { ...base.workshop.revisions, excerpt: excerptVersion } }
  };
}

function summary(session: WorkshopPersistedSessionV2, lock?: WorkshopStoredSessionSummary['lock']): WorkshopStoredSessionSummary {
  return { sessionId: session.sessionId, title: session.title, ...(lock ? { lock } : {}) } as WorkshopStoredSessionSummary;
}

/** A store whose pages are given entry by entry; `readPagedSession` reads the file a cursor names. */
function corpusOf(pages: WorkshopSessionPage[], files: Map<string, WorkshopPersistedSessionV2 | 'unreadable'>) {
  return {
    listPage: jest.fn(async (request: { after?: string; limit: number }) =>
      request.after === undefined ? pages[0] : pages[Number(request.after)]),
    readPagedSession: jest.fn(async (cursor: string, sessionId: string) => {
      const file = files.get(cursor);
      if (file === 'unreadable') {
        throw new Error('unreadable');
      }
      return file?.sessionId === sessionId ? file : undefined;
    })
  };
}

function roomOf(scope: () => WorkshopSessionRecallScope = () => ({ available: true, liveSessionId: 'live-1' }), owned: string[] = []) {
  return {
    recallScope: jest.fn(scope),
    openRoomIdentity: () => ({ sessionId: 'live-1', namedSessionId: 'alice-open' }),
    isNamedSessionOwnedElsewhere: (sessionId: string) => owned.includes(sessionId)
  };
}

const sink = () => ({ appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() });

const entry = (cursor: string, session?: WorkshopPersistedSessionV2, lock?: WorkshopStoredSessionSummary['lock']): WorkshopSessionPageEntry =>
  ({ cursor, ...(session ? { summary: summary(session, lock) } : {}) });

describe('WorkshopSavedScreenPager', () => {
  it('pages saved sessions’ to-dos whole, stale against the session’s own excerpt version', async () => {
    const edited = todo('t-2', 'completed', 2, {
      writerEdit: { originalText: 'ZZQ-ORIGINAL', editedAt: 11 },
      closedBy: { personaId: 'wren', personaLabel: 'Wren', sessionId: 's', sessionTitle: 'x', turnId: 't', at: 1, operationId: 'op' }
    });
    const alice1 = withTodos('alice-1', [todo('t-1', 'open', 1), edited]);
    const alice2 = withTodos('alice-2', []);
    const files = new Map<string, WorkshopPersistedSessionV2 | 'unreadable'>([['f-1', alice1], ['f-2', alice2]]);
    const corpus = corpusOf([{ entries: [entry('f-1', alice1, 'busy'), entry('f-2', alice2)], remaining: 0 }], files);
    const log = sink();
    const pager = new WorkshopSavedScreenPager(corpus, roomOf(undefined, ['alice-1']), log);

    const result = await pager.page({}, WORKSHOP_TODO_SCREEN_ROWS);
    expect(result.kind).toBe('page');
    if (result.kind !== 'page') { return; }
    expect(result.page).toMatchObject({ read: 2, unreadable: 0, ambiguous: 0, remaining: 0 });
    expect(result.page.next).toBeUndefined();
    // Only sessions holding to-dos are sent.
    expect(result.page.sessions.map((session) => session.sessionId)).toEqual(['alice-1']);
    const [session] = result.page.sessions;
    expect(session).toMatchObject({ title: `${TITLE} alice-1`, lock: 'busy', openInTab: true });
    expect(session.items).toEqual([
      { ...todo('t-1', 'open', 1), stale: true },
      { ...edited, stale: false }
    ]);
    expect(session.items[0].source.findingText).toBe(FINDING);

    const lines = log.appendLine.mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).toContain('todo-page read=2 unreadable=0 ambiguous=0 remaining=0 withRows=1 rows=2');
    expect(lines).not.toMatch(/ZZQ-/);
  });

  it('leaves the open room out, counts what it couldn’t read, and reports a repeated id across pages', async () => {
    const open = withTodos('alice-open', [todo('t-1', 'open', 2)]);
    const live = withTodos('live-1', [todo('t-1', 'open', 2)]);
    const dupe = withTodos('alice-dupe', [todo('t-1', 'open', 2)]);
    const broken = withTodos('alice-broken', [todo('t-1', 'open', 2)]);
    const files = new Map<string, WorkshopPersistedSessionV2 | 'unreadable'>([
      ['f-open', open], ['f-live', live], ['f-dupe-a', dupe], ['f-broken', 'unreadable'], ['f-dupe-b', dupe]
    ]);
    const corpus = corpusOf([
      { entries: [entry('f-open', open), entry('f-live', live), entry('f-dupe-a', dupe), entry('f-broken', broken), entry('f-unnamed')], next: '1', remaining: 1 },
      { entries: [entry('f-dupe-b', dupe)], remaining: 0 }
    ], files);
    const pager = new WorkshopSavedScreenPager(corpus, roomOf(), sink());

    const first = await pager.page({}, WORKSHOP_TODO_SCREEN_ROWS);
    if (first.kind !== 'page') { throw new Error('expected a page'); }
    expect(first.page.sessions.map((session) => session.sessionId)).toEqual(['alice-dupe']);
    expect(first.page).toMatchObject({ read: 1, unreadable: 2, unreadableSessions: [{ sessionId: 'alice-broken', title: `${TITLE} alice-broken` }] });
    expect(corpus.readPagedSession).not.toHaveBeenCalledWith('f-open', expect.anything());
    expect(corpus.readPagedSession).not.toHaveBeenCalledWith('f-live', expect.anything());

    const second = await pager.page({ after: first.page.next }, WORKSHOP_TODO_SCREEN_ROWS);
    if (second.kind !== 'page') { throw new Error('expected a page'); }
    expect(second.page).toMatchObject({ read: 0, ambiguous: 1, ambiguousSessionIds: ['alice-dupe'], sessions: [] });
    expect(corpus.readPagedSession).not.toHaveBeenCalledWith('f-dupe-b', expect.anything());
  });

  it('refuses a forgotten walk, an unavailable scope, and a page whose scope moved while it read', async () => {
    const alice = withTodos('alice-1', [todo('t-1', 'open', 2)]);
    const corpus = corpusOf([{ entries: [entry('f-1', alice)], remaining: 0 }], new Map([['f-1', alice]]));
    await expect(new WorkshopSavedScreenPager(corpus, roomOf(), sink()).page({ after: 'walk-99|x' }, WORKSHOP_TODO_SCREEN_ROWS))
      .resolves.toEqual({ kind: 'walk-expired' });
    await expect(new WorkshopSavedScreenPager(corpus, roomOf(() => ({ available: false, reason: 'multi-root' })), sink()).page({}, WORKSHOP_TODO_SCREEN_ROWS))
      .resolves.toEqual({ kind: 'unavailable', reason: 'multi-root' });

    let calls = 0;
    const moving = roomOf(() => (calls++ === 0
      ? { available: true, liveSessionId: 'live-1' }
      : { available: true, liveSessionId: 'live-2' }));
    await expect(new WorkshopSavedScreenPager(corpus, moving, sink()).page({}, WORKSHOP_TODO_SCREEN_ROWS))
      .resolves.toEqual({ kind: 'unavailable', reason: 'not-ready' });
  });

  it('stops reading once the page is cancelled', async () => {
    const alice = withTodos('alice-1', [todo('t-1', 'open', 2)]);
    const corpus = corpusOf([{ entries: [entry('f-1', alice)], remaining: 0 }], new Map([['f-1', alice]]));
    const controller = new AbortController();
    controller.abort();
    await expect(new WorkshopSavedScreenPager(corpus, roomOf(), sink()).page({}, WORKSHOP_TODO_SCREEN_ROWS, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(corpus.readPagedSession).not.toHaveBeenCalled();
  });
});
