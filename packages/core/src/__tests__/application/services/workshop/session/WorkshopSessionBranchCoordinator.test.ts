/** An unsaved branch holds the oracle's cut in a separate room. */
import * as rewindModule from '@/application/services/workshop/session/WorkshopSessionRewind';
import {
  WorkshopRewindRefusedError
} from '@/application/services/workshop/session/WorkshopSessionRewind';
import type { WorkshopRewindCut } from '@/application/services/workshop/session/WorkshopRewindPolicy';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import { clonePersistedJson } from '@/application/services/workshop/persistedJson';
import type { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { runCanonicalScriptedRoom, ScriptedRestPoint, ScriptedWorkshopRoom } from './ScriptedWorkshopRoom';
import { HARNESS_ROOT, harnessNow, scriptedCheckpoint, setupCoordinator } from './WorkshopCoordinatorHarness';
import { expectedRewoundRoom } from './WorkshopRewindOracle';

const after = (turnId: string): WorkshopRewindCut => ({ kind: 'afterTurn', turnId });
const before = (turnId: string): WorkshopRewindCut => ({ kind: 'beforeTurn', turnId });

const restPoint = (room: ScriptedWorkshopRoom, label: string): ScriptedRestPoint =>
  room.restPoints.find((point) => point.label === label)!;

const SESSIONS_DIRECTORY = `${HARNESS_ROOT}/prose-minion/sessions`;
const NOW = harnessNow().toISOString();
const BRANCH_SLOT = 'd64789b9-8bd4-4a2a-8096-14bceef444be';
/** The source was saved on an earlier day, so every fresh branch field shows. */
const SOURCE_TIME = '2026-09-01T09:00:00.000Z';
const SOURCE_TIMEZONE = 'America/Chicago';

/** The canonical room as a named session saved earlier, in its own timezone. */
function sourceCheckpoint(room: ScriptedWorkshopRoom): WorkshopPersistedSessionV2 {
  const checkpoint = scriptedCheckpoint('scripted', room);
  return {
    ...checkpoint,
    createdAt: SOURCE_TIME,
    updatedAt: SOURCE_TIME,
    savedAt: SOURCE_TIME,
    temporal: {
      ...checkpoint.temporal,
      startedAt: SOURCE_TIME,
      lastActivityAt: SOURCE_TIME,
      timezone: SOURCE_TIMEZONE,
      personaNotices: [{ conversationKey: 'host', notifiedAt: SOURCE_TIME }]
    }
  };
}

/** The canonical room, saved as a named session and opened as the live room. */
async function openCanonicalSession(room: ScriptedWorkshopRoom = runCanonicalScriptedRoom()) {
  const harness = setupCoordinator();
  const checkpoint = sourceCheckpoint(room);
  await harness.store.saveNamed(checkpoint);
  await harness.coordinator.initialize();
  await harness.coordinator.openNamed('scripted');
  const sourcePath = await harness.store.resolveRevealPath('scripted');
  return { ...harness, room, checkpoint, sourcePath };
}

const textOf = async (fs: MemoryFileSystem, filePath: string): Promise<string> =>
  new TextDecoder().decode(await fs.readFile(filePath));

/** Every file in the sessions directory, by name, with its exact contents. */
async function sessionFiles(fs: MemoryFileSystem): Promise<Record<string, string>> {
  const entries = await fs.readDirectory(SESSIONS_DIRECTORY);
  const files: Record<string, string> = {};
  for (const [name] of entries) {
    files[name] = await textOf(fs, `${SESSIONS_DIRECTORY}/${name}`);
  }
  return files;
}

/** The browser preview rule: the latest non-session turn with content. */
const previewOf = (workshop: WorkshopSessionStateV1): string | undefined =>
  [...workshop.turns].reverse()
    .find((turn) => turn.participant !== 'session' && turn.content.trim().length > 0)
    ?.content.replace(/\s+/g, ' ').trim().slice(0, 180);

const refusalOf = async (operation: Promise<unknown>): Promise<unknown> => {
  try {
    await operation;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the operation to be refused');
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the Branch key proof over the canonical scripted room (ADR 2026-09-30 §7)', () => {
  const room = runCanonicalScriptedRoom();
  const final = room.restPoints.at(-1)!;
  const floor = final.workshop.turns.findIndex((turn) => turn.artifact === 'standing_directive_change');
  const points = room.restPoints.filter((point) =>
    final.workshop.turns.findIndex((turn) => turn.id === point.headTurnId) >= floor);

  it('covers every rest point but the start, which precedes the directive floor', () => {
    expect(points).toHaveLength(room.restPoints.length - 1);
    expect(points.length).toBeGreaterThanOrEqual(17);
  });

  it.each(points.map((point, index) => [`${index + 1}: ${point.label}`, point] as const))(
    'branches at rest point %s into the oracle\'s room, the source byte-identical',
    async (_label, point) => {
      const harness = await openCanonicalSession(room);
      const sourceBefore = await textOf(harness.fs, harness.sourcePath);
      const sourceRoom = clonePersistedJson(harness.session.exportCommittedState());
      const expected = expectedRewoundRoom(point, final);

      const outcome = await harness.coordinator.branchFrom(after(point.headTurnId));

      const branch = outcome.branch;
      // The cut room is exactly the one a rewind to this point produces.
      expect({ workshop: branch.workshop, conversations: branch.conversations })
        .toEqual({ workshop: expected.workshop, conversations: expected.archive });
      // Only the envelope is new: identity, times, temporal start, title and summary.
      expect(branch).toEqual({
        schemaVersion: 2,
        sessionId: outcome.branch.sessionId,
        title: 'Scripted room — branch',
        createdAt: NOW,
        updatedAt: NOW,
        temporal: {
          schemaVersion: 1,
          startedAt: NOW,
          timezone: SOURCE_TIMEZONE,
          lastActivityAt: NOW,
          personaNotices: []
        },
        summary: branch.summary,
        workshop: branch.workshop,
        conversations: branch.conversations
      });
      // The browser row describes the cut room, not the source.
      expect(branch.summary.turnCount).toBe(expected.workshop.turns.length);
      expect(branch.summary.preview).toBe(previewOf(expected.workshop));
      expect(outcome.branch.sessionId).not.toBe('scripted');
      expect(outcome.summary).toEqual({
        keptThroughTurnId: point.headTurnId,
        removedTurnCount: final.workshop.turns.length - point.workshop.turns.length,
        droppedConversationKeys: expected.droppedConversationKeys,
        removedTodoCount: 0,
        releasedWidgetConfigIds: expected.releasedWidgetConfigIds
      });
      // The source session's file is untouched, byte for byte.
      expect(await textOf(harness.fs, harness.sourcePath)).toBe(sourceBefore);
      expect(clonePersistedJson(harness.session.exportCommittedState())).toEqual(sourceRoom);
      expect(harness.coordinator.openRoomIdentity().namedSessionId).toBe('scripted');
    }
  );
});

describe('WorkshopSessionPersistenceCoordinator.branchFrom (ADR 2026-09-30 §7)', () => {
  it('installs the cut with independent histories and defers its rolling write to close', async () => {
    const { coordinator, time, room, fs, log } = await openCanonicalSession();
    expect(coordinator.beginInteraction()).toBeDefined();
    time.commitNotice(time.prepareNotice('host')!);
    const filesBefore = await sessionFiles(fs);
    const outcome = await coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId));
    const destination = setupCoordinator({ fileSystem: fs, roomId: BRANCH_SLOT });
    const identity = { sessionId: outcome.branch.sessionId, title: 'Scripted room — branch', namedSessionId: undefined };

    await destination.coordinator.installBranch(outcome.branch);
    for (let read = 0; read < 2; read++) {
      const rows = await destination.coordinator.list();
      expect(rows.current).toMatchObject({ sessionId: identity.sessionId, title: identity.title, kind: 'current' });
      expect(rows.sessions.map(row => row.sessionId)).toEqual(['scripted']);
    }
    expect((await destination.coordinator.list('Where should the chapter end?')).current).toBeUndefined();
    expect((await destination.coordinator.list('What is this scene doing?')).current?.sessionId).toBe(identity.sessionId);
    expect(await sessionFiles(fs)).toEqual(filesBefore);
    expect(destination.coordinator.openRoomIdentity()).toEqual(identity);
    expect(destination.time.prepareNotice('host')).toMatchObject({ reason: 'session_resume' });
    expect(destination.coordinator.takeHighlightRestoreOpening()).toBeUndefined();
    expect(coordinator.openRoomIdentity().namedSessionId).toBe('scripted');
    expect(coordinator.beginInteraction()).toBeUndefined();
    expect(clonePersistedJson(destination.session.exportCommittedState())).toEqual(outcome.branch.workshop);

    await destination.coordinator.flushForClose();
    const reopened = setupCoordinator({ fileSystem: fs, roomId: BRANCH_SLOT });
    expect((await reopened.coordinator.initialize()).restored).toBe(true);
    expect(reopened.coordinator.openRoomIdentity()).toEqual(identity);
    expect(clonePersistedJson(reopened.session.exportCommittedState())).toEqual(outcome.branch.workshop);
    expect((await coordinator.list()).sessions.map(entry => entry.sessionId)).toEqual(['scripted']);
    const saved = await reopened.coordinator.saveNamed('Another direction');
    expect(saved.sessionId).not.toBe('scripted');
    expect((await coordinator.list()).sessions.map(entry => entry.title).sort()).toEqual(['Another direction', 'Scripted room']);

    const line = (log.appendLine as jest.Mock).mock.calls.map(([value]) => String(value)).find(value => value.includes('Branch cut'));
    expect(line).toContain(`source=scripted, branch=${outcome.branch.sessionId}`);
    expect(line).not.toContain('Scripted room');
    expect(line).not.toContain('Where should the chapter end?');
  });

  describe('a writer-message branch is an edit in the branch', () => {
    it('re-seeds the composer and restages the message attachments under their ids', async () => {
      const { coordinator, session, store, room } = await openCanonicalSession();
      const message = room.session.readRoomLedger().find((turn) =>
        turn.participant === 'writer' && turn.content === 'Does the revision land?')!;

      const outcome = await coordinator.branchFrom(before(message.id));

      expect(outcome.composerRestore).toEqual({
        text: 'Does the revision land?',
        attachmentIds: [expect.stringMatching(/^ta-\d+$/)],
        unrestoredAttachmentLabels: []
      });
      const [restagedId] = outcome.composerRestore!.attachmentIds;
      const branch = outcome.branch;
      expect(branch.workshop.pendingMessageAttachments).toEqual([
        expect.objectContaining({ id: restagedId, label: 'beat-sheet.md' })
      ]);
      expect(branch.workshop.pendingMessageAttachments?.[0].content).toBe('Beat one: the cup. Beat two: the sill.');
      expect(session.collectMessageAttachments().map(item => item.id)).not.toContain(restagedId);
      // The source still holds the message as it was sent.
      expect((await store.readNamed('scripted'))!.workshop.turns.some((turn) => turn.id === message.id))
        .toBe(true);
    });

    it('reopens a widget message\'s released config (Sprint 03 kickoff decision 3)', async () => {
      const { coordinator, room } = await openCanonicalSession();
      const message = room.session.readRoomLedger()
        .find((turn) => turn.widgetCommit?.rail === 'thread-artifact')!;

      const outcome = await coordinator.branchFrom(before(message.id));

      expect(outcome.widgetRestore).toEqual({ widgetConfigId: message.widgetCommit!.widgetConfigId });
      expect(outcome.composerRestore).toBeUndefined();
    });

    it('sends a reopened widget message back to the host it addressed, not a later chat target (PR #120 review F-02)', async () => {
      const room = new ScriptedWorkshopRoom().start();
      room.hostMessage('Opening?');
      room.inviteGuest('margot', 'Margot, read this with us.');
      room.hostWidgetCommit();
      room.guestMessage('margot', 'How does the voice sound?');
      const { coordinator, session } = await openCanonicalSession(room);
      expect(session.getChatTarget()).toEqual({ kind: 'personaGuest', personaId: 'margot' });
      const message = room.session.readRoomLedger()
        .find((turn) => turn.widgetCommit?.rail === 'thread-artifact')!;

      const outcome = await coordinator.branchFrom(before(message.id));

      expect(outcome.widgetRestore).toEqual({ widgetConfigId: message.widgetCommit!.widgetConfigId });
      // Margot is still in the branch; a recommit from the reopened sheet goes to the host.
      expect(session.getPersonaGuestConversationId('margot')).toBeDefined();
      expect(session.getChatTarget()).toEqual({ kind: 'personaGuest', personaId: 'margot' });
      expect(outcome.branch.workshop.participants.chatTarget)
        .toEqual({ kind: 'host' });
    });
  });

  it('branches from an unnamed rolling room without writing any file', async () => {
    const { coordinator, store, fs } = setupCoordinator();
    const room = runCanonicalScriptedRoom();
    await store.writeCurrent(scriptedCheckpoint('rolling', room));
    await coordinator.initialize();
    const filesBefore = await sessionFiles(fs);
    const outcome = await coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId));
    expect(outcome.source.sessionId).toBe('rolling');
    expect(outcome.branch.sessionId).not.toBe('rolling');
    expect(await sessionFiles(fs)).toEqual(filesBefore);
  });

  it('keeps a cut at the startup marker available to reopen until explicitly saved', async () => {
    const source = setupCoordinator();
    await source.coordinator.initialize();
    await source.coordinator.flush();
    expect(await source.coordinator.unsavedRoomStatus()).toBe('empty');
    const start = source.session.readRoomLedger()[0];
    const outcome = await source.coordinator.branchFrom(after(start.id), 'Workshop 2');
    const target = setupCoordinator({ fileSystem: source.fs, roomId: BRANCH_SLOT });
    await target.coordinator.installBranch(outcome.branch);
    expect(outcome.branch.title).toBe('Workshop 2 — branch');
    expect(await target.coordinator.unsavedRoomStatus()).toBe('unsaved');
    await target.coordinator.flushForClose();
    expect(await source.store.listUnsavedRooms()).toEqual([
      expect.objectContaining({ roomId: BRANCH_SLOT, title: outcome.branch.title })
    ]);
    await target.coordinator.saveNamed(outcome.branch.title);
    expect(await target.coordinator.unsavedRoomStatus()).toBe('saved');
    expect(await source.store.listUnsavedRooms()).toEqual([]);
  });

  it('installs an unnamed cut in memory without a project store', async () => {
    const { coordinator, session } = setupCoordinator({ workspace: 'none' });
    const source = scriptedCheckpoint('in-memory');
    await coordinator.installBranch(source);
    const outcome = await coordinator.branchFrom(after(source.workshop.turns.at(-1)!.id));
    const target = setupCoordinator({ workspace: 'none', roomId: BRANCH_SLOT });
    const status = jest.fn();
    target.coordinator.addSessionSaveStatusListener(status);
    await target.coordinator.installBranch(outcome.branch);
    target.coordinator.markDirty('a memory-only edit');
    await target.coordinator.flushForClose();
    expect(status.mock.calls.map(([event]) => event.status)).toEqual(['unsaved', 'unsaved']);
    expect(target.coordinator.openRoomIdentity()).toMatchObject({ sessionId: outcome.branch.sessionId, namedSessionId: undefined });
    expect(target.session.readRoomLedger()).toEqual(session.readRoomLedger());
  });

  describe('refusals (the host re-checks; webview gating is advisory)', () => {
    it('refuses while a run is active', async () => {
      const { coordinator, session, room } = await openCanonicalSession();
      session.beginPersonaMessage('in-flight', 'Still thinking…');

      const refusal = await refusalOf(coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId)));

      expect(refusal).toBeInstanceOf(WorkshopRewindRefusedError);
      expect((refusal as WorkshopRewindRefusedError).reason).toBe('busy');
    });

    it.each(['before the gesture', 'during assistant setup'])('refuses a multi-root source after a root is removed %s', async timing => {
      const { coordinator, session, fs, workspace, ensureAssistantReady } = setupCoordinator();
      const roots = [{ name: 'novel', path: HARNESS_ROOT }, { name: 'notes', path: '/workspace/notes' }];
      jest.spyOn(workspace, 'workspaceFolders').mockImplementation(() => roots);
      await coordinator.initialize();
      const start = session.readRoomLedger()[0];
      const original = session.exportCommittedState();
      const exportRoom = jest.spyOn(session, 'exportCommittedState');
      let release!: () => void;
      let enter!: () => void;
      const entered = new Promise<void>(resolve => { enter = resolve; });
      const ready = new Promise<void>(resolve => { release = resolve; });
      ensureAssistantReady.mockImplementationOnce(() => { enter(); return ready; });
      if (timing === 'before the gesture') { roots.pop(); }
      const cutting = coordinator.branchFrom(after(start.id));
      if (timing === 'during assistant setup') {
        await entered;
        roots.pop();
      }
      release();
      await expect(cutting).rejects.toThrow('The Workshop workspace changed after this session was loaded.');
      expect(exportRoom).not.toHaveBeenCalled();
      expect(session.exportCommittedState()).toEqual(original);
      expect(fs.files.size).toBe(0);
    });

    it('refuses a source generation invalidated after the gesture', async () => {
      const { coordinator, session, room, fs } = await openCanonicalSession();
      const filesBefore = await sessionFiles(fs);
      const pending = coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId));
      session.invalidatePendingRoomReads();
      await expect(pending).rejects.toMatchObject({ reason: 'not-a-rest-point' });
      expect(await sessionFiles(fs)).toEqual(filesBefore);
    });

    it('refuses while another session operation is pending', async () => {
      const { coordinator, room } = await openCanonicalSession();
      const saving = coordinator.saveNamed('Another title', 'scripted');

      const refusal = await refusalOf(coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId)));

      expect((refusal as WorkshopRewindRefusedError).reason).toBe('busy');
      await saving;
    });

    it.each<[string, (room: ScriptedWorkshopRoom) => WorkshopRewindCut, string]>([
      ['a position inside a run', (room) =>
        after(room.session.readRoomLedger().find((turn) => turn.capability !== undefined)!.id),
      'not-a-rest-point'],
      ['a point across the directive change', (room) =>
        after(restPoint(room, 'start').headTurnId),
      'before-directive-change']
    ])('refuses %s without writing anything', async (_label, cutFor, reason) => {
      const { coordinator, session, fs, room } = await openCanonicalSession();
      const roomBefore = session.exportCommittedState();
      const filesBefore = await sessionFiles(fs);

      const refusal = await refusalOf(coordinator.branchFrom(cutFor(room)));

      expect((refusal as WorkshopRewindRefusedError).reason).toBe(reason);
      expect(session.exportCommittedState()).toEqual(roomBefore);
      expect(await sessionFiles(fs)).toEqual(filesBefore);
    });

  });

  it('cuts a changed or deleted named source from the live room', async () => {
    const { coordinator, session, fs, room, sourcePath } = await openCanonicalSession();
    await fs.delete(sourcePath);
    const filesBefore = await sessionFiles(fs);
    const before = session.exportCommittedState();
    const outcome = await coordinator.branchFrom(after(restPoint(room, 'prose report').headTurnId));
    expect(outcome.summary.removedTurnCount).toBeGreaterThan(0);
    expect(await sessionFiles(fs)).toEqual(filesBefore);
    expect(session.exportCommittedState()).toEqual(before);
  });

  it('leaves the source intact after a failed cut or destination import', async () => {
    const { coordinator, session, manager, fs, room } = await openCanonicalSession();
    const before = session.exportCommittedState();
    const conversationCount = manager.getActiveConversationCount();
    const filesBefore = await sessionFiles(fs);
    const cut = after(restPoint(room, 'prose report').headTurnId);
    jest.spyOn(rewindModule, 'rewindWorkshopSession').mockImplementationOnce(() => { throw new Error('cut failed'); });
    await expect(coordinator.branchFrom(cut)).rejects.toThrow('cut failed');
    const outcome = await coordinator.branchFrom(cut);
    const target = setupCoordinator({ fileSystem: fs, roomId: BRANCH_SLOT });
    target.assistant.importWorkshopConversationArchive.mockRejectedValueOnce(new Error('destination failed'));
    await expect(target.coordinator.installBranch(outcome.branch)).rejects.toThrow('destination failed');
    expect(session.exportCommittedState()).toEqual(before);
    expect(manager.getActiveConversationCount()).toBe(conversationCount);
    expect(await sessionFiles(fs)).toEqual(filesBefore);
  });
});
