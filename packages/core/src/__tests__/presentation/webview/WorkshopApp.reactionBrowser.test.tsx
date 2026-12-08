/** @jest-environment jsdom */

/**
 * The Reactions tab through the real App and the real host (ADR 2026-12-04
 * D9, D10; #69's approved design): the App's messages routed through the
 * real router, slice composition, session and saved-screen pager (over an
 * in-memory corpus), and the host's replies delivered back.
 *
 * - "Reactions…" sits under "To-dos…" and opens the screen on its tab: this
 *   conversation's reacted messages, then saved sessions', a split reply's
 *   part as its own row.
 * - Reaction chips toggle and By narrows; both act on one reaction.
 * - The tab row moves between Bookmarks, To-dos and Reactions.
 * - Open at message opens the session and lands on the part reacted to.
 * *Alice*-style text, made-up ids.
 */

import './support/jsdomTextEncoding';
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, MessageType } from '@messages';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { createWorkshopRouteTestHarness } from '@/__tests__/application/handlers/domain/workshop/WorkshopRouteTestHarness';
import { roomWithTodos } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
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
  MessageType.WORKSHOP_REQUEST_REACTION_PAGE,
  MessageType.WORKSHOP_CANCEL_REACTION_PAGE,
  MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS,
  MessageType.WORKSHOP_REQUEST_TODO_PAGE,
  MessageType.WORKSHOP_CANCEL_TODO_PAGE,
  MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT,
  MessageType.WORKSHOP_OPEN_SESSION,
  MessageType.WORKSHOP_REQUEST_SESSION
]);
const TO_WEBVIEW = new Set<MessageType>([
  MessageType.WORKSHOP_SESSION_STATE,
  MessageType.WORKSHOP_SESSION_ACTION_RESULT,
  MessageType.WORKSHOP_REACTION_PAGE,
  MessageType.WORKSHOP_LIVE_REACTIONS,
  MessageType.WORKSHOP_TODO_PAGE,
  MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT,
  MessageType.ERROR
]);

const FIRST = 'The Cheshire Cat can stay in the tree.';
const SECOND = 'Let only the grin remain at the end.';

function splitSession(): { saved: WorkshopPersistedSessionV2; replyId: string } {
  const scripted = new ScriptedWorkshopRoom().start();
  const reply = scripted.hostMessage('How does the cat leave?', { reply: `${FIRST}\n<prose-minion-split/>\n${SECOND}` });
  scripted.session.setWriterReaction(reply.id, 'mind-blown', true, 1);
  return { saved: { ...scriptedCheckpoint('cat-1', scripted), title: 'The Cheshire Cat' }, replyId: reply.id };
}

describe('WorkshopApp Reactions tab against the real host (ADR 2026-12-04 D10)', () => {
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
    const { session } = roomWithTodos(1);
    const liveReply = session.readRoomLedger().find((turn) => turn.participant === 'host')!;
    session.setWriterReaction(liveReply.id, 'heart', true);
    const { saved, replyId } = splitSession();
    const corpus = {
      listPage: jest.fn(async () => ({ entries: [{ cursor: 'f-1', summary: { sessionId: 'cat-1', title: saved.title } as never }], remaining: 0 })),
      readPagedSession: jest.fn(async () => saved)
    };
    let harness!: ReturnType<typeof createWorkshopRouteTestHarness>;
    harness = createWorkshopRouteTestHarness({
      session,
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
    return { harness, liveReply, saved, replyId, pump };
  };

  const dialog = () => screen.getByRole('dialog', { name: 'Reactions' });
  const openFromMenu = async (pump: () => Promise<void>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sessions' }));
    const items = [...document.querySelectorAll('.pm-ws-sessions-menu button')].map((button) => button.textContent?.trim());
    expect(items.indexOf('Reactions…')).toBe(items.indexOf('To-dos…') + 1);
    fireEvent.click(screen.getByText('Reactions…').closest('button') as HTMLButtonElement);
    await pump();
  };

  it('opens from the sessions menu: this conversation, then saved sessions, a part as its own row', async () => {
    const { pump } = await bridged();
    await openFromMenu(pump);
    const tab = dialog();
    expect(within(tab).getByRole('img', { name: 'You reacted: heart' })).toBeTruthy();
    expect(within(tab).getByText(SECOND)).toBeTruthy();
    expect(within(tab).getByText('Part 2 of 2')).toBeTruthy();
    expect(within(tab).getByText('Read all 1 saved session.')).toBeTruthy();
    expect(within(tab).getByRole('tab', { name: 'Reactions' }).getAttribute('aria-selected')).toBe('true');

    const chips = within(tab).getByRole('group', { name: 'Show reactions' });
    expect(within(chips).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['All, 2', 'heart, 1', 'mind-blown, 1']);
    fireEvent.click(within(chips).getByRole('button', { name: 'heart, 1' }));
    expect(within(tab).queryByText(SECOND)).toBeNull();
    expect(within(chips).getByRole('button', { name: 'heart, 1' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(tab).getByRole('radio', { name: /^A persona/ }));
    expect(within(tab).getAllByText('No messages here have that reaction.')).toHaveLength(2);
    fireEvent.click(within(chips).getByRole('button', { name: /^All/ }));
    fireEvent.click(within(tab).getByRole('radio', { name: /^Anyone/ }));
    expect(within(tab).getByText(SECOND)).toBeTruthy();
  });

  it('moves to the To-dos and Bookmarks tabs from the tab row', async () => {
    const { pump } = await bridged();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'To-dos' }));
    await pump();
    expect(screen.queryByRole('dialog', { name: 'Reactions' })).toBeNull();
    const todos = screen.getByRole('dialog', { name: 'To-dos' });
    expect(within(todos).getByRole('tab', { name: 'To-dos' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(within(todos).getByRole('tab', { name: 'To-dos' }), { key: 'ArrowLeft' });
    await pump();
    expect(screen.getByRole('dialog', { name: 'Bookmarks' })).toBeTruthy();
  });

  it('opens a saved session at the part reacted to in another tab, leaving this room as it was (#74)', async () => {
    const savedSession = jest.fn(async () => ({ kind: 'found', sessionId: 'cat-1', turn: 'held' }));
    const openSavedWorkshopSession = jest.fn(async () => 'opened');
    const { harness, replyId, pump } = await bridged({ savedSession, openSavedWorkshopSession });
    const revisionBefore = harness.session.readRoomRevision();
    await openFromMenu(pump);
    fireEvent.click(within(dialog()).getByRole('button', { name: `Open The Cheshire Cat at Jill’s reply: ${SECOND}` }));
    expect(screen.queryByRole('dialog', { name: /^Open “/ })).toBeNull();
    await pump();
    expect(openSavedWorkshopSession).toHaveBeenCalledWith('cat-1', replyId, 1);
    expect(harness.persistence.openNamed).not.toHaveBeenCalled();
    expect(harness.session.readRoomRevision()).toBe(revisionBefore);
  });

  it('lands on the part when this tab is the destination', async () => {
    const { harness, saved, replyId, pump } = await bridged();
    harness.session.hydrateCommittedState(saved.workshop, { host: 'host-conversation' }, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    vscode.postMessage({ type: MessageType.WORKSHOP_REQUEST_SESSION, source: 'test', payload: {}, timestamp: 1 });
    await pump();
    const state = harness.postMessage.mock.calls.map(([entry]) => entry).filter((entry) => entry.type === MessageType.WORKSHOP_SESSION_STATE).at(-1);
    const sessionId = state?.payload.session.liveSessionId as string;
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        data: { type: MessageType.WORKSHOP_LAND_ON_TURN, source: 'extension.workshop', payload: { sessionId, landing: { kind: 'turn', turnId: replyId, part: 1 } }, timestamp: 1 }
      }));
    });
    await pump();
    const focused = document.activeElement as HTMLElement;
    expect(focused.getAttribute('data-pm-reply-part')).toBe('1');
    expect(focused.closest('[data-turn-id]')?.getAttribute('data-turn-id')).toBe(replyId);
  });
});
