/** @jest-environment jsdom */

/**
 * useWorkshopTodoBrowser (ADR 2026-12-04 D3, D4, D7): opening reads the first
 * page; pages accumulate by the host's cursor and only the pending answer is
 * taken; a change waits, then lands with Undo and stays shown; a refusal says
 * why, with Try again where it helps; Undo names the change; the room changing
 * starts over; only the Show filter persists. *Alice*, made-up ids.
 */

import { act, renderHook } from '@testing-library/react';
import {
  MessageType,
  type WorkshopSessionStateMessage,
  type WorkshopTodoItem,
  type WorkshopTodoPageMessage,
  type WorkshopTodoScreenResultMessage
} from '@messages';
import { useWorkshopTodoBrowser } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import { liveTodoItems, savedTodoItems } from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const todo = (id: string, status: WorkshopTodoItem['status'] = 'open'): WorkshopTodoItem => ({
  id, text: `Alice ${id}`, status, createdAt: 1, stale: false,
  source: { kind: 'host_turn', turnId: `turn-${id}`, participantLabel: 'Jill', personaId: 'jill', findingKey: 'f', findingText: 'x', excerptVersion: 1 }
});

const snapshot = (roomRevision: number, todos: WorkshopTodoItem[] = []): WorkshopSessionStateMessage =>
  ({ type: MessageType.WORKSHOP_SESSION_STATE, source: 'extension.workshop', payload: { session: { roomRevision, todos } } } as unknown as WorkshopSessionStateMessage);

const pageAnswer = (requestId: string, body: Record<string, unknown> = {}): WorkshopTodoPageMessage => ({
  type: MessageType.WORKSHOP_TODO_PAGE,
  source: 'extension.workshop',
  payload: { requestId, roomRevision: 1, page: { sessions: [], read: 1, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0, ...body } },
  timestamp: 1
} as WorkshopTodoPageMessage);

const result = (requestId: string, outcome: WorkshopTodoScreenResultMessage['payload']['outcome'], status?: WorkshopTodoItem['status']): WorkshopTodoScreenResultMessage => ({
  type: MessageType.WORKSHOP_TODO_SCREEN_RESULT,
  source: 'extension.workshop',
  payload: { requestId, outcome, message: `words for ${outcome}`, ...(status ? { status } : {}) },
  timestamp: 1
});

function setup(persisted?: unknown) {
  const vscode = createMockVSCode();
  if (persisted !== undefined) {
    vscode.getState.mockReturnValue(persisted);
  }
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const hook = renderHook(() => useWorkshopTodoBrowser());
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === type);
  act(() => hook.result.current.handleSessionState(snapshot(1, [todo('a'), todo('b', 'completed')])));
  return { vscode, hook, sent };
}

describe('useWorkshopTodoBrowser', () => {
  it('opens on the remembered filter, reads the first page, and accumulates pages by cursor', () => {
    const { hook, sent } = setup({ todoBrowserShow: 'completed' });
    expect(hook.result.current.show).toBe('completed');
    act(() => hook.result.current.openBrowser());
    const [first] = sent(MessageType.WORKSHOP_REQUEST_TODO_PAGE);
    expect(first.payload).toEqual({ requestId: expect.any(String), roomRevision: 1 });
    act(() => hook.result.current.handleTodoPage(pageAnswer('stale-id')));
    expect(hook.result.current.saved.coverage.started).toBe(false);
    act(() => hook.result.current.handleTodoPage(pageAnswer(first.payload.requestId, { read: 2, remaining: 3, next: 'walk-1|f' })));
    expect(hook.result.current.saved.coverage).toEqual({ read: 2, unreadable: 0, ambiguous: 0, remaining: 3, started: true });
    act(() => hook.result.current.loadMore());
    expect(sent(MessageType.WORKSHOP_REQUEST_TODO_PAGE)[1].payload).toMatchObject({ after: 'walk-1|f' });
    expect(hook.result.current.liveTodos.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('remembers only the Show filter, Open the first time', () => {
    const { hook } = setup();
    expect(hook.result.current.show).toBe('open');
    act(() => hook.result.current.setShow('dismissed'));
    expect(hook.result.current.persistedState).toEqual({ todoBrowserShow: 'dismissed' });
  });

  it('changes a row by ids, keeps it shown with Undo, and undoes by the change’s id', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const [item] = liveTodoItems(hook.result.current.liveTodos);
    act(() => hook.result.current.change(item, 'completed'));
    const [change] = sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE);
    expect(change.payload).toEqual({
      requestId: expect.any(String), roomRevision: 1, target: { kind: 'current' }, todoId: 'a', from: 'open', to: 'completed'
    });
    expect(hook.result.current.rows.get('live/a')).toEqual({ phase: 'saving', to: 'completed' });
    expect(hook.result.current.kept.has('live/a')).toBe(true);
    // A second press while it saves sends nothing.
    act(() => hook.result.current.change(item, 'completed'));
    expect(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)).toHaveLength(1);

    act(() => hook.result.current.handleTodoScreenResult(result(change.payload.requestId, 'changed', 'completed')));
    expect(hook.result.current.rows.get('live/a')).toMatchObject({ phase: 'landed', message: 'Completed.' });
    expect(hook.result.current.statuses.get('live/a')).toBe('completed');
    expect(hook.result.current.announcement).toMatchObject({ text: 'Completed.', alert: false });

    act(() => hook.result.current.undo(item));
    const [undo] = sent(MessageType.WORKSHOP_TODO_SCREEN_UNDO);
    expect(undo.payload).toEqual({ requestId: expect.any(String), roomRevision: 1, changeRequestId: change.payload.requestId });
    act(() => hook.result.current.handleTodoScreenResult(result(undo.payload.requestId, 'undone', 'open')));
    expect(hook.result.current.rows.has('live/a')).toBe(false);
    expect(hook.result.current.statuses.get('live/a')).toBe('open');

    // A new filter lets the changed rows go where they belong.
    act(() => hook.result.current.setShow('all'));
    expect(hook.result.current.kept.size).toBe(0);
  });

  it('says why a change was refused, offering Try again for a changed session', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const [item] = savedTodoItems([{ sessionId: 's-1', title: 'Croquet', savedAt: 'x', todos: [todo('c')] }]);
    act(() => hook.result.current.change(item, 'dismissed'));
    const [change] = sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE);
    expect(change.payload.target).toEqual({ kind: 'saved', sessionId: 's-1' });
    act(() => hook.result.current.handleTodoScreenResult(result(change.payload.requestId, 'changed-elsewhere')));
    expect(hook.result.current.rows.get('s-1/c')).toEqual({
      phase: 'refused', outcome: 'changed-elsewhere', message: 'words for changed-elsewhere', retry: { from: 'open', to: 'dismissed' }
    });
    expect(hook.result.current.announcement).toMatchObject({ alert: true });
    act(() => hook.result.current.retry(item));
    expect(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[1].payload).toMatchObject({ from: 'open', to: 'dismissed' });

    act(() => hook.result.current.handleTodoScreenResult(result(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[1].payload.requestId, 'busy')));
    expect(hook.result.current.rows.get('s-1/c')).not.toHaveProperty('retry');
  });

  it('shows the status a changed-elsewhere answer read, and retries from it, never from the refused one (PR #405 F3)', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const [item] = savedTodoItems([{ sessionId: 's-1', title: 'Croquet', savedAt: 'x', todos: [todo('c')] }]);
    act(() => hook.result.current.change(item, 'dismissed'));
    act(() => hook.result.current.handleTodoScreenResult(result(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[0].payload.requestId, 'changed-elsewhere', 'completed')));
    expect(hook.result.current.statuses.get('s-1/c')).toBe('completed');
    expect(hook.result.current.rows.get('s-1/c')).toMatchObject({ retry: { from: 'completed', to: 'dismissed' } });
    act(() => hook.result.current.retry(item));
    expect(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[1].payload).toMatchObject({ from: 'completed', to: 'dismissed' });

    // Already where the writer wanted it: nothing to try again.
    act(() => hook.result.current.handleTodoScreenResult(result(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[1].payload.requestId, 'changed-elsewhere', 'dismissed')));
    expect(hook.result.current.statuses.get('s-1/c')).toBe('dismissed');
    expect(hook.result.current.rows.get('s-1/c')).not.toHaveProperty('retry');
  });

  it('starts over when the room changes under the open screen, and cancels on close', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const [item] = liveTodoItems(hook.result.current.liveTodos);
    act(() => hook.result.current.change(item, 'completed'));
    const firstPage = sent(MessageType.WORKSHOP_REQUEST_TODO_PAGE)[0].payload.requestId;
    act(() => hook.result.current.handleSessionState(snapshot(2, [todo('z')])));
    expect(sent(MessageType.WORKSHOP_CANCEL_TODO_PAGE)[0].payload).toEqual({ requestId: firstPage });
    expect(sent(MessageType.WORKSHOP_REQUEST_TODO_PAGE)[1].payload).toMatchObject({ roomRevision: 2 });
    expect(hook.result.current.rows.size).toBe(0);
    // The old room's answer is dropped.
    act(() => hook.result.current.handleTodoScreenResult(result(sent(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)[0].payload.requestId, 'changed', 'completed')));
    expect(hook.result.current.rows.size).toBe(0);

    act(() => hook.result.current.closeBrowser());
    expect(sent(MessageType.WORKSHOP_CANCEL_TODO_PAGE)).toHaveLength(2);
    expect(hook.result.current.browserOpen).toBe(false);
  });
});
