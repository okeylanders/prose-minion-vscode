/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import {
  MessageType, type CadenceDrawingView, type CadenceListenClaim, type CadenceListenEstimateMessage,
  type CadenceListenFailure, type CadenceListenPlanPayload, type CadenceListenReading,
  type CadenceListenResultPayload, type CadenceListenRunPayload
} from '@messages';
import { useCadence } from '@hooks/domain/useCadence';

const { CADENCE_LISTEN_PLAN: plan, CADENCE_LISTEN_RUN: run, CADENCE_LISTEN_STOP: stop } = MessageType;
const host = { source: 'extension.metrics', timestamp: 1 } as const;
const project = { available: true, entries: [], storedCount: 0 };
const claim: CadenceListenClaim = { sentences: ['F1:S1'], stance: 'serves', measure: 'stress', moment: 'a pause',
  who: 'the narrator', reading: 'The opening dwells on the name.', evidence: '3 syllables', line: null, suggestion: null };
const reading: CadenceListenReading = { model: 'model-a', textIdentity: 'text-a', measurementIdentity: 'text-a-scan', dropped: 1, ignoredFields: 0,
  cutoff: false, completeClaims: 6, claims: [claim, { ...claim, stance: 'works-against' }, claim, claim, claim, claim] };
const drawing = (id: string, textIdentity: string): CadenceDrawingView => ({
  id, textIdentity, measurementIdentity: textIdentity + '-scan', source: { choice: 'selection', words: 2, bytes: 8, fileName: 'private.md', label: 'private.md', startLine: 1, endLine: 1 },
  sentences: []
});
type Config = { model?: string; credential?: number; confirmed?: string };

function mount(config: Config = { model: 'model-a', credential: 1, confirmed: 'model-a' }) {
  const port = { postMessage: jest.fn(), getState: () => undefined };
  const hook = renderHook(({ model, credential, confirmed }: Config) => useCadence(port, model, credential, confirmed), { initialProps: config });
  const get = () => hook.result.current;
  const sent = (type: MessageType) => port.postMessage.mock.calls.map(([m]) => m).filter(m => m.type === type).map(m => m.payload);
  const lastPlan = () => sent(plan).at(-1) as CadenceListenPlanPayload;
  const measure = (id = 'snapshot-a', identity = 'text-a') => {
    act(() => get().measure());
    const requestId = sent(MessageType.CADENCE_MEASURE).at(-1).requestId;
    act(() => get().handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT,
      payload: { requestId, status: 'measured', snapshot: drawing(id, identity), project } }));
    return lastPlan();
  };
  const estimate = (payload: CadenceListenEstimateMessage['payload']) => act(() =>
    get().handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE, payload }));
  const priced = (key = 'priced-key') => estimate({ ...lastPlan(), status: 'ready', model: 'model-a', planKey: key, usd: .02 });
  const start = () => { act(() => get().startListen()); return sent(run).at(-1) as CadenceListenRunPayload; };
  const finish = (payload: CadenceListenResultPayload) => act(() =>
    get().handleListenResult({ ...host, type: MessageType.CADENCE_LISTEN_RESULT, payload }));
  return { ...hook, get, sent, measure, lastPlan, estimate, priced, start, finish };
}

describe('the measured passage and its priced Listen reading', () => {
  it('prices without credentials or a selected model, and refreshes an unlisted price after credential or snapshot changes', () => {
    const h = mount({});
    expect(h.sent(plan)).toHaveLength(0);
    const first = h.measure();
    expect(h.get().listenPlan).toEqual({ status: 'pricing' });
    h.estimate({ ...first, status: 'refused', reason: 'noKey' });
    expect(h.get().listenPlan).toEqual({ status: 'refused', reason: 'noKey' });
    h.start();
    expect(h.sent(run)).toHaveLength(0);
    h.rerender({ model: 'model-a', credential: 2, confirmed: 'model-a' });
    const second = h.lastPlan();
    expect(second.requestId).not.toBe(first.requestId);
    h.estimate({ ...second, status: 'ready', planKey: 'no-price', model: 'model-a' });
    expect(h.get().listenPlan).toMatchObject({ status: 'ready', model: 'model-a', usd: undefined });
    h.rerender({ model: 'model-a', credential: 2, confirmed: 'model-a' });
    expect(h.sent(plan)).toHaveLength(2);
    const third = h.measure('larger', 'longer-text');
    h.estimate({ ...third, status: 'refused', reason: 'tooLong' });
    h.estimate({ ...second, status: 'ready', planKey: 'stale', model: 'model-a' });
    expect(h.get().listenPlan).toEqual({ status: 'refused', reason: 'tooLong' });
    expect(h.sent(run)).toHaveLength(0);
  });

  it('invalidates an optimistic selection, prices the confirmed model, and never offers a mismatched model', () => {
    const h = mount();
    const old = h.measure();
    h.priced();
    h.rerender({ model: 'model-b', confirmed: 'model-a', credential: 1 });
    h.start();
    expect(h.get().listenPlan.status).toBe('pricing');
    expect(h.sent(plan)).toHaveLength(1);
    expect(h.sent(run)).toHaveLength(0);
    h.rerender({ model: 'model-b', confirmed: 'model-b', credential: 1 });
    h.estimate({ ...old, status: 'ready', planKey: 'old', model: 'model-a' });
    const wanted = h.lastPlan();
    h.estimate({ ...wanted, status: 'ready', planKey: 'out-of-date', model: 'model-a' });
    const retry = h.lastPlan();
    expect(retry.requestId).not.toBe(wanted.requestId);
    h.start();
    expect(h.sent(run)).toHaveLength(0);
    h.estimate({ ...retry, status: 'ready', planKey: 'confirmed', model: 'model-b', usd: 0.031 });
    expect(h.get().listenPlan).toEqual({ status: 'ready', model: 'model-b', usd: 0.031 });
    expect(h.start().planKey).toBe('confirmed');
  });

  it('requires a fresh price and a second press after a mismatch, and sends only opaque host references', () => {
    const h = mount();
    h.measure();
    h.priced('first');
    const first = h.start();
    act(() => { h.get().startListen(); h.get().measure(); });
    expect(h.sent(run)).toEqual([first]);
    expect(h.sent(MessageType.CADENCE_MEASURE)).toHaveLength(1);
    expect(Object.keys(first).sort()).toEqual(['planKey', 'requestId', 'runId', 'snapshotId']);
    expect(first.requestId).not.toBe(first.runId);
    expect(Object.keys(h.lastPlan()).sort()).toEqual(['requestId', 'snapshotId']);
    h.finish({ ...first, status: 'priceChanged' });
    expect(h.get().priceChanged).toBe(true);
    h.start();
    expect(h.sent(run)).toHaveLength(1);
    h.priced('second');
    const second = h.start();
    for (const field of ['planKey', 'requestId', 'runId'] as const) { expect(second[field]).not.toBe(first[field]); }
    h.finish({ ...first, status: 'read', reading });
    expect(h.get().listenRun).toBe('running');
    expect(h.get().listenReading).toBeUndefined();
  });

  it('stops one run once and discards mismatched replies and a late provider success', () => {
    const h = mount();
    h.measure();
    h.priced();
    const active = h.start();
    for (const field of ['snapshotId', 'runId', 'requestId', 'planKey'] as const) {
      h.finish({ ...active, [field]: 'another', status: 'read', reading });
    }
    expect(h.get().listenRun).toBe('running');
    act(() => { h.get().stopListen(); h.get().stopListen(); });
    const [cancel] = h.sent(stop);
    expect(h.sent(stop)).toHaveLength(1);
    expect(cancel).toEqual({ requestId: expect.any(String), snapshotId: active.snapshotId, runId: active.runId });
    expect(cancel.requestId).not.toBe(active.requestId);
    act(() => h.get().handleListenProgress({ ...host, type: MessageType.CADENCE_LISTEN_PROGRESS,
      payload: { ...active, status: 'listening' } }));
    expect(h.get().listenRun).toBe('stopping');
    h.finish({ ...active, status: 'read', reading });
    expect(h.get().listenResult?.status).toBe('stopped');
    expect(h.get().listenReading).toBeUndefined();
    expect(h.get().listenRun).toBe('idle');
    h.finish({ ...active, status: 'read', reading });
    expect(h.get().listenResult?.status).toBe('stopped');
    expect(h.sent(run)).toHaveLength(1);
  });

  it.each<CadenceListenFailure>(['provider', 'unreadable', 'allInvalid', 'keyChanged', 'cutoffEmpty', 'expired'])(
    'retains the distinct %s outcome and waits for a priced retry', reason => {
      const h = mount();
      h.measure();
      h.priced();
      const active = h.start();
      h.finish({ ...active, status: 'failed', reason });
      expect(h.get().listenResult).toMatchObject({ status: 'failed', reason });
      expect(h.get().listenReading).toBeUndefined();
      expect(h.get().listenAgain).toBe(true);
      expect(h.get().listenPlan.status).toBe('pricing');
      expect(h.sent(run)).toHaveLength(1);
    });

  it('keeps complete cutoff claims, original claim ordinals and the earlier reading while guarding sentence lighting', () => {
    const h = mount();
    h.measure();
    h.priced();
    const active = h.start();
    const cutoff = { ...reading, cutoff: true };
    h.finish({ ...active, status: 'read', reading: cutoff });
    expect(h.get().listenReading).toBe(cutoff);
    act(() => h.get().toggleClaim(1));
    expect(h.get().litClaim).toBe(1);
    act(() => h.get().setClaimFilter('works-against'));
    expect(h.get().litClaim).toBeUndefined();
    act(() => h.get().selectClaim(2));
    expect(h.get().litClaim).toBe(2);
    h.measure('new-id-same-text');
    expect(h.get().earlierReading).toBe(false);
    expect(h.get().listenReading).toBe(cutoff);
    expect(h.get().litClaim).toBe(2);
    act(() => h.get().selectClaim(1));
    expect(h.get().claimFilter).toBe('all');
    act(() => h.get().toggleClaim(1));
    expect(h.get().litClaim).toBeUndefined();
    h.measure('new-id', 'edited');
    expect(h.get().earlierReading).toBe(true);
    expect(h.get().listenReading).toBe(cutoff);
    act(() => h.get().toggleClaim(1));
    expect(h.get().litClaim).toBeUndefined();
    expect(Object.keys(h.get().persistedState).sort()).toEqual(['cadenceOverlays', 'cadenceSource']);
    expect(JSON.stringify(h.get().listenResult)).not.toContain('usd');
  });

  it('keeps an empty judgment as a successful paid result and ignores all callbacks after disposal', () => {
    const h = mount();
    h.measure();
    h.priced();
    const active = h.start();
    h.finish({ ...active, status: 'read', reading: { ...reading, claims: [], completeClaims: 0, dropped: 0 } });
    expect(h.get().listenReading?.claims).toEqual([]);
    const pending = h.lastPlan();
    const actions = h.get();
    h.unmount();
    actions.handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE,
      payload: { ...pending, status: 'ready', model: 'model-a', planKey: 'late' } });
    actions.startListen();
    expect(h.sent(run)).toHaveLength(1);
  });
});
