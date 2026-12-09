/**
 * Slice 2C in the session-recall service (ADR 2026-10-05 D8–D11), over REAL
 * chats saved through the real aggregate, coordinator, and store: the
 * catalog's `<match>`, multi-session reads with fair shares, and the excerpt
 * summary use case end to end.
 */

import {
  WORKSHOP_TRANSCRIPT_RECALL_LIMITS,
  WorkshopTranscriptRecallService
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import {
  renderWorkshopRecallCatalog,
  renderWorkshopRecallRead
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import { renderWorkshopRecallTodos } from '@/application/services/workshop/recall/WorkshopRecallTodoList';
import type {
  WorkshopRecallCatalogResult,
  WorkshopRecallReadRequest,
  WorkshopRecallReadResult,
  WorkshopRecallSessionRead,
  WorkshopRecallTurnRange
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import type { WorkshopRecallReadDetail } from '@shared/types/workshopCapabilities';
import { workshopSessionSearchIndexFileName } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { countWords } from '@/utils/textUtils';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import {
  RECALL_ROOT,
  saveRecallRoom,
  SavedRecallRoom,
  stripSearchIndexSource
} from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import {
  EXCERPT_REPORT_PASSES,
  EXCERPT_SENTINELS,
  RecallExcerptCorpus,
  reportBody,
  saveExcerptCorpus
} from '@/__tests__/application/services/workshop/recall/workshopRecallExcerptFixtures';
import { reportWithFindings } from '@/__tests__/application/services/workshop/recall/workshopRecallTodoFixtures';

const NOW = Date.parse('2026-10-08T14:30:00.000Z');

type Cataloged = Extract<WorkshopRecallCatalogResult, { outcome: 'catalog' }>;

const recallOver = (room: Pick<SavedRecallRoom, 'store' | 'coordinator' | 'log'>) =>
  new WorkshopTranscriptRecallService(room.store, room.coordinator, room.log);

const cataloged = (result: WorkshopRecallCatalogResult): Cataloged => {
  if (!result.available || result.outcome !== 'catalog') {
    throw new Error(`Expected a catalog, got ${JSON.stringify(result)}`);
  }
  return result;
};

const titles = (result: WorkshopRecallCatalogResult): string[] =>
  cataloged(result).sessions.map((session) => session.title);

type Read = Extract<WorkshopRecallReadResult, { outcome: 'read' }>;

const readOf = (result: WorkshopRecallReadResult): Read => {
  if (!result.available) {
    throw new Error(`Expected a read, got ${JSON.stringify(result)}`);
  }
  return result;
};

/** Each named session's outcome, with its title when it was read. */
const outcomes = (result: WorkshopRecallReadResult): Array<[WorkshopRecallSessionRead['outcome'], string?]> =>
  readOf(result).sessions.map((session) =>
    (session.outcome === 'read' ? [session.outcome, session.header.title] : [session.outcome]));

const replaceBudgets = (overrides: Partial<typeof PROMPT_BUDGETS.workshopTranscriptRecall>) =>
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', {
    ...PROMPT_BUDGETS.workshopTranscriptRecall,
    ...overrides
  });

/**
 * The read a rendered read's continuations ask for, taken from its text as
 * written: every `<session turns>` it names, and the `<detail>` they carry.
 */
const followed = (content: string): WorkshopRecallReadRequest & { readonly details: readonly (string | undefined)[] } => {
  const calls = [...content.matchAll(/Continue with <session turns="([^"]+)">([^<]+)<\/session>(?: <detail>(\w+)<\/detail>)?/g)];
  const range = (text: string): WorkshopRecallTurnRange => {
    const [from, to = from] = text.split('-').map(Number);
    return { from, to };
  };
  const details = calls.map((call) => call[3]);
  return {
    sessions: calls.map(([, turns, sessionId]) => ({ sessionId, turns: turns.split(', ').map(range) })),
    ...(details[0] ? { detail: details[0] as WorkshopRecallReadDetail } : {}),
    details
  };
};

/** The authoritative file of a saved session, found by its id. */
const namedFile = (room: Pick<SavedRecallRoom, 'fs'>, sessionId: string): string => {
  const directory = `${RECALL_ROOT}/prose-minion/sessions`;
  return [...room.fs.files.keys()].find((file) =>
    file.startsWith(directory) && file.endsWith('.json') && !file.endsWith('.summary.json') &&
    !file.endsWith('/current.json') && new TextDecoder().decode(room.fs.files.get(file)!).includes(`"sessionId": "${sessionId}"`))!;
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('transcript.catalog <match> (D8)', () => {
  let corpus: RecallExcerptCorpus;

  beforeAll(async () => {
    corpus = await saveExcerptCorpus({ reportWords: 40 });
  });

  it('keeps every session whose title or excerpt label matches, newest first, and reads no file', async () => {
    const reads = jest.spyOn(corpus.store, 'readNamed');

    const result = cataloged(await recallOver(corpus).catalog({ match: 'chapter 6.7' }));

    expect(titles(result)).toEqual(['Chapter 6.7 endings', 'Chapter 6.7 cliché pass', 'Stock & signature']);
    expect(result).toMatchObject({
      matchingSessions: 3,
      match: { text: 'chapter 6.7', query: { terms: ['chapter', '6', '7'], overflowTerms: [] }, mode: 'all-terms' }
    });
    expect(reads).not.toHaveBeenCalled();
  });

  it('finds a title-only hit and an excerpt-only hit', async () => {
    const result = cataloged(await recallOver(corpus).catalog({ match: 'chapter 6.7' }));
    const byId = new Map(result.sessions.map((session) => [session.sessionId, session]));

    // Title only: an open conversation has no excerpt label.
    expect(byId.get(corpus.sessions.endings)).toMatchObject({ title: 'Chapter 6.7 endings', scope: 'open' });
    expect(byId.get(corpus.sessions.endings)).not.toHaveProperty('excerptLabel');
    // Excerpt only: the title says nothing of 6.7.
    expect(byId.get(corpus.sessions.stock)).toMatchObject({
      title: 'Stock & signature',
      excerptLabel: 'chapter-6.7-draft.md'
    });
    expect(byId.has(corpus.sessions.decoy)).toBe(false);
  });

  it.each(['chapter-6.7', 'chapter-6-7', 'Chapter 6.7', 'chapter 6 7'])(
    'reads %p the same way', async (match) => {
      expect(titles(await recallOver(corpus).catalog({ match })))
        .toEqual(['Chapter 6.7 endings', 'Chapter 6.7 cliché pass', 'Stock & signature']);
    }
  );

  it('never matches a context-attachment label, which stays a search feature', async () => {
    await saveRecallRoom('Notes only', (session) => {
      session.setSessionScope('open');
      session.addContextAttachment({
        kind: 'text', origin: 'writer', label: 'chapter-6.7-notes.md', content: 'Notes.', words: 1
      });
    }, { fs: corpus.fs, idPrefix: 'notes' });

    const result = cataloged(await recallOver(corpus).catalog({ match: 'chapter 6.7' }));

    expect(titles(result)).not.toContain('Notes only');
    expect(cataloged(await recallOver(corpus).catalog({})).matchingSessions).toBe(5);
  });

  it('combines with <persona>', async () => {
    expect(titles(await recallOver(corpus).catalog({ personaId: 'margot', match: 'chapter 6.7' })))
      .toEqual(['Chapter 6.7 endings']);
    expect(titles(await recallOver(corpus).catalog({ personaId: 'margot', match: 'bridge' }))).toEqual([]);
  });

  it('says what it matched on and how, in the text', async () => {
    const service = recallOver(corpus);
    const content = renderWorkshopRecallCatalog(await service.catalog({ match: 'chapter-6.7' }), { now: NOW });
    const none = renderWorkshopRecallCatalog(await service.catalog({ match: 'lighthouse', personaId: 'jill' }), { now: NOW });

    expect(content.split('\n')[1]).toBe(
      'Saved Workshop sessions in this workspace with a title, excerpt label or summary matching “chapter-6.7” ' +
      '(terms: chapter, 6, 7; every term matched), newest first. The current session is never listed.'
    );
    expect(content).toContain('excerpt chapter-6.7-draft.md');
    expect(none.split('\n')[1]).toBe(
      'No other saved Workshop sessions in this workspace that include Jill, with a title, excerpt label or summary ' +
      'matching “lighthouse” (terms: lighthouse; no session matched).'
    );
  });
});

describe('transcript.catalog <match> disclosure and exhaustiveness', () => {
  it('names the terms it never evaluated, past the eight-term limit (PR 127 F-01)', async () => {
    const corpus = await saveExcerptCorpus({ reportWords: 40 });
    await corpus.store.renameNamed(corpus.sessions.cliche, 'alpha beta gamma delta epsilon zeta eta theta');
    const match = 'alpha beta gamma delta epsilon zeta eta theta lighthouse';
    expect(match.length).toBeLessThan(PROMPT_BUDGETS.workshopTranscriptRecall.todoMatchCharacters);

    const result = cataloged(await recallOver(corpus).catalog({ match }));
    const content = renderWorkshopRecallCatalog(result, { now: NOW });

    expect(result).toMatchObject({ match: { mode: 'all-terms', query: { overflowTerms: ['lighthouse'] } }, matchingSessions: 1 });
    expect(content).toContain(
      '(terms: alpha, beta, gamma, delta, epsilon, zeta, eta, theta; every evaluated term matched; ' +
      'not evaluated, past the eight-term limit: lighthouse), newest first.'
    );
    expect(content).not.toContain('every term matched');
  });

  it('counts every match across more sessions than it lists, and never lists the live room', async () => {
    const window = PROMPT_BUDGETS.workshopTranscriptRecall.sessionWindow;
    const total = window + 4;
    const decoys = new Set([2, 5, total - 1]);
    const saveTake = (take: number) => saveRecallRoom(`Chapter ${decoys.has(take) ? '6.8' : '6.7'} take ${take}`,
      (session, advance) => {
        advance(take * 60_000);
        session.setSessionScope('open');
      }, { idPrefix: `take-${take}` });
    const room = await saveTake(1);
    // Each real save creates its own named file and index. Gather these into
    // one store without making every fixture save scan every preceding take.
    for (let take = 2; take <= total; take += 1) {
      const saved = await saveTake(take);
      const file = namedFile(saved, saved.savedSessionId);
      for (const path of [file, workshopSessionSearchIndexFileName(file)]) {
        room.fs.files.set(path, saved.fs.files.get(path)!);
      }
    }
    const reads = jest.spyOn(room.store, 'readNamed');

    const result = cataloged(await recallOver(room).catalog({ match: 'chapter-6-7' }));

    // Three decoys leave one matching session beyond the shared window.
    expect(result.matchingSessions).toBe(window + 1);
    expect(result.sessions).toHaveLength(window);
    expect(result.sessions[0].title).toBe(`Chapter 6.7 take ${total}`);
    expect(titles(result).every((title) => title.startsWith('Chapter 6.7 '))).toBe(true);
    expect(renderWorkshopRecallCatalog(result, { now: NOW }))
      .toContain(`Sessions 1–${window} of ${window + 1} matching, newest first. Stopped at the session window.`);
    expect(reads).not.toHaveBeenCalled();

    // The newest match becomes the live room: it is never listed, nor counted.
    await room.coordinator.openNamed(result.sessions[0].sessionId);
    const live = cataloged(await recallOver(room).catalog({ match: 'chapter-6-7' }));
    expect(live.matchingSessions).toBe(window);
    expect(titles(live)).not.toContain(`Chapter 6.7 take ${total}`);
    expect(live.sessions[0].title).toBe(`Chapter 6.7 take ${total - 2}`);
  });
});

describe('transcript.read of several sessions (D9)', () => {
  let corpus: RecallExcerptCorpus;

  beforeEach(async () => {
    corpus = await saveExcerptCorpus({ reportWords: 40 });
  });

  it('reads the sessions in the order asked, each from its own ranges, in discussion detail by default', async () => {
    const { sessions } = corpus;
    const service = recallOver(corpus);

    const several = readOf(await service.read({
      sessions: [{ sessionId: sessions.endings }, { sessionId: sessions.stock, turns: [{ from: 3, to: 4 }, { from: 1, to: 2 }] }]
    }));
    expect(several.detail).toBe('discussion');
    expect(several.sessions).toMatchObject([
      { outcome: 'read', header: { title: 'Chapter 6.7 endings' }, fromStart: true },
      { outcome: 'read', header: { title: 'Stock & signature' }, fromStart: false, ranges: [{ from: 1, to: 4 }] }
    ]);
    expect(readOf(await service.read({ sessions: [{ sessionId: sessions.stock }] })).detail).toBe('full');
    expect(readOf(await service.read({ sessions: [{ sessionId: sessions.stock }], detail: 'discussion' })).detail).toBe('discussion');
    expect(readOf(await service.read({
      sessions: [{ sessionId: sessions.stock }, { sessionId: sessions.cliche }],
      detail: 'full'
    })).detail).toBe('full');
  });

  it.each([
    ['no session', () => [], /names 1-10 sessions; got 0/],
    ['more than readSessions', () => Array.from({ length: 11 }, (_, n) => ({ sessionId: `s-${n}` })), /names 1-10 sessions; got 11/],
    ['a session twice', (ids: RecallExcerptCorpus['sessions']) => [{ sessionId: ids.stock }, { sessionId: ids.cliche }, { sessionId: ids.stock }], /names session .+ twice/],
    ['an invalid range', (ids: RecallExcerptCorpus['sessions']) => [{ sessionId: ids.stock, turns: [{ from: 4, to: 2 }] }], /Invalid session-recall turn range 4-2/]
  ])('refuses %s before reading anything; the codec refuses it first', async (_case, sessions, message) => {
    const list = jest.spyOn(corpus.store, 'list');

    await expect(recallOver(corpus).read({ sessions: sessions(corpus.sessions) })).rejects.toThrow(message);
    expect(list).not.toHaveBeenCalled();
  });

  it('reports an unknown, live, or unreadable session in its place, and reads the rest', async () => {
    const { sessions } = corpus;
    stripSearchIndexSource(corpus.fs, namedFile(corpus, sessions.decoy));
    corpus.fs.files.set(namedFile(corpus, sessions.decoy), new TextEncoder().encode('{"schemaVersion": 2, "broken'));
    await corpus.coordinator.openNamed(sessions.cliche);

    const result = readOf(await recallOver(corpus).read({
      sessions: [sessions.stock, 'nope', sessions.cliche, sessions.decoy, sessions.endings].map((sessionId) => ({ sessionId }))
    }));

    expect(result.sessions).toEqual([
      expect.objectContaining({ outcome: 'read' }),
      { outcome: 'unknown-session', sessionId: 'nope', liveSession: false },
      { outcome: 'unknown-session', sessionId: sessions.cliche, liveSession: true },
      { outcome: 'unreadable', sessionId: sessions.decoy, title: 'Chapter 6.8 bridge' },
      expect.objectContaining({ outcome: 'read' })
    ]);
    expect(result.bounds).toMatchObject({
      unreadableSessions: 1,
      unreadableBytesCharged: WORKSHOP_TRANSCRIPT_RECALL_LIMITS.unreadableSessionBytes,
      notReadByByteBudget: 0
    });
    const rendered = renderWorkshopRecallRead(result, { now: NOW });
    expect(rendered.content).toContain('Session 2 of 5 · No saved session in this workspace has id nope.');
    expect(rendered.content).toContain(`Session 3 of 5 · Session ${sessions.cliche} is the current session.`);
    expect(rendered.content).toContain('Session 4 of 5 · The saved session “Chapter 6.8 bridge”');
    expect(rendered.content).not.toContain(EXCERPT_SENTINELS.decoy);
  });

  it('spends the byte budget in the order asked, a failed read included (PR 126 F-02)', async () => {
    const { sessions } = corpus;
    const request = { sessions: [sessions.stock, sessions.cliche, sessions.endings].map((sessionId) => ({ sessionId })) };
    replaceBudgets({ readSourceBytes: 1 });
    const service = recallOver(corpus);

    const cold = readOf(await service.read(request));
    expect(outcomes(cold)).toEqual([['read', 'Stock & signature'], ['not-read-by-byte-budget'], ['not-read-by-byte-budget']]);
    expect(cold.bounds).toMatchObject({ notReadByByteBudget: 2, cacheHits: 0 });
    expect(renderWorkshopRecallRead(cold, { now: NOW }).content).toContain(
      'Session 2 of 3 · The saved session “Chapter 6.7 cliché pass”'
    );

    // The cached session is free; the budget buys the next one.
    const warmer = readOf(await service.read(request));
    expect(outcomes(warmer)).toEqual([['read', 'Stock & signature'], ['read', 'Chapter 6.7 cliché pass'], ['not-read-by-byte-budget']]);
    expect(warmer.bounds).toMatchObject({ notReadByByteBudget: 1, cacheHits: 1 });

    // A failed cold read spends the budget too.
    stripSearchIndexSource(corpus.fs, namedFile(corpus, sessions.endings));
    corpus.fs.files.set(namedFile(corpus, sessions.endings), new TextEncoder().encode('{"schemaVersion": 99}'));
    const failed = readOf(await recallOver(corpus).read({ sessions: [{ sessionId: sessions.endings }, { sessionId: sessions.stock }] }));
    expect(outcomes(failed)).toEqual([['unreadable'], ['not-read-by-byte-budget']]);
  });

  it('refuses the whole read when the scope changes between its sessions, and keeps nothing it read (PR 126 F-04)', async () => {
    const { sessions } = corpus;
    const request = { sessions: [sessions.stock, sessions.cliche].map((sessionId) => ({ sessionId })) };
    const scope = jest.spyOn(corpus.coordinator, 'recallScope');
    const readNamed = corpus.store.readNamed.bind(corpus.store);
    const reads = jest.spyOn(corpus.store, 'readNamed').mockImplementation(async (sessionId) => {
      const session = await readNamed(sessionId);
      scope.mockReturnValue({ available: false, reason: 'workspace-changed' });
      return session;
    });
    const service = recallOver(corpus);

    expect(await service.read(request)).toEqual({ available: false, reason: 'workspace-changed' });
    expect(reads).toHaveBeenCalledTimes(1);

    reads.mockRestore();
    scope.mockRestore();
    expect(readOf(await service.read(request)).bounds).toMatchObject({ cacheHits: 0 });
  });

  it('lets cancellation win between sessions', async () => {
    const controller = new AbortController();
    const readNamed = corpus.store.readNamed.bind(corpus.store);
    const reads = jest.spyOn(corpus.store, 'readNamed').mockImplementation(async (sessionId) => {
      controller.abort();
      return readNamed(sessionId);
    });

    await expect(recallOver(corpus).read({
      sessions: [{ sessionId: corpus.sessions.stock }, { sessionId: corpus.sessions.cliche }]
    }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it('lets cancellation win over the last read, too', async () => {
    const controller = new AbortController();
    const readNamed = corpus.store.readNamed.bind(corpus.store);
    jest.spyOn(corpus.store, 'readNamed').mockImplementation(async (sessionId) => {
      controller.abort();
      return readNamed(sessionId);
    });

    await expect(recallOver(corpus).read({ sessions: [{ sessionId: corpus.sessions.stock }] }, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reads warm sessions free from the cache, and writes nothing', async () => {
    const before = new Map([...corpus.fs.files].map(([file, bytes]) => [file, Buffer.from(bytes).toString('base64')]));
    const writes = (['writeCurrent', 'saveNamed', 'updateNamed', 'renameNamed', 'duplicateNamed', 'deleteNamed'] as const)
      .map((method) => jest.spyOn(corpus.store, method));
    const service = recallOver(corpus);
    const request = { sessions: Object.values(corpus.sessions).map((sessionId) => ({ sessionId })) };

    await service.read(request);
    const warm = readOf(await service.read(request));

    expect(warm.bounds).toMatchObject({ cacheHits: 4, parsedBytes: 0 });
    expect(warm.sessions.every((session) => session.outcome === 'read' && session.cacheHit)).toBe(true);
    const after = new Map([...corpus.fs.files].map(([file, bytes]) => [file, Buffer.from(bytes).toString('base64')]));
    expect(after).toEqual(before);
    for (const write of writes) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it('logs counts, never a title or transcript text', async () => {
    await recallOver(corpus).read({ sessions: [{ sessionId: corpus.sessions.stock }, { sessionId: 'nope' }] });

    const lines = corpus.log.appendLine.mock.calls.map(([line]) => String(line))
      .filter((line) => line.startsWith('[WorkshopTranscriptRecall] read')).join('\n');
    expect(lines).toMatch(/read sessions=2 read=1 unknown=1 unreadable=0 notRead=0 detail=discussion /);
    expect(lines).not.toMatch(/Stock &|DISCUSSION-|Chapter 6/);
  });
});

describe('summarize the chats on chapter 6.7, and what is left (the use case, end to end)', () => {
  let corpus: RecallExcerptCorpus;
  let service: WorkshopTranscriptRecallService;
  let ids: string[];
  let read: Read;
  let content: string;

  beforeAll(async () => {
    corpus = await saveExcerptCorpus();
    service = recallOver(corpus);
    // 1. Every chat on 6.7, by title or excerpt label.
    ids = cataloged(await service.catalog({ match: 'chapter 6.7' })).sessions.map((session) => session.sessionId);
    // 2. All of them in one read, discussion first.
    read = readOf(await service.read({ sessions: ids.map((sessionId) => ({ sessionId })) }));
    content = renderWorkshopRecallRead(read, { now: NOW }).content;
  });

  it('finds every 6.7 chat and not the 6.8 decoy', () => {
    const { sessions } = corpus;
    expect(ids).toEqual([sessions.endings, sessions.cliche, sessions.stock]);
    expect(read.detail).toBe('discussion');
    expect(content).not.toContain(EXCERPT_SENTINELS.decoy);
  });

  it('reads them all within one read’s budget, every chat complete', () => {
    const rendered = renderWorkshopRecallRead(read, { now: NOW });

    expect(content.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopTranscriptRecall.readCharacters);
    expect(rendered.sessions.map((session) => [session.outcome, session.continuation])).toEqual([
      ['read', []], ['read', []], ['read', []]
    ]);
  });

  it('shows every chat’s discussion whole, and no tool report’s body', () => {
    for (const said of [...corpus.discussion.stock, ...corpus.discussion.cliche, ...corpus.discussion.endings]) {
      expect(content).toContain(said);
    }
    expect(content).not.toContain(EXCERPT_SENTINELS.toolReportBody);
    expect(content).not.toContain('The beat lands on a stock gesture');
  });

  it('names each report’s turn, word count, and session in its one line', () => {
    const rendered = renderWorkshopRecallRead(read, { now: NOW });
    const reports = [
      ...corpus.reports.stock.map((report) => ({ ...report, sessionId: corpus.sessions.stock })),
      ...corpus.reports.cliche.map((report) => ({ ...report, sessionId: corpus.sessions.cliche }))
    ];
    for (const report of reports) {
      const words = countWords(report.body).toLocaleString('en-US');
      expect(content).toMatch(new RegExp(
        `\\[turn (\\d+) · \\d+:\\d\\d [AP]M · ${report.toolLabel.replace('&', '\\&')} report · ${words} words · ` +
        `read it in full with <session turns="\\1">${report.sessionId}</session> <detail>full</detail>\\]`
      ));
    }
    expect(rendered.sessions.map((session) => session.collapsed.length)).toEqual([0, EXCERPT_REPORT_PASSES, EXCERPT_REPORT_PASSES]);
  });

  it('reads two chats’ reports in full when their hints are followed together, exactly as written', async () => {
    const hints = [...content.matchAll(/read it in full with <session turns="(\d+)">([^<]+)<\/session> <detail>(\w+)<\/detail>\]/g)];
    const stock = hints.find(([, , sessionId]) => sessionId === corpus.sessions.stock)!;
    const cliche = hints.find(([, , sessionId]) => sessionId === corpus.sessions.cliche)!;
    // Both hints, as one call: without its <detail>, two sessions would default to discussion.
    const again = renderWorkshopRecallRead(readOf(await service.read({
      sessions: [stock, cliche].map(([, turn, sessionId]) => ({ sessionId, turns: [{ from: Number(turn), to: Number(turn) }] })),
      detail: stock[3] as WorkshopRecallReadDetail
    })), { now: NOW });

    expect(again.sessions.map((session) => session.collapsed)).toEqual([[], []]);
    expect(again.content).toContain(corpus.reports.stock[0].body);
    expect(again.content).toContain(corpus.reports.cliche[0].body);
  });

  it('would not fit in full detail: the same chats overflow the budget and continue', async () => {
    const full = renderWorkshopRecallRead(
      await service.read({ sessions: ids.map((sessionId) => ({ sessionId })), detail: 'full' }),
      { now: NOW }
    );

    expect(full.content.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopTranscriptRecall.readCharacters);
    expect(full.content).toContain(EXCERPT_SENTINELS.toolReportBody);
    expect(full.sessions.some((session) => session.continuation.length > 0)).toBe(true);
  });

  it('then lists what is left on 6.7, and nothing from the decoy', async () => {
    // 3. What is still open (Slice 2B), under the same <match> rule.
    const todos = await service.todos({ match: 'chapter 6.7' });
    const text = renderWorkshopRecallTodos(todos, { now: NOW }).content;

    for (const todo of [corpus.todos.stock, corpus.todos.cliche, corpus.todos.endings]) {
      expect(text).toContain(todo.text);
    }
    expect(text).not.toContain(corpus.todos.decoy.text);
  });
});

describe('a continuation followed as written keeps the read’s detail (PR 129 review F-01)', () => {
  it('keeps discussion detail when only one session of a discussion batch continues', async () => {
    const fs = new MemoryFileSystem();
    await saveRecallRoom('Short chat', (session, advance) => {
      session.setSessionScope('open');
      advance(60_000);
      session.beginPersonaMessage('short-1', 'Quick question about the ending?');
      session.completeRun('short-1', 'Quick answer: end on the cup.', undefined, false, 'runtime-host');
    }, { fs, idPrefix: 'short' });
    const long = await saveRecallRoom('Long chat', (session, advance) => {
      advance(60 * 60_000);
      session.setExcerpt({
        text: 'The laughter was raucous.',
        source: { kind: 'file', sourceUri: `file://${RECALL_ROOT}/drafts/chapter-6.7.md`, relativePath: 'drafts/chapter-6.7.md' }
      });
      session.setSessionScope('excerpt');
      for (let pass = 1; pass <= 5; pass += 1) {
        advance(60_000);
        const report = reportWithFindings(session, 'cliche', `pass-${pass}`, reportBody(`pass ${pass}`, 400), []);
        session.beginPersonaSynthesis(`synthesis-${pass}`, report.id);
        session.completeRun(`synthesis-${pass}`, `DISCUSSION-${pass}: ${'The laughter carries the scene. '.repeat(100)}`,
          undefined, false, 'runtime-host');
      }
    }, { fs, idPrefix: 'long' });
    const service = recallOver(long);
    const sessionIds = cataloged(await service.catalog({})).sessions.map((session) => session.sessionId);

    const first = renderWorkshopRecallRead(await service.read({ sessions: sessionIds.map((sessionId) => ({ sessionId })) }), {
      now: NOW,
      readCharacters: 12_000
    });
    const next = followed(first.content);
    // The short chat finished; only the long one continues, and its line says discussion.
    expect(first.sessions.map((session) => session.continuation.length > 0)).toEqual([true, false]);
    expect(next.sessions).toHaveLength(1);
    expect(next.details).toEqual(['discussion']);

    const second = readOf(await service.read(next));
    const rendered = renderWorkshopRecallRead(second, { now: NOW, readCharacters: 12_000 });
    expect(second.detail).toBe('discussion');
    expect(rendered.sessions[0].continuation).toEqual([]);
    for (let pass = 1; pass <= 5; pass += 1) {
      expect([pass, `${first.content}${rendered.content}`.includes(`DISCUSSION-${pass}:`)]).toEqual([pass, true]);
    }
    expect(rendered.content).not.toContain(EXCERPT_SENTINELS.toolReportBody);
  });

  it('keeps full detail when an explicit full batch’s continuations are followed together', async () => {
    const corpus = await saveExcerptCorpus({ reportWords: 300 });
    const service = recallOver(corpus);
    const ids = [corpus.sessions.stock, corpus.sessions.cliche];

    const first = renderWorkshopRecallRead(
      await service.read({ sessions: ids.map((sessionId) => ({ sessionId })), detail: 'full' }),
      { now: NOW, readCharacters: 12_000 }
    );
    const next = followed(first.content);
    expect(next.sessions.map((session) => session.sessionId)).toEqual(ids);
    expect(next.details).toEqual(['full', 'full']);

    const second = readOf(await service.read(next));
    const rendered = renderWorkshopRecallRead(second, { now: NOW });
    expect(second.detail).toBe('full');
    expect(rendered.sessions.every((session) => session.collapsed.length === 0)).toBe(true);
    expect(rendered.content).toContain(EXCERPT_SENTINELS.toolReportBody);
  });
});
