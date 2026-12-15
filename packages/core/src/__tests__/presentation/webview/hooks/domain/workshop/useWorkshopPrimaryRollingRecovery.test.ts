/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import { MessageType } from '@messages';
import { useWorkshopPrimaryRollingRecovery } from '@hooks/domain/workshop/useWorkshopPrimaryRollingRecovery';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

jest.mock('@hooks/useVSCodeApi');

const offer = { offerId: 'alice-1', roomRevision: 7, copyOnly: false };
function mount() {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const settled = jest.fn();
  type Offer = Parameters<typeof useWorkshopPrimaryRollingRecovery>[0];
  const hook = renderHook((current: Offer) => useWorkshopPrimaryRollingRecovery(current, settled),
    { initialProps: offer as Offer });
  return { ...hook, vscode, settled };
}

describe('useWorkshopPrimaryRollingRecovery', () => {
  it('dismisses without a post and never accepts a changed offer on an old confirmation', () => {
    const { result, rerender, vscode } = mount();
    act(() => result.current.ask());
    expect(result.current.confirming).toEqual(offer);
    act(() => result.current.cancel());
    expect(result.current.confirming).toBeUndefined();
    act(() => result.current.ask());
    rerender({ ...offer, offerId: 'alice-2', copyOnly: true });
    act(() => result.current.confirm());
    expect(vscode.postMessage).not.toHaveBeenCalled();
    act(() => result.current.ask());
    expect(result.current.confirming?.copyOnly).toBe(true);
    expect(result.current.persistedState).toEqual({});
  });

  it('posts once, keeps paths on the host and accepts just its own answer even after the notice closes', () => {
    const { result, rerender, vscode, settled } = mount();
    act(() => result.current.ask());
    act(() => { result.current.confirm(); result.current.confirm(); });
    expect(vscode.postMessage).toHaveBeenCalledTimes(1);
    const message = vscode.postMessage.mock.calls[0][0];
    const { requestId } = message.payload;
    expect(message.type).toBe(MessageType.WORKSHOP_RECOVER_PRIMARY_ROLLING);
    expect(message.payload).toEqual({ requestId, offerId: offer.offerId, roomRevision: 7 });
    rerender(undefined);
    const reply = (id: string) => window.dispatchEvent(new MessageEvent('message', { data: {
      type: MessageType.WORKSHOP_PRIMARY_ROLLING_RECOVERY_RESULT,
      payload: { requestId: id, ok: true, message: 'Autosave resumed.' }, timestamp: 2
    } }));
    act(() => { reply('different'); });
    expect(result.current.pending).toBe(true);
    act(() => { reply(requestId); reply(requestId); });
    expect(result.current.pending).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
  });
});
