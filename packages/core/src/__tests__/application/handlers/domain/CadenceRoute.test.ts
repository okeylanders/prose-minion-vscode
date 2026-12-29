import { gzipSync } from 'node:zlib';
import { createFakeGlobalState, createFakeSettings, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { CadenceRoute } from '@/application/handlers/domain/CadenceRoute';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { CadenceService } from '@services/measurement/CadenceService';
import { workshopCadenceRows } from '@services/measurement/WorkshopMeasureCadenceRows';
import { MessageType, type CadenceExtensionToWebviewMessage, type WebviewToExtensionMessage } from '@messages';

function setup(readAloud?: ConstructorParameters<typeof CadenceRoute>[0]['readAloud']) {
  const key = 'cadence.pronunciations';
  const values: Record<string, unknown> = { [key]: { alice: 'AE1 L IH0 S' } };
  const writer = new CadencePronunciationWriter(createFakeSettings({}, values), createFakeWorkspace({
    workspaceFolders: () => [{ path: '/private/manuscript', name: 'Novel' }]
  }));
  const asset = jest.fn(async () => gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n'));
  const cadence = new CadenceService(asset, () => writer.readRaw());
  const reveal = jest.fn(async (_start: number, _end: number): Promise<boolean> => true);
  const dispose = jest.fn();
  let text: string | undefined = 'Quillaby’s tea.\r\nTea.';
  let version = 3;
  const cadenceFileMetadata = jest.fn(() => text === undefined ? undefined :
    { fileName: 'chapter.md', fileRevision: String(version) });
  const captureCadenceSource = jest.fn(() => text === undefined ? undefined : {
    text, uriString: 'file:///private/manuscript/chapter.md', version, fileRevision: String(version), fileName: 'chapter.md',
    startLine: 8, endLine: 9, startUtf16: 12, endUtf16: 12 + text.length, dispose, reveal
  });
  const snapshots = new CadenceSnapshots({ cadenceFileMetadata, captureCadenceSource }, cadence);
  const copyToClipboard = jest.fn(async (_text: string): Promise<void> => undefined);
  let changed: (() => void) | undefined;
  const unsubscribe = jest.fn(() => { changed = undefined; });
  const editor = { onDidChangeSelection: jest.fn((cb: () => void) => { changed = cb; return { dispose: unsubscribe }; }) };
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const router = new MessageRouter(log);
  const sent: CadenceExtensionToWebviewMessage['payload'][] = [];
  const route = new CadenceRoute({ snapshots, writer, editor, listen: { plan: jest.fn(), run: jest.fn() }, shell: { copyToClipboard }, readAloud }, async message => {
    sent.push((message as CadenceExtensionToWebviewMessage).payload);
  });
  route.registerRoutes(router);
  let sequence = 0;
  async function send(type: MessageType, fields: Record<string, unknown>) {
    const requestId = String(++sequence);
    await router.route({ type, source: 'webview.metrics', timestamp: Date.now(), payload: { ...fields, requestId } } as WebviewToExtensionMessage);
    const result = sent.find(payload => payload.requestId === requestId);
    if (!result) { throw new Error('Missing Cadence reply'); }
    return result;
  }
  async function measure(source = 'selection') {
    const result = await send(MessageType.CADENCE_MEASURE, { source });
    if (result.status !== 'measured') { throw new Error('Expected a measurement'); }
    return result;
  }
  async function open(snapshotId: string, target: Record<string, unknown>) {
    const result = await send(MessageType.CADENCE_EDIT_PRONUNCIATION, { snapshotId, intent: 'open', target });
    if (result.status !== 'editing') { throw new Error('Expected an open sheet'); }
    return result.sheet;
  }
  return { send, measure, open, snapshots, writer, asset, reveal, copyToClipboard, sent, router, log, route, unsubscribe, editor, captureCadenceSource, cadenceFileMetadata,
    values, key, setText: (value?: string) => { text = value; version++; }, changed: () => changed?.() };
}

const source = MessageType.CADENCE_SOURCE_REQUEST;
const edit = MessageType.CADENCE_EDIT_PRONUNCIATION;
const target = { kind: 'word', sentenceId: 'F1:S1', wordOrdinal: 1 };

describe('CadenceRoute', () => {
  afterEach(() => { jest.useRealTimers(); });
  it('updates the latest source preview on editor events without measuring or sending source text', async () => {
    jest.useFakeTimers();
    const h = setup();
    expect(h.editor.onDidChangeSelection).not.toHaveBeenCalled();
    const preview = await h.send(source, { source: 'selection' });
    expect(preview).toMatchObject({ status: 'ready', preview: { fileName: 'chapter.md', words: 3 } });
    expect(JSON.stringify(preview)).not.toMatch(/Quillaby|private/);
    const latest = await h.send(source, { source: 'file' });
    h.setText('Tea.');
    h.changed();
    h.changed();
    jest.runOnlyPendingTimers();
    expect(h.sent).toHaveLength(3);
    expect(h.sent[2]).toMatchObject({ requestId: latest.requestId, status: 'ready', source: 'file', preview: { choice: 'activeFile', label: 'chapter.md · the whole file' } });
    expect(h.asset).not.toHaveBeenCalled();
    h.setText('');
    expect(await h.send(source, { source: 'selection' })).toMatchObject({ reason: 'emptySelection' });
    h.setText(undefined);
    expect(await h.send(source, { source: 'file' })).toMatchObject({ reason: 'noEditor' });
    h.changed();
    h.route.dispose();
    jest.runOnlyPendingTimers();
    expect(h.unsubscribe).toHaveBeenCalledTimes(1);
    expect(h.sent).toHaveLength(5);
  });

  it('has the last measure priced again when a source change abandons a new one', async () => {
    const h = setup({ service: {} as never, choices: new ReadAloudChoices(createFakeSettings({}), createFakeGlobalState()),
      reports: { newestOn: async () => undefined, onChanged: () => () => {} }, host: { audioUrl: () => undefined, remote: false } });
    await h.send(source, { source: 'selection' });
    await h.measure();
    const chosen = () => h.sent.filter(payload => (payload as { kind?: string }).kind === 'rhythm');
    const late = h.send(MessageType.CADENCE_MEASURE, { source: 'selection' });
    expect(chosen()).toEqual([]);
    await h.send(source, { source: 'file' });
    expect(await late).toMatchObject({ status: 'superseded' });
    expect(chosen()).toHaveLength(1);
  });

  it('releases the hidden preview, cancels queued work, and ignores an obsolete cleanup after reopening', async () => {
    jest.useFakeTimers();
    const h = setup();
    const hide = (requestId: string) => h.router.route({ type: source, source: 'webview.metrics', timestamp: Date.now(),
      payload: { requestId, source: 'file', watch: false } });
    const initial = await h.send(source, { source: 'file' });
    h.changed();
    await hide(initial.requestId);
    expect(h.unsubscribe).toHaveBeenCalledTimes(1);
    h.setText('A large, changed manuscript.');
    h.changed();
    jest.runOnlyPendingTimers();
    expect(h.cadenceFileMetadata).toHaveBeenCalledTimes(1);
    expect(h.sent).toHaveLength(1);
    const reopened = await h.send(source, { source: 'file' });
    expect(reopened).toMatchObject({ status: 'ready', preview: { label: 'chapter.md · the whole file' } });
    expect(h.editor.onDidChangeSelection).toHaveBeenCalledTimes(2);
    await hide(initial.requestId);
    h.changed();
    jest.runOnlyPendingTimers();
    expect(h.sent).toHaveLength(2); // Same file revision since reopening.
    expect(h.cadenceFileMetadata).toHaveBeenCalledTimes(3);
    expect(h.captureCadenceSource).not.toHaveBeenCalled();
    await hide(reopened.requestId);
    h.route.dispose();
    expect(h.unsubscribe).toHaveBeenCalledTimes(2);
  });

  it('uses only metadata on caret moves in a large active file, then reads and counts it once on Measure', async () => {
    jest.useFakeTimers();
    const h = setup();
    h.setText('Tea '.repeat(100_000));
    const first = await h.send(source, { source: 'file' });
    if (first.status !== 'ready') { throw new Error('Missing active-file preview'); }
    expect(first.preview).toEqual({ choice: 'activeFile', fileName: 'chapter.md', label: 'chapter.md · the whole file',
      fileRevision: expect.any(String) });
    expect(JSON.stringify(first.preview)).not.toContain('private');
    for (let caret = 0; caret < 4; caret++) { h.changed(); jest.runOnlyPendingTimers(); }
    expect(h.sent).toHaveLength(1);
    expect(h.captureCadenceSource).not.toHaveBeenCalled();
    const pressed = await h.send(MessageType.CADENCE_MEASURE, { source: 'file' });
    expect(pressed).toMatchObject({ status: 'refused', reason: 'tooLong', source: {
      words: 100_000, bytes: 400_000, fileRevision: first.preview.fileRevision } });
    expect(h.captureCadenceSource).toHaveBeenCalledTimes(1);
    expect(h.asset).not.toHaveBeenCalled();
    h.setText('Tea.');
    h.changed(); jest.runOnlyPendingTimers();
    const edited = h.sent.at(-1)!;
    if (edited.status !== 'ready') { throw new Error('Missing edited active-file preview'); }
    expect(edited.preview.fileRevision).not.toBe(first.preview.fileRevision);
    expect(h.captureCadenceSource).toHaveBeenCalledTimes(1);
    h.route.dispose();
  });

  it('replies with the chosen source counts and distinct actionable refusals from the production scanner', async () => {
    const h = setup();
    h.setText(undefined);
    expect(await h.send(MessageType.CADENCE_MEASURE, { source: 'selection' })).toMatchObject({ reason: 'noEditor' });
    h.setText('');
    expect(await h.send(MessageType.CADENCE_MEASURE, { source: 'selection' })).toMatchObject({ reason: 'emptySelection' });
    const boundary = ' '.repeat(65532) + 'té.';
    h.setText(boundary + '!');
    for (const choice of ['file', 'selection']) {
      const over = await h.send(MessageType.CADENCE_MEASURE, { source: choice });
      expect(over).toMatchObject({ reason: 'tooLong', source: { words: 1, bytes: 65537 }, message: expect.stringContaining('64 KiB') });
    }
    expect(h.asset).not.toHaveBeenCalled();
    h.asset.mockRejectedValueOnce(new Error('secret phrase /private/manuscript/chapter.md'));
    h.setText('secret phrase.');
    expect(await h.send(MessageType.CADENCE_MEASURE, { source: 'file' })).toMatchObject({ reason: 'unavailable' });
    h.setText('…');
    expect(await h.send(MessageType.CADENCE_MEASURE, { source: 'file' })).toMatchObject({ reason: 'noSentences' });
    h.setText(boundary);
    expect((await h.measure('file')).snapshot.source.bytes).toBe(65536);
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toMatch(/private|secret|manuscript/);
  });

  it('copies the held table and reveals its exact sentence even when client fields claim another source or range', async () => {
    const h = setup();
    const { snapshot } = await h.measure();
    const original = h.snapshots.lookup(snapshot.id)!;
    h.setText('A different chapter.');
    const forged = { text: 'injected', uriString: '/private/injected', start: 0, end: 0 };
    expect(await h.send(MessageType.CADENCE_COPY, { snapshotId: snapshot.id, ...forged })).toMatchObject({ status: 'copied' });
    expect(h.copyToClipboard).toHaveBeenCalledWith(workshopCadenceRows(original.text, original.sentences).join('\n'));
    expect(await h.send(MessageType.CADENCE_SHOW_SENTENCE, { snapshotId: snapshot.id, sentenceId: 'F1:S2', ...forged })).toMatchObject({ status: 'revealed' });
    expect(h.reveal).toHaveBeenCalledWith(original.sentences[1].start, original.sentences[1].end);
    h.reveal.mockResolvedValueOnce(false);
    expect(await h.send(MessageType.CADENCE_SHOW_SENTENCE, { snapshotId: snapshot.id, sentenceId: 'F1:S2' })).toMatchObject({ reason: 'changed' });
    expect(await h.send(MessageType.CADENCE_SHOW_SENTENCE, { snapshotId: snapshot.id, sentenceId: 'F2:S2' })).toMatchObject({ reason: 'expired' });
    expect(await h.send(MessageType.CADENCE_COPY, { snapshotId: 'forged' })).toMatchObject({ reason: 'expired' });
    h.copyToClipboard.mockRejectedValueOnce(new Error('/private/manuscript: draft'));
    expect(await h.send(MessageType.CADENCE_COPY, { snapshotId: snapshot.id })).toMatchObject({ reason: 'copyFailed' });
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toMatch(/private|injected|draft|Quillaby/);
  });

  it('opens a host-resolved word, preserves an unrelated concurrent edit, and saves, remeasures and removes using held identities', async () => {
    const h = setup();
    const first = await h.measure();
    const id = first.snapshot.id;
    const sheet = await h.open(id, { ...target, word: 'forged', secret: '/private/fake' });
    expect(sheet).toMatchObject({ target, word: 'Quillaby', spelling: 'Quillaby’s', canRemove: false });
    expect(JSON.stringify(sheet)).not.toMatch(/forged|private/);
    h.setText('A different chapter.');
    h.values[h.key] = { ...(h.writer.readRaw() as object), dinah: '1' };
    const saved = await h.send(edit, { snapshotId: id, intent: 'save', editId: sheet.editId, word: 'forged', pattern: '1 0 0' });
    if (saved.status !== 'saved') { throw new Error('Save failed'); }
    expect(saved.target).toEqual(target);
    expect(saved.snapshot.textIdentity).toBe(first.snapshot.textIdentity);
    expect(saved.snapshot.id).not.toBe(id);
    expect(saved.snapshot.sentences[0].words[0]).toMatchObject({ spelling: 'Quillaby’s', stress: '100', origin: 'project' });
    expect(h.writer.readRaw()).toEqual({ alice: 'AE1 L IH0 S', dinah: '1', [sheet.word]: '1 0 0' });
    const added = saved.project.entries.find(entry => entry.word === 'Quillaby')!;
    expect(added.entryId).not.toBe(added.word);
    expect(saved.project.entries[0].entryId).toBe(first.project.entries[0].entryId);
    expect(await h.send(edit, { snapshotId: id, intent: 'save', editId: sheet.editId, pattern: '2' })).toMatchObject({ reason: 'expired' });
    const current = saved.snapshot.id;
    const entry = { kind: 'entry', entryId: added.entryId };
    expect(await h.send(edit, { snapshotId: id, intent: 'open', target: entry })).toMatchObject({ reason: 'expired' });
    const listSheet = await h.open(current, entry);
    expect(listSheet).toMatchObject({ word: 'Quillaby', stress: '100', canRemove: true });
    const removed = await h.send(edit, { snapshotId: current, intent: 'remove', editId: listSheet.editId });
    expect(removed).toMatchObject({ status: 'removed', target: entry, snapshot: { textIdentity: first.snapshot.textIdentity } });
    expect(h.writer.readRaw()).toEqual({ alice: 'AE1 L IH0 S', dinah: '1' });
    expect(JSON.stringify(h.log.appendLine.mock.calls)).not.toMatch(/Quillaby|private/);
  });

  it.each(['save', 'remove'] as const)('retries a thrown %s with the same sheet until the workspace write succeeds', async intent => {
    const h = setup();
    const { snapshot, project } = await h.measure();
    const sheet = await h.open(snapshot.id, { kind: 'entry', entryId: project.entries[0].entryId });
    const write = intent === 'save' ? jest.spyOn(h.writer, 'save') : jest.spyOn(h.writer, 'remove');
    write.mockRejectedValueOnce(new Error('/private/workspace/settings'));
    const command = { intent, snapshotId: snapshot.id, editId: sheet.editId, pattern: '0 1' };
    const refused = await h.send(edit, command);
    expect(refused).toMatchObject({ status: 'refused', reason: 'writeFailed' });
    expect(JSON.stringify(refused)).not.toContain('/private');
    expect(h.writer.readRaw()).toEqual({ alice: 'AE1 L IH0 S' });
    expect(await h.send(edit, command)).toMatchObject({ status: intent === 'save' ? 'saved' : 'removed' });
    expect(h.writer.readRaw()).toEqual(intent === 'save' ? { alice: 'AE0 L IH1 S' } : {});
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('keeps a replacement sheet when the old sheet’s write rejects later', async () => {
    const h = setup();
    const { snapshot, project } = await h.measure();
    const old = await h.open(snapshot.id, target);
    let reject!: (error: Error) => void;
    let started!: () => void;
    const waiting = new Promise<void>(resolve => { started = resolve; });
    jest.spyOn(h.writer, 'save').mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; started(); }));
    const oldCommand = { intent: 'save', snapshotId: snapshot.id, editId: old.editId, pattern: '0 1' };
    const failed = h.send(edit, oldCommand);
    await waiting;
    const replacement = await h.open(snapshot.id, { kind: 'entry', entryId: project.entries[0].entryId });
    reject(new Error('Write aborted'));
    expect(await failed).toMatchObject({ status: 'superseded' });
    expect(await h.send(edit, oldCommand)).toMatchObject({ status: 'refused', reason: 'expired' });
    expect(await h.send(edit, { ...oldCommand, editId: replacement.editId })).toMatchObject({ status: 'saved' });
    expect(h.writer.readRaw()).toEqual({ alice: 'AE0 L IH1 S' });
  });

  it('expires a failed write when its original snapshot has left the window', async () => {
    const h = setup();
    const { snapshot } = await h.measure();
    const sheet = await h.open(snapshot.id, target);
    const save = jest.spyOn(h.writer, 'save').mockImplementationOnce(() => {
      h.snapshots.dispose();
      throw new Error('Write aborted');
    });
    const command = { intent: 'save', snapshotId: snapshot.id, editId: sheet.editId, pattern: '1' };
    expect(await h.send(edit, command)).toMatchObject({ status: 'refused', reason: 'expired' });
    expect(await h.send(edit, command)).toMatchObject({ status: 'refused', reason: 'expired' });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('preserves the sibilant possessive beat when only the base word’s ARPABET stress changes', async () => {
    const h = setup();
    const name = 'Bess';
    h.values[h.key] = { [name]: 'B EH1 S' };
    h.setText('Bess’s tea.');
    const { snapshot } = await h.measure();
    const sheet = await h.open(snapshot.id, target);
    expect(sheet).toMatchObject({ word: 'Bess', spelling: 'Bess’s', stress: '1', hasPhonemes: true });
    const saved = await h.send(edit, { intent: 'save', snapshotId: snapshot.id, editId: sheet.editId, pattern: '2' });
    expect(saved).toMatchObject({ status: 'saved', snapshot: { sentences: [expect.objectContaining({
      words: [expect.objectContaining({ spelling: 'Bess’s', stress: '20' }), expect.anything()]
    })] } });
    expect(h.writer.readRaw()).toEqual({ [name]: 'B EH2 S' });
  });

  it('rejects a forged target, a stale handle, and an external edit to an open target', async () => {
    const h = setup();
    const { snapshot, project } = await h.measure();
    const snapshotId = snapshot.id;
    for (const badTarget of [{ kind: 'entry', entryId: 'alice' }, { ...target, wordOrdinal: 0 }, { ...target, sentenceId: 'F1:S99' }]) {
      expect(await h.send(edit, { snapshotId, intent: 'open', target: badTarget })).toMatchObject({ reason: 'expired' });
    }
    const first = await h.open(snapshotId, target);
    const current = await h.open(snapshotId, { kind: 'entry', entryId: project.entries[0].entryId });
    expect(await h.send(edit, { snapshotId, intent: 'save', editId: first.editId, pattern: '1' })).toMatchObject({ reason: 'expired' });
    h.values[h.key] = { alice: '0 2' };
    expect(await h.send(edit, { snapshotId, intent: 'remove', editId: current.editId })).toMatchObject({ reason: 'conflict' });
    expect(h.writer.readRaw()).toEqual({ alice: '0 2' });
    expect(await h.send(edit, { snapshotId, intent: 'save', editId: current.editId, pattern: '2' })).toMatchObject({ reason: 'conflict' });
    expect(h.writer.readRaw()).toEqual({ alice: '0 2' });
  });

  it('refuses to open a project-list row changed since display, even when new phonemes keep the same stress', async () => {
    const h = setup();
    const { snapshot, project } = await h.measure();
    const entry = { kind: 'entry', entryId: project.entries[0].entryId };
    expect(project.entries[0]).toMatchObject({ word: 'alice', stress: '10' });
    expect(JSON.stringify(project)).not.toMatch(/revision|private/);
    h.values[h.key] = { alice: 'AE1 L AH0 S' };
    const opened = await h.send(edit, { snapshotId: snapshot.id, intent: 'open', target: entry });
    expect(opened).toMatchObject({ status: 'refused', reason: 'conflict' });
    const attempt = await h.send(edit, { snapshotId: snapshot.id, intent: 'remove', editId: entry.entryId });
    expect(attempt).toMatchObject({ status: 'refused', reason: 'expired' });
    expect(h.writer.readRaw()).toEqual({ alice: 'AE1 L AH0 S' });
    const refreshed = await h.measure();
    expect(await h.open(refreshed.snapshot.id, { kind: 'entry', entryId: refreshed.project.entries[0].entryId })).toMatchObject({ canRemove: true });
  });

  it.each([
    ['save', 'refused'], ['save', 'superseded'], ['save', 'scanner-error'], ['save', 'list-error'],
    ['remove', 'refused'], ['remove', 'superseded'], ['remove', 'scanner-error'], ['remove', 'list-error']
  ] as const)('reports a committed %s when refresh ends with %s, retires the old handle and accepts a fresh Measure', async (intent, failure) => {
    const h = setup();
    const first = await h.measure();
    const snapshotId = first.snapshot.id;
    const editTarget = intent === 'save' ? target : { kind: 'entry', entryId: first.project.entries[0].entryId };
    const sheet = await h.open(snapshotId, editTarget);
    const saves = jest.spyOn(h.writer, 'save');
    const removals = jest.spyOn(h.writer, 'remove');
    const scan = jest.spyOn(h.snapshots, 'remeasure');
    if (failure === 'list-error') {
      jest.spyOn(h.writer, 'listForEdit').mockImplementationOnce(() => { throw new Error('/private/settings'); });
    } else if (failure === 'scanner-error') {
      scan.mockRejectedValueOnce(new Error('/private/manuscript'));
    } else if (failure === 'refused') {
      scan.mockResolvedValueOnce({ status: 'refused', reason: 'expired', message: 'Measure again.' });
    } else {
      scan.mockResolvedValueOnce({ status: 'superseded' });
    }

    const payload = { snapshotId, editId: sheet.editId, intent, ...(intent === 'save' ? { pattern: '1 0 0' } : {}) };
    const result = await h.send(edit, payload);
    expect(result).toMatchObject({ status: 'refreshRequired', outcome: intent === 'save' ? 'saved' : 'removed', snapshotId });
    expect(JSON.stringify(result)).not.toMatch(/private|failed/);
    if (intent === 'save') { expect(h.writer.readRaw()).toMatchObject({ [sheet.word]: '1 0 0' }); }
    else { expect(h.writer.readRaw()).toEqual({}); }
    expect(await h.send(edit, payload)).toMatchObject({ status: 'refused', reason: 'expired' });
    expect(await h.send(edit, { snapshotId, intent: 'open', target: editTarget })).toMatchObject({ reason: 'expired' });
    expect(await h.send(MessageType.CADENCE_LISTEN_PLAN, { snapshotId })).toMatchObject({ status: 'refused', reason: 'expired' });
    const fresh = await h.measure();
    expect(fresh.snapshot.id).not.toBe(snapshotId);
    if (intent === 'save') { expect(fresh.snapshot.sentences[0].words[0].stress).toBe('100'); }
    else { expect(fresh.project.entries).toEqual([]); }
    expect(saves).toHaveBeenCalledTimes(intent === 'save' ? 1 : 0);
    expect(removals).toHaveBeenCalledTimes(intent === 'remove' ? 1 : 0);
  });

  it('a superseding measure prevents a pending save from replacing the new passage; disposing a view drops late replies', async () => {
    const h = setup();
    const { snapshot } = await h.measure();
    const sheet = await h.open(snapshot.id, target);
    let deliver!: () => void;
    jest.spyOn(h.writer, 'save').mockImplementationOnce(() => new Promise(resolve => { deliver = () => resolve({ kind: 'saved' }); }));
    const remeasure = jest.spyOn(h.snapshots, 'remeasure');
    const save = h.send(edit, { snapshotId: snapshot.id, intent: 'save', editId: sheet.editId, pattern: '1 0' });
    h.setText('A new version.');
    const next = await h.measure();
    expect(next.snapshot.textIdentity).not.toBe(snapshot.textIdentity);
    deliver();
    expect(await save).toMatchObject({ status: 'refreshRequired', outcome: 'saved', snapshotId: snapshot.id });
    expect(await h.send(MessageType.CADENCE_SHOW_SENTENCE, { snapshotId: next.snapshot.id, sentenceId: 'F1:S1' })).toMatchObject({ status: 'revealed' });
    expect(remeasure).not.toHaveBeenCalled();
    let close!: () => void;
    jest.spyOn(h.snapshots, 'measure').mockImplementationOnce(() => new Promise(resolve => { close = () => resolve({ status: 'measured', snapshot: next.snapshot }); }));
    const inFlight = h.router.route({ type: MessageType.CADENCE_MEASURE, source: 'webview.metrics', timestamp: Date.now(),
      payload: { requestId: 'closing', source: 'file' } });
    h.route.dispose();
    close();
    await inFlight;
    expect(h.sent.some(reply => reply.requestId === 'closing')).toBe(false);
    expect(h.snapshots.lookup(next.snapshot.id)).toBeDefined();
  });
});
