import { MessageType, WorkshopTurn } from '@messages';
import {
  WorkshopBranchOutcome,
  WorkshopRewindRefusedError,
  WorkshopWorkspaceChangedError
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { scriptedCheckpoint } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

/** The source reports the outcome. Only its reserved destination receives the cut and edit. */
describe('Workshop Branch route', () => {
  const checkpoint = { ...scriptedCheckpoint('branch-1'), title: 'Chapter 3 — Felix — branch, unsaved' };
  const outcome = (overrides: Partial<WorkshopBranchOutcome> = {}): WorkshopBranchOutcome => ({
    source: { sessionId: 'chapter-3', title: 'Chapter 3 — Felix' },
    branch: checkpoint,
    summary: {
      keptThroughTurnId: 'turn-1-system-1',
      removedTurnCount: 2,
      droppedConversationKeys: [],
      removedTodoCount: 0,
      releasedWidgetConfigIds: []
    },
    ...overrides
  });

  const sentRoom = async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();
    await harness.router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Open the room.' }
    ) as any);
    const turns = harness.session.readRoomLedger();
    const writerTurn = turns.find((turn) => turn.participant === 'writer')!;
    const reply = turns.find((turn) => turn.participant === 'host')!;
    harness.postMessage.mockClear();
    return { ...harness, writerTurn, reply };
  };

  const branch = (
    harness: Awaited<ReturnType<typeof sentRoom>>,
    turn: Pick<WorkshopTurn, 'id'>
  ) => harness.router.route(message(
    MessageType.WORKSHOP_BRANCH_SESSION,
    { turnId: turn.id, roomRevision: harness.session.readRoomRevision() }
  ) as any);

  const lastResult = (harness: Awaited<ReturnType<typeof sentRoom>>) =>
    harness.posted(MessageType.WORKSHOP_SESSION_ACTION_RESULT).at(-1)?.payload;

  it('binds the destination on receipt and sends the finished cut only there', async () => {
    const harness = await sentRoom();
    let finishCut!: (result: WorkshopBranchOutcome) => void;
    harness.persistence.branchFrom.mockReturnValue(new Promise(resolve => { finishCut = resolve; }));

    harness.reserveWorkshopBranch.mockReturnValue({ open: harness.openWorkshopBranch, sourceTitle: 'Chapter 3 — Felix' });
    const pending = branch(harness, harness.reply);
    expect(harness.reserveWorkshopBranch).toHaveBeenCalledTimes(1);
    expect(harness.persistence.branchFrom).toHaveBeenCalledWith(
      { kind: 'afterTurn', turnId: harness.reply.id }, 'Chapter 3 — Felix'
    );
    expect(harness.reserveWorkshopBranch.mock.invocationCallOrder[0])
      .toBeLessThan(harness.persistence.branchFrom.mock.invocationCallOrder[0]);
    const otherTab = jest.fn();
    harness.reserveWorkshopBranch.mockReturnValue({ open: otherTab });
    finishCut(outcome());
    await pending;

    expect(harness.openWorkshopBranch).toHaveBeenCalledWith(checkpoint, []);
    expect(otherTab).not.toHaveBeenCalled();
    expect(harness.posted(MessageType.WORKSHOP_SESSION_STATE)).toEqual([]);
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED)).toEqual([]);
    expect(lastResult(harness)).toEqual({
      action: 'branch',
      ok: true,
      message: 'Branched “Chapter 3 — Felix” into “Chapter 3 — Felix — branch, unsaved” in a new Workshop tab. ' +
        '2 later turns stay in “Chapter 3 — Felix”.'
    });
  });

  it('branches from a writer message as an edit in the branch', async () => {
    const harness = await sentRoom();
    harness.persistence.branchFrom.mockResolvedValue(outcome({
      summary: {
        keptThroughTurnId: 'turn-1-system-1',
        removedTurnCount: 1,
        droppedConversationKeys: ['host'],
        removedTodoCount: 0,
        releasedWidgetConfigIds: []
      },
      composerRestore: {
        text: 'Open the room.',
        attachmentIds: [],
        unrestoredAttachmentLabels: ['draft-notes.md']
      }
    }));

    await branch(harness, harness.writerTurn);

    expect(harness.persistence.branchFrom).toHaveBeenCalledWith(
      { kind: 'beforeTurn', turnId: harness.writerTurn.id }, undefined
    );
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED)).toEqual([]);
    expect(harness.openWorkshopBranch).toHaveBeenCalledWith(checkpoint, [expect.objectContaining({
      type: MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED, payload: { text: 'Open the room.' }
    })]);
    expect(lastResult(harness)?.message).toBe(
      'Branched “Chapter 3 — Felix” into “Chapter 3 — Felix — branch, unsaved” in a new Workshop tab. ' +
      '1 later turn stays in “Chapter 3 — Felix”. The host starts fresh from here. ' +
      'Re-attach draft-notes.md before you send it again.'
    );
  });

  it('reopens a widget message\'s widget in the branch', async () => {
    const harness = await sentRoom();
    harness.persistence.branchFrom.mockResolvedValue(outcome({
      widgetRestore: { widgetConfigId: 'wc-1' }
    }));

    await branch(harness, harness.writerTurn);

    expect(harness.posted(MessageType.WORKSHOP_WIDGET_CONFIG_RESTORED)).toEqual([]);
    expect(harness.openWorkshopBranch).toHaveBeenCalledWith(checkpoint, [expect.objectContaining({
      type: MessageType.WORKSHOP_WIDGET_CONFIG_RESTORED, payload: { widgetConfigId: 'wc-1' }
    })]);
  });

  it.each([
    ['before-rewind-support', 'Saved before rewind support.'],
    ['busy', 'Wait for the current response to finish.'],
    ['not-a-rest-point', "Can't branch from this point."]
  ] as const)('reports the host re-check\'s %s refusal in branch terms', async (reason, text) => {
    const harness = await sentRoom();
    harness.persistence.branchFrom.mockRejectedValue(new WorkshopRewindRefusedError(reason));

    await branch(harness, harness.reply);

    expect(lastResult(harness)).toEqual({ action: 'branch', ok: false, message: text });
  });

  it('reports the accepted-workspace refusal without opening the destination', async () => {
    const harness = await sentRoom();
    const refusal = new WorkshopWorkspaceChangedError();
    harness.persistence.branchFrom.mockRejectedValue(refusal);
    await branch(harness, harness.reply);
    expect(lastResult(harness)).toEqual({ action: 'branch', ok: false, message: refusal.message });
    expect(harness.openWorkshopBranch).not.toHaveBeenCalled();
  });

  it('reports an open failure without logging the draft or checkpoint title', async () => {
    const harness = await sentRoom();
    harness.persistence.branchFrom.mockResolvedValue(outcome());
    harness.openWorkshopBranch.mockRejectedValue(new Error('private checkpoint title and draft'));

    await branch(harness, harness.reply);

    expect(lastResult(harness)).toEqual({
      action: 'branch',
      ok: false,
      message: 'Could not open the branch in a new Workshop tab.'
    });
    expect(JSON.stringify(jest.mocked(harness.log.appendLine).mock.calls)).not.toContain('private checkpoint');
    expect(harness.posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED)).toEqual([]);
  });

  it('refuses a bubble that offers no branch without asking the coordinator', async () => {
    const harness = await sentRoom();
    const marker = harness.session.readRoomLedger().find((turn) => turn.participant === 'session');

    await branch(harness, marker ?? { id: 'turn-unknown' });

    expect(harness.reserveWorkshopBranch).not.toHaveBeenCalled();
    expect(harness.persistence.branchFrom).not.toHaveBeenCalled();
    expect(lastResult(harness)).toEqual({
      action: 'branch',
      ok: false,
      message: "Can't branch from this point."
    });
  });

  it.each([undefined, -1])('rejects a mismatched room revision (%s) even when the turn exists', async roomRevision => {
    const harness = await sentRoom();
    await harness.router.route(message(MessageType.WORKSHOP_BRANCH_SESSION, {
      turnId: harness.reply.id, roomRevision
    }) as never);

    expect(harness.reserveWorkshopBranch).not.toHaveBeenCalled();
    expect(harness.persistence.branchFrom).not.toHaveBeenCalled();
    expect(lastResult(harness)).toMatchObject({
      action: 'branch', ok: false, message: 'The room changed before it could be branched.'
    });
  });

  it('is gated like every room mutation while another session operation is pending', async () => {
    const harness = await sentRoom();
    harness.persistence.isSessionOperationPending.mockReturnValue(true);

    await branch(harness, harness.reply);

    expect(harness.reserveWorkshopBranch).not.toHaveBeenCalled();
    expect(harness.persistence.branchFrom).not.toHaveBeenCalled();
    expect(lastResult(harness)).toMatchObject({ action: 'branch', ok: false });
  });

  it('reports an unavailable destination before asking for the cut', async () => {
    const harness = await sentRoom();
    harness.reserveWorkshopBranch.mockReturnValue(undefined);

    await branch(harness, harness.reply);

    expect(harness.persistence.branchFrom).not.toHaveBeenCalled();
    expect(lastResult(harness)).toMatchObject({
      action: 'branch', ok: false, message: 'Opening a new Workshop tab is unavailable.'
    });
  });
});
