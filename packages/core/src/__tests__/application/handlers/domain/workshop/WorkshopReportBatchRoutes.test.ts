import { MessageType, type WorkshopReportBatchAnswer, type WorkshopTurn } from '@messages';
import type { ReportBatchPorts } from '@/application/services/workshop/reportBatch/WorkshopReportBatch';
import type { PreparedReportBatchCall } from '@services/analysis/ReportBatchCall';
import { validateWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1Integrity';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { rewindWorkshopSession } from '@/application/services/workshop/session/WorkshopSessionRewind';
import { setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { createWorkshopRouteTestHarness, analysisResult, message } from './WorkshopRouteTestHarness';

const frame = (scope: string) => '<prose-minion-report-batch><toolId>fresh</toolId>' + scope + '</prose-minion-report-batch>';
const group = '<group>characters</group>';
const estimate = MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE;
const run = MessageType.WORKSHOP_REPORT_BATCH_RUN;
const stop = MessageType.WORKSHOP_REPORT_BATCH_STOP;
const cancel = MessageType.WORKSHOP_REPORT_BATCH_CANCEL;
const wait = async () => new Promise<void>(resolve => setImmediate(resolve));
const result = { status: 'success', costUsd: .05, result: analysisResult('Private report text') } as const;

async function setup(guest = false, trailer = frame(group)) {
  const file = { identity: 'private identity', file: '/ws/Characters/raven.md', label: 'Characters/raven.md' };
  const controls = { fingerprint: 'first', model: 'alice', price: 0 as number | undefined, current: true, input: 'PRIVATE INPUT' };
  const send = jest.fn<ReturnType<PreparedReportBatchCall['send']>, Parameters<PreparedReportBatchCall['send']>>(
    async (_, admit) => admit() ? result : { status: 'stopped' });
  const prepare = jest.fn(async (): ReturnType<ReportBatchPorts['assistant']['prepareReportBatchCall']> => ({
    model: controls.model, fingerprint: controls.fingerprint, current: () => controls.current, usd: controls.price, send
  }));
  const batchSource = jest.fn(async (): ReturnType<ReportBatchPorts['reports']['batchSource']> => ({
    address: { file: file.file } as never, provenance: { hash: controls.input } as never, text: controls.input
  }));
  const completed = jest.fn(async (): ReturnType<ReportBatchPorts['reports']['completed']> => ({ kind: 'session' } as never));
  const configuredFiles = jest.fn(async () => [file]);
  const ports: ReportBatchPorts = {
    files: { configuredFiles }, assistant: { prepareReportBatchCall: prepare },
    reports: { batchPin: () => file, batchSource, completed, workspaceVersion: 1, durability: 'session' }
  };
  const h = createWorkshopRouteTestHarness({ reportBatch: ports, passageSearch: {
    listing: { listGroupFiles: async () => [{ group: 'characters', relativePath: file.label, absolutePath: file.file }], matchPatterns: jest.fn() },
    engine: { plan: jest.fn(), run: jest.fn(), planRetry: jest.fn() }, reports: { save: jest.fn() }
  } });
  const route = (type: MessageType, payload: object) => h.router.route(message(type, payload) as never);
  const write = (text: string) => route(MessageType.WORKSHOP_SEND_MESSAGE, { text });
  await h.pin();
  const reply = 'Check our chapters.\n' + trailer;
  if (guest) {
    h.service.startWorkshopGuestConversation.mockResolvedValueOnce(analysisResult(reply, { conversationId: 'guest-conv' }) as never);
    await route(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Check this.' });
  } else {
    h.service.startWorkshopPersonaConversation.mockResolvedValueOnce(analysisResult(reply, { conversationId: 'host-conv' }) as never);
    await write('Check the file.');
  }
  await wait();
  const turn = () => h.session.readRoomLedger().find(t => t.trailerOutcomes?.reportBatch)!;
  const answers = (): WorkshopReportBatchAnswer[] => h.posted(MessageType.WORKSHOP_REPORT_BATCH_RESULT).map(entry => entry.payload);
  const last = () => answers().at(-1);
  const press = (type: MessageType, extra: object = {}) => route(type, {
    turnId: turn().id, requestId: type, roomRevision: h.session.readRoomRevision(), ...extra
  });
  const price = async () => { await press(estimate); return { planKey: last()?.estimate?.planKey }; };
  return { h, route, write, answers, turn, controls, press, price, last, send, prepare, completed, batchSource, configuredFiles };
}

describe('Report batch routes', () => {
  it.each([false, true])('settles a request without reads and requires matching consent in a guest room = %s', async guest => {
    const { h, press, price, last, turn, send, batchSource, completed, answers } = await setup(guest);
    expect(turn().trailerOutcomes?.reportBatch).toEqual({ cards: 1, dropped: [] });
    expect(turn().reportBatch).toMatchObject({ toolIds: ['fresh'], scopes: [{ kind: 'group', group: 'characters' }] });
    expect(batchSource).not.toHaveBeenCalled();
    await press(run);
    const quote = await price();
    expect(last()?.estimate).toMatchObject({ calls: 1, model: 'alice', storage: 'session', usd: 0 });
    expect(quote.planKey).toBeTruthy();
    await press(run, { planKey: 'different' });
    expect(send).not.toHaveBeenCalled();
    await Promise.all([press(run, quote), press(run, quote)]);
    await press(run, quote);
    expect(batchSource).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(completed).toHaveBeenCalledWith(expect.objectContaining({ origin: 'batch', toolId: 'fresh' }), result.result);
    expect(turn().reportBatch?.receipt).toMatchObject({ knownCostUsd: .05, unknownCosts: 0, byTool: [{ saved: 1, dispatched: 1 }] });
    expect(h.service.continueConversation).not.toHaveBeenCalled();
    expect(JSON.stringify([answers(), turn(), (h.log.appendLine as jest.Mock).mock.calls])).not.toMatch(/PRIVATE INPUT|private identity|\/ws\/|Private report text/i);
    expect(() => validateWorkshopSessionStateV1(h.session.exportCommittedState())).not.toThrow();
  });

  it.each(['input', 'fingerprint', 'model', 'price'] as const)('rechecks %s before dispatch and retires the former price', async field => {
    const { controls, press, price, last, send } = await setup();
    const quote = await price();
    if (field === 'price') { controls.price = .1; } else { controls[field] = 'changed'; }
    await press(run, quote);
    const replacement = last()?.estimate;
    expect(last()?.outcome).toBe('price-changed');
    expect(replacement?.planKey).not.toEqual(quote.planKey);
    await press(run, quote);
    expect(send).not.toHaveBeenCalled();
    await press(run, { planKey: replacement?.planKey });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('offers no consent when unpriced and cancels without sending', async () => {
    const { controls, price, press, send, turn } = await setup();
    controls.price = undefined;
    expect((await price()).planKey).toBeUndefined();
    await press(run);
    await press(cancel);
    expect(turn().reportBatch?.cancelled).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it('honors Stop by original run id, retains a billed interruption and skips later work', async () => {
    const { send, press, price, turn, completed, last } = await setup(false, frame('<toolId>scansion</toolId>' + group));
    send.mockImplementationOnce(async (signal, admit) => {
      expect(admit()).toBe(true);
      await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
      return { status: 'stopped', costUsd: .03 };
    });
    const running = press(run, await price());
    await wait();
    expect(last()).toMatchObject({ outcome: 'running', progress: { dispatched: 1, saved: 0 } });
    await press(stop, { runRequestId: 'earlier' });
    expect(send.mock.calls[0][0].aborted).toBe(false);
    await press(stop, { runRequestId: run });
    await running;
    expect(send).toHaveBeenCalledTimes(1);
    expect(completed).not.toHaveBeenCalled();
    expect(turn().reportBatch?.receipt).toMatchObject({
      knownCostUsd: .03, stopped: true, byTool: [{ planned: 1, dispatched: 1, stopped: 1 }, { planned: 1, dispatched: 0, unsent: 1 }]
    });
  });

  it('detaches a held call and leaves a reopened room with the same ids untouched', async () => {
    const { h, turn, send, press, price, answers, completed } = await setup();
    const snapshot = h.session.exportCommittedState();
    const original = h.session.readRoomRevision();
    const finish: Array<() => void> = [];
    send.mockImplementation(async (_, admit) => {
      if (!admit()) { return { status: 'stopped' }; }
      await new Promise<void>(resolve => finish.push(resolve));
      return result;
    });
    const first = press(run, await price());
    await wait();
    h.session.hydrateCommittedState(snapshot, {}, h.session.getConversationBehavior());
    h.roomInstance.replaced();
    expect(send.mock.calls[0][0].aborted).toBe(true);
    const next = press(run, await price());
    await wait();
    const count = answers().length;
    await press(stop, { roomRevision: original, runRequestId: run });
    finish[0]();
    await first;
    expect(answers()).toHaveLength(count);
    expect(send.mock.calls[1][0].aborted).toBe(false);
    expect(turn().reportBatch?.receipt).toBeUndefined();
    expect(completed).not.toHaveBeenCalled();
    finish[1]();
    await next;
    expect(completed).toHaveBeenCalledTimes(1);
    expect(turn().reportBatch?.receipt?.knownCostUsd).toBe(.05);
  });

  it('delivers a single discovery hint to the requester on a committed message', async () => {
    const { press, price, write, turn, route, h } = await setup();
    const lastSent = () => (h.service.continueConversation as jest.Mock).mock.calls.at(-1)[1] as string;
    await press(run, await price());
    await route(MessageType.WORKSHOP_INVITE_GUEST, { personaId: 'margot', openingMessage: 'Join us.' });
    await write('Read with us.');
    expect(lastSent()).not.toContain('Batch reports');
    await route(MessageType.WORKSHOP_SET_CHAT_TARGET, { kind: 'host' });
    (h.service.continueConversation as jest.Mock).mockRejectedValueOnce(new Error('interrupted'));
    await write('What did you learn?');
    expect(lastSent()).toContain('Batch reports were saved');
    expect(turn().reportBatch?.receipt?.deliveredWith).toBeUndefined();
    await write('Try again.');
    expect(lastSent()).toContain('reports.catalog and reports.read');
    expect(turn().reportBatch?.receipt?.deliveredWith).toBeTruthy();
    await write('Continue.');
    expect(lastSent()).not.toContain('Batch reports');
  });

  it('round trips one named receipt, rejects live state and preserves consumption across a cut', async () => {
    const { turn, press, price } = await setup();
    await press(run, await price());
    const saved = JSON.parse(JSON.stringify(require('../../../../fixtures/workshop-session-v2-before-image-attachments.json')));
    const turns = saved.workshop.turns as WorkshopTurn[];
    turns[2].reportBatch = turn().reportBatch;
    turns[2].trailerOutcomes = turn().trailerOutcomes;
    const id = turns[2].id;
    const { store, session, coordinator } = setupCoordinator();
    await coordinator.initialize();
    await store.saveNamed(parseWorkshopPersistedSession(JSON.parse(JSON.stringify(saved))));
    await coordinator.openNamed(saved.sessionId);
    session.commitReportBatchHints(turns[3].id, [{ turnId: id, receiptId: turn().reportBatch!.receipt!.id }]);
    await coordinator.saveNamed(saved.title, saved.sessionId);
    const restored = (await store.readNamed(saved.sessionId))!;
    expect(restored.workshop.turns[2].reportBatch?.receipt?.deliveredWith).toBe(turns[3].id);
    for (const change of ['running', 'planKey', 'count', 'earlier', 'wrong owner', 'no owner', 'groups', 'files', 'unknown']) {
      const broken = JSON.parse(JSON.stringify(restored));
      const records = broken.workshop.turns;
      const card = records[2].reportBatch;
      if (change === 'count') { card.receipt.byTool[0].saved++; }
      else if (change === 'earlier') { card.receipt.deliveredWith = records[1].id; }
      else if (change === 'wrong owner') { records[4].participant = 'guest'; }
      else if (change === 'no owner') { delete records[2].personaId; }
      else if (change === 'groups') { card.scopes.push({ ...card.scopes[0], match: ['*.md'] }); }
      else if (change === 'files') { card.scopes = ['Tea.md', 'tea.md'].map(name => ({ kind: 'file', group: 'chapters', path: name })); }
      else if (change === 'unknown') { card.receipt.unknownCosts = 3; }
      else { card[change] = true; }
      expect(() => parseWorkshopPersistedSession(broken)).toThrow();
    }
    const cut = rewindWorkshopSession({ workshop: restored.workshop, conversations: restored.conversations, cut: { kind: 'afterTurn', turnId: id } });
    expect(cut.workshop.turns[2].reportBatch?.receipt?.consumed).toBe(true);
  });
});
