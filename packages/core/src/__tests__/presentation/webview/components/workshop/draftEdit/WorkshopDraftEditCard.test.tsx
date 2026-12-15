/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MessageType, type WorkshopTurn } from '@messages';
import { useWorkshopDraftEdit } from '@hooks/domain/workshop/useWorkshopDraftEdit';
import * as paidActions from '@components/workshop/WorkshopPaidRunActions';
import { WorkshopDraftEditCard } from '@components/workshop/draftEdit/WorkshopDraftEditCard';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

jest.mock('@hooks/useVSCodeApi');
const base: WorkshopTurn = {
  id: 'reply', personaLabel: 'Jill', role: 'assistant', kind: 'message', participant: 'host',
  artifact: 'persona_message', content: 'Try these.', timestamp: 1, excerptVersion: 1,
  draftEditRun: {
    file: { kind: 'excerpt' }, fileKey: 'a'.repeat(64), excerptVersion: 1,
    pass: 'craft-flags', categories: ['register', 'gesture'], label: 'Tea Party.md', lines: { start: 3, end: 9 }
  }
};
const price = { planKey: 'seen', calls: 1, words: 53, model: 'Alice', usd: .08, categories: ['gesture'], excluded: 1, reads: 'document' };
const api = createMockVSCode();
const last = () => api.postMessage.mock.calls.at(-1)![0];
const answer = (request: ReturnType<typeof last>, fields = {}) => act(() => {
  window.dispatchEvent(new MessageEvent('message', { data: {
    type: MessageType.WORKSHOP_DRAFT_EDIT_RESULT, source: 'extension.workshop', timestamp: 1,
    payload: { ...request.payload, action: 'estimate', outcome: 'priced', message: '', estimate: price, ...fields }
  } }));
});

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
function Room({ revision = 1, turn = base, locked = false }: { revision?: number; turn?: WorkshopTurn; locked?: boolean }) {
  const controls = useWorkshopDraftEdit({ roomKey: 'room-' + revision, roomRevision: revision, locked });
  return <WorkshopDraftEditCard turn={turn} controls={controls} />;
}

beforeEach(() => {
  api.postMessage.mockClear();
  (useVSCodeApi as jest.Mock).mockReturnValue(api);
});

it('asks once, drops a late whole-file price and sends only the plan displayed for the chosen scope', () => {
  const { rerender } = render(<Room />);
  const whole = last();
  expect(whole.type).toBe(MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE);
  expect(whole.payload.scope).toBe('document');
  rerender(<Room />);
  expect(api.postMessage).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('radio', { name: /Lines 3/ }));
  const lines = last();
  expect(lines.payload.scope).toBe('selection');
  answer(whole);
  expect(screen.queryByRole('button', { name: 'Run' })).toBeNull();
  answer(lines);
  expect(screen.getByText('≈ $0.08')).toBeTruthy();
  expect(screen.getByText(/Register is off/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  const run = last();
  expect(run.type).toBe(MessageType.WORKSHOP_DRAFT_EDIT_RUN);
  expect(run.payload).toEqual({ roomRevision: 1, turnId: 'reply', scope: 'selection', requestId: expect.any(String), planKey: 'seen' });
  answer(run, { action: 'run', outcome: 'price-changed', estimate: { ...price, usd: .10, planKey: 'fresh' } });
  expect(screen.getByText('Price changed')).toBeTruthy();
  expect(last()).toBe(run);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  expect(last().payload.planKey).toBe('fresh');
});

it('withholds Run after an unpriced refusal or replacement and ignores a late response', () => {
  const { rerender } = render(<Room />);
  const old = last();
  rerender(<Room revision={2} />);
  const current = last();
  answer(old);
  expect(screen.queryByRole('button', { name: 'Run' })).toBeNull();
  answer(current, { estimate: undefined, outcome: 'refused', message: 'Estimate again.' });
  expect(screen.queryByRole('button', { name: 'Run' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Check the price/ }));
  expect(last().payload.roomRevision).toBe(2);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(last().type).toBe(MessageType.WORKSHOP_DRAFT_EDIT_CANCEL);
});

it('keeps Stop available while locked, withholds replay and reports counts from the saved record', () => {
  const claimed = { ...base, draftEditRun: { ...base.draftEditRun!, claim: { scope: 'document' as const, id: 'opaque' } } };
  const { rerender } = render(<Room turn={{ ...claimed, draftEditRun: { ...claimed.draftEditRun, running: { requestId: 'one', dispatched: false } } }} locked />);
  expect(screen.getByText('Preparing')).toBeTruthy();
  expect(screen.queryByText(/You can close Workshop/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Stop' }).hasAttribute('disabled')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(last().payload.runRequestId).toBe('one');
  rerender(<Room turn={claimed} />);
  expect(screen.getByText('Outcome unknown')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<Room turn={{ ...claimed, draftEditRun: { ...claimed.draftEditRun, claim: {
    ...claimed.draftEditRun.claim,
    result: { kind: 'completed', flagged: 1, dropped: 0, byCategory: { gesture: 1 }, rejected: 0, excluded: 1, costUsd: .02 }
  } } }} />);
  expect(screen.getByText('1 gesture')).toBeTruthy();
  expect(screen.getByText('$0.02 spent')).toBeTruthy();
  expect(screen.getByText('problems.read')).toBeTruthy();
  expect(api.postMessage).toHaveBeenCalledTimes(1);
});

it('shows close guidance only after dispatch and keeps Stop available', () => {
  const turn: WorkshopTurn = { ...base, draftEditRun: { ...base.draftEditRun!,
    running: { requestId: 'two', dispatched: true }, claim: { id: 'one', scope: 'selection' }
  } };
  render(<Room turn={turn} locked />);
  expect(screen.getByText('Running')).toBeTruthy();
  expect(screen.getByText(/You can close Workshop/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(last().payload.runRequestId).toBe('two');
});

it.each([[.0031, '$0.0031 spent'], [.00001, '< $0.0001 spent']] as const)('shows a small provider charge of %s', (amount, expected) => {
  const turn: WorkshopTurn = { ...base, draftEditRun: { ...base.draftEditRun!, claim: {
    id: 'one', scope: 'document', result: { kind: 'cancelled', costUsd: amount }
  } } };
  render(<Room turn={turn} />);
  expect(screen.getByText((_, el) => el?.textContent === 'Cancelled. No flags changed. ' + expected)).toBeTruthy();
});

it('cannot spend a replacement price through the original Run button callback', () => {
  const buttons = jest.spyOn(paidActions, 'WorkshopPaidRunActions');
  try {
    render(<Room />);
    answer(last());
    expect(screen.getByText('≈ $0.08')).toBeTruthy();
    const firstRun = buttons.mock.calls.at(-1)![0].onRun!;
    act(firstRun);
    const first = last();
    expect(first.payload.planKey).toBe('seen');
    answer(first, { action: 'run', outcome: 'price-changed', estimate: { ...price, usd: .25, planKey: 'replacement' } });
    expect(screen.getByText('≈ $0.25')).toBeTruthy();
    act(firstRun);
    expect(last()).toBe(first);
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(last().payload.planKey).toBe('replacement');
  } finally {
    buttons.mockRestore();
  }
});

it('expires the previous scope and price together, including a callback invoked before the next render', () => {
  const { result } = renderHook(() => useWorkshopDraftEdit({ roomKey: 'room', roomRevision: 1, locked: false }));
  act(() => result.current.estimate('reply'));
  answer(last());
  const whole = result.current;
  act(() => {
    whole.estimate('reply', 'selection');
    whole.cancel('reply');
  });
  const selection = last();
  expect(selection.type).toBe(MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE);
  expect(selection.payload.scope).toBe('selection');
  answer(selection);
  act(() => {
    whole.run('reply');
    whole.estimate('reply', 'document');
    whole.cancel('reply');
  });
  expect(last()).toBe(selection);
  act(() => result.current.run('reply'));
  expect(last().payload).toMatchObject({ scope: 'selection', planKey: 'seen' });
});

it('drops old Estimate, Run, Cancel and Stop on room replacement even with the same turn and plan', () => {
  const { result, rerender } = renderHook(({ revision }) =>
    useWorkshopDraftEdit({ roomKey: 'room-' + revision, roomRevision: revision, locked: false }),
  { initialProps: { revision: 1 } });
  act(() => result.current.estimate('reply'));
  const first = last();
  answer(first);
  const old = result.current;
  rerender({ revision: 2 });
  act(() => result.current.estimate('reply'));
  const next = last();
  answer(first);
  expect(result.current.cards.get('reply')?.estimate).toBeUndefined();
  answer(next);
  act(() => {
    old.run('reply');
    old.cancel('reply');
    old.estimate('reply', 'selection');
    old.stop('reply', 'same-run');
  });
  expect(last()).toBe(next);
  act(() => result.current.run('reply'));
  expect(last().payload).toMatchObject({ roomRevision: 2, planKey: 'seen' });
});

it('keeps a delayed Stop callback and its reply out of the next attempt', () => {
  const { result } = renderHook(() => useWorkshopDraftEdit({ roomKey: 'room', roomRevision: 1, locked: false }));
  act(() => result.current.estimate('reply'));
  answer(last());
  act(() => result.current.run('reply'));
  const first = last();
  const running = result.current;
  act(() => running.stop('reply', first.payload.requestId));
  const stop = last();
  answer(first, { action: 'run', outcome: 'price-changed', estimate: { ...price, planKey: 'new' } });
  act(() => result.current.run('reply'));
  const second = last();
  answer(stop, { action: 'stop', outcome: 'refused', message: 'Already ended.' });
  act(() => running.stop('reply', first.payload.requestId));
  expect(last()).toBe(second);
  act(() => result.current.stop('reply', second.payload.requestId));
  expect(last().payload.runRequestId).toBe(second.payload.requestId);
});
