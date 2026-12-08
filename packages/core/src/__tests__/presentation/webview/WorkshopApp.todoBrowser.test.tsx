/** @jest-environment jsdom */

/**
 * The To-dos screen through the real App and the real host (ADR 2026-12-04
 * D1–D7): the App's messages routed through the real router, slice
 * composition, session and to-do pager (over an in-memory corpus), and the
 * host's replies delivered back.
 *
 * - "To-dos…" sits under "Bookmarks…" and opens the screen on Open: this
 *   conversation's to-dos first, then saved sessions', with counts, search
 *   and the Show filter.
 * - Complete leaves the row in place with Undo, focus on Undo; Undo puts it
 *   back, focus on Complete. A saved session's change goes through the write port.
 * - Open at message, in an unsaved room, opens the session in another tab at
 *   the source turn and leaves this room as it was (#74), with no
 *   confirmation; this room's own session jumps in place. Show in thread
 *   lands on this conversation's; a turn another tab asks this tab to show,
 *   outside the thread, loads the earlier turns back to it.
 * *Alice*, made-up ids.
 */

import './support/jsdomTextEncoding';
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageType } from '@messages';
import { WORKSHOP_TURN_ID_ATTRIBUTE } from '@components/workshop/WorkshopTurnBubble';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopStoredTodoItemV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { createWorkshopRouteTestHarness, message } from '@/__tests__/application/handlers/domain/workshop/WorkshopRouteTestHarness';
import { bookmarkedCheckpoint, bookmarkedRoom } from '@/__tests__/application/services/workshop/recall/workshopBookmarkBrowserFixtures';
import { FakeSavedSessionTodos, roomWithTodos } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import { __resetOverlayFocusStateForTests } from '@hooks/useOverlayDismiss';

jest.mock('../../../presentation/webview/hooks/useVSCodeApi');
jest.mock('../../../presentation/webview/styles/workshop/tokens.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/shell.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/context.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/session.css', () => ({}));
jest.mock('../../../presentation/webview/styles/workshop/memory.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/gesturePlayground/gesturePlayground.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/lexicalGravity/lexicalGravity.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/creativeVariations/creativeVariations.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/widgets/showVsTell/showVsTell.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/standingDirectiveRail.css', () => ({}));
jest.mock('../../../presentation/webview/components/workshop/schematic/schematic.css', () => ({}));
// eslint-disable-next-line @typescript-eslint/naming-convention -- the module's component export.
jest.mock('../../../presentation/webview/components/shared/PmLogo', () => ({ PmLogo: () => null }));

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { WorkshopApp } from '@/presentation/webview/WorkshopApp';

const TO_HOST = new Set<MessageType>([
  MessageType.WORKSHOP_REQUEST_TODO_PAGE,
  MessageType.WORKSHOP_CANCEL_TODO_PAGE,
  MessageType.WORKSHOP_TODO_SCREEN_CHANGE,
  MessageType.WORKSHOP_TODO_SCREEN_UNDO,
  MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT,
  MessageType.WORKSHOP_REQUEST_SAVED_TURN_PREVIEW,
  MessageType.WORKSHOP_REQUEST_TURN_PREVIEW,
  MessageType.WORKSHOP_OPEN_SESSION,
  MessageType.WORKSHOP_REQUEST_SESSION
]);
const TO_WEBVIEW = new Set<MessageType>([
  MessageType.WORKSHOP_SESSION_STATE,
  MessageType.WORKSHOP_SESSION_ACTION_RESULT,
  MessageType.WORKSHOP_TODO_PAGE,
  MessageType.WORKSHOP_TODO_SCREEN_RESULT,
  MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT,
  MessageType.WORKSHOP_SAVED_TURN_PREVIEW,
  MessageType.WORKSHOP_TURN_PREVIEW,
  MessageType.ERROR
]);

const SAVED_TODO = 'Trim the Queen’s second “Off with her head”.';

function savedSession(): WorkshopPersistedSessionV2 {
  const base = bookmarkedCheckpoint('alice-1', 'Croquet ground');
  const todo: WorkshopStoredTodoItemV1 = {
    id: 'todo-1-5',
    text: SAVED_TODO,
    status: 'open',
    priority: 'low',
    source: { kind: 'host_turn', turnId: bookmarkedRoom().replyId, participantLabel: 'Jill', personaId: 'jill', findingKey: 'f-1', findingText: 'The croquet scene repeats itself.', excerptVersion: base.workshop.revisions.excerpt },
    createdAt: 5
  };
  return { ...base, workshop: { ...base.workshop, todos: [todo], counters: { ...base.workshop.counters, todo: Math.max(base.workshop.counters.todo, 1) } } };
}

describe('WorkshopApp To-dos screen against the real host (ADR 2026-12-04)', () => {
  let vscode: ReturnType<typeof createMockVSCode>;

  beforeEach(() => {
    __resetOverlayFocusStateForTests();
    jest.useFakeTimers();
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    Element.prototype.scrollIntoView = jest.fn();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const bridged = async (ports: { savedSession?: jest.Mock; openSavedWorkshopSession?: jest.Mock } = {}) => {
    const { session, todos } = roomWithTodos(2);
    const saved = savedSession();
    const savedTodos = new FakeSavedSessionTodos();
    savedTodos.addSession('alice-1', [['todo-1-5', 'open']]);
    const corpus = {
      listPage: jest.fn(async () => ({ entries: [{ cursor: 'f-1', summary: { sessionId: 'alice-1', title: saved.title } as never }], remaining: 0 })),
      readPagedSession: jest.fn(async () => saved)
    };
    let harness!: ReturnType<typeof createWorkshopRouteTestHarness>;
    harness = createWorkshopRouteTestHarness({
      session,
      savedSessionTodos: savedTodos,
      savedScreens: {
        roomId: 'room-a',
        openRooms: new WorkshopOpenRoomTodos(),
        pager: new WorkshopSavedScreenPager(corpus, {
          recallScope: () => harness.persistence.recallScope(),
          openRoomIdentity: () => harness.persistence.openRoomIdentity(),
          isNamedSessionOwnedElsewhere: () => false
        }, { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() })
      },
      ...(ports.savedSession ? { bookmarkBrowser: () => ({ savedSession: ports.savedSession }) as never } : {}),
      ...(ports.openSavedWorkshopSession ? { openSavedWorkshopSession: ports.openSavedWorkshopSession } : {})
    });
    let delivered = 0;
    const pump = async () => {
      for (let round = 0; round < 3; round += 1) {
        await act(async () => {
          jest.runOnlyPendingTimers();
          const sent = vscode.postMessage.mock.calls.map(([entry]: [{ type: MessageType }]) => entry);
          vscode.postMessage.mockClear();
          for (const entry of sent.filter((candidate) => TO_HOST.has(candidate.type))) {
            await harness.router.route(entry as never);
          }
          const replies = harness.postMessage.mock.calls.slice(delivered).map(([entry]) => entry);
          delivered = harness.postMessage.mock.calls.length;
          for (const entry of replies.filter((candidate) => TO_WEBVIEW.has(candidate.type))) {
            window.dispatchEvent(new MessageEvent('message', { data: entry }));
          }
        });
      }
    };
    render(<WorkshopApp />);
    await pump();
    return { harness, todos, saved, savedTodos, pump };
  };

  // One request to the host and its answer back, with no timers run, so a toast is still on screen.
  const deliverReveal = async (harness: ReturnType<typeof createWorkshopRouteTestHarness>) => {
    let reply: { payload: { outcome: string } } | undefined;
    await act(async () => {
      const sent = vscode.postMessage.mock.calls.map(([entry]: [{ type: MessageType }]) => entry);
      vscode.postMessage.mockClear();
      for (const entry of sent.filter((candidate) => candidate.type === MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT)) {
        await harness.router.route(entry as never);
      }
      reply = harness.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT).at(-1);
      window.dispatchEvent(new MessageEvent('message', { data: reply }));
    });
    return reply;
  };

  const dialog = () => screen.getByRole('dialog', { name: 'To-dos' });
  const openFromMenu = async (pump: () => Promise<void>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sessions' }));
    const items = [...document.querySelectorAll('.pm-ws-sessions-menu button')].map((button) => button.textContent?.trim());
    expect(items.indexOf('To-dos…')).toBe(items.indexOf('Bookmarks…') + 1);
    fireEvent.click(screen.getByText('To-dos…').closest('button') as HTMLButtonElement);
    await pump();
  };

  it('opens from the sessions menu on Open: this conversation first, then saved sessions, with counts and search', async () => {
    const { todos, pump } = await bridged();
    await openFromMenu(pump);
    const screenDialog = dialog();
    expect(within(screenDialog).getByText(todos[0].text)).toBeTruthy();
    expect(within(screenDialog).getByText(SAVED_TODO)).toBeTruthy();
    expect(within(screenDialog).getByText('Read all 1 saved session.')).toBeTruthy();
    expect(within(screenDialog).getByRole('radio', { name: /^Open 3/ }).getAttribute('aria-checked')).toBe('true');
    expect(within(screenDialog).getByText('Low priority')).toBeTruthy();
    const sections = [...screenDialog.querySelectorAll('.pm-ws-sessions-section-title')].map((title) => title.firstChild?.textContent?.trim());
    expect(sections).toEqual(['This conversation', 'Saved sessions']);

    fireEvent.click(within(screenDialog).getByRole('radio', { name: /^Completed 0/ }));
    expect(within(screenDialog).queryByText(SAVED_TODO)).toBeNull();
    expect(within(screenDialog).getByText('No completed to-dos in this conversation.')).toBeTruthy();
    fireEvent.click(within(screenDialog).getByRole('radio', { name: /^Open/ }));

    fireEvent.change(within(screenDialog).getByRole('searchbox', { name: 'Search to-dos' }), { target: { value: 'croquet scene' } });
    expect(within(screenDialog).getByText(SAVED_TODO)).toBeTruthy();
    expect(within(screenDialog).queryByText(todos[0].text)).toBeNull();
  });

  it('completes a to-do in place with Undo, focus on Undo, and Undo puts it back', async () => {
    const { harness, todos, pump } = await bridged();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('button', { name: `Complete: ${todos[0].text}` }));
    await pump();
    expect(harness.session.findTodo(todos[0].id)?.status).toBe('completed');
    // Still shown under Open, with its Undo.
    expect(within(dialog()).getByText('Completed.', { selector: '.pm-ws-todo-browser-note' })).toBeTruthy();
    const undo = within(dialog()).getByRole('button', { name: `Undo: ${todos[0].text}` });
    expect(document.activeElement).toBe(undo);

    fireEvent.click(undo);
    await pump();
    expect(harness.session.findTodo(todos[0].id)?.status).toBe('open');
    expect(document.activeElement).toBe(within(dialog()).getByRole('button', { name: `Complete: ${todos[0].text}` }));
  });

  it('dismisses a saved session’s to-do through the write port', async () => {
    const { savedTodos, pump } = await bridged();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('button', { name: `Dismiss: ${SAVED_TODO}` }));
    await pump();
    expect(savedTodos.writes).toEqual([{ sessionId: 'alice-1', changes: [{ todoId: 'todo-1-5', status: 'dismissed' }] }]);
    expect(within(dialog()).getByText('Dismissed.', { selector: '.pm-ws-todo-browser-note' })).toBeTruthy();
  });

  it('opens a saved session at the to-do’s source message in another tab, leaving this unsaved room as it was (#74)', async () => {
    const savedSession = jest.fn(async () => ({ kind: 'found', sessionId: 'alice-1', turn: 'held' }));
    const openSavedWorkshopSession = jest.fn(async () => 'opened');
    const { harness, todos, pump } = await bridged({ savedSession, openSavedWorkshopSession });
    const revisionBefore = harness.session.readRoomRevision();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('button', { name: `Open Croquet ground at the message for: ${SAVED_TODO}` }));
    // No confirmation: nothing here can replace this room.
    expect(screen.queryByRole('dialog', { name: /^Open “/ })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull();
    expect((await deliverReveal(harness))?.payload.outcome).toBe('opened');
    expect(screen.getByText('Opened in a new tab, at the message.')).toBeTruthy();
    await pump();
    expect(savedSession).toHaveBeenCalledWith('alice-1', bookmarkedRoom().replyId);
    expect(openSavedWorkshopSession).toHaveBeenCalledWith('alice-1', bookmarkedRoom().replyId);
    expect(harness.persistence.openNamed).not.toHaveBeenCalled();
    expect(harness.session.readRoomRevision()).toBe(revisionBefore);
    expect(harness.session.getSnapshot().todos.map((todo) => todo.id)).toEqual(todos.map((todo) => todo.id));
  });

  it('jumps in place when the host says this room is that session', async () => {
    const savedSession = jest.fn();
    const { harness, pump } = await bridged({ savedSession, openSavedWorkshopSession: jest.fn() });
    await openFromMenu(pump);
    // The room became that session after the screen listed it.
    harness.persistence.openRoomIdentity.mockReturnValue({ sessionId: 'live-a', title: 'Croquet ground', namedSessionId: 'alice-1' });
    fireEvent.click(within(dialog()).getByRole('button', { name: `Open Croquet ground at the message for: ${SAVED_TODO}` }));
    expect((await deliverReveal(harness))?.payload.outcome).toBe('this-room');
    expect(savedSession).not.toHaveBeenCalled();
    // Not drawn in this thread: the in-place jump walks the earlier turns back to it.
    const asked = vscode.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === MessageType.WORKSHOP_REQUEST_EARLIER_TURNS);
    expect(asked.at(-1)?.payload).toMatchObject({ targetTurnId: bookmarkedRoom().replyId });
  });

  it('shows this conversation’s source message in the thread, closing the screen', async () => {
    const { todos, pump } = await bridged();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('button', { name: `Show in thread: ${todos[0].text}` }));
    await pump();
    expect(screen.queryByRole('dialog', { name: 'To-dos' })).toBeNull();
    expect(document.activeElement?.getAttribute(WORKSHOP_TURN_ID_ATTRIBUTE)).toBe(todos[0].source.turnId);
  });

  it('loads the earlier turns back to a turn another tab asked this tab to show', async () => {
    const { pump } = await bridged();
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        data: { type: MessageType.WORKSHOP_REVEAL_TURN, source: 'extension.workshop', payload: { turnId: 'turn-before-the-window' }, timestamp: 1 }
      }));
    });
    const asked = vscode.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === MessageType.WORKSHOP_REQUEST_EARLIER_TURNS);
    expect(asked.at(-1)?.payload).toMatchObject({ targetTurnId: 'turn-before-the-window' });
    await pump();
  });
});
