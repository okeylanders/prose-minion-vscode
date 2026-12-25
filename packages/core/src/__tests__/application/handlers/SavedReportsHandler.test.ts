import { pathToFileURL } from 'node:url';
import { MessageType, type SavedReportsAction, type SavedReportsReply } from '@messages';
import { MessageRouter } from '@handlers/MessageRouter';
import { SavedReportsHandler } from '@handlers/domain/SavedReportsHandler';
import { SavedReports } from '@/application/services/savedReports/SavedReports';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { reportDigest } from '@/infrastructure/storage/SavedReportCodec';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';

const chapter = '/novel/tea.md';
const other = '/novel/pepper.md';
const sourceUri = pathToFileURL(chapter).href;
const text = 'Alice counted the spoons.';
const markdown = '# A report\n<script>unsafe()</script>';

function setup(roots = ['/novel']) {
  const workspace = createFakeWorkspace({ workspaceFolders: () => roots.map(path => ({ path, name: 'novel' })) });
  const fileSystem = new SavedReportFileSystem();
  const dispose = jest.fn();
  let active: string | undefined = other;
  let change = () => {};
  const editor = createFakeEditorContext({
    currentFile: () => active ? { fsPath: active, uriString: pathToFileURL(active).href } : undefined,
    currentSelection: () => { throw new Error('Unexpected selection copy'); },
    onDidChangeSelection: listener => { change = listener; return { dispose }; }
  });
  const focus = (name?: string) => { active = name; change(); };
  const store = new SavedReportStore(fileSystem, workspace, { appendLine: jest.fn() });
  const settings = createFakeSettings();
  const shell = createFakeShellService();
  const reports = new SavedReports(store, {
    workspace, fileSystem, editor, settings, shell,
    log: { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() }
  }, () => undefined);
  for (const name of [chapter, other]) { fileSystem.files.set(name, Buffer.from(text)); }
  const post = jest.fn().mockResolvedValue(undefined);
  const router = new MessageRouter();
  const handler = new SavedReportsHandler(reports, editor, post);
  handler.registerRoutes(router);
  const issued = (uri: string) => {
    const message = reports.sources.forSidebar({
      type: MessageType.SELECTION_UPDATED, source: 'extension.provider', timestamp: 1,
      payload: { target: 'assistant', sourceUri: uri, relativePath: 'tea.md', text: 'Tea.' }
    });
    if (message.type !== MessageType.SELECTION_UPDATED || !message.payload.reportSourceRef) { throw new Error('Missing reference'); }
    return message.payload.reportSourceRef;
  };
  const sent: SavedReportsAction[] = [];
  let next = 0;
  const ask = async (action: SavedReportsAction) => {
    sent.push(action);
    const requestId = 'report-' + ++next;
    await router.route({ type: MessageType.SAVED_REPORTS_REQUEST, timestamp: 1, source: 'webview.analysis.tab',
      payload: { ...action, requestId } });
    return post.mock.calls.map(([message]) => message.payload).find(item => item.requestId === requestId) as SavedReportsReply;
  };
  const seed = (time: number, file = chapter) => store.save(store.address(file)!, {
    toolId: 'fresh', origin: 'workshop', model: { requestedModelId: 'reader', servedModelIds: ['reader'] },
    createdAt: new Date(time).toISOString(), sha256: reportDigest(text), markdown, costUsd: 0
  });
  const source = async (uri?: string) => {
    const item = await ask({ action: 'source', excerptRef: uri ? issued(uri) : undefined });
    if (item.kind !== 'source') { throw new Error('Expected a source'); }
    return item;
  };
  const list = async (sourceKey: string, all = false, page = 1) => {
    const result = await ask({ action: 'list', sourceKey, all, page });
    if (result.kind !== 'list') { throw new Error('Expected a page'); }
    return result;
  };
  return { handler, shell, fileSystem, store, reports, settings, focus, source, list, ask, seed, post, dispose, sent, issued };
}

describe('Saved reports in the Assistant', () => {
  it('prioritizes the excerpt over an active editor, verifies a row and removes just that version', async () => {
    const { seed, source, list, ask, fileSystem, post } = setup();
    await seed(1);
    await seed(2);
    const selected = await source(sourceUri);
    expect(selected).toMatchObject({ total: 2, displayPath: 'tea.md', durability: 'project' });
    const { sourceKey } = selected;
    const rows = await list(sourceKey);
    expect(rows).toMatchObject({ total: 2, matching: 1, entries: [{ standing: 'current', toolId: 'fresh', costUsd: 0 }] });
    const { id, revision } = rows.entries[0];
    expect(JSON.stringify(post.mock.calls)).not.toMatch(/<script>|\/novel|file:|sha256/);
    expect(await ask({ action: 'open', sourceKey, id, revision })).toMatchObject({ kind: 'open', markdown });
    expect(await ask({ action: 'delete', sourceKey, id, revision })).toMatchObject({ kind: 'deleted' });
    const remaining = await list(sourceKey);
    expect(remaining.total).toBe(1);
    expect(remaining.entries[0].id).not.toBe(id);
    expect(fileSystem.files.get(chapter)).toEqual(Buffer.from(text));
  });

  it('refreshes a passive count when opting back in selects session storage', async () => {
    const { reports, fileSystem, source, post, settings } = setup();
    Object.assign(fileSystem, { reportStorage: (_root: string, probe: boolean) => probe ? 'volume' : 'deferred' });
    settings.getUserValue = jest.fn().mockReturnValue(false);
    expect((await source(sourceUri)).durability).toBe('project');
    settings.getUserValue = jest.fn().mockReturnValue(true);
    await saveAfterSnapshot(reports, sourceUri, 1);
    expect(post.mock.calls.at(-1)![0].payload).toMatchObject({ kind: 'refresh', reason: 'source-changed' });
    expect(await source(sourceUri)).toMatchObject({ durability: 'session', sessionReason: 'volume', total: 1 });
  });

  it.each([true, false])('invalidates an in-flight passive count when admission changes (save %s)', async save => {
    const { reports, fileSystem, source, post, settings, ask, issued } = setup();
    Object.assign(fileSystem, { reportStorage: (_root: string, probe: boolean) => probe ? 'volume' : 'deferred' });
    settings.getUserValue = jest.fn().mockReturnValue(false);
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const stat = fileSystem.stat.bind(fileSystem);
    jest.spyOn(fileSystem, 'stat').mockImplementationOnce(async name => {
      await blocked;
      return stat(name);
    });
    const first = ask({ action: 'source', excerptRef: issued(sourceUri) });
    settings.getUserValue = jest.fn().mockReturnValue(true);
    if (save) { await saveAfterSnapshot(reports, sourceUri, 1); }
    else { expect(reports.durability).toBe('session'); }
    release();
    await first;
    expect(post.mock.calls.map(([message]) => message.payload)).toEqual([{ kind: 'refresh', reason: 'source-changed' }]);
    expect(await source(sourceUri)).toMatchObject({ durability: 'session', sessionReason: 'volume', total: save ? 1 : 0 });
  });

  it('keeps excerpt deletion bound to the host file even when Workshop leaves no active text editor', async () => {
    const { seed, focus, source, list, ask, store } = setup();
    await seed(1, chapter);
    await seed(2, other);
    const { sourceKey } = await source(sourceUri);
    const { id, revision } = (await list(sourceKey)).entries[0];
    focus();
    expect(await ask({ action: 'delete', sourceKey, id, revision })).toMatchObject({ kind: 'deleted' });
    expect((await list(sourceKey)).total).toBe(0);
    expect((await store.list(store.address(other)!))?.entries).toHaveLength(1);
  });

  it('pages all retained versions with a bounded reply and leaves unopened bodies on the host', async () => {
    const { seed, source, list } = setup();
    for (let i = 0; i < 51; i++) { await seed(i); }
    const { sourceKey } = await source(sourceUri);
    const first = await list(sourceKey, true);
    expect(first.matching).toBe(51);
    expect(first.pages).toBeGreaterThan(1);
    expect(first.entries[0].createdAt).toBe(new Date(50).toISOString());
    const last = await list(sourceKey, true, first.pages);
    expect(last.entries.at(-1)?.createdAt).toBe(new Date(0).toISOString());
    expect(JSON.stringify([first, last])).not.toContain('unsafe');
  });

  it('never redirects an old command after a file change, a rebind or workspace turnover', async () => {
    const { seed, source, list, ask, focus, store, reports } = setup();
    await seed(1, other);
    const { sourceKey } = await source();
    const { id, revision } = (await list(sourceKey)).entries[0];
    focus(chapter);
    const old = { action: 'delete' as const, sourceKey, id, revision };
    expect(await ask(old)).toMatchObject({ kind: 'changed' });
    focus(other);
    const fresh = await source();
    expect(fresh.sourceKey).not.toBe(sourceKey);
    expect(await ask(old)).toMatchObject({ kind: 'changed' });
    await list(fresh.sourceKey);
    reports.workspaceChanged();
    expect(await ask({ ...old, sourceKey: fresh.sourceKey })).toMatchObject({ kind: 'changed' });
    expect((await store.list(store.address(other)!))?.entries).toHaveLength(1);
  });

  it('requires a listed id and exact observed bytes for Open and Delete', async () => {
    const { seed, source, list, ask, fileSystem, store } = setup();
    await seed(1);
    const { sourceKey } = await source(sourceUri);
    const { id, revision } = (await store.list(store.address(chapter)!))!.entries[0];
    const open = { action: 'open' as const, sourceKey, id, revision };
    expect(await ask(open)).toMatchObject({ kind: 'changed' });
    await list(sourceKey);
    expect(await ask({ ...open, id: '../escape' })).toMatchObject({ kind: 'changed' });
    expect(await ask({ ...open, action: 'delete', revision: 'b'.repeat(64) })).toMatchObject({ kind: 'changed' });
    const name = [...fileSystem.files.keys()].find(file => file.endsWith(id + '.json'))!;
    const old = fileSystem.json(name) as object;
    fileSystem.setJson(name, { ...old, markdown: 'A different report' });
    expect(await ask(open)).toMatchObject({ kind: 'record-changed', action: 'open', sourceKey });
    expect(await ask({ ...open, action: 'delete' })).toMatchObject({ kind: 'record-changed', action: 'delete', sourceKey });
    expect(fileSystem.json(name)).toMatchObject({ markdown: 'A different report' });
  });

  it('reports no source separately from no reports, refuses stale paths and detaches listeners', async () => {
    const { ask, focus, source, handler, dispose, post, reports, issued } = setup();
    expect(await source()).toMatchObject({ displayPath: 'pepper.md', total: 0 });
    for (const uri of ['file:///outside.md', 'file:///novel/dir/../tea.md', 'untitled:tea.md']) {
      expect(await ask({ action: 'source', excerptRef: uri ? issued(uri) : undefined })).toMatchObject({ kind: 'unavailable' });
    }
    focus();
    expect(await ask({ action: 'source' })).toMatchObject({ kind: 'unavailable' });
    handler.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    post.mockClear();
    reports.workspaceChanged();
    expect(post).not.toHaveBeenCalled();
  });

  it('drops an older source reply that finishes after an explicit file selection', async () => {
    const { reports, ask, source, post } = setup();
    const delayed = await reports.browserSource(pathToFileURL(other).href);
    let finish!: () => void;
    jest.spyOn(reports, 'browserSource').mockImplementationOnce(() =>
      new Promise(resolve => { finish = () => resolve(delayed); }));
    const first = ask({ action: 'source' });
    await source(sourceUri);
    finish();
    await first;
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0].payload).toMatchObject({ kind: 'source', displayPath: 'tea.md' });
  });

  const saveAfterSnapshot = async (reports: SavedReports, uri: string, time: number) =>
    reports.completed(await reports.assistant('fresh', { uri, displayPath: 'ignored' }, text), {
      toolName: 'Fresh', content: markdown, timestamp: new Date(time), replySource: 'provider',
      model: { scope: 'assistant', requestedModelId: 'reader', servedModelIds: ['reader'] }
    });

  it('coalesces matching saves after the initial count snapshot before issuing one source key', async () => {
    const { source, reports, post, list } = setup();
    const read = reports.browserSource.bind(reports);
    const lookup = jest.spyOn(reports, 'browserSource').mockImplementationOnce(async uri => {
      const first = await read(uri);
      expect(first?.total).toBe(0);
      for (const time of [1, 2]) {
        await saveAfterSnapshot(reports, uri, time);
      }
      return first;
    });
    const bound = await source(sourceUri);
    expect(bound).toMatchObject({ displayPath: 'tea.md', total: 2 });
    expect(lookup.mock.calls.map(([uri]) => uri)).toEqual([sourceUri, sourceUri]);
    expect(post).toHaveBeenCalledTimes(1);
    expect((await list(bound.sourceKey, true)).entries).toHaveLength(2);
  });

  it('drops a superseded count refresh without opening or retargeting the previous file', async () => {
    const { source, reports, post, ask, issued, list, seed } = setup();
    await seed(1);
    const { sourceKey } = await source(sourceUri);
    const { id, revision } = (await list(sourceKey)).entries[0];
    post.mockClear();
    const read = reports.browserSource.bind(reports);
    const lookup = jest.spyOn(reports, 'browserSource').mockImplementationOnce(async uri => {
      const first = await read(uri);
      await saveAfterSnapshot(reports, uri, 2);
      return first;
    }).mockImplementationOnce(async uri => {
      const refreshed = await read(uri);
      await source();
      return refreshed;
    });
    const open = jest.spyOn(reports, 'open');
    await ask({ action: 'source', excerptRef: issued(sourceUri) });
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0].payload).toMatchObject({ kind: 'source', displayPath: 'pepper.md', total: 0 });
    expect(await ask({ action: 'open', sourceKey, id, revision })).toMatchObject({ kind: 'changed' });
    expect(open).not.toHaveBeenCalled();
  });

  it('repeats the lookup when another surface deletes a report of the same file mid-lookup (PR #504 review)', async () => {
    const { source, reports, store, seed } = setup();
    await seed(1);
    const read = reports.browserSource.bind(reports);
    const lookup = jest.spyOn(reports, 'browserSource').mockImplementationOnce(async uri => {
      const first = await read(uri);
      expect(first?.total).toBe(1);
      const [entry] = (await reports.list(chapter))!.entries;
      const workshopTab = {};
      expect(await reports.deleteAt(store.address(chapter)!, entry.id, entry.revision, () => true, workshopTab)).toBe(true);
      return first;
    });
    expect(await source(sourceUri)).toMatchObject({ displayPath: 'tea.md', total: 0 });
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('says how a save during the lookup went, since no refresh is sent for it', async () => {
    const { source, reports, store } = setup();
    const during = (land: (uri: string) => Promise<unknown>) => {
      const read = reports.browserSource.bind(reports);
      jest.spyOn(reports, 'browserSource').mockImplementationOnce(async uri => {
        const first = await read(uri);
        await land(uri);
        return first;
      });
    };
    during(uri => saveAfterSnapshot(reports, uri, 1));
    expect(await source(sourceUri)).toMatchObject({ kind: 'source', lastSave: 'saved' });
    during(async uri => {
      jest.spyOn(store, 'save').mockResolvedValueOnce({ kind: 'failed' });
      await saveAfterSnapshot(reports, uri, 1).catch(() => undefined);
    });
    expect(await source(sourceUri)).toMatchObject({ kind: 'source', lastSave: 'save-failed' });
    expect(await source(sourceUri)).not.toHaveProperty('lastSave');
  });

  it('does not repeat a lookup for a concurrent save on another source', async () => {
    const { source, reports, post } = setup();
    const read = reports.browserSource.bind(reports);
    const lookup = jest.spyOn(reports, 'browserSource').mockImplementationOnce(async uri => {
      const first = await read(uri);
      await saveAfterSnapshot(reports, pathToFileURL(other).href, 1);
      return first;
    });
    expect(await source(sourceUri)).toMatchObject({ displayPath: 'tea.md', total: 0 });
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('refreshes only the bound file after a background save or a failure', async () => {
    const { source, reports, post, store } = setup();
    const { sourceKey } = await source(sourceUri);
    post.mockClear();
    const completed = async (uri: string) => reports.completed(await reports.assistant('fresh', { uri, displayPath: 'ignored' }, text), {
      toolName: 'Fresh', content: markdown, timestamp: new Date(1000), replySource: 'provider',
      model: { scope: 'assistant', requestedModelId: 'reader', servedModelIds: ['reader'] }
    });
    await completed(pathToFileURL(other).href);
    expect(post).not.toHaveBeenCalled();
    await completed(sourceUri);
    jest.spyOn(store, 'save').mockResolvedValueOnce({ kind: 'failed' });
    await completed(sourceUri);
    expect(post.mock.calls.map(([message]) => message.payload)).toEqual([
      { kind: 'refresh', reason: 'saved', sourceKey },
      { kind: 'refresh', reason: 'save-failed', sourceKey }
    ]);
  });

  it('refuses a file that disappears after the initial bind on every action', async () => {
    const { seed, source, list, fileSystem, ask, store } = setup();
    await seed(1);
    const { sourceKey } = await source(sourceUri);
    const { id, revision } = (await list(sourceKey)).entries[0];
    fileSystem.files.delete(chapter);
    expect(await ask({ action: 'open', sourceKey, id, revision })).toMatchObject({ kind: 'changed' });
    expect(await ask({ action: 'delete', sourceKey, id, revision })).toMatchObject({ kind: 'changed' });
    expect(await ask({ action: 'list', sourceKey, page: 1, all: false })).toMatchObject({ kind: 'changed' });
    expect((await store.list(store.address(chapter)!))?.entries).toHaveLength(1);
  });

  it('never accepts an old URI payload, an expired reference or a label in place of a host handoff', async () => {
    const { ask, issued, reports } = setup();
    const excerptRef = issued(sourceUri);
    reports.workspaceChanged();
    for (const reference of [excerptRef, 'tea.md', sourceUri, null]) {
      expect(await ask({ action: 'source', excerptRef: reference })).toMatchObject({ kind: 'unavailable' });
    }
    expect(await ask({ action: 'source', sourceUri } as SavedReportsAction)).toMatchObject({ kind: 'unavailable' });
  });

  it('finds the remembered file again after a restart forgets every reference', async () => {
    const before = setup();
    const forgotten = before.issued(sourceUri);
    const { seed, ask, list, fileSystem, post } = setup();
    await seed(1);
    expect(await ask({ action: 'source', excerptRef: forgotten })).toMatchObject({ kind: 'unavailable' });
    // An excerpt kept from a version without references has none at all.
    for (const excerptRef of [forgotten, null]) {
      const found = await ask({ action: 'source', excerptRef, excerptUri: sourceUri });
      expect(found).toMatchObject({ kind: 'source', displayPath: 'tea.md', total: 1 });
      if (found.kind === 'source') { expect((await list(found.sourceKey)).entries).toHaveLength(1); }
    }
    expect(JSON.stringify(post.mock.calls)).not.toMatch(/\/novel|file:/);
    fileSystem.files.delete(chapter);
    expect(await ask({ action: 'source', excerptRef: forgotten, excerptUri: sourceUri })).toMatchObject({ kind: 'unavailable' });
  });

  it('takes a remembered file only as a claim: a live reference wins, and nothing outside the open folder answers', async () => {
    const { ask, issued, fileSystem } = setup();
    fileSystem.dirs.add('/holiday');
    fileSystem.files.set('/holiday/tea.md', Buffer.from(text));
    expect(await ask({ action: 'source', excerptRef: issued(sourceUri), excerptUri: pathToFileURL(other).href }))
      .toMatchObject({ kind: 'source', displayPath: 'tea.md' });
    for (const excerptUri of ['file:///holiday/tea.md', 'file:///novel/../holiday/tea.md', 'file:///novel/%2e%2e/holiday/tea.md',
      'file:///novel', '/novel/tea.md', 'tea.md', 'https://novel/tea.md', '', 7 as unknown as string]) {
      expect(await ask({ action: 'source', excerptRef: null, excerptUri })).toMatchObject({ kind: 'unavailable' });
    }
    // With no excerpt the active editor is the source, whatever else the request names.
    expect(await ask({ action: 'source', excerptUri: sourceUri })).toMatchObject({ kind: 'source', displayPath: 'pepper.md' });
  });

  it('takes a remembered file without a workspace only while it is the active editor', async () => {
    const { ask, focus } = setup([]);
    const remembered: SavedReportsAction = { action: 'source', excerptRef: null, excerptUri: sourceUri };
    expect(await ask(remembered)).toMatchObject({ kind: 'unavailable' });
    focus(chapter);
    expect(await ask(remembered)).toMatchObject({ kind: 'source', displayPath: 'tea.md' });
  });

  it('says whether analyses are saved, and a change or a press on the setting leaves the binding alone', async () => {
    const { handler, settings, shell, source, list, ask, post } = setup();
    const { sourceKey, savesAutomatically } = await source(sourceUri);
    expect(savesAutomatically).toBe(true);
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    handler.savingChanged();
    expect(post.mock.calls.at(-1)![0].payload).toEqual({ kind: 'saving', savesAutomatically: false });
    const open = jest.spyOn(shell, 'openSetting');
    expect(await ask({ action: 'open-setting' })).toBeUndefined();
    expect(open).toHaveBeenCalledTimes(1);
    expect((await list(sourceKey)).savesAutomatically).toBe(false);
    expect((await source(sourceUri)).savesAutomatically).toBe(false);
  });

  it('keeps namesake rootless selections separate with no URI or storage key in either direction', async () => {
    const { seed, focus, source, list, post, ask, sent, fileSystem, store, issued } = setup([]);
    const namesake = '/holiday/tea.md';
    fileSystem.dirs.add('/holiday');
    fileSystem.files.set(namesake, Buffer.from(text));
    const keyOf = (name: string) => {
      const address = store.address(name)!;
      if (address.kind !== 'session') { throw new Error('Expected a session'); }
      return address.key;
    };
    const keys = [keyOf(chapter), keyOf(namesake)];
    expect(keys[0]).not.toBe(keys[1]);
    focus(chapter);
    await seed(1);
    const first = await source(sourceUri);
    const original = (await list(first.sourceKey)).entries[0];
    focus(namesake);
    await seed(2, namesake);
    expect(await ask({ action: 'source', excerptRef: issued(sourceUri) })).toMatchObject({ kind: 'unavailable' });
    const { sourceKey } = await source(pathToFileURL(namesake).href);
    const row = (await list(sourceKey)).entries[0];
    const old = { id: original.id, revision: original.revision, sourceKey };
    expect(await ask({ action: 'open', ...old })).toMatchObject({ kind: 'changed' });
    expect(await ask({ action: 'delete', ...old })).toMatchObject({ kind: 'changed' });
    const selected = { id: row.id, revision: row.revision, sourceKey };
    expect(await ask({ action: 'open', ...selected })).toMatchObject({ kind: 'open' });
    expect(await ask({ action: 'delete', ...selected })).toMatchObject({ kind: 'deleted' });
    expect((await list(sourceKey)).total).toBe(0);
    focus(chapter);
    expect((await source(sourceUri)).total).toBe(1);
    const wire = JSON.stringify([sent, post.mock.calls]);
    expect(wire).not.toMatch(/file:|\/novel|\/holiday|sourceUri/);
    for (const key of keys) { expect(wire).not.toContain(key); }
    expect(fileSystem.files.size).toBe(3);
  });

  it('keeps a rootless editor session local and private', async () => {
    const { seed, focus, source, list } = setup([]);
    focus(chapter);
    await seed(1);
    const item = await source();
    const page = await list(item.sourceKey);
    expect(item).toMatchObject({ durability: 'session', total: 1 });
    expect(JSON.stringify([item, page])).not.toMatch(/\/novel|file:|relativePath/);
  });
});
