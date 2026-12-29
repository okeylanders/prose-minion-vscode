import { noReplyAtCeilingNotice } from '@shared/constants/agentRunTruncation';
import { gzipSync } from 'node:zlib';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { CadenceService } from '@services/measurement/CadenceService';
import { pathToFileURL } from 'node:url';
import { MessageType, type WorkshopExcerpt, type WorkshopToolId } from '@messages';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';
import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import { AnalysisHandler } from '@/application/handlers/domain/AnalysisHandler';
import { SavedReports, reportNotSavedReason, type ReportAttempt, type ReportCapture, type ReportStandings } from '@/application/services/savedReports/SavedReports';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { reportDigest } from '@/infrastructure/storage/SavedReportCodec';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';

const path = '/novel/Alice.md';
const uri = pathToFileURL(path).toString();
const text = 'Alice read.\r\nThen she paused.';
const source = { uri, displayPath: 'the label is not an identity', startLine: 1, endLine: 2 };
const reply: AnalysisResult = {
  toolName: 'a display name', content: 'A measured pause.', timestamp: new Date('2026-12-15T12:00:00Z'),
  model: { scope: 'assistant', requestedModelId: 'requested', servedModelIds: ['served'] },
  replySource: 'provider', usage: { promptTokens: 11, completionTokens: 3, totalTokens: 14, costUsd: 0 }
};
const excerpt: WorkshopExcerpt = {
  source: { kind: 'file', sourceUri: uri, relativePath: 'Alice.md' }, text, version: 1, pinnedAt: 7
};

function setup(roots = ['/novel'], snapshots?: CadenceSnapshots) {
  const settings = createFakeSettings();
  const workspace = createFakeWorkspace({ workspaceFolders: () => roots.map(root => ({ name: 'novel', path: root })) });
  const fileSystem = new SavedReportFileSystem();
  const write = (value: string) => { fileSystem.files.set(path, new TextEncoder().encode(value)); };
  write(text);
  const editor = createFakeEditorContext({ currentFile: () => ({ fsPath: path, uriString: uri }) });
  const shell = createFakeShellService({
    showInformationMessage: jest.fn().mockResolvedValue(undefined), showWarningMessage: jest.fn().mockResolvedValue(undefined)
  });
  const live = jest.fn<{ text: string } | 'too-large' | undefined, [string, number]>().mockReturnValue(undefined);
  const store = new SavedReportStore(fileSystem, workspace, { appendLine: jest.fn() });
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const reports = new SavedReports(store, { editor, fileSystem, shell, settings, workspace, log }, live);
  const send = jest.fn().mockResolvedValue(undefined);
  const run = jest.fn().mockResolvedValue(reply);
  const assistant = { addStatusListener: () => () => undefined, analyzeDialogue: run, analyzeProse: run, analyzeWritingTools: run };
  const handler = new AnalysisHandler(assistant as unknown as AssistantToolService, send, settings, snapshots, reports);
  const analyze = (id: WorkshopToolId) => {
    const base = { source: 'webview.analysis.tab' as const, payload: { text, excerptSource: source }, timestamp: 10 };
    switch (id) {
      case 'dialogue': return handler.handleAnalyzeDialogue({ ...base, type: MessageType.ANALYZE_DIALOGUE });
      case 'prose': return handler.handleAnalyzeProse({ ...base, type: MessageType.ANALYZE_PROSE });
      default: return handler.handleAnalyzeWritingTools({ ...base, type: MessageType.ANALYZE_WRITING_TOOLS, payload: { ...base.payload, focus: id } });
    }
  };
  return { reports, analyze, fileSystem, run, live, settings, shell, send, write, handler, editor, log };
}

/** A capture that can become a report. */
function kept(attempt: ReportAttempt): ReportCapture {
  if ('notSaved' in attempt) { throw new Error(attempt.notSaved); }
  return attempt;
}

describe('file report provenance and adoption', () => {
  it('counts without opening a manuscript and checks all versions against one saved snapshot per read', async () => {
    const { analyze, reports, fileSystem, write } = setup();
    await analyze('fresh');
    await analyze('fresh');
    const rows = (await reports.list(path, true))!.entries;
    const read = jest.spyOn(fileSystem, 'readFile');
    expect(await reports.count(path)).toBe(2);
    const manuscriptReads = () => read.mock.calls.filter(([file]) => file === path).length;
    expect(manuscriptReads()).toBe(0);
    const standings: ReportStandings = new Map();
    expect((await reports.open(path, rows[0].id, standings))?.standing).toBe('current');
    write('The text changed.');
    expect((await reports.open(path, rows[1].id, standings))?.standing).toBe('current');
    expect(manuscriptReads()).toBe(1);
    expect((await reports.open(path, rows[1].id))?.standing).toBe('earlier');
    expect(manuscriptReads()).toBe(2);
    const version = reports.workspaceVersion;
    reports.workspaceChanged();
    expect(reports.workspaceVersion).toBeGreaterThan(version);
  });

  it('gives the newest report of one tool on exactly one text, whatever the file holds now', async () => {
    const { analyze, reports, write, run } = setup();
    await analyze('scansion');
    run.mockResolvedValue({ ...reply, content: 'A later reading.', timestamp: new Date('2026-12-16T12:00:00Z') });
    await analyze('scansion');
    await analyze('prose');
    write('The text changed.');
    expect(await reports.newestOn(uri, 'scansion', text)).toBe('A later reading.');
    expect(await reports.newestOn(uri, 'scansion', `${text} `)).toBeUndefined();
    expect(await reports.newestOn(uri, 'dialogue', text)).toBeUndefined();
    expect(await reports.newestOn('untitled:Untitled-1', 'scansion', text)).toBeUndefined();
  });

  it('saves each catalog id once across all three Assistant paths and retains both UI messages', async () => {
    const { analyze, reports, send } = setup();
    await Promise.all(WORKSHOP_TOOL_CATALOG.map(tool => analyze(tool.id)));
    const listing = (await reports.list(path))!;
    expect(listing.total).toBe(WORKSHOP_TOOL_CATALOG.length);
    expect(listing.entries.map(row => row.toolId).sort()).toEqual(WORKSHOP_TOOL_CATALOG.map(tool => tool.id).sort());
    expect(listing.entries.every(row => row.origin === 'assistant' && row.standing === 'current')).toBe(true);
    for (const type of [MessageType.ANALYSIS_RESULT, MessageType.STREAM_COMPLETE]) {
      expect(send.mock.calls.filter(([message]) => message.type === type)).toHaveLength(WORKSHOP_TOOL_CATALOG.length);
    }
    const row = (await reports.open(path, listing.entries[0].id))!;
    expect(row.report).toMatchObject({ model: { requestedModelId: 'requested', servedModelIds: ['served'] },
      markdown: reply.content, usage: { promptTokens: 11, totalTokens: 14 }, costUsd: 0 });
  });

  it('runs Scansion by held Cadence id and associates the original occurrence without sending a URI', async () => {
    const snapshots = new CadenceSnapshots({
      cadenceFileMetadata: () => undefined,
      captureCadenceSource: () => ({
        text: 'Tea.', startUtf16: 5, endUtf16: 9, startLine: 1, endLine: 1, uriString: uri,
        fileName: 'Alice.md', fileRevision: 'revision', version: 1, dispose: jest.fn(), reveal: jest.fn()
      })
    }, new CadenceService(async () => gzipSync('PM-CADENCE\t2\t2\nbush\t1:1:1:SH\ntea\t1:1:0:IY1\n'), () => ({})));
    const { handler, reports, write, run, send } = setup(['/novel'], snapshots);
    write('Tea. Tea.');
    const measured = await snapshots.measure('selection');
    if (measured.status !== 'measured') { throw new Error('Missing measurement'); }
    expect(JSON.stringify(measured.snapshot)).not.toContain(uri);
    await handler.handleCadenceScansionReport({ type: MessageType.CADENCE_SCANSION_REPORT, source: 'webview.analysis.tab',
      payload: { snapshotId: measured.snapshot.id }, timestamp: 1 });
    expect(JSON.stringify([send.mock.calls, run.mock.calls])).not.toContain(uri);
    expect((await reports.list(path))?.entries).toMatchObject([{ toolId: 'scansion', origin: 'assistant',
      selection: { startLine: 1, endLine: 1, startCharacter: 5, length: 4 } }]);
    snapshots.dispose();
  });

  it('preserves the exact dispatch digest across edits and defaults to the latest per tool', async () => {
    const { reports, run, analyze, write } = setup();
    run.mockImplementationOnce(async () => { write('Alice closed the book.'); return reply; });
    await analyze('fresh');
    const old = (await reports.list(path))!.entries[0];
    expect(old).toMatchObject({ sha256: reportDigest(text), standing: 'earlier' });
    write(text);
    run.mockResolvedValueOnce({ ...reply, timestamp: new Date(reply.timestamp.getTime() + 1000) });
    await analyze('fresh');
    const latest = (await reports.list(path))!;
    expect(latest.total).toBe(2);
    expect(latest.entries).toHaveLength(1);
    expect(latest.entries[0].id).not.toBe(old.id);
    expect((await reports.list(path, true))!.entries[1]).toEqual({ ...old, standing: 'current' });
    expect(await reports.delete(path, latest.entries[0].id, latest.entries[0].revision)).toBe(true);
    expect((await reports.list(path))?.entries[0].id).toBe(old.id);
  });

  it('verifies exact partial lines with CRLF and ignores changes outside the selected span', async () => {
    const { reports, write } = setup();
    const selection = 'read.\r\nThen';
    const captured = await reports.assistant('fresh', source, selection);
    expect(kept(captured).provenance.selection).toEqual({ startLine: 1, endLine: 2, startCharacter: 6, length: selection.length });
    await reports.completed(captured, reply);
    write('Alice read.\r\nThen the sky cleared.');
    expect((await reports.list(path))?.entries[0].standing).toBe('current');
    write('Alice read.\nThen the sky cleared.');
    expect((await reports.list(path))?.entries[0].standing).toBe('earlier');
    write('Alice read.\r\nWhen the sky cleared.');
    expect((await reports.list(path))?.entries[0].standing).toBe('earlier');
    write('Alice Alice');
    expect(await reports.assistant('fresh', { ...source, endLine: 1 }, 'Alice')).toHaveProperty('notSaved');
  });

  it('retains a select-all range while whole-file picks and configured paths track the complete file', async () => {
    const { reports, write, analyze } = setup();
    await analyze('fresh');
    await reports.completed(await reports.assistant('prose', { ...source, wholeFile: true }, text), reply);
    await reports.completed(await reports.workshop('dialogue', text, 'inherit', excerpt, { absolutePath: path }), reply);
    write(text + '\r\nAlice closed the book.');
    const rows = (await reports.list(path))!.entries;
    expect(rows.find(row => row.toolId === 'fresh')).toMatchObject({
      standing: 'current', selection: { startLine: 1, endLine: 2, startCharacter: 0, length: text.length }
    });
    for (const row of rows.filter(item => item.toolId !== 'fresh')) {
      expect(row).not.toHaveProperty('selection');
      expect(row.standing).toBe('earlier');
    }
  });

  it('skips an oversized saved file before asking for an open document, even for a short selection', async () => {
    const { reports, fileSystem, live } = setup();
    const stat = fileSystem.stat.bind(fileSystem);
    jest.spyOn(fileSystem, 'stat').mockImplementation(async file => {
      const result = await stat(file);
      return file === path ? { ...result, size: PROMPT_BUDGETS.fileExcerpt.bytes + 1 } : result;
    });
    expect(await reports.assistant('fresh', { ...source, endLine: 1 }, 'Alice')).toHaveProperty('notSaved');
    expect(live).not.toHaveBeenCalled();
    expect(fileSystem.readFileCalls).toEqual([]);
  });

  it('skips an oversized dirty buffer even if the small saved file matches the selection', async () => {
    const { reports, live } = setup();
    live.mockReturnValue('too-large');
    expect(await reports.assistant('fresh', { ...source, endLine: 1 }, 'Alice')).toHaveProperty('notSaved');
    expect(live).toHaveBeenCalledWith(uri, PROMPT_BUDGETS.fileExcerpt.bytes);
    expect(await reports.workshop('fresh', 'Alice', 'inherit', {
      ...excerpt, text: 'Alice', source: { kind: 'editor-selection', sourceUri: uri, relativePath: 'Alice.md', startLine: 1, endLine: 1 }
    })).toEqual({ notSaved: 'source-unavailable' });
  });

  it('verifies live unsaved text but compares it to the saved source on read', async () => {
    const { reports, live, write } = setup();
    live.mockReturnValue({ text: 'Alice read quickly.' });
    const captured = await reports.assistant('prose', { ...source, endLine: 1 }, 'quickly');
    await reports.completed(captured, reply);
    const row = (await reports.list(path))!.entries[0];
    expect(row.standing).toBe('unsaved');
    expect((await reports.open(path, row.id))?.standing).toBe('unsaved');
    write('Alice read quickly.');
    expect((await reports.open(path, row.id))?.standing).toBe('current');
  });

  it.each(['remote', 'linked', 'provider', 'volume'])('chooses %s once for every reader and keeps history in this window', async reason => {
    const { reports, fileSystem, shell, analyze } = setup();
    const capability = jest.fn(() => reason);
    Object.assign(fileSystem, { reportStorage: capability });
    if (reason === 'linked') { fileSystem.link = '/novel'; }
    expect(await reports.browserSource(uri)).toMatchObject({ total: 0, address: { kind: 'session', reason } });
    await Promise.all([analyze('fresh'), analyze('fresh')]);
    expect(await reports.count(path)).toBe(2);
    const listing = (await reports.list(path, true))!;
    expect(listing).toMatchObject({ durability: 'session', total: 2 });
    const row = listing.entries[0];
    expect((await reports.open(path, row.id))?.standing).toBe('current');
    expect(await reports.delete(path, row.id, row.revision)).toBe(true);
    expect(await reports.count(path)).toBe(1);
    expect(reports.durability).toBe('session');
    expect(capability).toHaveBeenCalledTimes(1);
    expect(shell.showInformationMessage).toHaveBeenCalledTimes(1);
    expect(shell.showWarningMessage).not.toHaveBeenCalled();
    expect(fileSystem.files.size).toBe(1);
    expect(fileSystem.dirs.size).toBe(1);
    const stale = await reports.assistant('fresh', source, text);
    reports.workspaceChanged();
    expect(await reports.completed(stale, reply)).toMatchObject({ kind: 'withdrawn' });
    expect(await reports.count(path)).toBe(0);
    expect(capability).toHaveBeenCalledTimes(2);
  });

  it('reads prior history with automatic saving disabled and leaves publication checks to a future writer', async () => {
    const { fileSystem, analyze, reports: firstWindow } = setup();
    await analyze('fresh');
    await firstWindow.shutDown();
    const settings = createFakeSettings();
    settings.getUserValue = jest.fn().mockReturnValue(false);
    const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'book', path: '/novel' }] });
    const capability = jest.fn((_root: string, allowed: boolean) => allowed ? 'project' : 'deferred');
    Object.assign(fileSystem, { reportStorage: capability });
    const store = new SavedReportStore(fileSystem, workspace, { appendLine: jest.fn() });
    const reports = new SavedReports(store, {
      workspace, fileSystem, settings, editor: createFakeEditorContext(), shell: createFakeShellService(),
      log: { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() }
    }, () => undefined);
    expect(await reports.assistant('prose', source, text)).toHaveProperty('notSaved');
    expect(capability).not.toHaveBeenCalled();
    expect(await reports.count(path)).toBe(1);
    const row = (await reports.list(path))!.entries[0];
    expect((await reports.open(path, row.id))?.standing).toBe('current');
    expect(capability.mock.calls).toEqual([['/novel', false]]);
    settings.getUserValue = jest.fn().mockReturnValue(true);
    expect(await reports.assistant('prose', source, text)).toBeDefined();
    expect(capability.mock.calls).toEqual([['/novel', false], ['/novel', true]]);
  });

  it('verifies a provider source with the original authority and never reads its namesake local file', async () => {
    const root = 'vscode-remote://wsl+novel/novel';
    const remote = root + '/Alice.md';
    const data = Buffer.from(text);
    const workspace = createFakeWorkspace({
      workspaceFolders: () => [{ name: 'book', path: '/novel', nonLocal: true, providerRoot: root }],
      reportSource: name => name === remote ? {
        uri: remote, root, relativePath: 'Alice.md', size: async () => data.byteLength, read: async () => data
      } : undefined
    });
    const fileSystem = new SavedReportFileSystem();
    const store = new SavedReportStore(fileSystem, workspace, { appendLine: jest.fn() });
    const reports = new SavedReports(store, {
      workspace, fileSystem, settings: createFakeSettings(), editor: createFakeEditorContext(), shell: createFakeShellService(),
      log: { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() }
    }, () => undefined);
    const capture = await reports.assistant('fresh', { ...source, uri: remote }, text);
    expect(await reports.completed(capture, reply)).toMatchObject({ kind: 'session' });
    expect(await reports.browserSource(remote)).toMatchObject({
      total: 1, address: { kind: 'session', reason: 'remote' }, displayPath: 'Alice.md'
    });
    expect(await reports.browserSource(uri)).toBeUndefined();
    expect(await reports.browserSource(remote.replace('wsl+novel', 'wsl+other'))).toBeUndefined();
    const row = (await reports.list(remote))!.entries[0];
    expect((await reports.open(remote, row.id))?.standing).toBe('current');
    expect(await reports.delete(remote, row.id, row.revision, () => true)).toBe(true);
    expect(fileSystem.readFileCalls).toHaveLength(0);
    expect(fileSystem.files.size).toBe(0);
  });

  it('refuses edited excerpts, aliases and ambiguity in the live editor while preserving a whole-file pick', async () => {
    const { reports, write, live, fileSystem } = setup();
    write('Alice read.');
    const range = { ...source, endLine: 1 };
    expect(await reports.assistant('fresh', { ...range, lineLayoutVerified: false }, 'Alice')).toHaveProperty('notSaved');
    for (const prefix of ['sub/../', 'sub/%2E%2e/', 'sub/%2e./', './', '../novel/', '%2f']) {
      expect(await reports.assistant('fresh', { ...range, uri: 'file:///novel/' + prefix + 'Alice.md' }, 'Alice')).toHaveProperty('notSaved');
    }
    expect(fileSystem.readFileCalls).toEqual([]);
    expect(kept(await reports.assistant('fresh', range, 'Alice')).provenance.selection).toMatchObject({ startCharacter: 0 });
    live.mockReturnValue({ text: 'Alice read. Alice read.' });
    expect(await reports.assistant('fresh', range, 'Alice')).toHaveProperty('notSaved');
    live.mockReturnValue({ text: 'Preface Alice read.' });
    const picker = await reports.assistant('fresh', { ...range, wholeFile: true }, 'Alice read.');
    expect(kept(picker).provenance).toEqual({ sha256: reportDigest('Alice read.') });
    expect(await reports.assistant('fresh', { ...range, wholeFile: true }, 'Alice')).toHaveProperty('notSaved');
  });

  it('requires a verified file and excludes supplied, manual, modified, prepended and sourceless input', async () => {
    const { reports, fileSystem } = setup();
    expect(await reports.assistant('fresh', undefined, text)).toHaveProperty('notSaved');
    expect(await reports.assistant('fresh', { ...source, uri: 'file:///outside.md' }, text)).toHaveProperty('notSaved');
    expect(await reports.assistant('fresh', { ...source, uri: 'untitled:Alice' }, text)).toHaveProperty('notSaved');
    expect(await reports.workshop('fresh', text, 'replace', excerpt)).toHaveProperty('notSaved');
    expect(await reports.workshop('fresh', text, 'prepend', excerpt)).toHaveProperty('notSaved');
    expect(await reports.workshop('fresh', text, 'inherit', { ...excerpt, source: { kind: 'manual' } })).toHaveProperty('notSaved');
    expect(await reports.workshop('fresh', 'Alice', 'inherit', excerpt)).toHaveProperty('notSaved');
    expect(fileSystem.readFileCalls).toEqual([]);
    expect(await reports.assistant('fresh', source, 'Alice read. Then she paused.')).toHaveProperty('notSaved');
  });

  it('charges no extra file read for a configured report and never falls back when its identity is absent', async () => {
    const { reports, fileSystem } = setup();
    expect(await reports.workshop('fresh', text, 'inherit', excerpt, {})).toHaveProperty('notSaved');
    const captured = await reports.workshop('fresh', text, 'inherit', excerpt, { absolutePath: path });
    await reports.completed(captured, reply);
    expect(fileSystem.readFileCalls).not.toContain(path);
    await reports.completed(await reports.workshop('prose', text, 'inherit', excerpt), reply);
    expect((await reports.list(path))!.entries.map(row => row.origin)).toEqual(['workshop', 'workshop']);
  });

  it('keeps reported counts when the engine leaves aggregate cache fields undefined', async () => {
    const { reports } = setup();
    const capture = await reports.assistant('prose', source, text);
    await reports.completed(capture, { ...reply, usage: {
      promptTokens: 9, completionTokens: 4, totalTokens: 13, requestCount: 2,
      cachedTokens: undefined, cacheWriteTokens: undefined, costUsd: undefined
    } });
    const saved = (await reports.list(path))?.entries[0];
    expect(saved?.usage).toEqual({ promptTokens: 9, completionTokens: 4, totalTokens: 13, requestCount: 2 });
    expect(saved).not.toHaveProperty('costUsd');
  });

  it('does not save a partial, failed, refused or cancelled result', async () => {
    const { reports, analyze, run, handler } = setup();
    const capture = await reports.assistant('prose', source, text);
    for (const invalid of [{ finishReason: 'length' }, { hostRefusal: true as const },
      { replySource: 'host-fallback' as const },
      // A reply that was all thinking: the host's line at the ceiling is never a report.
      { replySource: 'host-fallback' as const, finishReason: 'length', content: noReplyAtCeilingNotice({ outputTokens: 18_000, reasoningTokens: 18_000 }) }, { content: '' }, { model: undefined }]) {
      // Only a partial report is something the writer was due to have saved. The rest are the host's own words.
      expect(reportNotSavedReason(await reports.completed(capture, { ...reply, ...invalid })))
        .toBe('finishReason' in invalid && !('replySource' in invalid) ? 'result-incomplete' : undefined);
    }
    run.mockImplementationOnce(async () => { handler.dispose(); return reply; });
    await analyze('fresh');
    expect((await reports.list(path))?.total).toBe(0);
  });

  it.each(['assistant', 'workshop'])('excludes explicitly failed %s replies and omits partial cost sums', async origin => {
    const { reports } = setup();
    const capture = origin === 'assistant' ? await reports.assistant('fresh', source, text)
      : await reports.workshop('fresh', text, 'inherit', excerpt);
    for (const finishReason of ['content_filter', 'error', 'cancelled', 'tool_calls']) {
      expect(await reports.completed(capture, { ...reply, finishReason })).toEqual({ kind: 'not-saved', reason: 'result-incomplete' });
    }
    await reports.completed(capture, { ...reply, finishReason: 'stop',
      usage: { ...reply.usage!, requestCount: 2, costUsd: 0.02 },
      inferenceCalls: [{ purpose: 'reply', billedCostUsd: 0.02 }, { purpose: 'correction' }] });
    const listing = await reports.list(path);
    expect(listing?.total).toBe(1);
    expect(listing?.entries[0]).not.toHaveProperty('costUsd');
    expect(listing?.entries[0].usage?.requestCount).toBe(2);
    await reports.completed(capture, { ...reply, usage: { ...reply.usage!, requestCount: 2 },
      inferenceCalls: [{ purpose: 'reply', billedCostUsd: 0 }, { purpose: 'correction', billedCostUsd: 0 }] });
    expect((await reports.list(path, true))?.entries.some(entry => entry.costUsd === 0)).toBe(true);
  });

  it('honours a user opt-out even when workspace settings turn automatic reports on', async () => {
    const { reports, settings, fileSystem } = setup();
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', true);
    const capture = await reports.assistant('prose', source, text);
    settings.getUserValue = jest.fn().mockReturnValue(false);
    expect(await reports.assistant('prose', source, text)).toHaveProperty('notSaved');
    expect(await reports.workshop('fresh', text, 'inherit', excerpt, { absolutePath: path })).toHaveProperty('notSaved');
    expect(await reports.completed(capture, reply)).toEqual({ kind: 'withdrawn', reason: 'saving-off' });
    expect(fileSystem.files.size).toBe(1);
  });

  it('honours an opt-out at capture and a later one at commit', async () => {
    const { reports, settings, fileSystem } = setup();
    const capture = await reports.assistant('prose', source, text);
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    expect(await reports.completed(capture, reply)).toEqual({ kind: 'withdrawn', reason: 'saving-off' });
    expect(await reports.assistant('prose', source, text)).toHaveProperty('notSaved');
    expect(fileSystem.files.size).toBe(1);
  });

  it('logs one closed reason for each finished analysis it does not save, and nothing of the file or text', async () => {
    const { reports, settings, log, analyze, write } = setup();
    const lines = () => log.appendLine.mock.calls.map(([line]) => line);
    const line = (reason: string, origin = 'assistant') => `[SavedReports] origin=${origin} outcome=not-saved reason=${reason}`;
    await analyze('verbs-and-vitality');
    // The handler does not wait for its save; the queue does.
    expect((await reports.list(path))?.entries).toMatchObject([{ toolId: 'verbs-and-vitality' }]);
    expect(lines()).toEqual([]);
    const capture = await reports.assistant('restraint-and-resonance', source, text);
    await reports.completed(capture, { ...reply, finishReason: 'length' });
    await reports.assistant('prose', undefined, 'Pasted.');
    await reports.workshop('fresh', text, 'inherit', { ...excerpt, source: { kind: 'manual' } } as WorkshopExcerpt);
    write('A wholly different chapter.');
    await reports.assistant('prose', source, text);
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    await analyze('verbs-and-vitality');
    await reports.completed(capture, reply);
    expect(lines()).toEqual([line('result-incomplete'), line('no-source'), line('no-source', 'workshop'), line('text-mismatch'),
      line('saving-off'), line('saving-off')]);
    expect(lines().join()).not.toMatch(/Alice|novel|file:/);
  });

  it('gives the writer one reason per unsaved report, and none for text with no file or a host line', async () => {
    const { reports, analyze, send, write, run, fileSystem, settings } = setup();
    const said = async (attempt: ReportAttempt, result = reply) => reportNotSavedReason(await reports.completed(attempt, result));
    expect(await said(await reports.assistant('fresh', source, text))).toBeUndefined();
    expect(await said(await reports.assistant('fresh', undefined, 'Pasted.'))).toBeUndefined();
    expect(await said(await reports.workshop('fresh', text, 'replace', excerpt))).toBeUndefined();
    expect(await said(await reports.workshop('fresh', text, 'inherit', { ...excerpt, source: { kind: 'manual' } }))).toBeUndefined();
    expect(await said(await reports.assistant('fresh', { ...source, lineLayoutVerified: false }, text))).toBe('text-mismatch');
    expect(await said(await reports.workshop('fresh', text, 'inherit', { ...excerpt, truncation: { originalWords: 9, keptWords: 5 } } as never)))
      .toBe('excerpt-cut');
    // An untitled document has an address and no file.
    expect(await said(await reports.assistant('fresh', { ...source, uri: 'untitled:Untitled-1' }, text))).toBeUndefined();
    // A pin keeps a byte-order mark that reading the file drops.
    write('\uFEFF' + text);
    expect(await said(await reports.workshop('fresh', '\uFEFF' + text, 'inherit', { ...excerpt, text: '\uFEFF' + text }))).toBeUndefined();
    expect((await reports.list(path, true))?.entries.map(row => [row.origin, row.standing]).sort())
      .toEqual([['assistant', 'current'], ['workshop', 'current']]);
    write('Alice read on.');
    expect(await said(await reports.workshop('fresh', text, 'inherit', excerpt))).toBe('text-mismatch');
    expect(await said(await reports.assistant('fresh', { ...source, wholeFile: true }, text), { ...reply, hostRefusal: true })).toBeUndefined();

    // The handler sends the reason after the result, naming its run. A saved report sends nothing.
    await analyze('fresh');
    await new Promise(resolve => setTimeout(resolve, 0));
    const sent = send.mock.calls.map(([message]) => message);
    const { requestId } = sent.find(message => message.type === MessageType.STREAM_COMPLETE).payload;
    expect(sent.at(-1)).toMatchObject({ type: MessageType.ANALYSIS_REPORT_NOT_SAVED, payload: { requestId, reason: 'text-mismatch' } });
    fileSystem.files.delete(path);
    await analyze('fresh');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(send.mock.calls.at(-1)?.[0].payload.reason).toBe('source-unavailable');
    write(text);
    send.mockClear();
    await analyze('fresh');
    // The writer turned saving off, so no result repeats it.
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    await analyze('fresh');
    await reports.list(path);
    expect(run).toHaveBeenCalledTimes(4);
    expect(send.mock.calls.map(([message]) => message.type)).not.toContain(MessageType.ANALYSIS_REPORT_NOT_SAVED);
  });

  it('opens the setting, and names it when the host cannot', async () => {
    const { reports, shell } = setup();
    const open = jest.spyOn(shell, 'openSetting');
    await reports.openSavingSetting();
    expect(open).toHaveBeenCalledWith('proseMinion.reports.saveAutomatically');
    expect(shell.showWarningMessage).not.toHaveBeenCalled();
    open.mockRejectedValueOnce(new Error('no settings here'));
    await reports.openSavingSetting();
    expect(shell.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining('proseMinion.reports.saveAutomatically'));
  });

  it('keeps the original result when saving fails and tells the writer once', async () => {
    const { fileSystem, shell, analyze, send, reports } = setup();
    jest.spyOn(fileSystem, 'writeFile').mockRejectedValueOnce(new Error('Private Alice text'));
    await analyze('fresh');
    expect((await reports.list(path))?.total).toBe(0);
    expect(shell.showWarningMessage).toHaveBeenCalledWith('Couldn’t save this report. The result is still available.');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.ANALYSIS_RESULT,
      payload: expect.objectContaining({ result: reply.content }) }));
  });

  it('never retrieves selected text for rootless file authority, comparison or deletion', async () => {
    const { editor, reports, live } = setup([]);
    const selected = jest.spyOn(editor, 'currentSelection').mockImplementation(() => {
      throw new Error('A large editor selection must stay in the editor.');
    });
    const captured = await reports.assistant('fresh', { ...source, endLine: 1 }, 'Alice');
    expect(await reports.completed(captured, reply)).toMatchObject({ kind: 'session' });
    const row = (await reports.list(path))!.entries[0];
    expect((await reports.open(path, row.id))?.standing).toBe('current');
    expect(await reports.delete(path, row.id, row.revision)).toBe(true);
    live.mockReturnValue('too-large');
    expect(await reports.assistant('fresh', { ...source, endLine: 1 }, 'Alice')).toHaveProperty('notSaved');
    expect(selected).not.toHaveBeenCalled();
  });

  it('keeps rootless report ids private and never exposes the editor locator', async () => {
    const { reports, shell, fileSystem } = setup([]);
    await reports.completed(await reports.assistant('prose', source, text), reply);
    const listing = await reports.list(path);
    expect(listing).toMatchObject({ durability: 'session', total: 1 });
    expect(shell.showInformationMessage).toHaveBeenCalledWith(expect.stringContaining('Session only'));
    expect(JSON.stringify(listing)).not.toMatch(/Alice.md|novel|relativePath/);
    expect(fileSystem.files.size).toBe(1);
  });
});

describe('explicit whole-file batch capture', () => {
  it.each(['', '\uFEFF'])('checks the original bytes, prices normalized text and saves despite automatic opt-out (%p)', async bom => {
    const { reports, settings, write } = setup();
    await settings.updateWorkspace('proseMinion', 'reports.saveAutomatically', false);
    const raw = bom + text;
    write(raw);
    const pinned = { ...excerpt, text: raw, sourceFingerprint: reportDigest(raw) };
    expect(reports.batchPin(pinned)).toMatchObject({ file: path, label: 'Alice.md' });
    const source = await reports.batchSource(path, pinned);
    if (source === 'too-large') { throw new Error('expected a small source'); }
    expect(source.text).toBe(text);
    expect(source.provenance).toMatchObject({ sha256: reportDigest(text) });
    await reports.completed({ origin: 'batch', toolId: 'fresh', address: source.address, provenance: source.provenance }, reply);
    expect((await reports.list(path))?.entries).toMatchObject([{ origin: 'batch', standing: 'current' }]);
    write(text + ' Changed.');
    await expect(reports.batchSource(path, pinned)).rejects.toThrow('pin-changed');
    expect((await reports.list(path))?.entries[0].standing).toBe('earlier');
  });

  it('derives the visible pin label from its host URI, never a stale session label', () => {
    const pinned = { ...excerpt, source: { ...excerpt.source, relativePath: 'Public.md' }, sourceFingerprint: reportDigest(text) };
    expect(setup().reports.batchPin(pinned)?.label).toBe('Alice.md');
    expect(setup(['/novel', '/other']).reports.batchPin(pinned)?.label).toBe('novel/Alice.md');
    expect(setup([]).reports.batchPin(pinned)?.label).toBe('Alice.md');
    expect(setup(['/other']).reports.batchPin(pinned)).toBeUndefined();
  });

  it('reports a file over the byte bound without reading a prefix', async () => {
    const { reports, fileSystem, write } = setup();
    write('x'.repeat(PROMPT_BUDGETS.fileExcerpt.bytes + 1));
    const read = jest.spyOn(fileSystem, 'readFile');
    expect(await reports.batchSource(path)).toBe('too-large');
    expect(read).not.toHaveBeenCalled();
  });
});
