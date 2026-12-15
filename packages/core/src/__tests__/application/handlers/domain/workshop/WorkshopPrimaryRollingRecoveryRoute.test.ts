import { MessageType } from '@messages';
import { MessageRouter } from '@handlers/MessageRouter';
import { WorkshopPrimaryRollingRecoveryRoute } from '@handlers/domain/workshop/WorkshopPrimaryRollingRecoveryRoute';
import { PrimaryRecoveryStopped } from '@/infrastructure/storage/WorkshopPrimaryRollingRecovery';

const payload = { requestId: 'answer-3', offerId: 'offer-1', roomRevision: 2 };
function harness() {
  const post = jest.fn();
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const recoverPrimaryRolling = jest.fn();
  const active = jest.fn(() => false);
  const route = new WorkshopPrimaryRollingRecoveryRoute({ recoverPrimaryRolling }, post, log, active);
  const router = new MessageRouter();
  route.register(router);
  const send = (body: unknown) => route.handle({
    type: MessageType.WORKSHOP_RECOVER_PRIMARY_ROLLING, source: 'webview.workshop.sessionRecovery', payload: body as typeof payload, timestamp: 1
  });
  return { post, log, recoverPrimaryRolling, send, router, active };
}

describe('WorkshopPrimaryRollingRecoveryRoute', () => {
  it('sends just the confirmed observation and lets the coordinator recheck the run', async () => {
    const { post, recoverPrimaryRolling, send, router, active } = harness();
    expect(router.hasHandler(MessageType.WORKSHOP_RECOVER_PRIMARY_ROLLING)).toBe(true);
    recoverPrimaryRolling.mockResolvedValue('Autosave resumed.');
    await send(payload);
    expect(recoverPrimaryRolling).toHaveBeenCalledWith(payload, active);
    expect(post).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.WORKSHOP_PRIMARY_ROLLING_RECOVERY_RESULT,
      payload: { requestId: payload.requestId, ok: true, message: 'Autosave resumed.' }
    }));
  });

  it('refuses paths, injected ids and missing or invalid revisions', async () => {
    const { post, recoverPrimaryRolling, send, log } = harness();
    for (const body of [null, {}, { ...payload, file: '/book' }, { ...payload, requestId: '/book' },
      { ...payload, offerId: '' }, { ...payload, roomRevision: -1 }, { ...payload, roomRevision: 1.3 }]) {
      await send(body);
    }
    expect(post).not.toHaveBeenCalled();
    expect(recoverPrimaryRolling).not.toHaveBeenCalled();
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toContain('/book');
  });

  it('reports a known recovery step and never forwards provider words to the panel or log', async () => {
    const { post, recoverPrimaryRolling, send, log } = harness();
    recoverPrimaryRolling.mockRejectedValueOnce(new PrimaryRecoveryStopped('The checkpoint changed.'))
      .mockRejectedValueOnce(new Error('Read /book/private manuscript'));
    await send(payload);
    await send(payload);
    expect(post.mock.calls[0][0].payload).toEqual({ requestId: payload.requestId, ok: false, message: 'The checkpoint changed.' });
    expect(post.mock.calls[1][0].payload.ok).toBe(false);
    expect(JSON.stringify([post.mock.calls, log.appendLine.mock.calls])).not.toContain('/book');
  });
});
