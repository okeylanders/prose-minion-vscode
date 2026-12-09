/** @jest-environment jsdom */

/**
 * useWorkshopSavedSessionOpen (ADR 2026-12-04 D13; #70): the press posts
 * ids only, under a minted request id and the room it was drawn in; one
 * press at a time per reply; only the pending answer is taken; a new room
 * drops every press and answer; a landing waits for the session it names,
 * is dropped for another, and is gone once acted on. *Alice*.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType, type WorkshopOpenSavedSessionResultPayload } from '@messages';
import { useWorkshopSavedSessionOpen } from '@hooks/domain/workshop/useWorkshopSavedSessionOpen';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const TURN = 'turn-4-assistant-1008';
const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';

const send = (data: unknown) => act(() => { window.dispatchEvent(new MessageEvent('message', { data })); });
const answer = (payload: Partial<WorkshopOpenSavedSessionResultPayload> & { requestId: string }) => send({
  type: MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT,
  source: 'extension.workshop',
  payload: { roomRevision: 3, turnId: TURN, outcome: 'opened', ...payload },
  timestamp: 2
});
const sessionState = (liveSessionId: string | undefined) => send({
  type: MessageType.WORKSHOP_SESSION_STATE,
  source: 'extension.workshop',
  payload: { session: { roomRevision: 3, ...(liveSessionId ? { liveSessionId } : {}) } },
  timestamp: 3
});
const landing = (sessionId: string, turnId = 'turn-7') => send({
  type: MessageType.WORKSHOP_LAND_ON_TURN,
  source: 'extension.workshop',
  payload: { sessionId, landing: { kind: 'turn', turnId } },
  timestamp: 4
});

describe('useWorkshopSavedSessionOpen', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const presses = () => vscode.postMessage.mock.calls
    .map(([message]: [{ type: MessageType; payload: Record<string, unknown> }]) => message)
    .filter((message) => message.type === MessageType.WORKSHOP_OPEN_SAVED_SESSION);
  const mount = (initial: { roomKey: string; roomRevision?: number } = { roomKey: 'room:3', roomRevision: 3 }) =>
    renderHook((props: { roomKey: string; roomRevision?: number }) => useWorkshopSavedSessionOpen(props), { initialProps: initial });

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  });

  afterEach(() => jest.clearAllMocks());

  it('posts the reply\'s id, the room and a minted request id, never a session id; one press at a time per reply', () => {
    const { result: hook } = mount();
    act(() => hook.current.open(TURN));
    act(() => hook.current.open(TURN));
    const [sent, ...more] = presses();
    expect(more).toEqual([]);
    expect(Object.keys(sent.payload).sort()).toEqual(['requestId', 'roomRevision', 'turnId']);
    expect(sent.payload).toEqual(expect.objectContaining({ roomRevision: 3, turnId: TURN }));
    expect(JSON.stringify(sent.payload)).not.toContain(SESSION);
    expect(hook.current.opening.has(TURN)).toBe(true);
  });

  it('posts nothing before the first snapshot', () => {
    const { result: hook } = mount({ roomKey: 'pending' });
    act(() => hook.current.open(TURN));
    expect(presses()).toEqual([]);
  });

  it('takes only the answer it waits for, and keeps it for the reply', () => {
    const { result: hook } = mount();
    answer({ requestId: 'saved-session-open-other-1', outcome: 'session-gone' });
    expect(hook.current.results.size).toBe(0);
    act(() => hook.current.open(TURN));
    const requestId = presses()[0].payload.requestId as string;
    answer({ requestId, outcome: 'revealed' });
    expect(hook.current.opening.has(TURN)).toBe(false);
    expect(hook.current.results.get(TURN)).toEqual(expect.objectContaining({ requestId, outcome: 'revealed' }));
    // The same answer again is no longer waited for.
    answer({ requestId, outcome: 'failed' });
    expect(hook.current.results.get(TURN)?.outcome).toBe('revealed');
    // Pressed again, the reply asks again.
    act(() => hook.current.open(TURN));
    expect(presses()).toHaveLength(2);
  });

  it('drops every press and answer with a new room, and an old room\'s answer after it', () => {
    const { result: hook, rerender } = mount();
    act(() => hook.current.open(TURN));
    const requestId = presses()[0].payload.requestId as string;
    rerender({ roomKey: 'room:4', roomRevision: 4 });
    expect(hook.current.opening.size).toBe(0);
    answer({ requestId, outcome: 'opened' });
    expect(hook.current.results.size).toBe(0);
    act(() => hook.current.open(TURN));
    expect(presses()[1].payload).toEqual(expect.objectContaining({ roomRevision: 4, turnId: TURN }));
    const second = presses()[1].payload.requestId as string;
    answer({ requestId: second, roomRevision: 4, outcome: 'opened' });
    expect(hook.current.results.get(TURN)?.outcome).toBe('opened');
    rerender({ roomKey: 'room:5', roomRevision: 5 });
    expect(hook.current.results.size).toBe(0);
  });

  it('holds a landing until the session it names is on screen, then until it is consumed', () => {
    const { result: hook } = mount();
    landing(SESSION);
    expect(hook.current.readyLanding).toBeUndefined();
    sessionState(undefined);
    expect(hook.current.readyLanding).toBeUndefined();
    sessionState(SESSION);
    expect(hook.current.readyLanding).toEqual({ kind: 'turn', turnId: 'turn-7' });
    act(() => hook.current.consumeLanding());
    expect(hook.current.readyLanding).toBeUndefined();
  });

  it('acts at once on a landing for the session already on screen', () => {
    const { result: hook } = mount();
    sessionState(SESSION);
    landing(SESSION, 'turn-9');
    expect(hook.current.readyLanding).toEqual({ kind: 'turn', turnId: 'turn-9' });
  });

  it('drops a landing for another session than the one on screen', () => {
    const { result: hook } = mount();
    sessionState('2c1d7e44-9a0b-4f63-8e21-5d3c6b7a8f90');
    landing(SESSION);
    expect(hook.current.readyLanding).toBeUndefined();
    sessionState(SESSION);
    expect(hook.current.readyLanding).toBeUndefined();
  });

  it('persists nothing', () => {
    const { result: hook } = mount();
    expect(hook.current.persistedState).toEqual({});
  });
});
