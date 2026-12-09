/** @jest-environment jsdom */

/**
 * useWorkshopSessionFileSync (ADR 2026-12-09 D4): `reloading` notes the turn
 * at the top of the thread while the old room is still drawn; `reloaded`
 * hands it to the tab once, and only for its own sync. Nothing is persisted.
 * Made-up *Alice* turn ids.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType } from '@messages';
import { useWorkshopSessionFileSync } from '@hooks/domain/workshop/useWorkshopSessionFileSync';
import { workshopTopVisibleTurnId } from '@utils/workshop/workshopSessionFileSync';

const send = (state: 'reloading' | 'reloaded', syncId = 'session-file-sync-1') => act(() => {
  window.dispatchEvent(new MessageEvent('message', {
    data: { type: MessageType.WORKSHOP_SESSION_FILE_SYNC, source: 'extension.workshop', payload: { syncId, roomRevision: 3, kind: 'named', state }, timestamp: 1 }
  }));
});

/** A thread scroller at the top of the view with three turns of 100px each, scrolled by `scrolled` px. */
function thread(scrolled: number): HTMLElement {
  const scroller = document.createElement('div');
  scroller.className = 'pm-ws-thread';
  scroller.getBoundingClientRect = () => ({ top: 0, bottom: 300 } as DOMRect);
  ['turn-1-user-1', 'turn-2-assistant-1', 'turn-3-user-2'].forEach((id, index) => {
    const bubble = document.createElement('article');
    bubble.setAttribute('data-turn-id', id);
    bubble.getBoundingClientRect = () => ({ top: index * 100 - scrolled, bottom: (index + 1) * 100 - scrolled } as DOMRect);
    scroller.appendChild(bubble);
  });
  return scroller;
}

describe('useWorkshopSessionFileSync', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('lands on the turn the thread showed at its top before the reload', () => {
    document.body.appendChild(thread(150));
    const onReloaded = jest.fn();
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded }));
    send('reloading');
    send('reloaded');
    expect(onReloaded).toHaveBeenCalledWith('turn-2-assistant-1');
    expect(result.current.persistedState).toEqual({});
  });

  it('says the reload with no turn when it never saw this sync begin', () => {
    document.body.appendChild(thread(0));
    const onReloaded = jest.fn();
    renderHook(() => useWorkshopSessionFileSync({ onReloaded }));
    send('reloading', 'session-file-sync-1');
    send('reloaded', 'session-file-sync-2');
    send('reloaded', 'session-file-sync-2');
    expect(onReloaded.mock.calls).toEqual([[undefined], [undefined]]);
  });

  it('reads the top turn from the scroller: the first whose bottom is below its top', () => {
    expect(workshopTopVisibleTurnId(thread(0))).toBe('turn-1-user-1');
    expect(workshopTopVisibleTurnId(thread(100))).toBe('turn-2-assistant-1');
    expect(workshopTopVisibleTurnId(thread(299))).toBe('turn-3-user-2');
    expect(workshopTopVisibleTurnId(thread(400))).toBeUndefined();
    expect(workshopTopVisibleTurnId(null)).toBeUndefined();
  });
});
