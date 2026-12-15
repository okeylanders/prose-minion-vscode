import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { workshopPromptSettingsFake } from '@/__tests__/mocks/workshopPromptSettings';
import { WORKSHOP_NO_ROOM_SEED } from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
import { WorkshopNamedSessionOwners, WorkshopSessionOwnedError } from '@/application/services/workshop/WorkshopNamedSessionOwners';
import { WorkshopSavedSessionTodoStore } from '@/application/services/workshop/todos/WorkshopSavedSessionTodoStore';
import { PRIMARY_WORKSHOP_ROOM_ID } from '@/application/services/workshop/WorkshopRoomSlot';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import { decodeWorkshopPersistedSessionCheckpoint, WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { hasSameWorkshopCheckpoint } from '@/application/services/workshop/WorkshopSessionCheckpointEquality';
import { isCleanRollingCheckpoint } from '@/application/services/workshop/WorkshopRollingCheckpoint';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import { LogSink, Workspace } from '@/platform';

const root = '/workspace/novel';
const directory = `${root}/prose-minion/sessions`;
const currentPath = `${directory}/current.json`;
const now = () => new Date('2026-09-08T12:00:00.000Z');
const workspace: Workspace = {
  workspaceFolders: () => [{ name: 'novel', path: root }],
  extensionPath: '/extension',
  asRelativePath: (value) => value,
  findFiles: async () => []
};

function checkpoint(id: string, text: string): WorkshopPersistedSessionV2 {
  const source = new WorkshopSessionService(() => now().getTime());
  source.setExcerpt({ text, source: { kind: 'manual' } });
  source.recordSessionMarker('start', 'Session started.');
  return {
    schemaVersion: 2, sessionId: id, title: id,
    createdAt: now().toISOString(), updatedAt: now().toISOString(),
    temporal: new WorkshopSessionTimeService({ now }).exportState(),
    summary: { hostPersonaId: 'jill', participantPersonaIds: ['jill'], turnCount: 1, excerptWordCount: 1 },
    workshop: source.exportCommittedState(), conversations: []
  };
}

function setup(fs = new MemoryFileSystem(), idPrefix = 'room',
  slot?: { roomId: string; namedOwners?: WorkshopNamedSessionOwners; store: WorkshopSessionStore }) {
  const log: LogSink = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const store = slot?.store.forRoom(slot.roomId) ?? new WorkshopSessionStore(fs, workspace, log, now);
  const session = new WorkshopSessionService(() => now().getTime());
  let nextId = 0;
  const ready = jest.fn(async (): Promise<void> => undefined);
  const assistant = {
    exportWorkshopConversationArchive: jest.fn(() => []),
    importWorkshopConversationArchive: jest.fn(async () => []),
    discardConversation: jest.fn()
  } as unknown as AssistantToolService;
  const settings = workshopPromptSettingsFake();
  const coordinator = new WorkshopSessionPersistenceCoordinator(
    session, assistant, settings, new WorkshopSessionTimeService({ now }), store, WORKSHOP_NO_ROOM_SEED, log,
    { now, idFactory: () => `${idPrefix}-${++nextId}`, ensureAssistantReady: ready, roomId: slot?.roomId, namedOwners: slot?.namedOwners }
  );
  return { fs, store, session, coordinator, log, ready };
}

function addResumeNotice(value: WorkshopPersistedSessionV2): void {
  value.workshop.counters.turn += 1;
  value.workshop.turns.push({
    id: `turn-${value.workshop.counters.turn}-system-${now().getTime()}`,
    role: 'system', kind: 'divider', participant: 'session', artifact: 'session_resume',
    excerptVersion: value.workshop.excerpt?.version ?? 0,
    content: 'Session resumed September 8, 2026 at 9:00 AM.', timestamp: now().getTime()
  });
  value.summary.turnCount += 1;
  value.updatedAt = '2026-09-08T14:00:00.000Z';
  value.savedAt = value.updatedAt;
  value.temporal.lastActivityAt = value.updatedAt;
}

describe('Workshop persistence with the real store', () => {
  it.each(['open', 'new'] as const)('keeps a delayed manual refresh in its original room before %s', async (action) => {
    const { fs, store, session, coordinator } = setup();
    await coordinator.initialize();
    session.setExcerpt({ text: 'Session B', source: { kind: 'manual' } });
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'b.md',
      content: 'B body', words: 2, sourceUri: 'file:///workspace/b.md', relativePath: 'b.md' });
    const savedB = await coordinator.saveNamed('Session B');
    const bytesB = fs.files.get(`${directory}/${savedB.fileName}`);
    await coordinator.resetSession({ start: 'full-reset' });
    session.setExcerpt({ text: 'Session A', source: { kind: 'manual' } });
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'a.md',
      content: 'Old A', words: 2, sourceUri: 'file:///workspace/a.md', relativePath: 'a.md' });
    const attachmentA = session.getContextAttachments()[0];
    expect(attachmentA.id).toBe('ctx-1');
    let finishRead!: () => void;
    let started!: () => void;
    const startedRead = new Promise<void>((resolve) => { started = resolve; });
    const read = new Promise<void>((resolve) => { finishRead = resolve; });
    const refresh = coordinator.runContextRefresh(async () => {
      started();
      await read;
      expect(session.refreshContextFileAttachments([{ id: attachmentA.id,
        content: 'New A', words: 2, sourceUri: 'file:///workspace/a.md', relativePath: 'a.md' }],
      'Refreshed A').ok).toBe(true);
      coordinator.markDirty('context files refreshed');
    });
    expect(coordinator.isSessionOperationPending()).toBe(true);
    await startedRead;
    const replacement = action === 'open'
      ? coordinator.openNamed(savedB.sessionId)
      : coordinator.resetSession({ start: 'full-reset' });
    expect(session.getExcerpt()?.text).toBe('Session A');
    finishRead();
    await refresh;
    await replacement;
    await coordinator.flush();
    if (action === 'open') {
      expect(session.getContextAttachments()[0]).toMatchObject({ id: 'ctx-1',
        label: 'b.md', content: 'B body', sourceUri: 'file:///workspace/b.md', relativePath: 'b.md' });
    } else {
      expect(session.getContextAttachments()).toEqual([]);
    }
    expect(fs.files.get(`${directory}/${savedB.fileName}`)).toBe(bytesB);
    expect(coordinator.isSessionOperationPending()).toBe(false);
  });

  it('reports a real fresh, edited, saved and edited-again room using recoverable contents', async () => {
    const { coordinator, session, store } = setup();
    await coordinator.initialize();
    await coordinator.flushForClose();
    expect(await coordinator.unsavedRoomStatus()).toBe('empty');
    expect(await store.listUnsavedRooms()).toEqual([]);
    session.setExcerpt({ text: 'The lamps went out.', source: { kind: 'manual' } });
    coordinator.markDirty('writer excerpt');
    await coordinator.flushForClose();
    expect(await coordinator.unsavedRoomStatus()).toBe('unsaved');
    expect(coordinator.unsavedRoomPreview()).toBe('The lamps went out.');
    await coordinator.saveNamed('Under the bridge');
    expect(await coordinator.unsavedRoomStatus()).toBe('saved');
    expect(await store.listUnsavedRooms()).toEqual([]);
    session.setExcerpt({ text: 'The lamps flickered once more.', source: { kind: 'manual' } });
    expect(await coordinator.unsavedRoomStatus()).toBe('unsaved');
  });

  it('releases manual refresh ownership after failure so another session can open', async () => {
    const { store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Saved'));
    await coordinator.initialize();
    await expect(coordinator.runContextRefresh(async () => {
      throw new Error('Read failed');
    })).rejects.toThrow('Read failed');
    expect(coordinator.isSessionOperationPending()).toBe(false);
    await coordinator.openNamed(saved.sessionId);
    expect(session.getExcerpt()?.text).toBe('Saved');
  });

  it.each(['flush', 'reveal'] as const)('retries a failed startup cache mirror through %s without rewriting named or inventing turns', async (retry) => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Saved'));
    await store.writeCurrent(checkpoint('named', 'Unique local work'));
    const namedBytes = fs.files.get(`${directory}/${saved.fileName}`);
    const oldCurrent = fs.files.get(currentPath);
    const statuses: Array<{ status: string; error?: string }> = [];
    coordinator.addSessionSaveStatusListener((status) => statuses.push(status));
    jest.spyOn(store, 'writeCurrent').mockRejectedValueOnce(new Error('EACCES'));

    expect((await coordinator.initialize()).restored).toBe(true);
    expect(session.getExcerpt()?.text).toBe('Saved');
    expect(session.getSnapshot().turns.map((turn) => turn.artifact)).toEqual(['session_start']);
    expect(fs.files.get(currentPath)).toBe(oldCurrent);
    expect(coordinator.hasPendingWrite()).toBe(true);
    const notices = coordinator.consumeRecoveryNotices();
    expect(notices).toEqual([expect.objectContaining({ code: 'local-session-preserved' })]);
    expect((await store.list()).sessions).toHaveLength(2);
    expect(statuses.at(-1)?.error).toContain('EACCES');

    if (retry === 'flush') {
      await coordinator.flush();
    } else {
      expect(await coordinator.refreshNamedSession()).toBe(false);
    }
    expect(coordinator.hasPendingWrite()).toBe(false);
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(true);
    expect(fs.files.get(`${directory}/${saved.fileName}`)).toBe(namedBytes);
    expect(session.getSnapshot().turns.map((turn) => turn.artifact)).toEqual(['session_start']);
    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
    expect(coordinator.beginInteraction()).toBeUndefined();
    expect(statuses.at(-1)?.status).toBe('saved');
  });

  it('announces preserved local work despite a startup named race and adopts the replacement on reveal', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'First read'));
    await store.writeCurrent(checkpoint('named', 'Unique local work'));
    const incoming = checkpoint('named', 'Incoming');
    const read = store.readNamedWithRecovery.bind(store);
    jest.spyOn(store, 'readNamedWithRecovery').mockImplementationOnce(async (id) => {
      const first = await read(id);
      fs.setJson(`${directory}/${saved.fileName}`, incoming);
      return first;
    });
    await coordinator.initialize();
    expect(session.getExcerpt()?.text).toBe('First read');
    expect(session.getSnapshot().turns.map((turn) => turn.artifact)).toEqual(['session_start']);
    // Leave the notice pending: the second hydration must not erase a committed recovery.
    expect(await coordinator.refreshNamedSession()).toBe(true);
    expect(session.getExcerpt()?.text).toBe('Incoming');
    expect(coordinator.consumeRecoveryNotices()).toEqual([
      expect.objectContaining({ code: 'local-session-preserved' })
    ]);
    expect((await store.list()).sessions).toHaveLength(2);
    expect(fs.json(`${directory}/${saved.fileName}`)).toEqual(incoming);
    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
  });

  it('loads an archive-free named session without invoking unavailable provider setup', async () => {
    const { store, coordinator, ready, session } = setup();
    await store.saveNamed(checkpoint('named', 'Saved'));
    await store.writeCurrent(checkpoint('named', 'Saved'));
    ready.mockRejectedValue(new Error('Secret storage unavailable'));
    expect((await coordinator.initialize()).restored).toBe(true);
    await coordinator.refreshNamedSession();
    expect(ready).not.toHaveBeenCalled();
    expect(coordinator.isCurrentCheckpointProtected()).toBe(false);
    expect(session.getExcerpt()?.text).toBe('Saved');
  });

  it.each(['new', 'update'] as const)('reports the successful %s named save separately from a failed cache copy and retries only the cache', async (mode) => {
    const { fs, store, session, coordinator } = setup();
    await coordinator.initialize();
    await coordinator.flush();
    const existing = mode === 'update' ? await coordinator.saveNamed('Existing') : undefined;
    session.setExcerpt({ text: 'Saved author work', source: { kind: 'manual' } });
    const statuses: Array<{ status: string; error?: string }> = [];
    coordinator.addSessionSaveStatusListener((status) => statuses.push(status));
    jest.spyOn(store, 'writeCurrent').mockRejectedValueOnce(new Error('disk full'));
    const saved = await coordinator.saveNamed('Saved', existing?.sessionId);
    const file = `${directory}/${saved.fileName}`;
    const savedBytes = fs.files.get(file);
    expect((await store.readNamed(saved.sessionId))?.workshop.excerpt?.text).toBe('Saved author work');
    expect(statuses.at(-1)?.error).toContain('current.json could not be updated');
    expect(coordinator.hasPendingWrite()).toBe(true);
    await coordinator.flush();
    expect(fs.files.get(file)).toBe(savedBytes);
    expect(coordinator.hasPendingWrite()).toBe(false);
    expect((await store.readCurrent())?.sessionId).toBe(saved.sessionId);
    expect(statuses.at(-1)?.status).toBe('saved');
    expect((await store.list()).sessions).toHaveLength(1);
  });

  it('keeps a protected original current file intact after rescue Save-as-new and flush', async () => {
    const { fs, store, coordinator } = setup();
    const unreadable = new TextEncoder().encode('{unreadable');
    fs.files.set(currentPath, unreadable);
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Rescued');
    expect(await store.readNamed(saved.sessionId)).toBeDefined();
    expect(coordinator.hasPendingWrite()).toBe(true);
    await coordinator.saveNamed('Rescued again', saved.sessionId);
    await coordinator.flush();
    expect(fs.files.get(currentPath)).toBe(unreadable);
    expect(coordinator.hasPendingWrite()).toBe(true);
    await coordinator.openNamed(saved.sessionId);
    expect(coordinator.hasPendingWrite()).toBe(false);
    expect((await store.readCurrent())?.sessionId).toBe(saved.sessionId);
  });

  it('refuses a different file that arrives while a rescued session is explicitly opening', async () => {
    const { fs, store, coordinator } = setup();
    const original = new TextEncoder().encode('{unreadable');
    fs.files.set(currentPath, original);
    await coordinator.initialize();
    const saved = await coordinator.saveNamed('Rescued');
    const replacement = new TextEncoder().encode(JSON.stringify(checkpoint('other-room', 'A different file')));
    const write = fs.writeFile.bind(fs);
    jest.spyOn(fs, 'writeFile').mockImplementation(async (file, bytes) => {
      await write(file, bytes);
      if (file.startsWith(currentPath + '.tmp-')) { fs.files.set(currentPath, replacement); }
    });
    await expect(coordinator.openNamed(saved.sessionId)).rejects.toThrow(/changed/);
    expect(fs.files.get(currentPath)).toBe(replacement);
    expect(coordinator.isCurrentCheckpointProtected()).toBe(true);
    await coordinator.flush();
    expect(fs.files.get(currentPath)).toBe(replacement);
    expect(await store.readNamed(saved.sessionId)).toMatchObject({ title: 'Rescued' });
  });

  it.each([false, true])('restores author-work eligibility after failed promotion (author dirty: %s)', async (dirty) => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Saved'));
    await store.writeCurrent(checkpoint('named', 'Saved'));
    await coordinator.initialize();
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'ref.md',
      content: 'Old', words: 1, sourceUri: 'file:///workspace/ref.md' });
    coordinator.markDirty('attach reference');
    await coordinator.flush();
    const incoming = (await store.readNamed('named'))!;
    session.refreshContextFileAttachments([{ id: session.getContextAttachments()[0].id,
      content: 'Staged', words: 1, sourceUri: 'file:///workspace/ref.md', relativePath: 'ref.md' }]);
    incoming.workshop.excerpt!.text = 'Incoming';
    fs.setJson(`${directory}/${saved.fileName}`, incoming);
    if (dirty) {
      session.setExcerpt({ text: 'Unsaved author work', source: { kind: 'manual' } });
      coordinator.markDirty('edit');
      await coordinator.flush(); // Named conflict preserves local author work.
    }
    jest.spyOn(store, 'writeCurrent').mockRejectedValueOnce(new Error('cache failed'));
    await expect(coordinator.openNamed('named')).rejects.toThrow('cache failed');
    const afterFailure = (await store.list()).sessions.length;
    // Committed recovery files must be announced even when the load rolls back.
    expect(coordinator.consumeRecoveryNotices()).toHaveLength(dirty ? 1 : 0);
    await coordinator.openNamed('named');
    // ADR 2026-11-19 D6c: a refused save keeps its work at once; promotion adds no second copy of it.
    expect((await store.list()).sessions.length - afterFailure).toBe(0);
    expect((await store.list()).sessions.some((entry) => entry.title === 'named (local recovery)')).toBe(dirty);
    expect(session.getExcerpt()?.text).toBe('Incoming');
    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
  });

  it('persists one resume after an unavailable first message rolls back and does not mint another on retry', async () => {
    const { store, session, coordinator } = setup();
    await store.saveNamed(checkpoint('named', 'Saved'));
    await store.writeCurrent(checkpoint('named', 'Saved'));
    await coordinator.initialize();
    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
    session.beginPersonaMessage('failed', 'Unavailable attempt');
    expect(session.rollbackMessageRun('failed')).toBeDefined();
    coordinator.markDirty('unavailable message rolled back');
    await coordinator.flush();
    const rolledBack = (await store.readNamed('named'))!;
    expect(rolledBack.workshop.turns.filter((turn) => turn.artifact === 'session_resume')).toHaveLength(1);
    expect(rolledBack.workshop.turns.some((turn) => turn.content === 'Unavailable attempt')).toBe(false);
    expect(coordinator.beginInteraction()).toBeUndefined();
    session.beginPersonaMessage('retry', 'Retry');
    session.completeRun('retry', 'Reply');
    coordinator.markDirty('completed retry');
    await coordinator.flush();
    expect((await store.readNamed('named'))?.workshop.turns.filter((turn) => turn.artifact === 'session_resume')).toHaveLength(1);
  });

  it('migrates a released V1 rolling session, preserves divergent content once, then establishes clean provenance', async () => {
    const { fs, store, coordinator } = setup();
    const legacy = require('@/__tests__/fixtures/workshop-session-v1-released.json');
    fs.setJson(currentPath, legacy);
    const decoded = decodeWorkshopPersistedSessionCheckpoint(legacy).session;
    const incoming = checkpoint(decoded.sessionId, 'Incoming named excerpt');
    await store.saveNamed(incoming);
    await coordinator.initialize();
    expect(coordinator.consumeRecoveryNotices().filter((notice) => notice.code === 'local-session-preserved')).toHaveLength(1);
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(true);
    const restarted = setup(fs);
    await restarted.coordinator.initialize();
    expect(restarted.coordinator.consumeRecoveryNotices().filter((notice) => notice.code === 'local-session-preserved')).toHaveLength(0);
    expect((await store.list()).sessions).toHaveLength(2);
  });

  it('keeps named bytes unchanged across load, discard, Git sync and restart without recovering a clean older cache', async () => {
    const { fs, store, coordinator } = setup();
    const old = checkpoint('named', 'Old committed excerpt');
    const saved = await store.saveNamed(old);
    await store.writeCurrent(old); // Legacy cache initially agrees with named.
    const file = `${directory}/${saved.fileName}`;
    const oldBytes = fs.files.get(file);
    await coordinator.initialize();
    await coordinator.flush();
    expect(fs.files.get(file)).toEqual(oldBytes);
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(true);

    // Discard tracked changes, then pull; ignored current.json remains older.
    fs.setJson(file, old);
    const incoming = checkpoint('named', 'Incoming committed excerpt');
    fs.setJson(file, incoming);
    const incomingBytes = fs.files.get(file);
    const restarted = setup(fs);
    await restarted.coordinator.initialize();
    await restarted.coordinator.refreshNamedSession();
    await restarted.coordinator.openNamed('named');
    await restarted.coordinator.flush();
    expect(restarted.session.getExcerpt()?.text).toBe('Incoming committed excerpt');
    expect(fs.files.get(file)).toEqual(incomingBytes);
    expect((await restarted.store.list()).sessions).toHaveLength(1);
    expect(restarted.coordinator.consumeRecoveryNotices()).toEqual([]);
    expect((await restarted.store.readCurrent())?.workshop.turns).toEqual(incoming.workshop.turns);
  });

  it('honors a Git revert of autosaved named work without recovering its clean cache', async () => {
    const { fs, store, session, coordinator } = setup();
    const original = checkpoint('named', 'Committed');
    const saved = await store.saveNamed(original);
    await store.writeCurrent(original);
    await coordinator.initialize();
    session.beginPersonaMessage('message', 'Author work later discarded through Git.');
    session.completeRun('message', 'Reply.');
    coordinator.markDirty('completed conversation');
    await coordinator.flush();
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(true);
    fs.setJson(`${directory}/${saved.fileName}`, original);
    const restarted = setup(fs);
    await restarted.coordinator.initialize();
    expect((await store.readCurrent())?.workshop.turns).toEqual(original.workshop.turns);
    expect(restarted.coordinator.consumeRecoveryNotices()).toEqual([]);
    expect((await store.list()).sessions).toHaveLength(1);
  });

  it('never retries an old clean mirror over newer local work after a named conflict', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Saved'));
    await store.writeCurrent(checkpoint('named', 'Saved'));
    jest.spyOn(store, 'writeCurrent').mockRejectedValueOnce(new Error('cache unavailable'));
    await coordinator.initialize();
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming'));
    session.setExcerpt({ text: 'Unsaved local work', source: { kind: 'manual' } });
    coordinator.markDirty('author edit');
    await coordinator.flush();
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop.excerpt?.text).toBe('Unsaved local work');
    expect((await store.readCurrent())?.rollingCleanHash).toBeUndefined();
    expect((await store.readNamed('named'))?.workshop.excerpt?.text).toBe('Incoming');
  });

  it('rejects a clean marker whose rolling content was subsequently edited', async () => {
    const { fs, store, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Old'));
    await store.writeCurrent(checkpoint('named', 'Old'));
    await coordinator.initialize();
    const edited = (await store.readCurrent())!;
    edited.workshop.excerpt!.text = 'Unique local edit';
    fs.setJson(currentPath, edited); // Stale hash must not authorize dropping content.
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming'));
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(false);
    const restarted = setup(fs);
    await restarted.coordinator.initialize();
    const recovery = (await store.list()).sessions.find((entry) => entry.sessionId !== 'named')!;
    expect((await store.readNamed(recovery.sessionId))?.workshop.excerpt?.text).toBe('Unique local edit');
    expect((await store.readNamed(recovery.sessionId))?.rollingCleanHash).toBeUndefined();
  });

  it('retains author changes after a failed named save and recovers them on restart', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Old'));
    await store.writeCurrent(checkpoint('named', 'Old'));
    await coordinator.initialize();
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming'));
    session.setExcerpt({ text: 'Unsaved local edit', source: { kind: 'manual' } });
    coordinator.markDirty('author edit');
    await coordinator.flush();
    expect((await store.readCurrent())?.rollingCleanHash).toBeUndefined();
    // ADR 2026-11-19 D6c: the refused save already kept the edit in its own recovery session.
    const recovery = (await store.list()).sessions.find((entry) => entry.sessionId !== 'named')!;
    expect((await store.readNamed(recovery.sessionId))?.workshop.excerpt?.text).toBe('Unsaved local edit');
    const restarted = setup(fs, 'restart');
    await restarted.coordinator.initialize();
    expect((await store.list()).sessions.some((entry) => entry.sessionId === recovery.sessionId)).toBe(true);
    expect(restarted.session.getExcerpt()?.text).toBe('Incoming');
  });

  it('stages automatic context updates without writes and commits them with the first interaction', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Old'));
    await store.writeCurrent(checkpoint('named', 'Old'));
    await coordinator.initialize();
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'reference.md',
      content: 'Old reference', words: 2, sourceUri: 'file:///workspace/novel/reference.md' });
    coordinator.markDirty('author added context');
    await coordinator.flush();
    const file = `${directory}/${saved.fileName}`;
    const savedBytes = fs.files.get(file);
    const savedCurrent = fs.files.get(currentPath);
    const turnsBefore = session.exportCommittedState().turns;
    const attachment = session.getContextAttachments()[0];
    session.refreshContextFileAttachments([{ ...attachment, sourceUri: attachment.sourceUri!, relativePath: 'reference.md', content: 'Refreshed reference', words: 2 }]);
    await coordinator.flush();
    expect(fs.files.get(file)).toEqual(savedBytes);
    expect(fs.files.get(currentPath)).toEqual(savedCurrent);
    expect(session.exportCommittedState().turns).toEqual(turnsBefore);

    expect(coordinator.beginInteraction()?.artifact).toBe('session_resume');
    session.beginPersonaMessage('message', 'Use this reference.');
    session.completeRun('message', 'Understood.', undefined, false, 'host-runtime');
    coordinator.markDirty('persona turn completed');
    await coordinator.flush();
    const persisted = (await store.readNamed('named'))!;
    expect(persisted.workshop.contextAttachments[0].content).toBe('Refreshed reference');
    expect(persisted.workshop.turns.slice(-3).map((turn) => turn.artifact))
      .toEqual(['session_resume', 'persona_message', 'persona_message']);
    expect(persisted.rollingCleanHash).toBeUndefined();
    expect(isCleanRollingCheckpoint((await store.readCurrent())!)).toBe(true);
    expect(coordinator.beginInteraction()).toBeUndefined();
  });

  it('does not recover an automatically refreshed working set when Git replaces the named session', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Old'));
    await store.writeCurrent(checkpoint('named', 'Old'));
    await coordinator.initialize();
    session.addContextAttachment({ kind: 'file', origin: 'wizard', label: 'reference.md',
      content: 'Old reference', words: 2, sourceUri: 'file:///workspace/novel/reference.md' });
    coordinator.markDirty('author added context');
    await coordinator.flush();
    session.refreshContextFileAttachments([{ ...session.getContextAttachments()[0], sourceUri: 'file:///workspace/novel/reference.md', relativePath: 'reference.md', content: 'Automatic reread', words: 2 }]);
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming'));
    await coordinator.refreshNamedSession();
    expect((await store.list()).sessions).toHaveLength(1);
    expect(session.getExcerpt()?.text).toBe('Incoming');
    expect(coordinator.consumeRecoveryNotices()).toEqual([]);
  });

  it('does not create startup recovery for automatic resume notices and their bookkeeping', async () => {
    const { store, coordinator, session } = setup();
    const named = checkpoint('named', 'Initial');
    const local = JSON.parse(JSON.stringify(named)) as WorkshopPersistedSessionV2;
    addResumeNotice(local);
    addResumeNotice(local);
    // Recovery filtering must not relax the optimistic write guard.
    expect(hasSameWorkshopCheckpoint(local, named)).toBe(false);
    await store.saveNamed(named);
    await store.writeCurrent(local);
    await coordinator.initialize();
    await coordinator.flush();
    expect((await store.list()).sessions).toHaveLength(1);
    expect(coordinator.consumeRecoveryNotices()).toEqual([]);
    expect(session.exportCommittedState().turns.filter((turn) => turn.artifact === 'session_resume')).toHaveLength(0);
  });

  it.each(['excerpt', 'transcript', 'archive', 'noncanonical resume'])(
    'preserves startup local %s changes with a fresh identity before adopting named', async (kind) => {
      const { store, coordinator } = setup();
      const named = checkpoint('named', 'Incoming');
      const local = JSON.parse(JSON.stringify(named)) as WorkshopPersistedSessionV2;
      addResumeNotice(local);
      if (kind === 'excerpt') {
        local.workshop.excerpt!.text = 'Local work';
      } else if (kind === 'transcript') {
        local.workshop.turns.push({
          id: `turn-3-user-${now().getTime()}`, role: 'user', kind: 'message', participant: 'writer',
          artifact: 'persona_message',
          content: 'Keep this local thought.', timestamp: now().getTime(), excerptVersion: 1
        });
        local.workshop.counters.turn += 1;
      } else if (kind === 'archive') {
        local.conversations.push({
          key: 'host', toolName: 'workshop_persona_jill',
          messages: [{ role: 'assistant', content: 'Retained local history.' }],
          lastActivity: now().getTime(), contextSources: [], nextArtifactNumber: 0
        });
      } else {
        local.workshop.turns.at(-1)!.content = 'A user-authored note labeled as a resume';
      }
      await store.saveNamed(named);
      await store.writeCurrent(local);
      const durableLocal = await store.readCurrent();
      await coordinator.initialize();
      await coordinator.flush();
      const sessions = (await store.list()).sessions;
      const recovery = sessions.find((entry) => entry.sessionId !== 'named')!;
      expect(sessions).toHaveLength(2);
      expect(await store.readNamed(recovery.sessionId)).toMatchObject({
        title: 'named (local recovery)', workshop: durableLocal!.workshop,
        temporal: durableLocal!.temporal, conversations: durableLocal!.conversations
      });
      expect((await store.readCurrent())?.workshop.excerpt?.text).toBe('Incoming');
      expect(coordinator.consumeRecoveryNotices()).toEqual([expect.objectContaining({
        code: 'local-session-preserved', sessionId: recovery.sessionId, recoveryFileName: recovery.fileName
      })]);
    }
  );

  it('does not create recovery on reveal when only automatic resumes differ from the accepted baseline', async () => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Original'));
    await store.writeCurrent(checkpoint('named', 'Original'));
    await coordinator.initialize();
    await coordinator.flush();
    session.recordSessionMarker('resume', 'Session resumed automatically.');
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming change'));
    await coordinator.refreshNamedSession();
    expect(session.getExcerpt()?.text).toBe('Incoming change');
    expect((await store.list()).sessions).toHaveLength(1);
    expect(coordinator.consumeRecoveryNotices()).toEqual([]);
  });

  it.each(['reveal', 'open'] as const)('preserves conflicting local work before same-session %s', async (action) => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Original'));
    await store.writeCurrent(checkpoint('named', 'Original'));
    await coordinator.initialize();
    await coordinator.flush();
    session.setExcerpt({ text: 'Local work', source: { kind: 'manual' } });
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming change'));
    coordinator.markDirty('local edit after Git sync');
    await coordinator.flush();
    const local = await store.readCurrent();
    if (action === 'reveal') {
      // #72 (ADR 2026-12-09 D5): the reveal asks instead of loading; the work is kept first, and Reload loads.
      expect(await coordinator.refreshNamedSession()).toBe(false);
      expect(coordinator.sessionFileBanner()).toEqual({ state: 'changed', recoveryTitle: 'named (local recovery)', evidence: expect.stringMatching(/^[0-9a-f]{64}$/) });
      expect(session.getExcerpt()?.text).toBe('Local work');
      await expect(coordinator.resolveSessionFileBanner('reload')).resolves.toBe('done');
      expect(coordinator.sessionFileBanner()).toBeUndefined();
    } else {
      await coordinator.openNamed('named');
    }
    const recovery = (await store.list()).sessions.find((entry) => entry.sessionId !== 'named')!;
    expect(await store.readNamed(recovery.sessionId)).toMatchObject({ workshop: local!.workshop });
    expect(session.getExcerpt()?.text).toBe('Incoming change');
    expect((await store.readCurrent())?.workshop.excerpt?.text).toBe('Incoming change');
    expect(coordinator.consumeRecoveryNotices()[0]).toMatchObject({ code: 'local-session-preserved' });
    await coordinator.refreshNamedSession();
    expect((await store.list()).sessions).toHaveLength(2);
  });

  it.each(['startup', 'reveal'] as const)('aborts %s replacement if the recovery copy cannot be saved', async (phase) => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Original'));
    await store.writeCurrent(checkpoint('named', 'Original'));
    if (phase === 'reveal') {
      await coordinator.initialize();
      await coordinator.flush();
      session.setExcerpt({ text: 'Local work', source: { kind: 'manual' } });
    }
    await store.writeCurrent(checkpoint('named', 'Local work'));
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Incoming'));
    if (phase === 'reveal') {
      coordinator.markDirty('local edit');
      await coordinator.flush();
    }
    const before = fs.json(currentPath);
    jest.spyOn(store, 'saveNamed').mockRejectedValueOnce(new Error('Recovery disk full'));
    if (phase === 'startup') {
      expect((await coordinator.initialize()).restored).toBe(false);
      expect(coordinator.isCurrentCheckpointProtected()).toBe(true);
    } else {
      // ADR 2026-11-19 D6c: the refused flush already kept the local work in its own recovery session,
      // so the reveal's banner (#72 D5) updates that copy, never a second, and Reload loads.
      const kept = (await store.list()).sessions.find((entry) => entry.sessionId !== 'named')!;
      expect((await store.readNamed(kept.sessionId))?.workshop.excerpt?.text).toBe('Local work');
      expect(await coordinator.refreshNamedSession()).toBe(false);
      expect(coordinator.sessionFileBanner()?.state).toBe('changed');
      await expect(coordinator.resolveSessionFileBanner('reload')).resolves.toBe('done');
      expect(session.getExcerpt()?.text).toBe('Incoming');
      expect((await store.list()).sessions).toHaveLength(2);
      return;
    }
    await coordinator.flush();
    expect(fs.json(currentPath)).toEqual(before);
    expect((await store.readNamed('named'))?.workshop.excerpt?.text).toBe('Incoming');
    expect(coordinator.consumeRecoveryNotices()).toEqual([]);
  });

  it('restores and keeps autosaving an unnamed room beside an unrelated conflicted file', async () => {
    const { fs, store, session, coordinator } = setup();
    await store.writeCurrent(checkpoint('unnamed', 'Local'));
    fs.files.set(`${directory}/unrelated.json`, new TextEncoder().encode('<<<<<<< merge conflict'));
    await coordinator.initialize();
    await coordinator.flush();
    expect(session.getExcerpt()?.text).toBe('Local');
    expect(coordinator.isCurrentCheckpointProtected()).toBe(false);
    const readsBeforeReveal = fs.readDirectoryCalls;
    await coordinator.refreshNamedSession();
    expect(fs.readDirectoryCalls).toBe(readsBeforeReveal);
    session.setExcerpt({ text: 'Still recoverable', source: { kind: 'manual' } });
    coordinator.markDirty('local edit');
    await coordinator.flush();
    expect(await store.readCurrent()).toMatchObject({ workshop: { excerpt: { text: 'Still recoverable' } } });
    expect(new TextDecoder().decode(fs.files.get(`${directory}/unrelated.json`))).toBe('<<<<<<< merge conflict');
  });

  it('round-trips named autosaves through decoding without false conflicts', async () => {
    const { store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Initial'));
    await store.writeCurrent(checkpoint('named', 'Initial'));
    await coordinator.initialize();
    await coordinator.flush();
    for (const text of ['Second', 'Third']) {
      session.setExcerpt({ text, source: { kind: 'manual' } });
      coordinator.markDirty('edit');
      await coordinator.flush();
      expect(coordinator.hasPendingWrite()).toBe(false);
      expect(await store.readNamed(saved.sessionId)).toMatchObject({ workshop: { excerpt: { text } } });
      expect(await store.readCurrent()).toMatchObject({ workshop: { excerpt: { text } } });
    }
  });

  it.each(['reveal', 'delete'] as const)('preserves edits after external deletion and detaches through %s', async (action) => {
    const { fs, store, session, coordinator } = setup();
    const saved = await store.saveNamed(checkpoint('named', 'Initial'));
    await store.writeCurrent(checkpoint('named', 'Initial'));
    await coordinator.initialize();
    await coordinator.flush();
    fs.files.delete(`${directory}/${saved.fileName}`);
    session.setExcerpt({ text: 'After deletion', source: { kind: 'manual' } });
    coordinator.markDirty('edit after deletion');
    await coordinator.flush();
    expect(coordinator.hasPendingWrite()).toBe(true);
    expect(await store.readCurrent()).toMatchObject({ workshop: { excerpt: { text: 'After deletion' } } });
    if (action === 'reveal') {
      // #72 (ADR 2026-12-09 D7): the reveal asks; Close ends the room's link to the gone file, never recreating it.
      await coordinator.refreshNamedSession();
      expect(coordinator.sessionFileBanner()).toEqual({ state: 'removed', evidence: 'absent' });
      expect(fs.files.has(`${directory}/${saved.fileName}`)).toBe(false);
      await expect(coordinator.resolveSessionFileBanner('close')).resolves.toBe('done');
    } else {
      await coordinator.deleteNamed(saved.sessionId);
    }
    expect(coordinator.consumeRecoveryNotices()).toEqual([expect.objectContaining({ code: 'named-session-missing' })]);
    session.setExcerpt({ text: 'Detached work', source: { kind: 'manual' } });
    coordinator.markDirty('detached edit');
    await coordinator.flush();
    expect(coordinator.hasPendingWrite()).toBe(false);
    expect(await store.readCurrent()).toMatchObject({ workshop: { excerpt: { text: 'Detached work' } } });
    // A deliberately detached room stays detached on reveal if Git restores it.
    fs.setJson(`${directory}/${saved.fileName}`, checkpoint('named', 'Returned by Git'));
    await coordinator.refreshNamedSession();
    expect(session.getExcerpt()?.text).toBe('Detached work');
  });

  it('rolls back when a named file changes during promotion and retains the prior write baseline', async () => {
    const { fs, store, session, coordinator } = setup();
    await store.saveNamed(checkpoint('old', 'Original'));
    const incoming = await store.saveNamed(checkpoint('incoming', 'First read'));
    await store.writeCurrent(checkpoint('old', 'Original'));
    await coordinator.initialize();
    await coordinator.flush();
    const previousCurrent = fs.json(currentPath);
    const replacement = checkpoint('incoming', 'Changed during hydration');
    const read = store.readNamedWithRecovery.bind(store);
    jest.spyOn(store, 'readNamedWithRecovery').mockImplementationOnce(async (id) => {
      const first = await read(id);
      fs.setJson(`${directory}/${incoming.fileName}`, replacement);
      return first;
    });

    await expect(coordinator.openNamed('incoming')).rejects.toThrow('changed on disk');
    expect(session.getExcerpt()?.text).toBe('Original');
    expect(fs.json(currentPath)).toEqual(previousCurrent);
    expect(fs.json(`${directory}/${incoming.fileName}`)).toEqual(replacement);
    coordinator.markDirty('continue original');
    await coordinator.flush();
    expect(coordinator.hasPendingWrite()).toBe(false);
    expect(await store.readNamed('old')).toMatchObject({ workshop: { excerpt: { text: 'Original' } } });
  });

  it('does not append extra resume markers for duplicate first-load requests', async () => {
    const { store, coordinator } = setup();
    await store.saveNamed(checkpoint('named', 'Initial'));
    await store.writeCurrent(checkpoint('named', 'Initial'));
    await Promise.all([
      coordinator.initialize(),
      coordinator.refreshNamedSession(),
      coordinator.refreshNamedSession()
    ]);
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop.turns.filter((turn) => turn.artifact === 'session_resume'))
      .toHaveLength(0);
  });

  it('reports both failures if the named save and rolling recovery fail', async () => {
    const { fs, store, session, coordinator } = setup();
    await store.saveNamed(checkpoint('named', 'Initial'));
    await store.writeCurrent(checkpoint('named', 'Initial'));
    await coordinator.initialize();
    await coordinator.flush();
    const statuses: Array<{ error?: string }> = [];
    coordinator.addSessionSaveStatusListener((status) => statuses.push(status));
    jest.spyOn(fs, 'rename').mockRejectedValue(new Error('disk offline'));
    session.setExcerpt({ text: 'Not yet on disk', source: { kind: 'manual' } });
    coordinator.markDirty('edit');
    await coordinator.flush();
    expect(coordinator.hasPendingWrite()).toBe(true);
    expect(statuses.at(-1)?.error).toContain('disk offline');
    expect(statuses.at(-1)?.error).toContain('Local recovery also failed: disk offline');
    expect(session.getExcerpt()?.text).toBe('Not yet on disk');
  });

  it('holds the operation guard across context scanning and queues a second load', async () => {
    const { coordinator } = setup();
    await coordinator.initialize();
    await coordinator.flush();
    let finish!: () => void;
    let started!: () => void;
    const startedPromise = new Promise<void>((resolve) => { started = resolve; });
    const secondScan = jest.fn(async () => undefined);
    const first = coordinator.refreshNamedSession(async () => {
      started();
      await new Promise<void>((resolve) => { finish = resolve; });
    });
    await startedPromise;
    const second = coordinator.refreshNamedSession(secondScan);
    expect(coordinator.isSessionOperationPending()).toBe(true);
    expect(secondScan).not.toHaveBeenCalled();
    finish();
    await Promise.all([first, second]);
    expect(secondScan).toHaveBeenCalledTimes(1);
    expect(coordinator.isSessionOperationPending()).toBe(false);
  });
});

describe('independent durable Workshop slots in one window', () => {
  const second = 'a501d3bb-6b16-48ea-88f9-fe6264ffcc38';

  function rooms() {
    const { fs, store } = setup();
    const namedOwners = new WorkshopNamedSessionOwners();
    const mount = (roomId: string) => setup(fs, roomId, { roomId, namedOwners, store });
    return { fs, store, mount, a: mount(PRIMARY_WORKSHOP_ROOM_ID), b: mount(second) };
  }

  it('hydrates the released legacy fixture unchanged beside a recoverable second scratch', async () => {
    const { fs, store, a, b, mount } = rooms();
    const legacy = require('@/__tests__/fixtures/workshop-session-v1-released.json');
    const original = new TextEncoder().encode(JSON.stringify(legacy));
    fs.files.set(currentPath, original);
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    b.session.setExcerpt({ text: 'Different chapter', source: { kind: 'manual' } });
    b.coordinator.markDirty('second chapter');
    await b.coordinator.flushForClose();
    b.coordinator.releaseNamedOwnership();
    expect(a.coordinator.openRoomIdentity().sessionId).toBe(legacy.sessionId);
    expect(fs.files.get(currentPath)).toEqual(original);
    expect((await store.listRoomCheckpoints()).map(row => row.roomId).sort())
      .toEqual([PRIMARY_WORKSHOP_ROOM_ID, second].sort());
    const reopened = mount(second);
    await reopened.coordinator.initialize();
    expect(reopened.session.getExcerpt()?.text).toBe('Different chapter');
    expect((await store.list()).sessions).toEqual([]);
    expect(await store.listPage({ limit: 10 })).toEqual({ entries: [], remaining: 0 });
    expect(await store.readPagedSession(`current-${second}.json`, reopened.coordinator.openRoomIdentity().sessionId)).toBeUndefined();
    await expect(store.readNamed(reopened.coordinator.openRoomIdentity().sessionId)).rejects.toMatchObject({ name: 'WorkshopNamedSessionUnconfirmedError' });
    expect(() => store.forRoom('../foreign')).toThrow(/invalid/i);
  });

  it('grants one of two simultaneous Opens, refuses foreign mutations, then transfers on close', async () => {
    const { store, a, b } = rooms();
    const saved = await store.saveNamed(checkpoint('named', 'Original'));
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    const todos = new WorkshopSavedSessionTodoStore(b.store, b.coordinator, b.log);
    const read = await todos.read(saved.sessionId);
    if (read.kind !== 'read') { throw new Error(read.reason); }
    const both = await Promise.allSettled([a.coordinator.openNamed(saved.sessionId), b.coordinator.openNamed(saved.sessionId)]);
    expect(both[0].status).toBe('fulfilled');
    expect(both[1]).toMatchObject({ status: 'rejected', reason: { roomId: PRIMARY_WORKSHOP_ROOM_ID } });
    await expect(b.coordinator.renameNamed(saved.sessionId, 'Unexpected rename')).rejects.toThrow(WorkshopSessionOwnedError);
    await expect(b.coordinator.deleteNamed(saved.sessionId)).rejects.toThrow(WorkshopSessionOwnedError);
    expect(await todos.write(read, [])).toEqual({ kind: 'refused', reason: 'session-busy' });
    expect((await store.readNamed(saved.sessionId))?.title).toBe('named');
    await a.coordinator.flushForClose();
    a.coordinator.releaseNamedOwnership();
    await expect(b.coordinator.openNamed(saved.sessionId)).resolves.toMatchObject({ restored: true });
  });

  it('retains the old claim on a failed Open and releases the unsuccessful destination', async () => {
    const { fs, store, a, b } = rooms();
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    const prior = await a.coordinator.saveNamed('Prior');
    const target = await store.saveNamed(checkpoint('target', 'Target'));
    fs.failRenameToPath = currentPath;
    await expect(a.coordinator.openNamed(target.sessionId)).rejects.toThrow();
    expect(a.coordinator.openRoomIdentity().namedSessionId).toBe(prior.sessionId);
    await expect(b.coordinator.openNamed(prior.sessionId)).rejects.toThrow(WorkshopSessionOwnedError);
    await expect(b.coordinator.openNamed(target.sessionId)).resolves.toMatchObject({ restored: true });
  });

  it('keeps the second rolling copy as an independent scratch if two slots restore the same named session', async () => {
    const { store, a, b } = rooms();
    const named = checkpoint('named', 'Saved words');
    await store.saveNamed(named);
    await a.store.writeCurrent(named);
    await b.store.writeCurrent(checkpoint('named', 'Local unsaved words'));
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    expect(a.coordinator.openRoomIdentity().namedSessionId).toBe(named.sessionId);
    expect(b.coordinator.openRoomIdentity().namedSessionId).toBeUndefined();
    expect((await b.store.readCurrent())?.sessionId).not.toBe(named.sessionId);
    expect((await b.store.readCurrent())?.workshop.excerpt?.text).toBe('Local unsaved words');
    expect((await store.readNamed(named.sessionId))?.workshop.excerpt?.text).toBe('Saved words');
  });

  it('publishes a previously absent slot once when two window stores both observed its absence', async () => {
    const { fs } = rooms();
    const left = setup(fs).store.forRoom(second);
    const right = setup(fs).store.forRoom(second);
    expect(await Promise.all([left.readCurrent(), right.readCurrent()])).toEqual([undefined, undefined]);
    const writes = await Promise.allSettled([left.writeCurrent(checkpoint('a', 'First')), right.writeCurrent(checkpoint('b', 'Second'))]);
    expect(writes.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const winner = writes[0].status === 'fulfilled' ? 'a' : 'b';
    expect((await right.readCurrent())?.sessionId).toBe(winner);
    expect((await right.list()).current?.sessionId).toBe(winner);
  });

  it.each([PRIMARY_WORKSHOP_ROOM_ID, second])('protects %s and its index when two windows restore and edit the same slot', async roomId => {
    const { fs, store } = rooms();
    const seeded = store.forRoom(roomId);
    await seeded.writeCurrent(checkpoint('original', 'Both windows saw this'));
    const load = (prefix: string) => setup(fs, prefix, {
      roomId, namedOwners: new WorkshopNamedSessionOwners(), store: setup(fs).store
    });
    const first = load('first');
    const secondWindow = load('second');
    await Promise.all([first.coordinator.initialize(), secondWindow.coordinator.initialize()]);
    for (const [room, text] of [[first, 'First manuscript'], [secondWindow, 'Second manuscript']] as const) {
      expect(room.session.getExcerpt()?.text).toBe('Both windows saw this');
      room.session.setExcerpt({ text, source: { kind: 'manual' } });
      room.coordinator.markDirty('edit');
    }
    const closed = await Promise.all([first.coordinator.flushForClose(), secondWindow.coordinator.flushForClose()]);
    expect(closed.filter(Boolean)).toHaveLength(1);
    const path = await seeded.resolveRevealPath('current');
    const winner = await seeded.readCurrent();
    const index = fs.json(path.replace(/\.json$/, '.summary.json')) as { summary: { excerptIdentity: string } };
    expect(index.summary.excerptIdentity).toBe(winner?.summary.excerptIdentity);
    const recovered = (await store.list()).sessions.filter(row => row.title.endsWith('(local recovery)'));
    expect(recovered).toHaveLength(1);
    const copy = await store.readNamed(recovered[0].sessionId);
    expect([winner?.workshop.excerpt?.text, copy?.workshop.excerpt?.text].sort()).toEqual(['First manuscript', 'Second manuscript']);

    const refused = closed[0] ? first : secondWindow;
    expect(closed.find(Boolean)).toEqual({ kind: 'preserved-session', sessionId: recovered[0].sessionId, title: recovered[0].title });
    refused.session.setExcerpt({ text: 'Updated after conflict', source: { kind: 'manual' } });
    refused.coordinator.markDirty('edit after conflict');
    const destination = await refused.coordinator.flushForClose();
    if (!destination) { throw new Error('Expected a reopenable recovery session'); }
    const notice = refused.coordinator.consumeRecoveryNotices().find(row => 'recoveryFileName' in row);
    expect(notice).toMatchObject({ sessionId: destination.sessionId, recoveryFileName: recovered[0].fileName });
    const reopened = setup(fs, 'reopened', { roomId: '313890db-d778-42ce-80e8-f3662463a160', namedOwners: new WorkshopNamedSessionOwners(), store: setup(fs).store });
    await reopened.coordinator.openNamed(destination.sessionId);
    expect(reopened.session.getExcerpt()?.text).toBe('Updated after conflict');
    const winningRoom = closed[0] ? secondWindow : first;
    expect(winningRoom.session.getExcerpt()?.text).toBe(winner?.workshop.excerpt?.text);

    // A writer in a third window can already be editing that recovery copy.
    await store.renameNamed(recovered[0].sessionId, 'Edited recovery');
    refused.session.setExcerpt({ text: 'Another local change', source: { kind: 'manual' } });
    refused.coordinator.markDirty('later edit');
    expect(await refused.coordinator.flushForClose()).toMatchObject({ kind: 'preserved-session' });
    expect((await store.readNamed(recovered[0].sessionId))?.title).toBe('Edited recovery');
    const next = (await store.list()).sessions.find(row => row.sessionId !== recovered[0].sessionId)!;
    expect((await store.readNamed(next.sessionId))?.workshop.excerpt?.text).toBe('Another local change');
    expect(await seeded.readCurrent()).toEqual(winner);
  });

  it.each([false, true])('closes to a verified destination after Save as New lost its rolling mirror (named changed again: %s)', async changedAgain => {
    const { fs, store, a } = rooms();
    await a.coordinator.initialize();
    await a.coordinator.flushForClose();
    const other = setup(fs).store;
    await other.readCurrent();
    await other.writeCurrent(checkpoint('winner', 'Other window'));
    const winner = fs.files.get(currentPath);
    a.session.setExcerpt({ text: 'Saved as a named session', source: { kind: 'manual' } });
    const named = await a.coordinator.saveNamed('My draft');
    if (changedAgain) {
      await other.renameNamed(named.sessionId, 'Next writer');
    }
    const destination = await a.coordinator.flushForClose();
    if (!destination) { throw new Error('Expected a verified close destination'); }
    expect(destination.kind).toBe('preserved-session');
    if (changedAgain) {
      expect(destination.sessionId).not.toBe(named.sessionId);
      expect((await store.readNamed(named.sessionId))?.title).toBe('Next writer');
    } else {
      expect(destination.sessionId).toBe(named.sessionId);
      expect(destination.title).toBe(named.title);
    }
    const fresh = setup(fs, 'new-room', { roomId: second, namedOwners: new WorkshopNamedSessionOwners(), store });
    await fresh.coordinator.openNamed(destination.sessionId);
    expect(fresh.session.getExcerpt()?.text).toBe('Saved as a named session');
    expect(fs.files.get(currentPath)).toEqual(winner);
  });

  it.each(['changed', 'removed'] as const)('recovers a pending mirror when its named source is %s before retry', async change => {
    const { fs, a } = rooms();
    await a.coordinator.initialize();
    await a.coordinator.flushForClose();
    const rollingBefore = fs.files.get(currentPath);
    expect(rollingBefore).toBeDefined();
    fs.failRenameToPath = currentPath;
    a.session.setExcerpt({ text: 'My latest manuscript', source: { kind: 'manual' } });
    a.coordinator.markDirty('edit');
    const named = await a.coordinator.saveNamed('My draft');
    await expect(a.coordinator.flushForClose()).rejects.toThrow(/EIO/);
    fs.failRenameToPath = undefined;

    const other = setup(fs).store;
    const baseline = await other.readNamed(named.sessionId);
    if (!baseline) { throw new Error('Expected the committed named session'); }
    if (change === 'changed') {
      await other.updateNamed(named.sessionId, checkpoint(named.sessionId, 'Other writer'), baseline);
    } else {
      await other.deleteNamed(named.sessionId);
    }
    const namedPath = `${directory}/${named.fileName}`;
    const winningBytes = fs.files.get(namedPath);
    const readNamed = a.store.readNamedWithRecovery.bind(a.store);
    const reads = jest.spyOn(a.store, 'readNamedWithRecovery').mockRejectedValueOnce(new Error('Source unavailable'));
    await expect(a.coordinator.flushForClose()).rejects.toThrow('Source unavailable');
    jest.spyOn(a.store, 'saveNamed').mockRejectedValueOnce(new Error('Recovery write failed'));
    await expect(a.coordinator.flushForClose()).rejects.toThrow('Recovery write failed');
    reads.mockImplementation(async id => {
      if (id !== named.sessionId) { throw new Error('Recovery read-back failed'); }
      return readNamed(id);
    });
    await expect(a.coordinator.flushForClose()).rejects.toThrow('Recovery read-back failed');
    reads.mockRestore();

    const destination = await a.coordinator.flushForClose();
    if (!destination) { throw new Error('Expected a verified recovery destination'); }
    expect(destination.sessionId).not.toBe(named.sessionId);
    expect(destination.kind).toBe('preserved-session');
    expect((await other.list()).sessions.filter(row => row.sessionId !== named.sessionId)).toHaveLength(1);
    const fresh = setup(fs, 'fresh', { roomId: second, store: setup(fs).store });
    await fresh.coordinator.openNamed(destination.sessionId);
    expect(fresh.session.getExcerpt()?.text).toBe('My latest manuscript');
    expect(fs.files.get(namedPath)).toEqual(winningBytes);
    expect(fs.files.get(currentPath)).toEqual(rollingBefore);
  });

  it('keeps a refused first-ever scratch write recoverable in the live slot until retry creates the file', async () => {
    const { fs, store, b } = rooms();
    const target = await b.store.resolveRevealPath('current');
    fs.failRenameToPath = target;
    await b.coordinator.initialize();
    b.session.setExcerpt({ text: 'Only copy so far', source: { kind: 'manual' } });
    b.coordinator.markDirty('first draft');
    await expect(b.coordinator.flushForClose()).rejects.toThrow(/EIO/);
    expect(fs.files.has(target)).toBe(false);
    expect(await store.listRoomCheckpoints()).toEqual([]);
    expect(b.session.getExcerpt()?.text).toBe('Only copy so far');
    fs.failRenameToPath = undefined;
    await b.coordinator.flushForClose();
    expect((await b.store.readCurrent())?.workshop.excerpt?.text).toBe('Only copy so far');
  });

  it('keeps a primary room save out of a replacement workspace during asynchronous snapshot capture', async () => {
    const fs = new MemoryFileSystem();
    let folder = root;
    const store = new WorkshopSessionStore(fs, {
      ...workspace, workspaceFolders: () => [{ name: 'novel', path: folder }]
    }, setup(fs).log, now);
    const { coordinator, session, ready } = setup(fs, 'primary', { roomId: PRIMARY_WORKSHOP_ROOM_ID, store });
    await coordinator.initialize();
    session.setExcerpt({ text: 'From the original workspace', source: { kind: 'manual' } });
    await coordinator.flush();
    const before = new Map(fs.files);
    ready.mockImplementationOnce(async () => { folder = '/workspace/replacement'; });

    await expect(coordinator.saveNamed('Original workspace draft')).rejects.toThrow(/workspace changed/);
    expect(fs.files).toEqual(before);
    expect(session.getExcerpt()?.text).toBe('From the original workspace');
  });

  it('refuses a save queued behind another room when the workspace changes while it waits', async () => {
    const fs = new MemoryFileSystem();
    let folder = root;
    const shared = new WorkshopSessionStore(fs, { ...workspace, workspaceFolders: () => [{ name: 'novel', path: folder }] }, setup(fs).log, now);
    const owners = new WorkshopNamedSessionOwners();
    const a = setup(fs, 'a', { roomId: PRIMARY_WORKSHOP_ROOM_ID, namedOwners: owners, store: shared });
    const b = setup(fs, 'b', { roomId: second, namedOwners: owners, store: shared });
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    await Promise.all([a.coordinator.flushForClose(), b.coordinator.flushForClose()]);
    const prior = await a.coordinator.saveNamed('Existing owner');
    const before = new Map(fs.files);
    let start!: () => void;
    let release!: () => void;
    const started = new Promise<void>(resolve => { start = resolve; });
    const barrier = new Promise<void>(resolve => { release = resolve; });
    const hold = b.coordinator.runSavedSessionOperation(async () => { start(); await barrier; });
    await started;
    const gate = jest.spyOn(owners, 'run');
    const save = a.coordinator.saveNamed('Wrong workspace');
    await new Promise(resolve => setImmediate(resolve));
    expect(gate).toHaveBeenCalled();
    folder = '/workspace/replacement';
    release();
    await hold;
    await expect(save).rejects.toThrow(/workspace changed/);
    await expect(a.store.saveNamed(checkpoint('late', 'After a later await'))).rejects.toThrow(/workspace changed/);
    expect(owners.owner(root, prior.sessionId)).toBe(PRIMARY_WORKSHOP_ROOM_ID);
    expect(owners.owner(folder, prior.sessionId)).toBeUndefined();
    expect(fs.files).toEqual(before);
  });

  it('waits for a held operation on close, retains the original file through a persistent failure and retries the latest edit', async () => {
    const { fs, a, b } = rooms();
    await Promise.all([a.coordinator.initialize(), b.coordinator.initialize()]);
    await Promise.all([a.coordinator.flushForClose(), b.coordinator.flushForClose()]);
    const file = await b.store.resolveRevealPath('current');
    const original = fs.files.get(file);
    let finish!: () => void;
    const held = new Promise<void>(resolve => { finish = resolve; });
    const operation = b.coordinator.runContextRefresh(async () => {
      await held;
      b.session.setExcerpt({ text: 'From the held operation', source: { kind: 'manual' } });
      b.coordinator.markDirty('late operation');
    });
    const close = b.coordinator.flushForClose();
    let closed = false;
    void close.then(() => { closed = true; }, () => { closed = true; });
    a.session.setExcerpt({ text: 'Other room finishes', source: { kind: 'manual' } });
    a.coordinator.markDirty('sibling edit');
    await a.coordinator.flushForClose();
    expect((await a.store.readCurrent())?.workshop.excerpt?.text).toBe('Other room finishes');
    expect(closed).toBe(false);
    fs.failRenameToPath = file;
    finish();
    await operation;
    await expect(close).rejects.toThrow(/EIO/);
    expect(fs.files.get(file)).toEqual(original);
    fs.failRenameToPath = undefined;
    await b.coordinator.flushForClose();
    expect((await b.store.readCurrent())?.workshop.excerpt?.text).toBe('From the held operation');
  });

  it('surfaces an unsuccessful close and retries the original scratch when storage recovers', async () => {
    const { fs, b } = rooms();
    await b.coordinator.initialize();
    await b.coordinator.flushForClose();
    const target = await b.store.resolveRevealPath('current');
    fs.failRenameToPath = target;
    b.session.setExcerpt({ text: 'Waiting for disk', source: { kind: 'manual' } });
    b.coordinator.markDirty('changed excerpt');
    await expect(b.coordinator.flushForClose()).rejects.toThrow(/EIO/);
    fs.failRenameToPath = undefined;
    await b.coordinator.flushForClose();
    expect((await b.store.readCurrent())?.workshop.excerpt?.text).toBe('Waiting for disk');
  });
});
