/** @jest-environment jsdom */

/**
 * useWorkshopSessionFileSync (ADR 2026-12-09 D4, D5, D7): `reloading` notes
 * the turn at the top of the thread while the old room is still drawn;
 * `reloaded` hands it to the tab once, and only for its own sync. `changed`
 * and `removed` raise the banner, `settled` clears it. A choice carries ids
 * only, one at a time, and only its own answer is taken. Nothing is
 * persisted. Made-up *Alice* turn ids and titles.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, type WorkshopSessionFileSyncChoiceOutcome, type WorkshopSessionFileSyncPayload } from '@messages';
import { useWorkshopSessionFileSync } from '@hooks/domain/workshop/useWorkshopSessionFileSync';
import { workshopTopVisibleTurnId } from '@utils/workshop/workshopSessionFileSync';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const KEPT = 'Alice at the tea party (local recovery)';

const publish = (data: unknown) => act(() => { window.dispatchEvent(new MessageEvent('message', { data })); });

const send = (state: WorkshopSessionFileSyncPayload['state'], syncId = 'session-file-sync-1', extra: Partial<WorkshopSessionFileSyncPayload> = {}) => publish({
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC, source: 'extension.workshop',
  payload: { syncId, roomRevision: 3, kind: 'named', state, ...extra }, timestamp: 1
});

const answer = (requestId: string, outcome: WorkshopSessionFileSyncChoiceOutcome) => publish({
  type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT, source: 'extension.workshop', payload: { requestId, outcome }, timestamp: 2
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
  let vscode: ReturnType<typeof createMockVSCode>;
  const choices = () => vscode.postMessage.mock.calls
    .map(([message]: [{ type: MessageType; source: string; payload: Record<string, unknown> }]) => message)
    .filter((message) => message.type === MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE);

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    jest.clearAllMocks();
  });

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

  it('raises the changed banner with its recovery title, and settled clears it', () => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    send('changed', 'session-file-sync-2', { recoveryTitle: KEPT });
    expect(result.current.banner).toEqual({ syncId: 'session-file-sync-2', roomRevision: 3, state: 'changed', recoveryTitle: KEPT });
    send('settled', 'session-file-sync-3');
    expect(result.current.banner).toBeUndefined();
  });

  it('sends a choice with ids only, one at a time, and takes only its own answer', () => {
    const onChoiceDone = jest.fn();
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn(), onChoiceDone }));
    send('changed', 'session-file-sync-2', { recoveryTitle: KEPT });
    act(() => result.current.choose('keep-mine'));
    act(() => result.current.choose('reload'));

    expect(choices()).toHaveLength(1);
    const [posted] = choices();
    expect(posted.source).toBe('webview.workshop.sessionFileSync');
    expect(Object.keys(posted.payload).sort()).toEqual(['choice', 'requestId', 'roomRevision', 'syncId']);
    expect(posted.payload).toMatchObject({ syncId: 'session-file-sync-2', roomRevision: 3, choice: 'keep-mine' });
    expect(JSON.stringify(posted)).not.toContain(KEPT);
    expect(result.current.pendingChoice).toBe('keep-mine');

    answer('someone-elses-request', 'failed');
    expect(result.current.pendingChoice).toBe('keep-mine');
    answer(posted.payload.requestId as string, 'done');
    expect(result.current.pendingChoice).toBeUndefined();
    expect(result.current.choiceError).toBeUndefined();
    expect(onChoiceDone).toHaveBeenCalledWith('keep-mine', KEPT);
  });

  it.each([
    ['stale', 'The file changed again. This shows what’s on disk now.'],
    ['room-changed', 'This tab moved to another session, so nothing was changed.'],
    ['run-active', 'A reply or search is still going. Choose again once it’s done and any search results are sent or discarded.'],
    ['busy', 'Another window is saving this session. Try again in a moment.'],
    ['failed', `That didn’t work. Your changes are still kept as “${KEPT}” in Sessions.`]
  ] as const)('says a choice that came to %s under the banner, and the next press clears it', (outcome, words) => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    send('changed', 'session-file-sync-2', { recoveryTitle: KEPT });
    act(() => result.current.choose('reload'));
    answer(choices()[0].payload.requestId as string, outcome);
    expect(result.current.choiceError).toBe(words);
    expect(result.current.banner?.state).toBe('changed');
    act(() => result.current.choose('reload'));
    expect(result.current.choiceError).toBeUndefined();
  });

  it('keeps a stale choice\'s words over the banner posted afresh for what is on disk now', () => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    send('removed', 'session-file-sync-2');
    act(() => result.current.choose('save-again'));
    answer(choices()[0].payload.requestId as string, 'stale');
    send('changed', 'session-file-sync-3', { recoveryTitle: KEPT });
    expect(result.current.banner).toMatchObject({ syncId: 'session-file-sync-3', state: 'changed' });
    expect(result.current.choiceError).toBe('The file changed again. This shows what’s on disk now.');
  });

  it('clears the banner, the pending choice and its words when the tab reloads', () => {
    const onReloaded = jest.fn();
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded }));
    send('changed', 'session-file-sync-2', { recoveryTitle: KEPT });
    act(() => result.current.choose('reload'));
    send('reloading', 'session-file-sync-3');
    send('reloaded', 'session-file-sync-3');
    expect(result.current.banner).toBeUndefined();
    expect(result.current.pendingChoice).toBeUndefined();
    expect(onReloaded).toHaveBeenCalledTimes(1);
    // The answer after the reload finds nothing pending.
    answer(choices()[0].payload.requestId as string, 'done');
    expect(result.current.choiceError).toBeUndefined();
  });

  it('never says an earlier room\'s answer under another room\'s banner (PR #445 P3-7)', () => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    send('removed', 'session-file-sync-2');
    act(() => result.current.choose('save-again'));
    // New lands; the new room's banner shows before the old choice's answer comes back.
    send('changed', 'session-file-sync-3', { roomRevision: 4, recoveryTitle: KEPT });
    answer(choices()[0].payload.requestId as string, 'room-changed');
    expect(result.current.banner).toMatchObject({ roomRevision: 4, state: 'changed' });
    expect(result.current.choiceError).toBeUndefined();
  });

  it('drops an earlier room\'s words when another room\'s banner shows (PR #445 P3-7)', () => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    send('removed', 'session-file-sync-2');
    act(() => result.current.choose('save-again'));
    answer(choices()[0].payload.requestId as string, 'busy');
    expect(result.current.choiceError).toBeDefined();
    send('changed', 'session-file-sync-3', { roomRevision: 4, recoveryTitle: KEPT });
    expect(result.current.choiceError).toBeUndefined();
  });

  it('shows the waiting banner while a held search holds the reload, and the reload clears it (D6)', () => {
    const onReloaded = jest.fn();
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded }));
    send('waiting', 'session-file-sync-2');
    expect(result.current.banner).toMatchObject({ syncId: 'session-file-sync-2', state: 'waiting', roomRevision: 3 });
    send('reloading', 'session-file-sync-3');
    send('reloaded', 'session-file-sync-3');
    expect(result.current.banner).toBeUndefined();
    expect(onReloaded).toHaveBeenCalledTimes(1);
  });

  it('sends nothing with no banner up', () => {
    const { result } = renderHook(() => useWorkshopSessionFileSync({ onReloaded: jest.fn() }));
    act(() => result.current.choose('reload'));
    expect(choices()).toHaveLength(0);
  });
});
