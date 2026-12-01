import { MessageType } from '@messages';
import type { PassageSearchPlanOutcome } from '@services/search/passage/PassageSearchContracts';
import { alicePlan, aliceResult, held, passageSearchRouteHost } from './passageSearchRouteHarness';

describe('retrying failed reads on the sidebar', () => {
  const setup = async () => {
    const host = passageSearchRouteHost();
    const first = aliceResult({ ended: 'stopped' });
    const resultId = await host.finished(first);
    const retry = { ...alicePlan(), planKey: 'retry' };
    host.engine.planRetry.mockResolvedValue({ kind: 'planned', plan: retry });
    await host.send(MessageType.PASSAGE_SEARCH_PLAN_REQUEST, { requestId: 'estimate', resultId, question: 'untrusted' });
    const offer = host.plans().find(plan => plan.requestId === 'estimate');
    if (offer?.status !== 'planned') {
      throw new Error('expected a priced retry');
    }
    const run = (id = resultId) =>
      host.send(MessageType.PASSAGE_SEARCH_RUN, { requestId: 'retry-run', planId: offer.planId, resultId: id });
    return { host, first, resultId, retry, run };
  };

  it('rechecks the same result and original request at Run, then holds the merged result under a fresh id', async () => {
    const { host, first, resultId, retry, run } = await setup();
    expect(host.engine.run).toHaveBeenCalledTimes(1);
    expect(host.engine.planRetry).toHaveBeenCalledWith(first, host.engine.plan.mock.calls[0][0]);
    host.engine.organizerAvailable.mockReturnValue(true);
    const merged = aliceResult();
    const fresh = { ...retry };
    host.engine.planRetry.mockResolvedValueOnce({ kind: 'planned', plan: fresh });
    host.engine.run.mockResolvedValueOnce(merged);
    await run();
    expect(host.engine.planRetry).toHaveBeenCalledTimes(2);
    expect(host.engine.run.mock.calls[1][0]).toBe(fresh);
    const answer = host.results()[1];
    expect(answer).toMatchObject({ status: 'finished', result: { canOrganize: true, calls: merged.calls } });
    expect(answer.status === 'finished' && answer.result.resultId).not.toBe(resultId);
    await run();
    expect(host.engine.run).toHaveBeenCalledTimes(2);
  });

  it('refuses the wrong result id and a changed price, keeping the original report accessible', async () => {
    const { host, resultId, retry, run } = await setup();
    await run('other-result');
    expect(host.results()[1]).toMatchObject({ status: 'refused', reason: 'plan-expired' });
    host.engine.planRetry.mockResolvedValueOnce({ kind: 'planned', plan: { ...retry, planKey: 'new-price' } });
    await run();
    expect(host.results()[2]).toMatchObject({ status: 'refused', reason: 'price-changed' });
    expect(host.engine.run).toHaveBeenCalledTimes(1);
    await host.send(MessageType.PASSAGE_SEARCH_COPY_REPORT, { requestId: 'copy', resultId });
    expect(host.copyToClipboard).toHaveBeenCalledTimes(1);
  });

  it('holds the slot through repricing, and Stop prevents dispatch after that recheck', async () => {
    const { host, retry, run } = await setup();
    const recheck = held<PassageSearchPlanOutcome>();
    host.engine.planRetry.mockReturnValueOnce(recheck.promise);
    const running = run();
    await host.planRequest('competing');
    expect(host.plans().find(plan => plan.requestId === 'competing')).toMatchObject({ status: 'refused', reason: 'busy' });
    await host.send(MessageType.PASSAGE_SEARCH_STOP, { requestId: 'retry-run' });
    recheck.resolve({ kind: 'planned', plan: retry });
    await running;
    expect(host.engine.run).toHaveBeenCalledTimes(1);
    expect(host.results()[1]).toMatchObject({ status: 'refused', reason: 'retry-stopped' });
  });
});
