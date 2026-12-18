/** @jest-environment jsdom */

/**
 * useWorkshopSessionDraft (ADR 2026-12-04 D7): a request names the room's
 * revision or a saved session's id and nothing else; a new request stops
 * the one before it; only the pending request's answer is taken, tagged
 * with the owner that asked; stop and unmount tell the host to abort.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, type WorkshopSessionDraftResultMessage } from '@messages';
import { useWorkshopSessionDraft } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const result = (requestId: string, outcome: 'drafted' | 'failed' = 'drafted'): WorkshopSessionDraftResultMessage => ({
  type: MessageType.WORKSHOP_SESSION_DRAFT_RESULT,
  source: 'extension.workshop',
  timestamp: 1,
  payload: { requestId, outcome, ...(outcome === 'drafted' ? { name: 'Jill - Nov 4, 2026' } : {}) }
});

function setup() {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const hook = renderHook(() => useWorkshopSessionDraft());
  const posted = () => (vscode.postMessage as jest.Mock).mock.calls.map(([message]) => message as { type: MessageType; payload: Record<string, unknown> });
  return { hook, posted };
}

describe('useWorkshopSessionDraft', () => {
  it('asks with ids only, and takes the answer for its own request, tagged with its owner', () => {
    const { hook, posted } = setup();
    let requestId = '';
    act(() => { requestId = hook.result.current.ask('save', 'open', { roomRevision: 7 }); });
    expect(posted()[0]).toEqual(expect.objectContaining({
      type: MessageType.WORKSHOP_SESSION_DRAFT_REQUEST,
      payload: { requestId, trigger: 'open', roomRevision: 7 }
    }));
    act(() => hook.result.current.handleDraftResult(result('someone-else')));
    expect(hook.result.current.answer).toBeUndefined();
    act(() => hook.result.current.handleDraftResult(result(requestId)));
    expect(hook.result.current.answer).toEqual(expect.objectContaining({ owner: 'save', requestId, trigger: 'open', outcome: 'drafted' }));
    // A repeat of the same answer changes nothing.
    const taken = hook.result.current.answer;
    act(() => hook.result.current.handleDraftResult(result(requestId, 'failed')));
    expect(hook.result.current.answer).toBe(taken);
  });

  it('passes a refusal reason back to the saved row that asked', () => {
    const { hook } = setup();
    let requestId = '';
    act(() => { requestId = hook.result.current.ask('row:saved-tea', 'press', { sessionId: 'saved-tea' }); });
    act(() => hook.result.current.handleDraftResult({
      ...result(requestId), payload: { requestId, outcome: 'nothing-to-draft', reason: 'private-only' }
    }));
    expect(hook.result.current.answer).toMatchObject({ owner: 'row:saved-tea', outcome: 'nothing-to-draft', reason: 'private-only' });
  });

  it('stops the request before it when another asks, and drops its late answer', () => {
    const { hook, posted } = setup();
    let first = '';
    let second = '';
    act(() => { first = hook.result.current.ask('save', 'open', { roomRevision: 1 }); });
    act(() => { second = hook.result.current.ask('row:saved-tea', 'press', { sessionId: 'saved-tea' }); });
    expect(posted()[1]).toEqual(expect.objectContaining({ type: MessageType.WORKSHOP_SESSION_DRAFT_CANCEL, payload: { requestId: first } }));
    expect(posted()[2].payload).toEqual({ requestId: second, trigger: 'press', sessionId: 'saved-tea' });
    act(() => hook.result.current.handleDraftResult(result(first)));
    expect(hook.result.current.answer).toBeUndefined();
  });

  it('stops only the owner\'s own request, and whatever is out at unmount', () => {
    const { hook, posted } = setup();
    let requestId = '';
    act(() => { requestId = hook.result.current.ask('export', 'open', { roomRevision: 2 }); });
    act(() => hook.result.current.stop('save'));
    expect(posted()).toHaveLength(1);
    hook.unmount();
    expect(posted()[1]).toEqual(expect.objectContaining({ type: MessageType.WORKSHOP_SESSION_DRAFT_CANCEL, payload: { requestId } }));
  });

  it('persists nothing', () => {
    expect(setup().hook.result.current.persistedState).toEqual({});
  });
});
