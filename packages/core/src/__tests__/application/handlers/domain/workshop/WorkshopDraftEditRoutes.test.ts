import { MessageType, type WorkshopDraftEditAnswer, type WorkshopTurn } from '@messages';
import type { DraftEditRunApproval, DraftEditRunEstimate, DraftEditRunResult } from '@/application/services/DraftEditRunStarter';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { validateWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1Integrity';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { rewindWorkshopSession } from '@/application/services/workshop/session/WorkshopSessionRewind';
import { setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { createWorkshopRouteTestHarness, analysisResult, message } from './WorkshopRouteTestHarness';

const reply = 'Try a check.\n<prose-minion-draft-edit-run><pass>proofread</pass><group>characters</group><path>Characters/raven.md</path></prose-minion-draft-edit-run>';
const quote: DraftEditRunEstimate = { kind: 'ready', planKey: 'approved', words: 12, calls: 1, model: 'alice', usd: .05, reads: 'document', excluded: 0 };
const success: DraftEditRunResult = { kind: 'ran', pass: 'proofread', outcome: {
  kind: 'completed', flagged: 2, byCategory: { spelling: 2 }, judgmentCalls: 0, chunks: { total: 1, completed: 1 },
  dropped: { protected: 0, unanchored: 1, overlapping: 0, stale: 0, malformed: 0, accepted: 0 },
  rejectedChunks: { saved: 0, unsaved: 0 }, usage: { costUsd: .03 } as never
} };
const settle = async () => { await new Promise(resolve => setImmediate(resolve)); };
const estimate = MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE;
const run = MessageType.WORKSHOP_DRAFT_EDIT_RUN;
const stop = MessageType.WORKSHOP_DRAFT_EDIT_STOP;
const cancel = MessageType.WORKSHOP_DRAFT_EDIT_CANCEL;

async function setup(mode: 'host' | 'guest' | 'selection' = 'host') {
  const starter = {
    estimate: jest.fn(async () => quote),
    run: jest.fn(async (_request: unknown, approval: DraftEditRunApproval): Promise<DraftEditRunResult> => {
      if (!approval.stillAuthorized()) {
        return { kind: 'withdrawn' };
      }
      approval.dispatched();
      return success;
    })
  };
  const h = createWorkshopRouteTestHarness({ draftEditRunStarter: starter });
  const route = (type: MessageType, payload: object) => h.router.route(message(type, payload) as never);
  const send = (text: string) => route(MessageType.WORKSHOP_SEND_MESSAGE, { text });
  if (mode === 'selection') {
    h.session.setExcerpt({ text: 'The raven.', source: {
      kind: 'editor-selection', sourceUri: 'file:///ws/Characters/raven.md',
      relativePath: 'Characters/raven.md', startLine: 1, endLine: 1
    } });
  } else {
    await h.pin();
  }
  if (mode === 'guest') {
    h.service.startWorkshopGuestConversation.mockResolvedValueOnce(analysisResult(reply, { conversationId: 'guest-conv' }) as never);
    await route(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Check this.' });
  } else {
    h.service.startWorkshopPersonaConversation.mockResolvedValueOnce(analysisResult(reply, { conversationId: 'host-conv' }) as never);
    await send('Check the file.');
  }
  await settle();
  const turn = () => h.session.readRoomLedger().find(t => t.draftEditRun)!;
  const turnId = turn().id;
  const press = (type: MessageType, extra: object = {}) => route(type, {
    turnId, requestId: type, scope: 'document', roomRevision: h.session.readRoomRevision(),
    ...(type === run ? { planKey: quote.planKey } : {}), ...extra
  });
  const answers = (): WorkshopDraftEditAnswer[] => h.posted(MessageType.WORKSHOP_DRAFT_EDIT_RESULT).map(entry => entry.payload);
  const lastSent = () => (h.service.continueConversation as jest.Mock).mock.calls.at(-1)[1] as string;
  return { h, turn, starter, route, send, press, answers, lastSent };
}

describe('Draft Edit through the room routes', () => {
  it('requires the displayed plan, rejects two Runs and records counts in one transcript event', async () => {
    const { h, turn, starter, press, answers } = await setup();
    expect(starter.estimate).not.toHaveBeenCalled();
    await press(run);
    await press(estimate);
    expect(answers().at(-1)?.outcome).toBe('priced');
    await press(run, { planKey: 'different' });
    expect(starter.run).not.toHaveBeenCalled();
    await Promise.all([press(run), press(run)]);
    expect(h.persistence.checkpointDraftEditRun).toHaveBeenCalledTimes(1);
    expect(starter.run).toHaveBeenCalledTimes(1);
    expect(turn().draftEditRun?.claim?.result).toMatchObject({ kind: 'completed', flagged: 2, dropped: 1, costUsd: .03 });
    await press(run);
    expect(starter.run).toHaveBeenCalledTimes(1);
    const transcript = projectWorkshopTranscript(h.session.readRoomLedger(), { title: 'Alice', exportedAt: 0 });
    const events = transcript.entries.filter(entry => entry.kind === 'event' && entry.text.includes('Proofread'));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ text: expect.stringContaining('spelling 2') });
    expect(h.service.continueConversation).not.toHaveBeenCalled();
    expect((h.log.appendLine as jest.Mock).mock.calls.filter(([line]) => String(line).includes('Draft Edit')).join('')).not.toMatch(/raven|seventeen/);
  });

  it.each(['host', 'selection'] as const)('withdraws permission if the target changes during pricing (%s)', async mode => {
    const { h, starter, press, turn } = await setup(mode);
    const scope = mode === 'selection' ? 'selection' : 'document';
    const paid = jest.fn();
    starter.run.mockImplementationOnce(async (_request, approval) => {
      if (mode === 'selection') {
        h.session.setExcerpt({ text: 'Another bird.', source: h.session.getExcerpt()!.source });
      } else {
        h.resourceFiles.splice(0);
      }
      if (await approval.revalidate() && approval.stillAuthorized()) {
        paid();
        approval.dispatched();
        return success;
      }
      return { kind: 'withdrawn' };
    });
    await press(estimate, { scope });
    await press(run, { scope });
    expect(starter.run).toHaveBeenCalledTimes(1);
    expect(paid).not.toHaveBeenCalled();
    expect(turn().draftEditRun?.claim).toBeUndefined();
  });

  it('never dispatches without the durable claim, and never replays a restored unknown claim', async () => {
    const { h, press, starter, turn } = await setup();
    h.persistence.checkpointDraftEditRun.mockResolvedValueOnce({ ok: false, reason: 'checkpoint-failed' });
    await press(estimate);
    await press(run);
    expect(starter.run).not.toHaveBeenCalled();
    expect(turn().draftEditRun?.claim).toBeUndefined();
    h.session.claimDraftEditRun(turn().id, 'unanswered', 'document');
    await press(estimate);
    await press(run);
    expect(starter.run).not.toHaveBeenCalled();
  });

  it('preserves Cancel and releases only a provably unsent changed price, even without a fresh quote', async () => {
    const { starter, press, turn, answers } = await setup();
    starter.run.mockResolvedValueOnce({ kind: 'changed' });
    await press(estimate);
    await press(run);
    expect(answers().at(-1)).toMatchObject({ outcome: 'refused', message: expect.stringContaining('Estimate again') });
    await press(run);
    expect(starter.run).toHaveBeenCalledTimes(1);
    await press(estimate);
    starter.run.mockResolvedValueOnce({ kind: 'price-changed', estimate: { ...quote, planKey: 'new' } });
    await press(run);
    expect(answers().at(-1)?.outcome).toBe('price-changed');
    expect(turn().draftEditRun?.claim).toBeUndefined();
    await press(cancel);
    expect(turn().draftEditRun?.cancelled).toBe(true);
    await press(run, { planKey: 'new' });
    expect(starter.run).toHaveBeenCalledTimes(2);
  });

  it('posts Preparing through the checkpoint and pricing and Running only on handoff', async () => {
    const { h, press, starter, answers, turn } = await setup();
    const posted = () => (h.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns as WorkshopTurn[])
      .find(t => t.draftEditRun)!.draftEditRun!;
    let priced!: () => void;
    let done!: () => void;
    const pricing = new Promise<void>(resolve => { priced = resolve; });
    const completed = new Promise<void>(resolve => { done = resolve; });
    starter.run.mockImplementationOnce(async (_request, approval) => {
      await pricing;
      approval.dispatched();
      await completed;
      return success;
    });
    await press(estimate);
    const running = press(run);
    await settle();
    expect(starter.run).toHaveBeenCalledTimes(1);
    expect(posted()).toMatchObject({ running: { requestId: run, dispatched: false } });
    expect(answers().at(-1)?.outcome).toBe('preparing');
    priced();
    await settle();
    expect(posted()).toMatchObject({ running: { requestId: run, dispatched: true } });
    expect(answers().at(-1)?.outcome).toBe('running');
    expect(turn().draftEditRun).not.toHaveProperty('running');
    done();
    await running;
    expect(posted()).toMatchObject({ claim: { result: { kind: 'completed' } } });
    expect(posted()).not.toHaveProperty('running');
  });

  it.each(['stop', 'close', 'replace', 'before', 'progress-after-close', 'progress-after-replace'] as const)('separates explicit Stop and document handoff on %s', async action => {
    const { h, starter, press, turn, answers } = await setup();
    let finish!: (result: DraftEditRunResult) => void;
    const waiting = new Promise<DraftEditRunResult>(resolve => { finish = resolve; });
    starter.run.mockImplementationOnce(async (_request, approval) => {
      if (action !== 'before') {
        approval.dispatched();
      }
      return waiting;
    });
    await press(estimate);
    const running = press(run);
    await settle();
    const approval = starter.run.mock.calls[0][1];
    const count = answers().length;
    if (action === 'stop') {
      await press(stop, { runRequestId: 'wrong' });
      expect(approval.signal.aborted).toBe(false);
      await press(stop, { runRequestId: run });
    } else if (action === 'close' || action === 'progress-after-close') {
      h.handler.dispose();
    } else {
      h.roomInstance.replaced();
    }
    expect(approval.signal.aborted).toBe(action === 'stop' || action === 'before');
    if (action.startsWith('progress-')) {
      approval.stop();
      expect(approval.signal.aborted).toBe(true);
    }
    finish(approval.signal.aborted ? { kind: 'ran', pass: 'proofread', outcome: { kind: 'cancelled' } } : success);
    await running;
    if (action === 'stop') {
      expect(turn().draftEditRun?.claim?.result).toEqual({ kind: 'cancelled' });
    } else {
      expect(turn().draftEditRun?.claim?.result).toBeUndefined();
      expect(answers()).toHaveLength(count);
    }
  });

  it.each(['finish', 'cancel'] as const)('isolates an old %s after reopening identical turn, plan and request ids', async action => {
    const { h, turn, starter, press, answers } = await setup();
    const roomRevision = h.session.readRoomRevision();
    const turnId = turn().id;
    const snapshot = h.session.exportCommittedState();
    const finishes: Array<(value: DraftEditRunResult) => void> = [];
    starter.run.mockImplementation(async (_request, approval) => {
      approval.dispatched();
      return new Promise(resolve => finishes.push(resolve));
    });
    await press(estimate);
    const first = press(run);
    await settle();
    h.session.hydrateCommittedState(snapshot, {}, h.session.getConversationBehavior());
    h.roomInstance.replaced();
    expect(turn().id).toBe(turnId);
    expect(h.session.readRoomRevision()).not.toBe(roomRevision);
    await press(estimate);
    const count = answers().length;
    await press(estimate, { roomRevision });
    await press(cancel, { roomRevision });
    await press(run, { roomRevision });
    expect(answers()).toHaveLength(count);
    expect(starter.estimate).toHaveBeenCalledTimes(2);
    expect(starter.run).toHaveBeenCalledTimes(1);
    const second = press(run);
    await settle();
    const active = starter.run.mock.calls[1][1];
    await press(stop, { roomRevision, runRequestId: run });
    expect(active.signal.aborted).toBe(false);
    const posted = answers().length;
    if (action === 'cancel') {
      const original = starter.run.mock.calls[0][1];
      original.stop();
      expect(original.signal.aborted).toBe(true);
      expect(active.signal.aborted).toBe(false);
    }
    finishes[0](action === 'cancel' ? { kind: 'ran', pass: 'proofread', outcome: { kind: 'cancelled' } } : success);
    await first;
    expect(answers()).toHaveLength(posted);
    expect(turn().draftEditRun?.claim?.result).toBeUndefined();
    await press(stop, { runRequestId: run });
    expect(active.signal.aborted).toBe(true);
    finishes[1]({ kind: 'ran', pass: 'proofread', outcome: { kind: 'cancelled' } });
    await second;
    expect(turn().draftEditRun?.claim?.result?.kind).toBe('cancelled');
  });

  it('tells only the author on a committed writer message, once, after a guest and a failed send', async () => {
    const { h, press, send, route, lastSent, turn } = await setup();
    await press(estimate);
    await press(run);
    await route(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Join us.' });
    await send('Margot, read with us.');
    expect(lastSent()).not.toContain('problems.read');
    await route(MessageType.WORKSHOP_SET_CHAT_TARGET, { kind: 'host' });
    (h.service.continueConversation as jest.Mock).mockRejectedValueOnce(new Error('provider unavailable'));
    await send('What did the run find?');
    expect(lastSent()).toContain('problems.read');
    expect(turn().draftEditRun?.claim?.result?.deliveredWith).toBeUndefined();
    await send('Please try again.');
    expect(lastSent()).toContain('Proofread on "Characters/raven.md" · 2 flags · spelling 2 · 1 dropped. Use problems.read');
    expect(turn().draftEditRun?.claim?.result?.deliveredWith).toBeTruthy();
    await send('And now?');
    expect(lastSent()).not.toContain('problems.read');
  });

  it('keeps the guest receipt out of a new host with the same persona and leaves a valid session', async () => {
    const { h, press, turn, send, route } = await setup('guest');
    await press(estimate);
    await press(run);
    expect(turn().draftEditRun?.claim?.result?.kind).toBe('completed');
    await route(MessageType.WORKSHOP_DISMISS_GUEST, { personaId: 'margot' });
    await route(MessageType.WORKSHOP_SELECT_PERSONA, { personaId: 'margot' });
    await send('Margot, host the room.');
    expect(h.session.readRoomLedger().at(-1)).toMatchObject({ participant: 'host', personaId: 'margot' });
    expect(() => validateWorkshopSessionStateV1(h.session.exportCommittedState())).not.toThrow();
    expect(h.service.startWorkshopPersonaConversation.mock.calls.at(-1)![0].message).not.toContain('Use problems.read');
    expect(turn().draftEditRun?.claim?.result?.deliveredWith).toBeUndefined();
  });

  it('checks a named and rolling claim, reopens the counts and clears only the report delivery on rewind', async () => {
    const { turn, press } = await setup();
    await press(estimate);
    await press(run);
    const saved = JSON.parse(JSON.stringify(require('../../../../fixtures/workshop-session-v2-before-image-attachments.json')));
    const turns = saved.workshop.turns as WorkshopTurn[];
    turns[2].draftEditRun = { ...turn().draftEditRun!, claim: undefined };
    turns[2].trailerOutcomes = turn().trailerOutcomes;
    const { store, session, coordinator } = setupCoordinator();
    await coordinator.initialize();
    await store.saveNamed(parseWorkshopPersistedSession(JSON.parse(JSON.stringify(saved))));
    await coordinator.openNamed(saved.sessionId);
    const id = turns[2].id;
    session.claimDraftEditRun(id, 'unique-id', 'document');
    const revision = session.readRoomRevision();
    await expect(coordinator.checkpointDraftEditRun(revision, id, 'wrong')).resolves.toMatchObject({ ok: false });
    await expect(coordinator.checkpointDraftEditRun(revision, id, 'unique-id')).resolves.toMatchObject({ ok: true });
    for (const entry of [await store.readCurrent(), await store.readNamed(saved.sessionId)]) {
      expect(entry?.workshop.turns[2].draftEditRun?.claim).toEqual({ id: 'unique-id', scope: 'document' });
    }
    session.settleDraftEditRun(id, 'unique-id', turn().draftEditRun!.claim!.result!);
    session.commitDraftEditReports(turns[3].id, [{ turnId: id, claimId: 'unique-id' }]);
    await coordinator.saveNamed(saved.title, saved.sessionId);
    const restored = (await store.readNamed(saved.sessionId))!;
    expect(restored.workshop.turns[2].draftEditRun?.claim?.result?.deliveredWith).toBe(turns[3].id);
    for (const corrupt of ['another guest', 'unanswered', 'earlier writer', 'duplicate claim']) {
      const bad = JSON.parse(JSON.stringify(restored));
      const records = bad.workshop.turns;
      if (corrupt === 'another guest') {
        records[3].personaId = 'margot';
        records[4].participant = 'guest';
        records[4].personaId = 'margot';
      } else if (corrupt === 'unanswered') {
        records.pop();
      } else if (corrupt === 'earlier writer') {
        records[2].draftEditRun.claim.result.deliveredWith = records[1].id;
      } else {
        records[4].draftEditRun = JSON.parse(JSON.stringify(records[2].draftEditRun));
        delete records[4].draftEditRun.claim.result.deliveredWith;
        records[4].trailerOutcomes = records[2].trailerOutcomes;
      }
      expect(() => parseWorkshopPersistedSession(bad)).toThrow(/draftEditRun/);
    }
    const cut = rewindWorkshopSession({ workshop: restored.workshop, conversations: restored.conversations, cut: { kind: 'afterTurn', turnId: id } });
    expect(cut.workshop.turns[2].draftEditRun?.claim?.result).toEqual(turn().draftEditRun?.claim?.result);
  });
});
