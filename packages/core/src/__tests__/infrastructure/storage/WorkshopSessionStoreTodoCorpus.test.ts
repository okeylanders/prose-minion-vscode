import { fixtureTurn } from '@/__tests__/application/services/workshop/transcript/workshopTranscriptFixtures';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import type { WorkshopRecallTodosRequest } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { renderWorkshopRecallTodos } from '@/application/services/workshop/recall/WorkshopRecallTodoList';
import { WORKSHOP_SESSION_STORE_LIMITS, WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { buildWorkshopSessionSearchIndexV1, workshopSessionSearchIndexFileName } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { RECALL_ROOT, RECALL_WORKSPACE, recallLog, recallSession } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const TURN = 'turn-1-assistant-1';
const DIRECTORY = `${RECALL_ROOT}/prose-minion/sessions`;

function folder(maximumFiles: number = WORKSHOP_SESSION_STORE_LIMITS.maximumFiles) {
  const fs = new MemoryFileSystem();
  const store = new WorkshopSessionStore(fs, RECALL_WORKSPACE, recallLog(), undefined, { ...WORKSHOP_SESSION_STORE_LIMITS, maximumFiles });
  const log = recallLog();
  const recall = new WorkshopTranscriptRecallService(store, { recallScope: () => ({ available: true, liveSessionId: 'live' }) }, log);
  const save = (id: string, name = id, title = id, options: Partial<Parameters<typeof recallSession>[0]> = {}) => {
    const taskCount = options.todos?.length ?? 0;
    const turns = taskCount > 0 ? [fixtureTurn(TURN, { excerptVersion: 0 })] : [];
    const session = recallSession({ sessionId: id, title, turns, ...options });
    session.workshop.counters.todo = taskCount;
    session.workshop.counters.turn = turns.length;
    const fileName = `${name}.json`;
    const file = `${DIRECTORY}/${fileName}`;
    fs.setJson(file, session);
    fs.setJson(`${DIRECTORY}/${workshopSessionSearchIndexFileName(fileName)}`, buildWorkshopSessionSearchIndexV1(session, fileName));
    return { file, session, size: fs.files.get(file)!.length };
  };
  const list = async (request: string | WorkshopRecallTodosRequest = {}) => {
    const result = await recall.todos(typeof request === 'string' ? { sessionId: request } : request);
    if (!result.available || result.outcome !== 'todos') { throw new Error('Expected a to-do list'); }
    return result;
  };
  return { fs, save, list, recall, log };
}

function budget(bytes: number) {
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...PROMPT_BUDGETS.workshopTranscriptRecall, readSourceBytes: bytes });
}
afterEach(() => jest.restoreAllMocks());

it('stops at the first cold file over the remaining allowance even with a warm file further down', async () => {
  const { fs, save, list } = folder();
  const rows = Array.from({ length: 201 }, (_, i) => save(`s${String(i).padStart(3, '0')}`));
  // Same updatedAt, so recall orders by id. Warm the last admitted row, then corrupt the newest.
  await list('s199');
  fs.files.set(rows[0].file, new Uint8Array([0]));
  budget(1 + rows[1].size);
  fs.readFileCalls.length = 0;

  const result = await list();
  expect(result.bounds).toMatchObject({
    corpusSessions: 201, sessionLimit: 200, sessionsScanned: 1, unreadableSessions: 1,
    notScannedBySessionLimit: 0, notScannedByByteBudget: 199, cacheHits: 0,
    parsedBytes: rows[1].size, unreadableBytesCharged: 1
  });
  expect(fs.readFileCalls.filter(file => !file.endsWith('.summary.json'))).toEqual([rows[0].file, rows[1].file]);
  expect(renderWorkshopRecallTodos(result, { now: 0 }).content).toContain('Sessions 1–2 of 201, newest first; stopped at the reading budget.');
});

it('discards growth after stat, charges the remaining allowance, and does not cache the result', async () => {
  const { fs, save, list } = folder();
  const one = save('a');
  save('b');
  budget(one.size);
  const read = fs.readFile.bind(fs);
  const racing = jest.spyOn(fs, 'readFile').mockImplementation(async file => {
    const bytes = await read(file);
    return file === one.file ? new Uint8Array([...bytes, 32]) : bytes;
  });
  expect((await list()).bounds).toMatchObject({
    sessionsScanned: 0, unreadableSessions: 1, notScannedByByteBudget: 1, cacheHits: 0, parsedBytes: 0, unreadableBytesCharged: one.size
  });
  racing.mockRestore();
  expect((await list('a')).bounds).toMatchObject({ sessionsScanned: 1, cacheHits: 0, parsedBytes: one.size });
});

it.each(['id', 'version'])('refuses a listed file whose durable %s differs and never falls back to another path', async kind => {
  const { fs, save, list } = folder();
  const one = save('a');
  const other = save('b');
  fs.setJson(one.file, kind === 'id' ? other.session : { ...one.session, updatedAt: '2026-10-05T02:00:00.000Z' });
  const cost = fs.files.get(one.file)!.byteLength;
  fs.readFileCalls.length = 0;
  expect((await list('a')).bounds).toMatchObject({ sessionsScanned: 0, unreadableSessions: 1, parsedBytes: 0, unreadableBytesCharged: cost });
  expect(fs.readFileCalls.filter(file => !file.endsWith('.summary.json'))).toEqual([one.file]);
});

it('refuses a duplicate even when cached and re-reads a surviving copy with the same saved version', async () => {
  const { fs, save, list } = folder();
  const first = save('a', 'first');
  await list();
  const second = save('a', 'second', 'Second file');
  fs.readFileCalls.length = 0;
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 0, unreadableSessions: 1, parsedBytes: 0, cacheHits: 0 });
  expect(fs.readFileCalls).not.toContain(first.file);
  expect(fs.readFileCalls).not.toContain(second.file);
  fs.files.delete(first.file);
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 1, parsedBytes: second.size, cacheHits: 0 });
});

it('requires a file-bound cache entry for to-dos, and permits ordinary recall to reuse the verified document', async () => {
  const { save, recall, list } = folder();
  const row = save('a');
  await recall.read({ sessions: [{ sessionId: 'a' }] });
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 1, parsedBytes: row.size, cacheHits: 0 });
  expect(await recall.read({ sessions: [{ sessionId: 'a' }] })).toMatchObject({ bounds: { parsedBytes: 0, cacheHits: 1 } });
  budget(0);
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 1, parsedBytes: 0, cacheHits: 1 });
});

it('reports a lock-only source as unidentified, and reads a published named file beside a lock normally', async () => {
  const { fs, save, list, recall } = folder();
  fs.listsFolders = true;
  save('published');
  const copy = `${DIRECTORY}/.claimed.json.lock/token/prior.json`;
  fs.setJson(copy, recallSession({ sessionId: 'claimed', turns: [] }));
  fs.setJson(`${DIRECTORY}/.published.json.lock/token/next.json`, { private: true });
  expect((await list()).bounds).toMatchObject({ corpusSessions: 1, sessionsScanned: 1, unidentifiedUnreadable: 1 });
  const missing = await recall.todos({ sessionId: 'claimed' });
  expect(missing).toMatchObject({ outcome: 'unknown-session', incompleteListing: true });
  expect(renderWorkshopRecallTodos(missing, { now: 0 }).content).toContain('could identify');
  expect(fs.readFileCalls.some(file => file.includes('.lock/'))).toBe(false);
});

it.each([true, false])('refuses an id also claimed beyond the listing limit (older file indexed=%s)', async indexed => {
  const { fs, list, save } = folder(1);
  const visible = save('copied', 'newer');
  await list();
  const older = save('copied', 'earlier');
  if (!indexed) {
    fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('earlier.json')}`);
  }
  fs.readFileCalls.length = 0;
  expect((await list()).bounds).toMatchObject({
    corpusSessions: 1, sessionsScanned: 0, cacheHits: 0, listingTruncated: true, unreadableSessions: 1,
    parsedBytes: indexed ? 0 : older.size
  });
  expect(fs.readFileCalls).not.toContain(visible.file);
  if (indexed) { expect(fs.readFileCalls).not.toContain(older.file); }
});

const codec = new WorkshopCapabilityXmlCodec();
type Page = Awaited<ReturnType<ReturnType<typeof folder>['list']>>;

function follow(result: Page): WorkshopRecallTodosRequest | undefined {
  if (!result.page.nextCall) {
    return undefined;
  }
  const rendered = renderWorkshopRecallTodos(result, { now: 0 });
  expect(rendered.notShownForSpace).toBe(0);
  expect(rendered.content.endsWith(result.page.nextCall)).toBe(true);
  const read = codec.inspect(rendered.content.slice(rendered.content.lastIndexOf('<prose-minion-tool-call')));
  if (read.kind !== 'request' || read.request.capability !== 'transcript.todos') {
    throw new Error('Expected a copyable to-do continuation');
  }
  const { capability: _capability, ...request } = read.request;
  return request;
}

async function walk(list: ReturnType<typeof folder>['list'], first: WorkshopRecallTodosRequest = {}) {
  const pages: Page[] = [];
  const seen = new Set<string>();
  let request: WorkshopRecallTodosRequest | undefined = first;
  while (request) {
    const page = await list(request);
    pages.push(page);
    request = follow(page);
    if (request?.page) {
      expect(seen.has(request.page)).toBe(false);
      seen.add(request.page);
    }
    expect(pages.length).toBeLessThan(20);
  }
  return pages;
}

function todos(count: number, prefix: string, text = 'Trim.') {
  const stamp = [...prefix].map((character) => character.charCodeAt(0)).join('');
  return Array.from({ length: count }, (_, i) => ({
    id: `todo-${i + 1}-${stamp}`, text, status: 'open' as const, createdAt: 1,
    source: {
      kind: 'tool_report' as const, turnId: TURN, participantLabel: 'Cliché', toolId: 'cliche' as const,
      findingKey: 'finding-1', findingText: text, excerptVersion: 0
    }
  }));
}

function shown(pages: Page[]) {
  return pages.flatMap((page) => page.sessions.flatMap((session) => session.todos.map((todo) => todo.id)));
}

it('covers all 147 padded snapshots in three byte-bounded pages, excluding the live room on each page', async () => {
  const { fs, save, list, log } = folder();
  const expected: string[] = [];
  for (let i = 0; i < 147; i++) {
    const id = `s${String(i).padStart(3, '0')}`;
    const items = i % 4 === 0 ? todos(1, id, 'Private to-do text') : [];
    expected.push(...items.map((item) => item.id));
    const { file } = save(id, `private-${id}`, 'Private session title', { todos: items });
    const padded = new Uint8Array(1_170_000).fill(32);
    padded.set(fs.files.get(file)!);
    fs.files.set(file, padded);
  }
  save('live', 'private-open-room', 'Private live-title', { updatedAt: '2026-10-07T01:00:00.000Z', todos: todos(1, 'live') });
  const pages = await walk(list);
  expect(pages.map(({ page }) => [page.from, page.to, page.total, page.stop]))
    .toEqual([[1, 57, 147, 'reading-budget'], [58, 114, 147, 'reading-budget'], [115, 147, 147, undefined]]);
  expect(shown(pages)).toEqual(expected);
  expect(fs.readFileCalls.filter((file) => /\/private-.*\.json$/.test(file) && !file.endsWith('.summary.json'))).toHaveLength(147);
  expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/Private|private-|todo-|<page>/);
});

it('covers the 200-session bound and discloses a session saved ahead of the walk', async () => {
  const { save, list } = folder();
  const rows = Array.from({ length: 203 }, (_, i) => `s${String(i).padStart(3, '0')}`);
  for (const [index, id] of rows.entries()) {
    save(id, id, id, { todos: index >= 198 ? todos(1, id) : [] });
  }
  const first = await list();
  expect(first.page).toMatchObject({ from: 1, to: 200, total: 203, stop: 'session-window' });
  // This unvisited session would jump ahead of page 1 and shift a numeric offset.
  save('s200', 's200', 's200', { updatedAt: '2026-10-07T01:00:00.000Z', todos: todos(1, 'changed') });
  const second = await list(follow(first)!);
  expect(second.page).toMatchObject({ from: 202, to: 203, total: 203, savedSinceStart: 1 });
  expect(renderWorkshopRecallTodos(second, { now: 0 }).content).toContain('1 session was saved after this list began');
  expect(shown([first, second])).toEqual([198, 199, 201, 202].map((i) => todos(1, `s${i}`)[0].id));
  expect(follow(second)).toBeUndefined();
});

it('keeps whole sessions across the item limit and repeats all filters within the recent bound', async () => {
  const { save, list } = folder();
  const request = { recent: 2, personaId: 'jill', match: 'Tide & <coast>', source: 'cliche', status: 'open' } as const;
  const expected = ['a', 'b'].flatMap((id) => todos(35, id));
  for (const id of ['a', 'b', 'c']) {
    save(id, id, 'Tide & coast', { todos: todos(35, id) });
  }
  save('ignored', 'ignored', 'Tide & coast', { hostPersonaId: 'margot', updatedAt: '2026-10-07T01:00:00.000Z' });
  const pages = await walk(list, request);
  expect(pages.map(({ page }) => [page.from, page.to, page.stop])).toEqual([[1, 1, 'item-limit'], [2, 2, undefined]]);
  expect(follow(pages[0])).toEqual({ ...request, page: expect.any(String) });
  expect(shown(pages)).toEqual(expected.map(({ id }) => id));
});

it('pages a named session by item and text limits with no repeats, and restarts it if saved', async () => {
  const { save, list } = folder();
  const items = todos(85, 'busy');
  save('busy', 'busy', 'Busy', { todos: items });
  const pages = await walk(list, { sessionId: 'busy' });
  expect(pages[0].page.stop).toBe('item-limit');
  expect(shown(pages)).toEqual(items.map(({ id }) => id));

  const revised = todos(70, 'revised', 'Revise '.repeat(65));
  save('busy', 'busy', 'Busy', { updatedAt: '2026-10-07T01:00:00.000Z', todos: revised });
  const resumed = await walk(list, follow(pages[0])!);
  expect(resumed[0].page).toMatchObject({ restartedSession: true, savedSinceStart: 1, stop: 'text-limit' });
  expect(renderWorkshopRecallTodos(resumed[0], { now: 0 }).content).toContain('restart from the first matching item');
  expect(resumed.slice(1).every(({ page }) => !page.restartedSession)).toBe(true);
  expect(shown(resumed)).toEqual(revised.map(({ id }) => id));
});

it('passes an oversized snapshot and exposes legacy discovery exhaustion without looping', async () => {
  const { fs, save, list } = folder();
  const legacy = save('legacy', 'z-legacy', 'Legacy', { updatedAt: '2026-10-08T01:00:00.000Z' });
  const oversized = save('oversized', 'x-oversized', 'Oversized', { updatedAt: '2026-10-07T01:00:00.000Z' });
  save('later', 'w-later', 'Later', { todos: todos(1, 'later') });
  const unidentifiable = save('old', 'a-old', 'Old');
  fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('z-legacy.json')}`);
  fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('a-old.json')}`);
  fs.files.set(oversized.file, new Uint8Array(2 * legacy.size));
  budget(legacy.size);
  const pages = await walk(list);
  expect(pages.reduce((total, { bounds }) => total + bounds.unreadableSessions, 0)).toBe(2);
  expect(pages.at(-1)?.bounds.unidentifiedByBudget).toBe(1);
  expect(renderWorkshopRecallTodos(pages.at(-1)!, { now: 0 }).content).toContain('could not be identified within the reading budget');
  expect(fs.readFileCalls).not.toContain(oversized.file);
  expect(fs.readFileCalls).not.toContain(unidentifiable.file);
});

it('follows a moved partial session back into the original walk and reports its fresh position', async () => {
  const { save, list } = folder();
  save('newer', 'newer', 'Newer', { updatedAt: '2026-10-06T01:00:00.000Z' });
  save('busy', 'busy', 'Busy', { updatedAt: '2026-10-05T01:00:00.000Z', todos: todos(65, 'busy') });
  const older = todos(1, 'older');
  save('older', 'older', 'Older', { todos: older });
  const first = await list();
  expect(first.page).toMatchObject({ from: 1, to: 2, stop: 'item-limit' });

  const revised = todos(65, 'revised');
  save('busy', 'busy', 'Busy', { updatedAt: '2026-10-08T01:00:00.000Z', todos: revised });
  const pages = await walk(list, follow(first)!);
  expect(pages[0].page).toMatchObject({ from: 1, to: 1, restartedSession: true });
  expect(pages[1].page).toMatchObject({ from: 3, to: 3, resumedPosition: 1, restartedSession: false });
  expect(shown(pages)).toEqual([...revised, ...older].map(({ id }) => id));
});
