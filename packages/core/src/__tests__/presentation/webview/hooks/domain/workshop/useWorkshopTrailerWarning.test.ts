/** @jest-environment jsdom */

/**
 * useWorkshopTrailerWarning (ADR 2026-12-04 D2): Dismiss posts ids only,
 * under a minted request id and the room it was shown in; only an answer
 * still waited for, for the room on screen, is taken; a refusal keeps the
 * host's words until the next room; nothing persists. *Alice*.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, type WorkshopTrailerWarningResultPayload } from '@messages';
import { useWorkshopTrailerWarning, type UseWorkshopTrailerWarningOptions } from '@hooks/domain/workshop/useWorkshopTrailerWarning';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const TURN = 'turn-4-assistant-1008';

const result = (payload: Partial<WorkshopTrailerWarningResultPayload> & { requestId: string }) => ({
  type: MessageType.WORKSHOP_TRAILER_WARNING_RESULT,
  source: 'extension.workshop',
  payload: { roomRevision: 3, turnId: TURN, outcome: 'dismissed', message: '', ...payload },
  timestamp: 2
}) as never;

describe('useWorkshopTrailerWarning', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const dismissals = () => vscode.postMessage.mock.calls
    .map(([message]: [{ type: MessageType; payload: Record<string, unknown> }]) => message)
    .filter((message) => message.type === MessageType.WORKSHOP_DISMISS_TRAILER_WARNING);
  const mount = (initial: UseWorkshopTrailerWarningOptions = { roomKey: 'room:3', roomRevision: 3 }) =>
    renderHook((props: UseWorkshopTrailerWarningOptions) => useWorkshopTrailerWarning(props), { initialProps: initial });

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  afterEach(() => jest.clearAllMocks());

  it('posts a minted id, the room and the turn, and nothing else; one at a time per reply', () => {
    const { result: hook } = mount();
    act(() => hook.current.dismiss(TURN));
    act(() => hook.current.dismiss(TURN));
    const [sent, ...more] = dismissals();
    expect(more).toEqual([]);
    expect(Object.keys(sent.payload).sort()).toEqual(['requestId', 'roomRevision', 'turnId']);
    expect(sent.payload).toEqual(expect.objectContaining({ roomRevision: 3, turnId: TURN }));
    expect(hook.current.dismissing.has(TURN)).toBe(true);
  });

  it('posts nothing before the first snapshot', () => {
    const { result: hook } = mount({ roomKey: 'pending' });
    act(() => hook.current.dismiss(TURN));
    expect(dismissals()).toEqual([]);
  });

  it('a refusal keeps the host\'s words for that reply; a dismissal keeps none', () => {
    const { result: hook } = mount();
    act(() => hook.current.dismiss(TURN));
    const requestId = dismissals()[0].payload.requestId as string;
    act(() => hook.current.handleResult(result({ requestId, outcome: 'refused', reason: 'session-operation', message: 'Wait for the session to finish saving, then dismiss it.' })));
    expect(hook.current.dismissing.has(TURN)).toBe(false);
    expect(hook.current.feedback.get(TURN)).toBe('Wait for the session to finish saving, then dismiss it.');
    act(() => hook.current.dismiss(TURN));
    expect(hook.current.feedback.has(TURN)).toBe(false);
    const second = dismissals()[1].payload.requestId as string;
    act(() => hook.current.handleResult(result({ requestId: second })));
    expect(hook.current.feedback.has(TURN)).toBe(false);
  });

  it('ignores an answer it never asked for, and one from another room', () => {
    const { result: hook, rerender } = mount();
    act(() => hook.current.handleResult(result({ requestId: 'ws-other-1', outcome: 'refused', message: 'No.' })));
    expect(hook.current.feedback.size).toBe(0);
    act(() => hook.current.dismiss(TURN));
    const requestId = dismissals()[0].payload.requestId as string;
    rerender({ roomKey: 'room:4', roomRevision: 4 });
    expect(hook.current.dismissing.size).toBe(0);
    act(() => hook.current.handleResult(result({ requestId, outcome: 'refused', message: 'No.' })));
    expect(hook.current.feedback.size).toBe(0);
  });

  it('persists nothing', () => {
    expect(mount().result.current.persistedState).toEqual({});
  });
});
