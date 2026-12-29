/**
 * The Reports tab's routes over a real store and service (ADR 2026-12-15,
 * addendum R1–R7, R12): paging with a checkpoint inside a folder, strict
 * bounds, what stays fixed until Refresh, issued-only authority, Delete
 * through D5, Open file, session only, and counts-only logs.
 */

import { randomUUID } from 'node:crypto';
import * as nodePath from 'node:path';
import { MessageType, type WorkshopReportBrowserAction, type WorkshopReportBrowserReply, type WorkshopReportBrowserRequestPayload } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { SavedReports } from '@/application/services/savedReports/SavedReports';
import { WorkshopReportBrowserHandler } from '@/application/handlers/domain/workshop/WorkshopReportBrowserHandler';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { reportDigest, type SavedReportDraft } from '@/infrastructure/storage/SavedReportCodec';
import { savedReportFolder } from '@/infrastructure/storage/SavedReportFiles';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';

const ROOT = '/novel';
const encoder = new TextEncoder();
const SENTINEL = 'Alice-sentinel-text';

type Page = Extract<WorkshopReportBrowserReply, { kind: 'page' }>;

function draft(text: string, createdAt: string, toolId: SavedReportDraft['toolId'] = 'fresh'): SavedReportDraft {
  return {
    toolId, origin: 'assistant', model: { requestedModelId: 'reader', servedModelIds: ['reader'] },
    createdAt, sha256: reportDigest(text), markdown: `${SENTINEL} report`, costUsd: 0.04
  };
}

function setup(roots: string[] = [ROOT]) {
  const fileSystem = new SavedReportFileSystem();
  fileSystem.listsFolders = true;
  const workspace = createFakeWorkspace({ workspaceFolders: () => roots.map(root => ({ name: 'novel', path: root })) });
  const settings = createFakeSettings();
  const shell = createFakeShellService({
    showInformationMessage: jest.fn().mockResolvedValue(undefined),
    showWarningMessage: jest.fn().mockResolvedValue(undefined),
    openFileInEditor: jest.fn().mockResolvedValue(undefined)
  });
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const store = new SavedReportStore(fileSystem, workspace, log);
  const reports = new SavedReports(store, {
    editor: createFakeEditorContext({}), fileSystem, shell, settings, workspace,
    log: { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() }
  }, () => undefined);
  const posts: WorkshopReportBrowserReply[] = [];
  const handler = new WorkshopReportBrowserHandler(reports, async (message) => {
    posts.push((message as { payload: WorkshopReportBrowserReply }).payload);
  }, log);
  const write = (relative: string, text: string) => {
    const file = nodePath.join(ROOT, relative);
    for (let dir = nodePath.dirname(file); dir !== ROOT; dir = nodePath.dirname(dir)) { fileSystem.dirs.add(dir); }
    fileSystem.files.set(file, encoder.encode(text));
  };
  const save = async (relative: string, text: string, createdAt: string, toolId?: SavedReportDraft['toolId']) => {
    const address = store.address(nodePath.join(ROOT, relative));
    expect(await store.save(address!, draft(text, createdAt, toolId))).toMatchObject({ kind: expect.stringMatching(/saved|session/) });
  };
  const request = async (payload: WorkshopReportBrowserAction, requestId: string = randomUUID()) => {
    const before = posts.length;
    await handler.handleRequest({
      type: MessageType.WORKSHOP_REPORT_BROWSER_REQUEST, source: 'webview.workshop', timestamp: 1,
      payload: { ...payload, requestId } as WorkshopReportBrowserRequestPayload
    });
    return posts.slice(before).find((reply) => 'requestId' in reply && reply.requestId === requestId);
  };
  const page = async (walkKey: string | null) => (await request({ action: 'page', walkKey })) as Page;
  return { fileSystem, store, reports, handler, posts, log, shell, write, save, request, page, settings };
}

async function walkAll(page: (walkKey: string | null) => Promise<Page>) {
  const pages: Page[] = [];
  let current = await page(null);
  pages.push(current);
  while (!current.coverage.done) {
    current = await page(current.walkKey);
    expect(current.kind).toBe('page');
    pages.push(current);
  }
  return pages;
}

function rowsOf(pages: Page[]) {
  return pages.flatMap((page) => page.files.flatMap((file) => file.rows.map((row) => ({ ...row, path: file.displayPath }))));
}

describe('WorkshopReportBrowserHandler', () => {
  it('says when automatic saving is off, keeps an open list told, and opens the setting without an answer', async () => {
    const { page, posts, handler, settings, request, shell } = setup();
    handler.savingChanged();
    expect(posts).toEqual([]);
    expect(await page(null)).not.toHaveProperty('savingOff');
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    handler.savingChanged();
    expect(posts.at(-1)).toEqual({ kind: 'saving', off: true });
    expect((await page(null)).savingOff).toBe(true);
    const open = jest.spyOn(shell, 'openSetting').mockResolvedValue(undefined);
    expect(await request({ action: 'open-setting' })).toBeUndefined();
    expect(open).toHaveBeenCalledWith('proseMinion.reports.saveAutomatically');
  });

  it('lists every file with reports, newest first, with standing and no Markdown, path or digest leaving the host', async () => {
    const { write, save, page, posts, log } = setup();
    write('chapters/07-tea.md', 'Alice at tea.');
    write('chapters/06-pepper.md', 'Pepper.');
    await save('chapters/07-tea.md', 'Alice at tea.', '2026-12-15T14:08:00.000Z');
    await save('chapters/07-tea.md', 'Alice before tea.', '2026-12-11T19:18:00.000Z');
    await save('chapters/06-pepper.md', 'Pepper.', '2026-12-15T14:05:00.000Z', 'stock-and-signature');
    const [only] = await walkAll(page);
    expect(only.durability).toBe('project');
    expect(only.coverage).toEqual({ filesRead: 2, filesListed: 2, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: true });
    const tea = only.files.find((file) => file.displayPath === 'chapters/07-tea.md')!;
    expect(tea.rows.map((row) => [row.createdAt, row.standing])).toEqual([
      ['2026-12-15T14:08:00.000Z', 'current'], ['2026-12-11T19:18:00.000Z', 'earlier']
    ]);
    expect(tea.unavailable).toBeUndefined();
    const wire = JSON.stringify(posts);
    expect(wire).not.toContain(SENTINEL);
    expect(wire).not.toContain(ROOT);
    expect(wire).not.toContain(reportDigest('Alice at tea.'));
    const logged = JSON.stringify(log.appendLine.mock.calls);
    expect(logged).not.toMatch(/tea|pepper|novel|Alice/i);
  });

  it('reads one chapter past the row, byte and report bounds across pages, every row once, no page past a bound', async () => {
    const { write, save, page } = setup();
    write('chapters/alice.md', 'Alice.');
    for (let index = 0; index < 7; index++) {
      await save('chapters/alice.md', 'Alice.', `2026-12-1${index}T00:00:00.000Z`);
    }
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, pageRows: 3 });
    const pages = await walkAll(page);
    expect(pages.map((item) => item.files.flatMap((file) => file.rows).length)).toEqual([3, 3, 1]);
    expect(pages.map((item) => item.files.map((file) => !!file.partial))).toEqual([[true], [true], [false]]);
    expect(new Set(pages.flatMap((item) => item.files.map((file) => file.fileKey))).size).toBe(1);
    const ids = rowsOf(pages).map((row) => row.id);
    expect(new Set(ids).size).toBe(7);
    jest.restoreAllMocks();
  });

  it('stops before a record that would cross the byte bound, and still always moves', async () => {
    const { write, save, page } = setup();
    write('chapters/alice.md', 'Alice.');
    for (let index = 0; index < 3; index++) {
      await save('chapters/alice.md', 'Alice.', `2026-12-1${index}T00:00:00.000Z`);
    }
    // Each record is a few hundred bytes: one fits, a second does not.
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, pageBytes: 500 });
    const pages = await walkAll(page);
    expect(pages.map((item) => item.files.flatMap((file) => file.rows).length)).toEqual([1, 1, 1]);
    jest.restoreAllMocks();
  });

  it('keeps a folder fixed once reached: a save to a reached file waits for Refresh, one to an unreached file appears', async () => {
    const { write, save, page } = setup();
    write('a.md', 'A.');
    write('b.md', 'B.');
    await save('a.md', 'A.', '2026-12-10T00:00:00.000Z');
    await save('b.md', 'B.', '2026-12-10T00:00:00.000Z');
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, filesPerPage: 1 });
    const first = await page(null);
    const reached = first.files[0].displayPath;
    const unreached = reached === 'a.md' ? 'b.md' : 'a.md';
    await save(reached, reached === 'a.md' ? 'A.' : 'B.', '2026-12-12T00:00:00.000Z');
    await save(unreached, unreached === 'a.md' ? 'A.' : 'B.', '2026-12-12T00:00:00.000Z');
    const rest = [first];
    let current = first;
    while (!current.coverage.done) { current = await page(current.walkKey); rest.push(current); }
    const counts = Object.fromEntries(['a.md', 'b.md'].map((file) => [file, rowsOf(rest).filter((row) => row.path === file).length]));
    expect(counts[reached]).toBe(1);
    expect(counts[unreached]).toBe(2);
    jest.restoreAllMocks();
  });

  it('counts misplaced, corrupt and stray report files without naming or touching them', async () => {
    const { write, save, page, fileSystem, posts } = setup();
    write('alice.md', 'Alice.');
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    const folder = savedReportFolder({ root: ROOT, relativePath: 'alice.md' });
    const otherFolder = savedReportFolder({ root: ROOT, relativePath: 'other.md' });
    const [good] = [...fileSystem.files.keys()].filter((name) => name.startsWith(folder + '/'));
    const misplacedId = randomUUID();
    const misplaced = new TextDecoder().decode(fileSystem.files.get(good)!).replace(/"id":"[^"]+"/, `"id":"${misplacedId}"`);
    fileSystem.dirs.add(otherFolder);
    fileSystem.files.set(nodePath.join(otherFolder, misplacedId + '.json'), encoder.encode(misplaced));
    const corrupt = nodePath.join(folder, randomUUID() + '.json');
    fileSystem.files.set(corrupt, encoder.encode('{"Alice":'));
    fileSystem.files.set(nodePath.join(folder, 'notes.json'), encoder.encode('{}'));
    const before = new Map(fileSystem.files);
    const pages = await walkAll(page);
    const last = pages[pages.length - 1];
    expect(last.coverage.unreadable).toBe(3);
    expect(rowsOf(pages)).toHaveLength(1);
    expect(fileSystem.files).toEqual(before);
    expect(JSON.stringify(posts)).not.toMatch(/notes\.json|other\.md/);
  });

  it('opens and deletes only an issued row at its revision, and tells another walk the delete happened elsewhere', async () => {
    const { write, save, page, request, fileSystem, posts, reports, log } = setup();
    write('alice.md', 'Alice.');
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    const other = new WorkshopReportBrowserHandler(reports, async (message) => {
      posts.push({ ...(message as { payload: WorkshopReportBrowserReply }).payload, other: true } as never);
    }, log);
    await other.handleRequest({ type: MessageType.WORKSHOP_REPORT_BROWSER_REQUEST, source: 'webview.workshop', timestamp: 1,
      payload: { action: 'page', walkKey: null, requestId: 'other-walk' } });
    const first = await page(null);
    const [row] = first.files[0].rows;
    expect(await request({ action: 'open', walkKey: first.walkKey, id: randomUUID(), revision: row.revision }))
      .toMatchObject({ kind: 'record-changed' });
    expect(await request({ action: 'open', walkKey: first.walkKey, id: row.id, revision: '0'.repeat(64) }))
      .toMatchObject({ kind: 'record-changed' });
    expect(await request({ action: 'open', walkKey: randomUUID(), id: row.id, revision: row.revision })).toEqual(expect.objectContaining({ kind: 'expired' }));
    const opened = await request({ action: 'open', walkKey: first.walkKey, id: row.id, revision: row.revision });
    expect(opened).toMatchObject({ kind: 'open', markdown: `${SENTINEL} report`, row: { id: row.id, standing: 'current' } });
    const files = fileSystem.files.size;
    expect(await request({ action: 'delete', walkKey: first.walkKey, id: row.id, revision: row.revision }))
      .toMatchObject({ kind: 'deleted', id: row.id });
    expect(fileSystem.files.size).toBe(files - 1);
    expect(await request({ action: 'delete', walkKey: first.walkKey, id: row.id, revision: row.revision }))
      .toMatchObject({ kind: 'record-changed' });
    const refreshes = posts.filter((reply) => reply.kind === 'refresh');
    expect(refreshes).toEqual([{ kind: 'refresh', reason: 'deleted-elsewhere', other: true }]);
    other.dispose();
  });

  it('keeps a moved file’s reports, says Open file is off, and re-proves the path at the press', async () => {
    const { write, save, page, request, fileSystem, shell } = setup();
    write('alice.md', 'Alice.');
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    fileSystem.files.delete(nodePath.join(ROOT, 'alice.md'));
    const first = await page(null);
    const [file] = first.files;
    expect(file).toMatchObject({ displayPath: 'alice.md', unavailable: 'missing' });
    expect(file.rows[0].standing).toBe('unavailable');
    expect(await request({ action: 'open-file', walkKey: first.walkKey, fileKey: file.fileKey }))
      .toMatchObject({ kind: 'file-unavailable', reason: 'missing' });
    expect(shell.openFileInEditor).not.toHaveBeenCalled();
    const opened = await request({ action: 'open', walkKey: first.walkKey, id: file.rows[0].id, revision: file.rows[0].revision });
    expect(opened).toMatchObject({ kind: 'open' });
    write('alice.md', 'Alice.');
    expect(await request({ action: 'open-file', walkKey: first.walkKey, fileKey: file.fileKey }))
      .toMatchObject({ kind: 'opened' });
    expect(shell.openFileInEditor).toHaveBeenCalledWith(nodePath.join(ROOT, 'alice.md'));
    expect(await request({ action: 'open-file', walkKey: first.walkKey, fileKey: randomUUID() })).toMatchObject({ kind: 'failed' });
  });

  it('answers an earlier version with the walk’s current one of the same tool', async () => {
    const { write, save, page, request } = setup();
    write('alice.md', 'Alice now.');
    await save('alice.md', 'Alice now.', '2026-12-12T00:00:00.000Z');
    await save('alice.md', 'Alice then.', '2026-12-10T00:00:00.000Z');
    const first = await page(null);
    const [current, earlier] = first.files[0].rows;
    expect(await request({ action: 'open', walkKey: first.walkKey, id: earlier.id, revision: earlier.revision }))
      .toMatchObject({ kind: 'open', row: { standing: 'earlier' }, currentId: current.id });
  });

  it('pushes Refresh while a walk is open, and ends the walk on a workspace change', async () => {
    const { write, save, page, posts, reports, request } = setup();
    write('alice.md', 'Alice.');
    const first = await page(null);
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    reports.completed(undefined, {} as never);
    reports.workspaceChanged();
    expect(posts.filter((reply) => reply.kind === 'refresh')).toEqual([{ kind: 'refresh', reason: 'workspace' }]);
    expect(await request({ action: 'page', walkKey: first.walkKey })).toMatchObject({ kind: 'expired' });
  });

  it('stops an older page when a newer one starts, and the stopped page answers nothing', async () => {
    const { write, save, request, store } = setup();
    write('alice.md', 'Alice.');
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const browse = store.browse.bind(store);
    jest.spyOn(store, 'browse').mockImplementationOnce(async (...args) => { await held; return browse(...args); });
    const older = request({ action: 'page', walkKey: null }, 'older');
    const newer = request({ action: 'page', walkKey: null }, 'newer');
    release();
    expect(await older).toBeUndefined();
    expect(await newer).toMatchObject({ kind: 'page' });
    jest.restoreAllMocks();
  });

  it('ignores a request without an id and answers a malformed one as failed', async () => {
    const { request, posts, handler } = setup();
    await handler.handleRequest({ type: MessageType.WORKSHOP_REPORT_BROWSER_REQUEST, source: 'webview.workshop', timestamp: 1,
      payload: { action: 'page', walkKey: null } as never });
    expect(posts).toEqual([]);
    expect(await request({ action: 'nonsense' } as never)).toMatchObject({ kind: 'failed' });
  });
});

describe('session only (#86 D13)', () => {
  it('says a folderless window’s file can be opened only from its editor, never that it has gone', async () => {
    const { write, save, page, request } = setup([]);
    write('alice.md', 'Alice.');
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    const first = await page(null);
    expect(first.files[0]).toMatchObject({ displayPath: 'alice.md', unavailable: 'not-openable' });
    expect(await request({ action: 'open-file', walkKey: first.walkKey, fileKey: first.files[0].fileKey }))
      .toMatchObject({ kind: 'file-unavailable', reason: 'not-openable' });
  });

  it('lists this window’s reports by label, with the reason, and writes nothing to disk', async () => {
    const { write, save, page, fileSystem, posts } = setup(['/novel', '/other']);
    write('alice.md', 'Alice.');
    const before = fileSystem.files.size;
    await save('alice.md', 'Alice.', '2026-12-10T00:00:00.000Z');
    expect(fileSystem.files.size).toBe(before);
    const first = await page(null);
    expect(first).toMatchObject({ durability: 'session', sessionReason: 'folders' });
    expect(first.files).toEqual([expect.objectContaining({ displayPath: 'novel/alice.md' })]);
    expect(first.coverage).toMatchObject({ filesRead: 1, filesListed: 1, done: true });
    expect(JSON.stringify(posts)).not.toContain('/novel/');
  });
});

type Search = Extract<WorkshopReportBrowserReply, { kind: 'search' }>;

describe('the host’s text search (addendum R8)', () => {
  function withBodies(bodies: Record<string, string[]>) {
    const ctx = setup();
    const ready = (async () => {
      for (const [file, texts] of Object.entries(bodies)) {
        ctx.write(file, 'Alice.');
        for (const [index, markdown] of texts.entries()) {
          const address = ctx.store.address(nodePath.join(ROOT, file))!;
          await ctx.store.save(address, { ...draft('Alice.', `2026-12-1${index}T00:00:00.000Z`), markdown });
        }
      }
    })();
    const search = async (walkKey: string, query: string, continueFrom?: string, requestId?: string) =>
      (await ctx.request({ action: 'search', walkKey, query, ...(continueFrom && { continueFrom }) }, requestId)) as Search;
    return { ...ctx, ready, search };
  }

  it('folds case and accents, reads regex characters literally, and answers snippets, never a body or the query in a log', async () => {
    const { ready, page, search, posts, log } = withBodies({
      'alice.md': ['The CAFÉ scene drifts. ' + 'x'.repeat(2_000) + ' end of Alice-body'], 'other.md': ['A (riddle)* with no answer.']
    });
    await ready;
    const first = await page(null);
    const cafe = await search(first.walkKey, 'cafe');
    expect(cafe.matches).toHaveLength(1);
    expect(cafe.matches[0].snippets[0].hit).toBe('CAFÉ');
    expect(cafe.coverage).toMatchObject({ filesSearched: 2, filesListed: 2, reportsSearched: 2 });
    expect(cafe.continueFrom).toBeUndefined();
    expect((await search(first.walkKey, '(riddle)*')).matches).toHaveLength(1);
    expect((await search(first.walkKey, '.*')).matches).toHaveLength(0);
    expect(JSON.stringify(posts)).not.toContain('end of Alice-body');
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/cafe|riddle|\.\*/i);
  });

  it('clips an over-long query instead of refusing it', async () => {
    const { ready, page, search } = withBodies({ 'alice.md': ['Alice ' + 'a'.repeat(120)] });
    await ready;
    const first = await page(null);
    const found = await search(first.walkKey, 'a'.repeat(PROMPT_BUDGETS.savedReportsBrowser.queryCharacters + 50));
    expect(found.kind).toBe('search');
    expect(found.matches).toHaveLength(1);
  });

  it('searches the whole listing: a hit in a file no page has read comes with its row, opens, and pages later with the same id', async () => {
    const { ready, page, search, request } = withBodies({ 'a.md': ['plain'], 'b.md': ['the pepper scene'] });
    await ready;
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, filesPerPage: 1 });
    const first = await page(null);
    // Folders of equal age are read by name: a.md's folder first.
    expect(first.files[0].displayPath).toBe('a.md');
    const found = await search(first.walkKey, 'pepper');
    expect(found.matches).toHaveLength(1);
    expect(found.files.map((file) => [file.displayPath, file.partial])).toEqual([['b.md', true]]);
    const [row] = found.files[0].rows;
    expect(row.id).toBe(found.matches[0].id);
    expect(await request({ action: 'open', walkKey: first.walkKey, id: row.id, revision: row.revision })).toMatchObject({ kind: 'open' });
    const second = await page(first.walkKey);
    expect(second.files[0].fileKey).toBe(found.files[0].fileKey);
    expect(second.files[0].rows.map((entry) => entry.id)).toEqual([row.id]);
    jest.restoreAllMocks();
  });

  it('stops strictly at the report bound and Search further finds every hit once, refusing another query’s token', async () => {
    const { ready, page, search } = withBodies({ 'alice.md': ['pepper 1', 'pepper 2', 'pepper 3', 'pepper 4', 'pepper 5'] });
    await ready;
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, searchReports: 2 });
    const first = await page(null);
    const ids: string[] = [];
    let answer = await search(first.walkKey, 'pepper');
    const counts = [answer.coverage.reportsSearched];
    ids.push(...answer.matches.map((match) => match.id));
    expect(answer.coverage.stopped).toBe('reports');
    expect(await search(first.walkKey, 'other', answer.continueFrom)).toMatchObject({ kind: 'failed' });
    answer = await search(first.walkKey, 'pepper');
    ids.length = 0;
    ids.push(...answer.matches.map((match) => match.id));
    while (answer.continueFrom) {
      answer = await search(first.walkKey, 'pepper', answer.continueFrom);
      counts.push(answer.coverage.reportsSearched);
      ids.push(...answer.matches.map((match) => match.id));
    }
    expect(counts.every((count) => count <= 2)).toBe(true);
    expect(new Set(ids).size).toBe(5);
    expect(ids).toHaveLength(5);
    expect(answer.coverage).toMatchObject({ filesSearched: 1, filesListed: 1 });
    expect(answer.coverage.stopped).toBeUndefined();
    jest.restoreAllMocks();
  });

  it('stops strictly before a report that would cross the byte bound', async () => {
    const { ready, page, search } = withBodies({ 'alice.md': ['pepper one', 'pepper two'] });
    await ready;
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, searchBytes: 500 });
    const first = await page(null);
    const answer = await search(first.walkKey, 'pepper');
    expect(answer.coverage).toMatchObject({ reportsSearched: 1, stopped: 'bytes' });
    const rest = await search(first.walkKey, 'pepper', answer.continueFrom);
    expect(rest.coverage).toMatchObject({ reportsSearched: 1 });
    expect(rest.continueFrom).toBeUndefined();
    jest.restoreAllMocks();
  });

  it('counts a report changed since the walk sent it, and never answers its text', async () => {
    const { ready, page, search, fileSystem } = withBodies({ 'alice.md': ['pepper old'] });
    await ready;
    const first = await page(null);
    const [name] = [...fileSystem.files.keys()].filter((entry) => entry.includes('/reports/files/'));
    const text = new TextDecoder().decode(fileSystem.files.get(name)!).replace('pepper old', 'pepper new');
    fileSystem.files.set(name, encoder.encode(text));
    const answer = await search(first.walkKey, 'pepper');
    expect(answer.matches).toEqual([]);
    expect(answer.coverage.changed).toBe(1);
  });

  it('stops an older search when a newer one starts, and the stopped one answers nothing', async () => {
    const { ready, page, request, reports } = withBodies({ 'alice.md': ['pepper'] });
    await ready;
    const first = await page(null);
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const read = reports.readTreeRecord.bind(reports);
    jest.spyOn(reports, 'readTreeRecord').mockImplementationOnce(async (...args) => { await held; return read(...args); });
    const older = request({ action: 'search', walkKey: first.walkKey, query: 'pepper' }, 'older');
    const newer = request({ action: 'search', walkKey: first.walkKey, query: 'pepper' }, 'newer');
    release();
    expect(await older).toBeUndefined();
    expect(await newer).toMatchObject({ kind: 'search' });
    jest.restoreAllMocks();
  });
});

describe('PR #503 review', () => {
  it('counts a report folder that can’t be listed and moves on, never ending the walk (P2-1)', async () => {
    const { write, save, page, fileSystem } = setup();
    write('a.md', 'A.');
    write('b.md', 'B.');
    await save('a.md', 'A.', '2026-12-10T00:00:00.000Z');
    await save('b.md', 'B.', '2026-12-10T00:00:00.000Z');
    const broken = savedReportFolder({ root: ROOT, relativePath: 'a.md' });
    const list = fileSystem.readDirectory.bind(fileSystem);
    jest.spyOn(fileSystem, 'readDirectory').mockImplementation(async (name) => {
      if (name === broken) { throw Object.assign(new Error('EACCES: Alice'), { code: 'EACCES' }); }
      return list(name);
    });
    const first = await page(null);
    expect(first.kind).toBe('page');
    expect(first.coverage).toMatchObject({ foldersUnreadable: 1, filesRead: 2, done: true });
    expect(first.files.map((file) => file.displayPath)).toEqual(['b.md']);
    jest.restoreAllMocks();
  });

  it('binds the byte budget to the read itself when a file grows after its stat (P2-2)', async () => {
    const { write, save, page, fileSystem } = setup();
    write('alice.md', 'Alice.');
    for (let index = 0; index < 3; index++) {
      await save('alice.md', 'Alice.', `2026-12-1${index}T00:00:00.000Z`);
    }
    const sizes = new Map([...fileSystem.files].filter(([name]) => name.includes('/reports/files/')).map(([name, bytes]) => [name, bytes.byteLength]));
    const one = Math.max(...sizes.values());
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, pageBytes: one * 2 + 10 });
    // Every record reports a small stat, but reads at its real size, as a file changed between the two would.
    const stat = fileSystem.stat.bind(fileSystem);
    jest.spyOn(fileSystem, 'stat').mockImplementation(async (name) => {
      const real = await stat(name);
      return sizes.has(name) ? { ...real, size: 1 } : real;
    });
    const read = fileSystem.readFile.bind(fileSystem);
    const pages: Page[] = [];
    let current = await page(null);
    pages.push(current);
    while (!current.coverage.done) {
      current = await page(current.walkKey);
      pages.push(current);
    }
    expect(read).toBeDefined();
    // A record whose read disagrees with its stat is never counted past the bound; it reads as unreadable instead.
    expect(pages.every((item) => item.files.flatMap((file) => file.rows).length <= 2)).toBe(true);
    jest.restoreAllMocks();
  });

  it('clears a partial file when its last records are gone by its last page (P3-3)', async () => {
    const { write, save, page, fileSystem } = setup();
    write('alice.md', 'Alice.');
    for (let index = 0; index < 3; index++) {
      await save('alice.md', 'Alice.', `2026-12-1${index}T00:00:00.000Z`);
    }
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, pageRows: 2 });
    const first = await page(null);
    expect(first.files[0].partial).toBe(true);
    const sent = new Set(first.files[0].rows.map((row) => row.id));
    for (const name of [...fileSystem.files.keys()]) {
      if (name.includes('/reports/files/') && ![...sent].some((id) => name.endsWith(`${id}.json`))) { fileSystem.files.delete(name); }
    }
    const second = await page(first.walkKey);
    expect(second.files).toEqual([expect.objectContaining({ fileKey: first.files[0].fileKey, rows: [] })]);
    expect(second.files[0].partial).toBeUndefined();
    expect(second.coverage.done).toBe(true);
    jest.restoreAllMocks();
  });

  it('keeps at most recordsPerFolder names of one file’s folder and counts the rest (P3-4)', async () => {
    const { write, save, page } = setup();
    write('alice.md', 'Alice.');
    for (let index = 0; index < 3; index++) {
      await save('alice.md', 'Alice.', `2026-12-1${index}T00:00:00.000Z`);
    }
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, recordsPerFolder: 2 });
    const pages = await walkAll(page);
    expect(rowsOf(pages)).toHaveLength(2);
    expect(pages[pages.length - 1].coverage.notListed).toBe(1);
    jest.restoreAllMocks();
  });
});

describe('PR #504 review', () => {
  async function chapters() {
    const ctx = setup();
    const saveBody = async (file: string, text: string, createdAt: string, markdown: string) => {
      const address = ctx.store.address(nodePath.join(ROOT, file))!;
      await ctx.store.save(address, { ...draft(text, createdAt), markdown });
    };
    ctx.write('a.md', 'Alice.');
    await saveBody('a.md', 'Alice.', '2026-12-12T00:00:00.000Z', 'plain');
    ctx.write('b.md', 'Alice now.');
    await saveBody('b.md', 'Alice now.', '2026-12-12T00:00:00.000Z', 'the current salt scene');
    await saveBody('b.md', 'Alice then.', '2026-12-10T00:00:00.000Z', 'the earlier pepper scene');
    jest.replaceProperty(PROMPT_BUDGETS, 'savedReportsBrowser', { ...PROMPT_BUDGETS.savedReportsBrowser, filesPerPage: 1 });
    const search = async (walkKey: string, query: string) => (await ctx.request({ action: 'search', walkKey, query })) as Search;
    return { ...ctx, search };
  }
  afterEach(() => jest.restoreAllMocks());

  it('names as current only a row it sent: a report a search read without a hit is no answer, nor openable', async () => {
    const { page, search, request } = await chapters();
    const first = await page(null);
    expect(first.files.map((file) => file.displayPath)).toEqual(['a.md']);
    const pepper = await search(first.walkKey, 'pepper');
    const [earlier] = pepper.files[0].rows;
    expect(pepper.files[0].rows).toHaveLength(1);
    expect(earlier.standing).toBe('earlier');
    const opened = await request({ action: 'open', walkKey: first.walkKey, id: earlier.id, revision: earlier.revision });
    expect(opened).toMatchObject({ kind: 'open' });
    expect(opened).not.toHaveProperty('currentId');
    // A later search that hits the report the first one only read sends its row.
    const salt = await search(first.walkKey, 'salt');
    const [current] = salt.files[0].rows;
    expect(salt.matches.map((match) => match.id)).toEqual([current.id]);
    expect(await request({ action: 'open', walkKey: first.walkKey, id: earlier.id, revision: earlier.revision }))
      .toMatchObject({ kind: 'open', currentId: current.id });
  });

  it('refuses to open or delete a row a search read but never sent', async () => {
    const { page, search, request, reports } = await chapters();
    const first = await page(null);
    const ids = new Map<string, string>();
    const read = reports.readTreeRecord.bind(reports);
    jest.spyOn(reports, 'readTreeRecord').mockImplementation(async (...args) => {
      const result = await read(...args);
      if (result?.kind === 'kept') { ids.set(result.summary.id, result.summary.revision); }
      return result;
    });
    const pepper = await search(first.walkKey, 'pepper');
    const sent = new Set([...first.files, ...pepper.files].flatMap((file) => file.rows.map((row) => row.id)));
    const unsent = [...ids].filter(([id]) => !sent.has(id));
    expect(unsent).toHaveLength(1);
    const [[id, revision]] = unsent;
    for (const action of ['open', 'delete'] as const) {
      expect(await request({ action, walkKey: first.walkKey, id, revision })).toMatchObject({ kind: 'record-changed' });
    }
  });

  it('keeps a search running past a page, and stops only the one `cancel` names', async () => {
    const { page, request, reports } = await chapters();
    const first = await page(null);
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const read = reports.readTreeRecord.bind(reports);
    jest.spyOn(reports, 'readTreeRecord').mockImplementationOnce(async (...args) => { await held; return read(...args); });
    const searching = request({ action: 'search', walkKey: first.walkKey, query: 'pepper' }, 'search-1');
    await request({ action: 'cancel', only: 'page' });
    const paging = request({ action: 'page', walkKey: first.walkKey }, 'page-1');
    release();
    expect(await searching).toMatchObject({ kind: 'search' });
    expect(await paging).toMatchObject({ kind: 'page' });

    let releaseAgain!: () => void;
    const heldAgain = new Promise<void>((resolve) => { releaseAgain = resolve; });
    jest.spyOn(reports, 'readTreeRecord').mockImplementationOnce(async (...args) => { await heldAgain; return read(...args); });
    const stopped = request({ action: 'search', walkKey: first.walkKey, query: 'pepper' }, 'search-2');
    await request({ action: 'cancel', only: 'search' });
    releaseAgain();
    expect(await stopped).toBeUndefined();
  });
});
