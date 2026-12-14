/**
 * `transcript.todos` in the session-recall service (ADR 2026-10-05 D5–D8),
 * over REAL to-dos saved through the real aggregate, coordinator, and store:
 * every filter alone and combined, the live room's exclusion, staleness and
 * turn positions (including after a real rewind), and each bound.
 */

import {
  WorkshopTranscriptRecallService
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type {
  WorkshopRecallTodosRequest,
  WorkshopRecallTodosResult
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import { renderWorkshopRecallTodos } from '@/application/services/workshop/recall/WorkshopRecallTodoList';
import { extractWorkshopActionableFindings } from '@/application/services/workshop/WorkshopActionableFindings';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { RECALL_ROOT, stripSearchIndexSource } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import {
  RecallTodoCorpus,
  saveBusyRoom,
  saveTodoCorpus
} from '@/__tests__/application/services/workshop/recall/workshopRecallTodoFixtures';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import {
  scriptedCheckpoint,
  setupCoordinator
} from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';

type Listed = Extract<WorkshopRecallTodosResult, { outcome: 'todos' }>;

const recallOver = (corpus: Pick<RecallTodoCorpus, 'store' | 'coordinator' | 'log'>) =>
  new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);

const listed = (result: WorkshopRecallTodosResult): Listed => {
  if (!result.available || result.outcome !== 'todos') {
    throw new Error(`Expected a to-do list, got ${JSON.stringify(result)}`);
  }
  return result;
};

/** Session titles, each with the ids of the to-dos shown for it. */
const shown = (result: WorkshopRecallTodosResult): Array<[string, string[]]> =>
  listed(result).sessions.map((session) => [session.header.title, session.todos.map((todo) => todo.id)]);

const replaceBudgets = (overrides: Partial<typeof PROMPT_BUDGETS.workshopTranscriptRecall>) =>
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', {
    ...PROMPT_BUDGETS.workshopTranscriptRecall,
    ...overrides
  });

afterEach(() => {
  jest.restoreAllMocks();
});

describe('WorkshopTranscriptRecallService.todos filters', () => {
  let corpus: RecallTodoCorpus;
  let todos: (request?: WorkshopRecallTodosRequest) => Promise<WorkshopRecallTodosResult>;

  beforeAll(async () => {
    corpus = await saveTodoCorpus();
    todos = (request = {}) => recallOver(corpus).todos(request);
  });

  it('lists open to-dos, stale ones marked, newest session first, by default', async () => {
    const { todos: made } = corpus;
    const result = listed(await todos());

    expect(shown(result)).toEqual([
      ['Endings chat', [made.endings.id]],
      ['Cliché pass', [made.cliche.id]],
      ['Chapter 6-7 stock signature', [made.laughter.id, made.shapped.id, made.cadence.id]]
    ]);
    expect(result.status).toBe('open');
    expect(result.sessions[2].todos.map((todo) => todo.stale)).toEqual([true, true, false]);
    expect(result.sessions[2].header).toMatchObject({ excerptVersion: 2, openTodos: 3, completedTodos: 1 });
    expect(result.bounds).toEqual({
      corpusSessions: 3,
      sessionLimit: PROMPT_BUDGETS.workshopTranscriptRecall.sessionWindow,
      sessionsScanned: 3,
      notScannedBySessionLimit: 0,
      notScannedByByteBudget: 0,
      omittedByItemLimit: 0,
      notShownByStatus: { open: 0, completed: 1, dismissed: 1 },
      notShownBySource: 0,
      sessionsWithoutMatchingTodos: 0,
      unreadableSessions: 0,
      listingTruncated: false,
      parsedBytes: expect.any(Number),
      unreadableBytesCharged: 0,
      cacheHits: 0
    });
  });

  it.each([
    ['completed', ['very'], { open: 5, completed: 0, dismissed: 1 }],
    ['dismissed', ['semicolon'], { open: 5, completed: 1, dismissed: 0 }],
    ['all', ['endings', 'cliche', 'laughter', 'shapped', 'very', 'cadence', 'semicolon'], { open: 0, completed: 0, dismissed: 0 }]
  ] as const)('filters by status %s, and counts what it left out', async (status, names, notShown) => {
    const result = listed(await todos({ status }));

    expect(result.sessions.flatMap((session) => session.todos.map((todo) => todo.id)))
      .toEqual(names.map((name) => corpus.todos[name].id));
    expect(result.bounds.notShownByStatus).toEqual(notShown);
  });

  it('reads only the newest <recent> sessions, and says how many it left', async () => {
    const result = listed(await todos({ recent: 2 }));

    expect(shown(result).map(([title]) => title)).toEqual(['Endings chat', 'Cliché pass']);
    expect(result).toMatchObject({ recent: 2, bounds: { sessionLimit: 2, sessionsScanned: 2, notScannedBySessionLimit: 1 } });
  });

  it('reads one named <session>, and refuses an id outside the corpus', async () => {
    const first = corpus.sessionIds[0];

    expect(shown(await todos({ sessionId: first })).map(([title]) => title)).toEqual(['Chapter 6-7 stock signature']);
    expect(await todos({ sessionId: '../current' })).toEqual({
      available: true,
      outcome: 'unknown-session',
      sessionId: '../current',
      liveSession: false
    });
  });

  it('narrows sessions by <match> on title and excerpt label, and reports how they matched', async () => {
    const chapter = listed(await todos({ match: 'chapter 6-7' }));
    expect(shown(chapter).map(([title]) => title)).toEqual(['Cliché pass', 'Chapter 6-7 stock signature']);
    expect(chapter.match).toEqual({
      text: 'chapter 6-7',
      query: { terms: ['chapter', '6', '7'], overflowTerms: [], phrase: ['chapter', '6', '7'] },
      mode: 'all-terms'
    });
    expect(chapter.bounds.corpusSessions).toBe(2);

    expect(shown(await todos({ match: 'cliche' })).map(([title]) => title)).toEqual(['Cliché pass']);
    const none = listed(await todos({ match: 'lighthouse' }));
    expect(none).toMatchObject({ sessions: [], bounds: { corpusSessions: 0, sessionsScanned: 0 } });
    expect(none.match).not.toHaveProperty('mode');
  });

  it('filters by <source>, a tool id or a persona id', async () => {
    const { todos: made } = corpus;

    const tool = listed(await todos({ source: 'stock-and-signature' }));
    expect(shown(tool)).toEqual([['Chapter 6-7 stock signature', [made.laughter.id, made.shapped.id]]]);
    expect(tool.bounds).toMatchObject({ notShownBySource: 5, notShownByStatus: { open: 0, completed: 0, dismissed: 0 } });

    expect(shown(await todos({ source: 'jill', status: 'all' }))).toEqual([
      ['Endings chat', [made.endings.id]],
      ['Chapter 6-7 stock signature', [made.very.id, made.cadence.id, made.semicolon.id]]
    ]);
    expect(shown(await todos({ source: 'cliche' }))).toEqual([['Cliché pass', [made.cliche.id]]]);
  });

  it('keeps to sessions a <persona> took part in', async () => {
    expect(shown(await todos({ personaId: 'margot' })).map(([title]) => title)).toEqual(['Cliché pass']);
    expect(listed(await todos({ personaId: 'jill' })).bounds.corpusSessions).toBe(3);
    expect(listed(await todos({ personaId: 'cliff' }))).toMatchObject({ sessions: [], bounds: { corpusSessions: 0 } });
  });

  it('combines every filter', async () => {
    const { todos: made } = corpus;

    expect(shown(await todos({ status: 'all', match: 'chapter', source: 'jill', personaId: 'jill', recent: 2 })))
      .toEqual([['Chapter 6-7 stock signature', [made.very.id, made.cadence.id, made.semicolon.id]]]);
    expect(shown(await todos({ status: 'open', match: 'chapter 6-7', source: 'stock-and-signature', recent: 1 })))
      .toEqual([]);
    expect(shown(await todos({ status: 'completed', sessionId: corpus.sessionIds[0], source: 'jill' })))
      .toEqual([['Chapter 6-7 stock signature', [made.very.id]]]);
  });

  it('logs counts, never a to-do or the match text', async () => {
    const service = recallOver(corpus);

    await service.todos({ match: 'chapter', status: 'all' });

    const lines = corpus.log.appendLine.mock.calls.map(([line]) => String(line))
      .filter((line) => line.startsWith('[WorkshopTranscriptRecall]')).join('\n');
    expect(lines).toMatch(/\[WorkshopTranscriptRecall\] todos status=all sessions=2\/2 stop=end /);
    expect(lines).not.toMatch(/chapter|laughter|cadence|Cliché pass/i);
  });
});

describe('the live room and positions', () => {
  it('never lists the live room, and names it when asked for', async () => {
    const corpus = await saveTodoCorpus();
    const [first] = corpus.sessionIds;
    await corpus.coordinator.openNamed(first);
    const service = recallOver(corpus);

    expect(shown(await service.todos({ status: 'all' })).map(([title]) => title))
      .toEqual(['Endings chat', 'Cliché pass']);
    expect(await service.todos({ sessionId: first })).toMatchObject({ outcome: 'unknown-session', liveSession: true });
  });

  it('says when a session the walk had yet to cover became the open room between pages (#418 P3-3)', async () => {
    const corpus = await saveTodoCorpus();
    const [oldest, middle, newest] = corpus.sessionIds;
    replaceBudgets({ sessionWindow: 1 });
    const service = recallOver(corpus);
    const first = listed(await service.todos({ status: 'all' }));
    expect(first.sessions.map((session) => session.header.sessionId)).toEqual([newest]);
    expect(first.page.openRoom).toBe(0);

    await corpus.coordinator.openNamed(oldest);
    const second = listed(await service.todos({ status: 'all', cursor: first.page.next }));
    expect(second.sessions.map((session) => session.header.sessionId)).toEqual([middle]);
    expect(second.page).toMatchObject({ openRoom: 1 });
    expect(second.page.next).toBeUndefined();
    expect(renderWorkshopRecallTodos(second, { now: 0 }).content)
      .toContain('The session open as this room is never listed; it is the conversation you are in.');
    // A filter that leaves the open room out says nothing of it.
    expect(listed(await service.todos({ status: 'all', personaId: 'agnes', cursor: undefined })).page.openRoom).toBe(0);
  });

  it('says so when the session a continuation still owes to-dos from became the open room (PR #434 review P3)', async () => {
    const busy = await saveBusyRoom(await saveTodoCorpus(), 1);
    replaceBudgets({ todoItems: 1 });
    const service = recallOver(busy);
    const first = listed(await service.todos({}));
    expect(shown(first).map(([title, ids]) => [title, ids.length])).toEqual([['Busy room', 1]]);
    expect(first.page).toMatchObject({ stop: 'items', openRoom: 0 });

    // Opened, not re-saved: the cursor still names it at the same save time.
    await busy.coordinator.openNamed(busy.savedSessionId);
    const second = listed(await service.todos({ cursor: first.page.next }));
    expect(second.sessions.map((session) => session.header.sessionId)).not.toContain(busy.savedSessionId);
    expect(shown(second).map(([title]) => title)).toEqual(['Endings chat']);
    expect(second.page.openRoom).toBe(1);
    expect(renderWorkshopRecallTodos(second, { now: 0 }).content)
      .toContain('The session open as this room is never listed; it is the conversation you are in.');
  });

  it('resolves turn positions after a real rewind cut and the room went on', async () => {
    const nextSteps = (step: string) => `Here is my read.\n\n### Next steps\n- ${step}`;
    const room = new ScriptedWorkshopRoom().start();
    const first = room.hostMessage('What should I fix?', { reply: nextSteps('Tighten the opening.') });
    const kept = room.session.addTodoFromFinding(first.id, first.actionableFindings![0].key);
    const second = room.hostMessage('What next?', { reply: nextSteps('Cut the adverb.') });
    const cut = room.session.addTodoFromFinding(second.id, second.actionableFindings![0].key);
    const harness = setupCoordinator();
    await harness.store.saveNamed(scriptedCheckpoint('scripted', room));
    await harness.coordinator.initialize();
    await harness.coordinator.openNamed('scripted');

    const rewound = await harness.coordinator.rewindTo({ kind: 'afterTurn', turnId: first.id }, { origin: 'writer' });
    const reply = nextSteps('Trim the ending.');
    harness.session.beginPersonaMessage('after-rewind', 'And now?');
    const third = harness.session.completeRun('after-rewind', reply, undefined, false,
      harness.session.getHostConversationId(), extractWorkshopActionableFindings(reply))!;
    const added = harness.session.addTodoFromFinding(third.id, 'finding-1');
    await harness.coordinator.saveNamed('Scripted room', 'scripted');
    await harness.coordinator.resetSession({ start: 'full-reset' });
    await harness.coordinator.flush();

    const result = listed(await new WorkshopTranscriptRecallService(harness.store, harness.coordinator, harness.log)
      .todos({ sessionId: 'scripted' }));

    const turns = (await harness.store.readNamed('scripted'))!.workshop.turns;
    const positionOf = (turnId: string) => turns.findIndex((turn) => turn.id === turnId) + 1;
    expect(rewound.summary.removedTodoCount).toBe(1);
    expect(result.sessions[0].todos.map(({ id, turnId, position }) => ({ id, turnId, position }))).toEqual([
      { id: kept.id, turnId: first.id, position: positionOf(first.id) },
      { id: added.id, turnId: third.id, position: positionOf(third.id) }
    ]);
    // The new reply follows the cut directly: its writer turn, then itself.
    expect(positionOf(third.id)).toBe(positionOf(first.id) + 2);
    expect(JSON.stringify(result)).not.toContain(cut.id);
  });
});

describe('to-do bounds and failures', () => {
  let corpus: RecallTodoCorpus;

  beforeEach(async () => {
    corpus = await saveTodoCorpus();
  });

  const namedFile = (sessionId: string): string => {
    const directory = `${RECALL_ROOT}/prose-minion/sessions`;
    return [...corpus.fs.files.keys()].find((file) =>
      file.startsWith(directory) && file.endsWith('.json') && !file.endsWith('.summary.json') &&
      !file.endsWith('/current.json') && new TextDecoder().decode(corpus.fs.files.get(file)!).includes(`"sessionId": "${sessionId}"`))!;
  };

  it('scans at most sessionWindow, and refuses a <recent> beyond it', async () => {
    replaceBudgets({ sessionWindow: 2 });
    const service = recallOver(corpus);

    expect(listed(await service.todos({})).bounds).toMatchObject({ sessionLimit: 2, sessionsScanned: 2, notScannedBySessionLimit: 1 });
    await expect(service.todos({ recent: 3 })).rejects.toThrow('Invalid session-recall recent count 3');
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses a <recent> of %s', async (recent) => {
    await expect(recallOver(corpus).todos({ recent })).rejects.toThrow(/Invalid session-recall recent count/);
  });

  it('refuses <recent> together with <session>', async () => {
    const request = { recent: 1, sessionId: corpus.sessionIds[0] } as unknown as WorkshopRecallTodosRequest;
    await expect(recallOver(corpus).todos(request)).rejects.toThrow(/without a session/);
  });

  it('keeps at most todoItems, newest session first, and counts the rest', async () => {
    replaceBudgets({ todoItems: 2 });

    const result = listed(await recallOver(corpus).todos({}));

    expect(shown(result).map(([title, ids]) => [title, ids.length])).toEqual([['Endings chat', 1], ['Cliché pass', 1]]);
    expect(result.page).toMatchObject({ through: 2, stop: 'items' });
    expect(shown(await recallOver(corpus).todos({ cursor: result.page.next }))[0][1]).toHaveLength(2);
  });

  it('counts a session without a matching to-do before the item cap, so one the cap emptied is not one (PR 127 F-02)', async () => {
    // Defaults throughout: sixty newer to-dos reach todoItems through ordinary use.
    const busy = await saveBusyRoom(corpus, 20);

    const open = listed(await recallOver(busy).todos({}));
    expect(shown(open).map(([title, ids]) => [title, ids.length])).toEqual([['Busy room', 60]]);
    expect(open.bounds).toMatchObject({ sessionsScanned: 1, omittedByItemLimit: 0, sessionsWithoutMatchingTodos: 0 });

    const completed = listed(await recallOver(busy).todos({ status: 'completed' }));
    expect(shown(completed).map(([title]) => title)).toEqual(['Chapter 6-7 stock signature']);
    expect(completed.bounds).toMatchObject({ sessionsScanned: 4, omittedByItemLimit: 0, sessionsWithoutMatchingTodos: 3 });
  });

  it('requires a whole cold file to fit, and reads previously cached documents free', async () => {
    const service = recallOver(corpus);
    const [older, , newest] = corpus.sessionIds;
    await service.todos({ sessionId: older });
    const newestBytes = corpus.fs.files.get(namedFile(newest))!.byteLength;
    replaceBudgets({ readSourceBytes: newestBytes - 1 });
    const reads = jest.spyOn(corpus.fs, 'readFile');
    const result = listed(await service.todos({}));
    expect(result.bounds.cacheHits).toBe(1);
    expect(result.bounds.unreadableSessions).toBeGreaterThan(0);
    expect(result.bounds.parsedBytes).toBeLessThan(newestBytes);
    expect(reads).not.toHaveBeenCalledWith(namedFile(newest));
    expect(reads).not.toHaveBeenCalledWith(namedFile(older));

    replaceBudgets({ readSourceBytes: newestBytes });
    const exact = listed(await service.todos({ sessionId: newest }));
    expect(exact.bounds).toMatchObject({ sessionsScanned: 1, parsedBytes: newestBytes, cacheHits: 0 });
  });

  it('continues after a first session that grew between its size check and its read (#418 P3-2)', async () => {
    const [, , newest] = corpus.sessionIds;
    const sizes = corpus.sessionIds.map((id) => corpus.fs.files.get(namedFile(id))!.byteLength);
    replaceBudgets({ readSourceBytes: Math.max(...sizes) });
    const grown = namedFile(newest);
    const read = corpus.fs.readFile.bind(corpus.fs);
    // A concurrent save lands after `stat` and before `readFile`: the bytes outgrow the page's whole allowance.
    jest.spyOn(corpus.fs, 'readFile').mockImplementation(async (file: string) => {
      const bytes = await read(file);
      return file === grown ? new Uint8Array([...bytes, ...new TextEncoder().encode(' '.repeat(Math.max(...sizes)))]) : bytes;
    });
    const service = recallOver(corpus);

    const first = listed(await service.todos({ status: 'all' }));
    expect(first.bounds).toMatchObject({ unreadableSessions: 1, sessionsScanned: 0 });
    expect(first.page).toMatchObject({ from: 1, through: 1, stop: 'bytes' });
    expect(first.page.next?.after.id).toBe(newest);

    const second = listed(await service.todos({ status: 'all', cursor: first.page.next }));
    expect(second.page.from).toBe(2);
    expect(second.sessions.map((session) => session.header.sessionId)).not.toContain(newest);
    expect(second.bounds.sessionsScanned).toBeGreaterThan(0);
  });

  it('counts an unreadable file, charges its actual bytes, and lists the rest', async () => {
    const malformed = new TextEncoder().encode('{"schemaVersion": 2, "broken');
    // An index from before it named its source still lists the session; its bytes fail to read.
    stripSearchIndexSource(corpus.fs, namedFile(corpus.sessionIds[1]));
    corpus.fs.files.set(namedFile(corpus.sessionIds[1]), malformed);

    const result = listed(await recallOver(corpus).todos({}));

    expect(shown(result).map(([title]) => title)).toEqual(['Endings chat', 'Chapter 6-7 stock signature']);
    expect(result.bounds).toMatchObject({ sessionsScanned: 2, unreadableSessions: 1, unreadableBytesCharged: malformed.byteLength });
  });

  it('spends the byte budget on a failed read too (PR 126 F-02)', async () => {
    const malformed = new TextEncoder().encode('{"schemaVersion": 99}');
    stripSearchIndexSource(corpus.fs, namedFile(corpus.sessionIds[2]));
    corpus.fs.files.set(namedFile(corpus.sessionIds[2]), malformed);
    replaceBudgets({ readSourceBytes: malformed.byteLength });
    const result = listed(await recallOver(corpus).todos({}));
    expect(result).toMatchObject({
      sessions: [],
      bounds: { sessionsScanned: 0, unreadableSessions: 1, notScannedByByteBudget: 2, parsedBytes: 0, unreadableBytesCharged: malformed.length }
    });
  });

  it('refuses the whole call when scope changes during a cold read, and keeps nothing read', async () => {
    const service = recallOver(corpus);
    const file = namedFile(corpus.sessionIds[2]);
    const readFile = corpus.fs.readFile.bind(corpus.fs);
    const reads = jest.spyOn(corpus.fs, 'readFile').mockImplementation(async filePath => {
      const bytes = await readFile(filePath);
      if (filePath === file) { jest.spyOn(corpus.coordinator, 'recallScope').mockReturnValue({ available: false, reason: 'workspace-changed' }); }
      return bytes;
    });
    expect(await service.todos({})).toEqual({ available: false, reason: 'workspace-changed' });
    expect(reads.mock.calls.filter(([path]) => path === file)).toHaveLength(1);

    jest.restoreAllMocks();
    expect(listed(await service.todos({})).bounds).toMatchObject({ sessionsScanned: 3, cacheHits: 0 });
  });

  it.each([true, false])('lets cancellation win during a cold read (failing=%s)', async failing => {
    const controller = new AbortController();
    const file = namedFile(corpus.sessionIds[0]);
    const readFile = corpus.fs.readFile.bind(corpus.fs);
    jest.spyOn(corpus.fs, 'readFile').mockImplementation(async filePath => {
      if (filePath === file) {
        controller.abort();
        if (failing) { throw new Error('read interrupted'); }
      }
      return readFile(filePath);
    });
    await expect(recallOver(corpus).todos({ sessionId: corpus.sessionIds[0] }, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
  });

  it('writes nothing: no file changes, and no store write is called', async () => {
    const before = new Map([...corpus.fs.files].map(([file, bytes]) => [file, Buffer.from(bytes).toString('base64')]));
    const writes = (['writeCurrent', 'saveNamed', 'updateNamed', 'renameNamed', 'duplicateNamed', 'deleteNamed'] as const)
      .map((method) => jest.spyOn(corpus.store, method));
    const service = recallOver(corpus);

    await service.todos({ status: 'all' });
    await service.todos({ match: 'chapter', source: 'jill' });

    const after = new Map([...corpus.fs.files].map(([file, bytes]) => [file, Buffer.from(bytes).toString('base64')]));
    expect(after).toEqual(before);
    for (const write of writes) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it('discloses a truncated listing', async () => {
    const open = corpus.store.openTodoCorpus.bind(corpus.store);
    jest.spyOn(corpus.store, 'openTodoCorpus').mockImplementation(async (...args) => ({ ...(await open(...args)), truncated: true }));

    expect(listed(await recallOver(corpus).todos({})).bounds.listingTruncated).toBe(true);
  });
});
