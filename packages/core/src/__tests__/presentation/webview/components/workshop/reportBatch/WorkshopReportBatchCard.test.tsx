/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MessageType, type WorkshopReportBatchCard as Card, type WorkshopReportBatchPrice, type WorkshopTurn } from '@messages';
import { useWorkshopReportBatch } from '@hooks/domain/workshop/useWorkshopReportBatch';
import { WorkshopReportBatchCard } from '@components/workshop/reportBatch/WorkshopReportBatchCard';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

jest.mock('@hooks/useVSCodeApi');
const api = createMockVSCode();
const last = () => api.postMessage.mock.calls.at(-1)![0];
const answer = (request: ReturnType<typeof last>, fields = {}) => act(() => {
  window.dispatchEvent(new MessageEvent('message', { data: {
    type: MessageType.WORKSHOP_REPORT_BATCH_RESULT, source: 'extension.workshop', timestamp: 1,
    payload: { ...request.payload, action: 'estimate', outcome: 'priced', message: '', estimate: price, ...fields }
  } }));
});
const card: Card = { toolIds: ['stock-and-signature', 'fresh'], scopes: [{ kind: 'group', group: 'chapters' }] };
const price: WorkshopReportBatchPrice = {
  planKey: 'checked', model: 'Alice', storage: 'session', calls: 2, usd: .29,
  files: [
    { label: 'book/05.md', tooLarge: ['fresh'], unavailable: [] },
    { label: 'book/06.md', tooLarge: [], unavailable: ['stock-and-signature'] }
  ]
};
const turn: WorkshopTurn = {
  id: 'reply', personaLabel: 'Jill', role: 'assistant', kind: 'message', participant: 'host',
  artifact: 'persona_message', content: 'Try these.', timestamp: 1, excerptVersion: 1
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const receipt: NonNullable<Card['receipt']> = {
  id: 'result', files: 2, storage: 'project', stopped: true, knownCostUsd: .0031, unknownCosts: 1,
  byTool: [
    { toolId: 'fresh', planned: 2, dispatched: 1, saved: 1, saveFailed: 0, stopped: 0, failed: 0, tooLarge: 1, unsent: 0 },
    { toolId: 'stock-and-signature', planned: 2, dispatched: 1, saved: 0, saveFailed: 0, stopped: 1, failed: 0, tooLarge: 0, unsent: 1 }
  ],
  gaps: [{ toolId: 'fresh', label: 'book/05.md', outcome: 'too-large' },
    { toolId: 'stock-and-signature', label: 'book/05.md', outcome: 'stopped' },
    { toolId: 'stock-and-signature', label: 'book/06.md', outcome: 'unsent' }]
};

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
function Room({ roomKey = 'tea', value = card, locked = false }: { roomKey?: string; value?: Card; locked?: boolean }) {
  const controls = useWorkshopReportBatch({ roomKey, roomRevision: 1, locked });
  return <WorkshopReportBatchCard turn={{ ...turn, reportBatch: value }} controls={controls} />;
}

beforeEach(() => {
  api.postMessage.mockClear();
  (useVSCodeApi as jest.Mock).mockReturnValue(api);
});

it('shows every file, skipped tool, storage, model and price before sending only the reviewed key', () => {
  render(<React.StrictMode><Room /></React.StrictMode>);
  expect(api.postMessage).toHaveBeenCalledTimes(1);
  expect(last().type).toBe(MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE);
  answer(last());
  for (const text of ['05.md', '06.md', 'book/', 'Too large for Fresh', 'Unavailable for Stock & Signature',
    'Session only', 'Alice · 2 requests', '≈ $0.29', 'Actual cost may vary.']) {
    expect(document.body.textContent).toContain(text);
  }
  fireEvent.click(button('Run'));
  const press = last();
  expect(press.type).toBe(MessageType.WORKSHOP_REPORT_BATCH_RUN);
  expect(press.payload).toEqual({ roomRevision: 1, turnId: 'reply', requestId: expect.any(String), planKey: 'checked' });
  answer(press, { action: 'run', outcome: 'price-changed', estimate: { ...price, usd: .35, planKey: 'new' } });
  expect(last()).toBe(press);
  expect(screen.getByText('Price changed')).toBeTruthy();
  expect(screen.getByText('≈ $0.35')).toBeTruthy();
  fireEvent.click(button('Run'));
  expect(last().payload.planKey).toBe('new');
});

it.each([{ usd: undefined }, { planKey: undefined }, { calls: 0 }])('withholds Run on incomplete price %j and retries without spending', patch => {
  render(<Room />);
  answer(last(), { estimate: { ...price, ...patch } });
  expect(screen.queryByRole('button', { name: 'Run' })).toBeNull();
  fireEvent.click(button(/Check the price/));
  expect(last().type).toBe(MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE);
  answer(last(), { estimate: { ...price, usd: 0 } });
  expect(button('Run')).toBeTruthy();
  fireEvent.click(button('Cancel'));
  expect(last().type).toBe(MessageType.WORKSHOP_REPORT_BATCH_CANCEL);
});

it('keeps old buttons bound to their exact displayed price and room even before rerender', () => {
  const { result, rerender } = renderHook((roomKey: string) =>
    useWorkshopReportBatch({ roomKey, roomRevision: 1, locked: false }), { initialProps: 'A' });
  act(() => result.current.estimate('reply'));
  const original = last();
  answer(original);
  const stale = result.current;
  act(() => { stale.run('reply'); stale.run('reply'); });
  expect(api.postMessage).toHaveBeenCalledTimes(2);
  answer(last(), { action: 'run', outcome: 'price-changed', estimate: { ...price, planKey: 'new' } });
  act(() => stale.run('reply'));
  expect(api.postMessage).toHaveBeenCalledTimes(2);
  const oldRoom = result.current;
  rerender('B');
  act(() => { oldRoom.run('reply'); oldRoom.cancel('reply'); oldRoom.stop('reply', 'a'); });
  expect(api.postMessage).toHaveBeenCalledTimes(2);
  act(() => result.current.estimate('reply'));
  answer(original);
  expect(result.current.cards.get('reply')?.estimate).toBeUndefined();
  expect(result.current.persistedState).toEqual({});
});

it('allows Stop on a running restored card even with the room locked, and never retries after settlement', () => {
  const running = { requestId: 'owned', saved: 1, calls: 3, dispatched: 2 };
  const { rerender } = render(<Room locked value={{ ...card, running }} />);
  expect(api.postMessage).not.toHaveBeenCalled();
  fireEvent.click(button('Stop'));
  expect(last().type).toBe(MessageType.WORKSHOP_REPORT_BATCH_STOP);
  expect(last().payload.runRequestId).toBe('owned');
  expect(button('Stopping…').hasAttribute('disabled')).toBe(true);
  rerender(<Room value={{ ...card, receipt }} />);
  expect(screen.queryByRole('button')).toBeNull();
  for (const text of ['Stopped', '1 report saved', '1 too large', '1 stopped', '1 unsent', '$0.0031', '1 unknown', 'next message to Jill']) {
    expect(document.body.textContent).toContain(text);
  }
  rerender(<Room value={{ ...card, receipt: { ...receipt, deliveredWith: 'message' } }} />);
  expect(document.body.textContent).not.toContain('next message');
  rerender(<Room value={{ ...card, receipt: { ...receipt, consumed: true } }} />);
  expect(document.body.textContent).not.toContain('next message');
  expect(api.postMessage).toHaveBeenCalledTimes(1);
});

it('shows a failed save separately from failed requests and omits discovery when nothing saved', () => {
  const failed: NonNullable<Card['receipt']> = {
    ...receipt, knownCostUsd: 0, unknownCosts: 2, stopped: false,
    byTool: [{ ...receipt.byTool[0], dispatched: 2, saved: 0, failed: 1, saveFailed: 1, tooLarge: 0 }],
    gaps: [{ toolId: 'fresh', label: '05.md', outcome: 'save-failed' }, { toolId: 'fresh', label: '06.md', outcome: 'failed' }]
  };
  render(<Room value={{ ...card, toolIds: ['fresh'], receipt: failed }} />);
  expect(document.body.textContent).toContain('1 save failed');
  expect(document.body.textContent).toContain('1 failed');
  expect(document.body.textContent).toContain('Cost unavailable');
  expect(document.body.textContent).not.toMatch(/next message|\$0\.00/);
  expect(api.postMessage).not.toHaveBeenCalled();
});

it('waits for an idle room, cancels during estimation, and never restores a late price', () => {
  const { rerender } = render(<Room locked />);
  expect(api.postMessage).not.toHaveBeenCalled();
  expect(button('Cancel').hasAttribute('disabled')).toBe(true);
  rerender(<Room />);
  const pending = last();
  fireEvent.click(button('Cancel'));
  const cancel = last();
  answer(pending);
  expect(screen.queryByRole('button', { name: 'Run' })).toBeNull();
  answer(cancel, { action: 'cancel', outcome: 'finished', estimate: undefined });
  rerender(<Room value={{ ...card, cancelled: true }} />);
  expect(screen.getByText('Nothing sent.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(api.postMessage).toHaveBeenCalledTimes(2);
});

it('targets Stop during preparation and keeps it pending across progress and unrelated answers', () => {
  const { rerender } = render(<Room />);
  answer(last());
  fireEvent.click(button('Run'));
  const run = last();
  expect(screen.getByText('Preparing')).toBeTruthy();
  rerender(<Room locked />);
  fireEvent.click(button('Stop'));
  const stop = last();
  expect(stop.payload.runRequestId).toBe(run.payload.requestId);
  answer(run, { action: 'run', outcome: 'running', progress: {
    requestId: run.payload.requestId, calls: 2, dispatched: 1, saved: 0
  } });
  answer(stop, { action: 'stop', requestId: 'old', outcome: 'refused' });
  expect(button('Stopping…').hasAttribute('disabled')).toBe(true);
  answer(stop, { action: 'stop', outcome: 'refused', message: 'Check the run.' });
  expect(screen.getByText('Check the run.')).toBeTruthy();
  expect(button('Stop').hasAttribute('disabled')).toBe(false);
});

it('cannot submit an old Stop or a refused price as authority for a later run', () => {
  const { result } = renderHook(() => useWorkshopReportBatch({ roomKey: 'room', roomRevision: 1, locked: false }));
  act(() => result.current.estimate('reply'));
  answer(last());
  act(() => result.current.run('reply'));
  const running = result.current;
  const first = last();
  answer(first, { action: 'run', outcome: 'refused', message: 'Room busy.' });
  act(() => { running.stop('reply', first.payload.requestId); result.current.run('reply'); });
  expect(last()).toBe(first);
  act(() => result.current.estimate('reply'));
  answer(last());
  act(() => result.current.run('reply'));
  const second = last();
  act(() => running.stop('reply', first.payload.requestId));
  expect(last()).toBe(second);
  expect(second.type).toBe(MessageType.WORKSHOP_REPORT_BATCH_RUN);
});

it('reports an unknown charge count and never substitutes the estimate for actual cost', () => {
  const { rerender } = render(<Room />);
  answer(last());
  rerender(<Room value={{ ...card, receipt: { ...receipt, unknownCosts: 2, knownCostUsd: 0 } }} />);
  expect(document.body.textContent).toContain('2 unknown');
  expect(document.body.textContent).not.toMatch(/\$0\.29|Estimated cost/);
});

it('reads a receipt with no call on the writer’s key as before, a reported part beside its unknown calls (#88 review)', () => {
  const openRouterOnly = describeInferenceCharges(summarizeInferenceCharges([
    { purpose: 'reply', billedCostUsd: .0031 }, { purpose: 'reply' }
  ]), () => undefined);
  const { rerender } = render(<Room value={{ ...card, receipt: { ...receipt, stopped: false, cost: openRouterOnly } }} />);
  expect(document.body.textContent).toContain('$0.0031 reported · 1 unknown');
  const byok = describeInferenceCharges(summarizeInferenceCharges([
    { purpose: 'reply', billedCostUsd: 0, byok: true, upstreamCostUsd: .0042, servedProvider: 'Anthropic' }
  ]), () => undefined);
  rerender(<Room value={{ ...card, receipt: { ...receipt, stopped: false, unknownCosts: 0, knownCostUsd: 0, cost: byok } }} />);
  expect(document.body.textContent).toContain('$0.0042, billed to your Anthropic key');
});
