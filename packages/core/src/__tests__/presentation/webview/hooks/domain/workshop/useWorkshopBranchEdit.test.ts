/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useWorkshopBranchEdit } from '@hooks/domain/workshop/useWorkshopBranchEdit';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType, type WorkshopBranchEditOfferedMessage } from '@messages';

jest.mock('@hooks/useVSCodeApi');

const envelope = { source: 'extension.workshop', timestamp: 1 } as const;
const identity = { receiver: 'here', deliveryId: 'first', roomRevision: 3 };
const offer: WorkshopBranchEditOfferedMessage = {
  ...envelope, type: MessageType.WORKSHOP_BRANCH_EDIT_OFFERED,
  payload: { ...identity, editId: 'edit', content: { kind: 'composer', text: 'Which path?' } }
};

describe('a granted Branch edit', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('retries losses by id and stops only after the matching receipt', () => {
    const vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    const error = jest.fn();
    const { result } = renderHook(() => useWorkshopBranchEdit('here', 3, error));
    const posted = (type: MessageType) => vscode.postMessage.mock.calls.filter(([msg]) => msg.type === type);
    const confirm = (consumed: boolean, receiver = 'here') => act(() => result.current.handleSettled({
      ...envelope, type: MessageType.WORKSHOP_BRANCH_EDIT_SETTLED, payload: { ...identity, consumed, receiver }
    }));
    act(() => result.current.handleOffered(offer));
    act(() => { jest.advanceTimersByTime(2100); });
    expect(posted(MessageType.WORKSHOP_SEED_CLAIM)).toHaveLength(2);
    expect(result.current.composer).toBeUndefined();
    act(() => result.current.handleSeedClaimResult({
      ...envelope, type: MessageType.WORKSHOP_SEED_CLAIM_RESULT,
      payload: { deliveryId: 'first', kind: 'branch-edit', granted: true }
    }));
    expect(result.current.composer?.text).toBe('Which path?');
    expect(posted(MessageType.WORKSHOP_SEED_ANSWER)).toEqual([]);
    act(() => result.current.composer!.applied('edit'));
    expect(result.current.composer).toBeUndefined();
    confirm(false);
    confirm(false);
    confirm(true, 'gone');
    expect(result.current.pending).toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(2600); });
    const replies = posted(MessageType.WORKSHOP_SEED_ANSWER);
    expect(replies).toHaveLength(2);
    expect(replies[0][0].payload).toEqual({ kind: 'branch-edit', deliveryId: 'first', receiver: 'here', opened: true });
    expect(replies[1][0].payload).toEqual(replies[0][0].payload);
    confirm(true);
    act(() => result.current.handleOffered(offer));
    expect(result.current.pending).toBe(false);
    act(() => { jest.advanceTimersByTime(3000); });
    expect(posted(MessageType.WORKSHOP_SEED_ANSWER)).toHaveLength(2);
    expect(result.current.persistedState).toEqual({});
  });

  it('drops stale receivers and a late grant after the room changes', () => {
    const vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    const { result, rerender } = renderHook((rev: number) => useWorkshopBranchEdit('here', rev, jest.fn()), { initialProps: 3 });
    act(() => result.current.handleOffered({ ...offer, payload: { ...offer.payload, receiver: 'gone' } }));
    expect(vscode.postMessage).not.toHaveBeenCalled();
    act(() => result.current.handleOffered(offer));
    rerender(4);
    act(() => result.current.handleSeedClaimResult({
      ...envelope, type: MessageType.WORKSHOP_SEED_CLAIM_RESULT,
      payload: { deliveryId: 'first', kind: 'branch-edit', granted: true }
    }));
    act(() => { jest.advanceTimersByTime(3000); });
    expect(result.current.pending).toBe(false);
    expect(result.current.composer).toBeUndefined();
    expect(vscode.postMessage).toHaveBeenCalledTimes(1);
  });
});
