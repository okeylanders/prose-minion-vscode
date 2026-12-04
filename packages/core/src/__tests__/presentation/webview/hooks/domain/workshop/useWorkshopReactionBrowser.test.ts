/** @jest-environment jsdom */

/**
 * useWorkshopReactionBrowser (ADR 2026-12-04 D10), with the saved-item
 * screen's shared reveal and tab controller: opening reads the open room's
 * reacted messages and the first page; only the pending answers are taken;
 * a session state while open reads the room again, and a changed room starts
 * the pages over; closing cancels; the reaction chips toggle and All clears
 * them; both filters persist, and unknown picks are dropped. The reveal runs
 * its fallback only when no tab answered; opening one tab closes the others.
 */

import { act, renderHook } from '@testing-library/react';
import {
  MessageType,
  type WorkshopLiveReactionsMessage,
  type WorkshopReactedMessage,
  type WorkshopReactionPageMessage,
  type WorkshopSavedScreenRevealResultMessage,
  type WorkshopSessionStateMessage
} from '@messages';
import { useWorkshopReactionBrowser } from '@hooks/domain/workshop/useWorkshopReactionBrowser';
import { useWorkshopSavedScreenReveal } from '@hooks/domain/workshop/useWorkshopSavedScreenReveal';
import { useWorkshopSavedScreen } from '@hooks/domain/workshop/controllers/useWorkshopSavedScreen';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const snapshot = (roomRevision: number): WorkshopSessionStateMessage =>
  ({ type: MessageType.WORKSHOP_SESSION_STATE, source: 'extension.workshop', payload: { session: { roomRevision } } } as unknown as WorkshopSessionStateMessage);

const row = (turnId: string): WorkshopReactedMessage => ({
  turnId, speaker: 'Wren', text: 'Alice', message: { kind: 'reply', speaker: 'Wren', content: 'Alice', timestamp: 1 },
  reactions: [{ reaction: 'heart', author: { kind: 'writer' }, label: 'You', createdAt: 1 }], newestAt: 1
});

const liveAnswer = (requestId: string, messages: WorkshopReactedMessage[], roomRevision = 1): WorkshopLiveReactionsMessage =>
  ({ type: MessageType.WORKSHOP_LIVE_REACTIONS, source: 'extension.workshop', payload: { requestId, roomRevision, messages }, timestamp: 1 });
const liveRefusal = (requestId: string, roomRevision: number): WorkshopLiveReactionsMessage =>
  ({ type: MessageType.WORKSHOP_LIVE_REACTIONS, source: 'extension.workshop', payload: { requestId, roomRevision, error: 'The room changed before the reactions could be shown.' }, timestamp: 1 });

const pageAnswer = (requestId: string, body: Record<string, unknown> = {}): WorkshopReactionPageMessage => ({
  type: MessageType.WORKSHOP_REACTION_PAGE,
  source: 'extension.workshop',
  payload: { requestId, roomRevision: 1, page: { sessions: [], read: 1, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0, ...body } },
  timestamp: 1
} as WorkshopReactionPageMessage);

function setup(persisted?: unknown) {
  const vscode = createMockVSCode();
  if (persisted !== undefined) {
    vscode.getState.mockReturnValue(persisted);
  }
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  const hook = renderHook(() => useWorkshopReactionBrowser());
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === type);
  act(() => hook.result.current.handleSessionState(snapshot(1)));
  return { vscode, hook, sent };
}

describe('useWorkshopReactionBrowser', () => {
  it('reads the open room and the first page on open, taking only the pending answers', () => {
    const { hook, sent } = setup();
    expect(sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS)).toEqual([]);
    act(() => hook.result.current.openBrowser());
    const [live] = sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS);
    const [page] = sent(MessageType.WORKSHOP_REQUEST_REACTION_PAGE);
    expect(live.payload).toEqual({ requestId: expect.any(String), roomRevision: 1 });
    expect(page.payload).toEqual({ requestId: expect.any(String), roomRevision: 1 });

    act(() => hook.result.current.handleLiveReactions(liveAnswer('stale', [row('t-0')])));
    act(() => hook.result.current.handleLiveReactions(liveAnswer(live.payload.requestId, [row('t-1')])));
    expect(hook.result.current.liveMessages.map((entry) => entry.turnId)).toEqual(['t-1']);

    act(() => hook.result.current.handleReactionPage(pageAnswer('stale')));
    expect(hook.result.current.saved.coverage.started).toBe(false);
    act(() => hook.result.current.handleReactionPage(pageAnswer(page.payload.requestId, {
      sessions: [{ sessionId: 'tea-1', title: 'Tea', savedAt: 'x', messages: [row('t-9')] }], remaining: 3, next: 'walk|1'
    })));
    expect(hook.result.current.saved).toMatchObject({ next: 'walk|1', loading: false, coverage: { read: 1, remaining: 3, started: true } });

    act(() => hook.result.current.loadMore());
    expect(sent(MessageType.WORKSHOP_REQUEST_REACTION_PAGE)[1].payload).toMatchObject({ after: 'walk|1' });
  });

  it('reads the room again on each session state, starts the pages over when the room changes, and cancels on close', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const firstPage = sent(MessageType.WORKSHOP_REQUEST_REACTION_PAGE)[0].payload.requestId;
    act(() => hook.result.current.handleSessionState(snapshot(1)));
    expect(sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS)).toHaveLength(2);
    expect(sent(MessageType.WORKSHOP_REQUEST_REACTION_PAGE)).toHaveLength(1);
    act(() => hook.result.current.handleSessionState(snapshot(2)));
    expect(sent(MessageType.WORKSHOP_CANCEL_REACTION_PAGE)[0].payload).toEqual({ requestId: firstPage });
    expect(sent(MessageType.WORKSHOP_REQUEST_REACTION_PAGE)[1].payload).toMatchObject({ roomRevision: 2 });

    act(() => hook.result.current.closeBrowser());
    expect(sent(MessageType.WORKSHOP_CANCEL_REACTION_PAGE)).toHaveLength(2);
    act(() => hook.result.current.handleSessionState(snapshot(3)));
    expect(sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS)).toHaveLength(3);
  });

  it('never shows the last room’s messages after a switch, while the new answer is late or when it fails (PR #405 P2)', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    const first = sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS)[0].payload.requestId;
    act(() => hook.result.current.handleLiveReactions(liveAnswer(first, [row('t-old')])));
    expect(hook.result.current.liveMessages.map((entry) => entry.turnId)).toEqual(['t-old']);

    // The room changes; its answer has not come yet.
    act(() => hook.result.current.handleSessionState(snapshot(2)));
    expect(hook.result.current.liveMessages).toEqual([]);
    const second = sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS).at(-1)!.payload;
    expect(second.roomRevision).toBe(2);
    // A late answer for the old room changes nothing.
    act(() => hook.result.current.handleLiveReactions(liveAnswer(first, [row('t-old')])));
    expect(hook.result.current.liveMessages).toEqual([]);
    // The new room's answer fails: an error, never the old rows.
    act(() => hook.result.current.handleLiveReactions(liveRefusal(second.requestId, 2)));
    expect(hook.result.current.liveMessages).toEqual([]);
    expect(hook.result.current.liveError).toBe('The room changed before the reactions could be shown.');

    // Another switch clears the error too, and only the new room's answer lands.
    act(() => hook.result.current.handleSessionState(snapshot(3)));
    expect(hook.result.current.liveError).toBeUndefined();
    const third = sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS).at(-1)!.payload.requestId;
    act(() => hook.result.current.handleLiveReactions(liveAnswer(third, [row('t-new')], 2)));
    expect(hook.result.current.liveMessages).toEqual([]);
    act(() => hook.result.current.handleLiveReactions(liveAnswer(third, [row('t-new')], 3)));
    expect(hook.result.current.liveMessages.map((entry) => entry.turnId)).toEqual(['t-new']);
  });

  it('drops the last room’s rows on a switch while the tab is closed', () => {
    const { hook, sent } = setup();
    act(() => hook.result.current.openBrowser());
    act(() => hook.result.current.handleLiveReactions(liveAnswer(sent(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS)[0].payload.requestId, [row('t-old')])));
    act(() => hook.result.current.closeBrowser());
    act(() => hook.result.current.handleSessionState(snapshot(2)));
    expect(hook.result.current.liveMessages).toEqual([]);
  });

  it('toggles reaction chips, clears them with All, and persists both filters', () => {
    const { hook } = setup();
    act(() => hook.result.current.toggleReaction('fire'));
    act(() => hook.result.current.toggleReaction('heart'));
    act(() => hook.result.current.setBy('persona'));
    expect(hook.result.current.persistedState).toEqual({ reactionBrowserPicked: ['heart', 'fire'], reactionBrowserBy: 'persona' });
    act(() => hook.result.current.toggleReaction('fire'));
    expect([...hook.result.current.picked]).toEqual(['heart']);
    act(() => hook.result.current.clearReactions());
    expect(hook.result.current.picked.size).toBe(0);
  });

  it('restores persisted filters, dropping what it does not know', () => {
    const { hook } = setup({ reactionBrowserPicked: ['eyes', 'not-a-reaction', 7], reactionBrowserBy: 'everyone' });
    expect([...hook.result.current.picked]).toEqual(['eyes']);
    expect(hook.result.current.by).toBe('anyone');
  });
});

describe('the saved-item screen’s reveal and tabs', () => {
  it('runs the fallback only when no tab showed the message', () => {
    const vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    const hook = renderHook(() => useWorkshopSavedScreenReveal());
    const shown = jest.fn();
    const notShown = jest.fn();
    act(() => hook.result.current.revealAt({ sessionId: 'tea-1', turnId: 't-1', part: 2 }, shown));
    act(() => hook.result.current.revealAt({ sessionId: 'tea-1', turnId: 't-2' }, notShown));
    const [first, second] = vscode.postMessage.mock.calls.map(([entry]) => entry);
    expect(first).toMatchObject({ type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT, payload: { sessionId: 'tea-1', turnId: 't-1', part: 2 } });
    expect(second.payload).not.toHaveProperty('part');
    const answer = (requestId: string, revealed: boolean): WorkshopSavedScreenRevealResultMessage =>
      ({ type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT, source: 'extension.workshop', payload: { requestId, revealed }, timestamp: 1 });
    act(() => hook.result.current.handleRevealResult(answer(first.payload.requestId, true)));
    act(() => hook.result.current.handleRevealResult(answer(second.payload.requestId, false)));
    act(() => hook.result.current.handleRevealResult(answer(second.payload.requestId, false)));
    expect(shown).not.toHaveBeenCalled();
    expect(notShown).toHaveBeenCalledTimes(1);
  });

  it('drops a waiting reveal when the screen closes or changes tab, so a late answer opens nothing (PR #405 F6)', () => {
    const vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    const hook = renderHook(({ screen }: { screen?: string }) => useWorkshopSavedScreenReveal(screen), { initialProps: { screen: 'todos' } as { screen?: string } });
    const answer = (requestId: string): WorkshopSavedScreenRevealResultMessage =>
      ({ type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT, source: 'extension.workshop', payload: { requestId, revealed: false }, timestamp: 1 });
    const closed = jest.fn();
    act(() => hook.result.current.revealAt({ sessionId: 'tea-1', turnId: 't-1' }, closed));
    const first = vscode.postMessage.mock.calls[0][0];
    hook.rerender({ screen: undefined });
    act(() => hook.result.current.handleRevealResult(answer(first.payload.requestId)));
    expect(closed).not.toHaveBeenCalled();
    hook.rerender({ screen: 'reactions' });
    const switched = jest.fn();
    act(() => hook.result.current.revealAt({ sessionId: 'tea-1', turnId: 't-2' }, switched));
    const second = vscode.postMessage.mock.calls[1][0];
    hook.rerender({ screen: 'todos' });
    act(() => hook.result.current.handleRevealResult(answer(second.payload.requestId)));
    expect(switched).not.toHaveBeenCalled();
    const kept = jest.fn();
    act(() => hook.result.current.revealAt({ sessionId: 'tea-1', turnId: 't-3' }, kept));
    act(() => hook.result.current.handleRevealResult(answer(vscode.postMessage.mock.calls[2][0].payload.requestId)));
    expect(kept).toHaveBeenCalledTimes(1);
  });

  it('opens one tab at a time, noting a tab chosen from the row', () => {
    const port = (open: boolean) => ({ browserOpen: open, openBrowser: jest.fn(), closeBrowser: jest.fn() });
    const tabs = { bookmarks: port(true), todos: port(false), reactions: port(false) };
    const hook = renderHook(() => useWorkshopSavedScreen(tabs));
    expect(hook.result.current.active).toBe('bookmarks');
    act(() => hook.result.current.openTab('reactions', true));
    expect(tabs.bookmarks.closeBrowser).toHaveBeenCalledTimes(1);
    expect(tabs.todos.closeBrowser).not.toHaveBeenCalled();
    expect(tabs.reactions.openBrowser).toHaveBeenCalledTimes(1);
    expect(hook.result.current.fromTabRow).toBe(true);
    act(() => hook.result.current.openTab('todos'));
    expect(hook.result.current.fromTabRow).toBe(false);
  });
});
