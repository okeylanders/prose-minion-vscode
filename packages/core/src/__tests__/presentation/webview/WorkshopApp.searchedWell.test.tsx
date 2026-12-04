/** @jest-environment jsdom */

/**
 * The Searched well through the real App (ADR 2026-11-03 D11): it draws the
 * host's rows under Read in, and a row reaches its card on the bookmarks'
 * path: in the window, the wrapped turn jump; outside it, the earlier-turns
 * jump, announced as a search. Made-up lines.
 */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  MessageType,
  WorkshopEarlierTurnsPage,
  WorkshopRequestEarlierTurnsPayload,
  WorkshopSessionSnapshot,
  WorkshopSessionStateMessage,
  WorkshopTurn
} from '@messages';
import type { WorkshopSearchedRow } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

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
jest.mock('../../../presentation/webview/components/shared/PmLogo', () => ({ PmLogo: () => null }));

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { WorkshopApp } from '@/presentation/webview/WorkshopApp';
import { WORKSHOP_TURN_ID_ATTRIBUTE } from '@components/workshop/WorkshopTurnBubble';

/** The room: t1 … t8, a question then Jill's answer; the window holds t5 … t8. */
const turn = (n: number): WorkshopTurn => ({
  id: `turn-${n}`,
  role: n % 2 === 1 ? 'user' : 'assistant',
  kind: 'message',
  participant: n % 2 === 1 ? 'writer' : 'host',
  artifact: 'persona_message',
  ...(n % 2 === 0 ? { personaId: 'jill' as const, personaLabel: 'Jill' } : {}),
  content: n % 2 === 1 ? `Question ${n} about the tea table.` : `Answer ${n} about the tea table.`,
  timestamp: n,
  excerptVersion: 0
});
const turns = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => turn(from + index));
const verdicts = (list: WorkshopTurn[]) => Object.fromEntries(list.map((each) => [each.id, { available: true as const }]));

const session = (overrides: Partial<WorkshopSessionSnapshot> = {}): WorkshopSessionStateMessage => ({
  type: MessageType.WORKSHOP_SESSION_STATE,
  source: 'extension.workshop',
  payload: {
    session: {
      scope: 'open',
      participantSubjectReady: true,
      excerptVersion: 0,
      replacementCount: 0,
      roomRevision: 1,
      contextRevision: 0,
      contextAttachments: [],
      pendingMessageAttachments: [],
      widgetConfigs: [],
      standingDirectives: [],
      todos: [],
      bookmarks: [],
      reactions: [],
      turns: turns(5, 8),
      turnRewindability: verdicts(turns(5, 8)),
      totalTurns: 8,
      truncatedTurns: 4,
      roomHasMemory: true,
      participants: {
        host: { personaId: 'jill', hasConversation: true },
        toolSidecars: [],
        personaGuests: [],
        chatTarget: { kind: 'host' }
      },
      conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR },
      ...overrides
    },
    writerProfile: { ...DEFAULT_WORKSHOP_WRITER_PROFILE },
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  },
  timestamp: 0
});

const page = (from: number, to: number, change: Partial<WorkshopEarlierTurnsPage> = {}): WorkshopEarlierTurnsPage => ({
  turns: turns(from, to),
  turnRewindability: verdicts(turns(from, to)),
  reactions: [],
  widgetConfigs: [],
  remainingBefore: from - 1,
  ...change
});

const deliver = (message: unknown) =>
  act(() => window.dispatchEvent(new MessageEvent('message', { data: message })));

const bubbleIds = () => [...document.querySelectorAll<HTMLElement>(`[${WORKSHOP_TURN_ID_ATTRIBUTE}]`)]
  .map((element) => element.getAttribute(WORKSHOP_TURN_ID_ATTRIBUTE));
const bubble = (id: string) => document.querySelector<HTMLElement>(`[${WORKSHOP_TURN_ID_ATTRIBUTE}="${id}"]`)!;

const inWindow: WorkshopSearchedRow = {
  kind: 'passage-search', instances: 3, files: 1, turnId: 'turn-6', ask: 'Where does Alice cry?', at: 6, personaId: 'jill', byLabel: 'Jill', inWindow: true
};
const earlier: WorkshopSearchedRow = {
  kind: 'session-search', scope: 'current', hits: 2, sessions: 0, turnId: 'turn-2', ask: '"the tea table" in this conversation', at: 2, personaId: 'jill', byLabel: 'Jill', inWindow: false
};

describe('WorkshopApp — the Searched well', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const asked = (): WorkshopRequestEarlierTurnsPayload[] => vscode.postMessage.mock.calls
    .map(([sent]) => sent)
    .filter((sent) => sent.type === MessageType.WORKSHOP_REQUEST_EARLIER_TURNS)
    .map((sent) => sent.payload);
  const answer = (request: WorkshopRequestEarlierTurnsPayload, body: { page?: WorkshopEarlierTurnsPage }) =>
    deliver({ type: MessageType.WORKSHOP_EARLIER_TURNS, source: 'extension.workshop', payload: { ...request, ...body }, timestamp: 1 });
  const well = () => screen.getByRole('region', { name: 'Searched' });
  const settle = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    Element.prototype.scrollIntoView = jest.fn();
    render(<WorkshopApp />);
    deliver(session({ searched: { rows: [earlier, inWindow], omitted: 0 } }));
  });

  afterEach(() => jest.clearAllMocks());

  it('draws the host\'s rows under Read in, in its order', () => {
    const material = screen.getByRole('tabpanel', { name: /^Material/ });
    const sections = [...material.querySelectorAll('section')].map((section) => section.getAttribute('aria-label'));
    expect(sections.indexOf('Searched')).toBe(sections.findIndex((label) => label?.startsWith('Read in')) + 1);
    expect(within(well()).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Show the card for Session search: "the tea table" in this conversation',
      'Show the card for Passage Search: Where does Alice cry?'
    ]);
  });

  it('scrolls to and focuses a card in the window, asking the host nothing', () => {
    fireEvent.click(within(well()).getByRole('button', { name: /Passage Search/ }));
    expect(document.activeElement).toBe(bubble('turn-6'));
    expect(bubble('turn-6').scrollIntoView).toHaveBeenCalled();
    expect(asked()).toEqual([]);
  });

  it('loads the earlier turns back to a card outside the window, then focuses it, announced as a search', async () => {
    fireEvent.click(within(well()).getByRole('button', { name: /Session search/ }));
    expect(asked()).toEqual([{ requestId: expect.any(String), roomRevision: 1, beforeTurnId: 'turn-5', targetTurnId: 'turn-2' }]);
    answer(asked()[0], { page: page(1, 4) });
    await settle();

    expect(bubbleIds()).toEqual(['turn-1', 'turn-2', 'turn-3', 'turn-4', 'turn-5', 'turn-6', 'turn-7', 'turn-8']);
    expect(document.activeElement).toBe(bubble('turn-2'));
    expect(document.querySelector('[data-pm-earlier-turns-announcer]')!.textContent)
      .toBe('4 earlier turns shown. Showing search: "the tea table" in this conversation.');
  });

  it('shows the row busy while its earlier turns load, and Escape on it stops the load', async () => {
    const row = () => within(well()).getByRole('button', { name: /Session search/ });
    expect(row().textContent).toContain('earlier in thread');
    fireEvent.click(row());
    expect(row().getAttribute('aria-busy')).toBe('true');
    expect(row().textContent).toContain('loading earlier turns…');
    fireEvent.click(row());
    expect(asked()).toHaveLength(1);
    fireEvent.keyDown(row(), { key: 'Escape' });
    await settle();
    expect(row().getAttribute('aria-busy')).toBeNull();
    // A late page lands nothing and moves no focus.
    answer(asked()[0], { page: page(1, 4) });
    await settle();
    expect(document.activeElement).not.toBe(bubble('turn-2'));
  });

  it('counts its rows in the Material tab', () => {
    expect(screen.getByRole('tab', { name: /^Material/ }).getAttribute('aria-label')).toBe('Material, 2 items');
  });

  it('draws nothing but its empty line when the host sends no rows', () => {
    deliver(session({ roomRevision: 2 }));
    expect(within(well()).queryAllByRole('button')).toEqual([]);
  });
});
