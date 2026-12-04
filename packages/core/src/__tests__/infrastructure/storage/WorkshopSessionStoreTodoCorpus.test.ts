import * as persistedSessions from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { renderWorkshopRecallTodos } from '@/application/services/workshop/recall/WorkshopRecallTodoList';
import { WORKSHOP_SESSION_STORE_LIMITS, WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { buildWorkshopSessionSearchIndexV1, workshopSessionSearchIndexFileName } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { RECALL_ROOT, RECALL_WORKSPACE, recallLog, recallSession } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const DIRECTORY = `${RECALL_ROOT}/prose-minion/sessions`;

function folder(maximumFiles: number = WORKSHOP_SESSION_STORE_LIMITS.maximumFiles) {
  const fs = new MemoryFileSystem();
  const store = new WorkshopSessionStore(fs, RECALL_WORKSPACE, recallLog(), undefined, { ...WORKSHOP_SESSION_STORE_LIMITS, maximumFiles });
  const recall = new WorkshopTranscriptRecallService(store, { recallScope: () => ({ available: true, liveSessionId: 'live' }) }, recallLog());
  const save = (id: string, name = id, title = id) => {
    const session = recallSession({ sessionId: id, title, turns: [] });
    const fileName = `${name}.json`;
    const file = `${DIRECTORY}/${fileName}`;
    fs.setJson(file, session);
    fs.setJson(`${DIRECTORY}/${workshopSessionSearchIndexFileName(fileName)}`, buildWorkshopSessionSearchIndexV1(session, fileName));
    return { file, session, size: fs.files.get(file)!.length };
  };
  const list = async (sessionId?: string) => {
    const result = await recall.todos(sessionId ? { sessionId } : {});
    if (!result.available || result.outcome !== 'todos') { throw new Error('Expected a to-do list'); }
    return result;
  };
  return { fs, save, list, recall };
}

function budget(bytes: number) {
  jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...PROMPT_BUDGETS.workshopTranscriptRecall, readSourceBytes: bytes });
}
afterEach(() => jest.restoreAllMocks());

it('accounts for every one of 201 saved sessions with cached, unreadable, cold, oversized and session-limit rows', async () => {
  const { fs, save, list } = folder();
  const rows = Array.from({ length: 201 }, (_, i) => save(`s${String(i).padStart(3, '0')}`));
  // Same updatedAt, so recall orders by id. Warm the last admitted row, then corrupt the newest.
  await list('s199');
  fs.files.set(rows[0].file, new Uint8Array([0]));
  budget(1 + rows[1].size);
  fs.readFileCalls.length = 0;

  const result = await list();
  expect(result.bounds).toMatchObject({
    corpusSessions: 201, sessionLimit: 200, sessionsScanned: 2, unreadableSessions: 1,
    notScannedBySessionLimit: 1, notScannedByByteBudget: 197, cacheHits: 1,
    parsedBytes: rows[1].size, unreadableBytesCharged: 1
  });
  expect(fs.readFileCalls.filter(file => !file.endsWith('.summary.json'))).toEqual([rows[0].file, rows[1].file]);
  expect(renderWorkshopRecallTodos(result, { now: 0 }).content).toContain('Scanned 2 of 201 saved sessions');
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
    sessionsScanned: 0, notScannedByByteBudget: 2, cacheHits: 0, parsedBytes: 0, unreadableBytesCharged: one.size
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

it('keeps a listed session readable beyond a full window of older indexes and skips their bodies', async () => {
  const { fs, list, save } = folder(1);
  const visible = save('visible', 'z');
  const older = ['a', 'b', 'c'].map(name => save(name));
  fs.readFileCalls.length = 0;
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 1, listingTruncated: true, parsedBytes: visible.size });
  older.forEach(({ file }) => expect(fs.readFileCalls).not.toContain(file));
  const duplicate = save('visible', 'aa');
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 0, unreadableSessions: 1, cacheHits: 0, parsedBytes: 0 });
  expect(fs.readFileCalls).not.toContain(duplicate.file);
});

it('reads only the legacy envelope ID outside the window and retains an unrelated cached session', async () => {
  const { fs, list, save } = folder(1);
  const visible = save('visible', 'z');
  await list();
  const older = save('old', 'a');
  fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('a.json')}`);
  // A nested id cannot claim the visible room. The final escaped top-level key
  // supersedes the earlier id, just as it does when the full saved checkpoint opens.
  const marker = 'nested-content-with-braces-}"';
  const stored = { ...older.session, conversations: [{ sessionId: 'visible', content: marker }] };
  const body = JSON.stringify(stored).replace('"sessionId":"old",', '');
  const text = '{"sessionId":"visible",' + body.slice(1, -1) + ',"session\\u0049d":"old"}';
  fs.files.set(older.file, Buffer.from(text));
  fs.readFileCalls.length = 0;
  const decode = jest.spyOn(persistedSessions, 'decodeWorkshopPersistedSessionCheckpoint');
  const parse = jest.spyOn(JSON, 'parse');
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 1, cacheHits: 1, parsedBytes: Buffer.byteLength(text) });
  expect(decode).not.toHaveBeenCalled();
  expect(fs.readFileCalls).not.toContain(visible.file);
  expect(fs.readFileCalls).toContain(older.file);
  expect(parse.mock.calls.every(([input]) => !input.includes('nested-content-with-braces'))).toBe(true);
  // A duplicate id at the very end of the envelope also invalidates a warm entry.
  fs.files.set(older.file, Buffer.from(text.slice(0, -1) + ',"sessionId":"visible"}'));
  expect((await list()).bounds).toMatchObject({ sessionsScanned: 0, unreadableSessions: 1, cacheHits: 0 });
  expect(decode).not.toHaveBeenCalled();
});

it.each(['per file', 'per call', 'file count'] as const)('withholds a warm ID and reports unknown older identities at the %s limit', async bound => {
  const { fs, list, save } = folder(bound === 'per call' ? 2 : 1);
  save('visible', 'z');
  if (bound === 'per call') { save('second', 'y'); }
  await list('visible');
  const oldest = save('older', 'a');
  fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('a.json')}`);
  if (bound === 'per file') {
    const size = PROMPT_BUDGETS.workshopTranscriptRecall.todoIdentityFileBytes + 1;
    fs.files.set(oldest.file, new Uint8Array(size));
  } else {
    const first = save('first', 'b');
    fs.files.delete(`${DIRECTORY}/${workshopSessionSearchIndexFileName('b.json')}`);
    if (bound === 'per call') {
      jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', {
        ...PROMPT_BUDGETS.workshopTranscriptRecall, todoIdentityTotalBytes: first.size
      });
    }
  }
  fs.readFileCalls.length = 0;
  const result = await list('visible');
  expect(result.bounds).toMatchObject({ sessionsScanned: 0, cacheHits: 0, uncheckedOverflowFiles: 1, listingTruncated: true });
  expect(fs.readFileCalls).not.toContain(oldest.file);
  expect(renderWorkshopRecallTodos(result, { now: 0 }).content).toContain('1 older file could not be checked for duplicate session IDs');
});
