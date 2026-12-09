/** @jest-environment jsdom */

/**
 * "Show earlier turns" through the real App (ADR 2026-11-17 D5–D7): the
 * control leads a long room's thread; a press posts ids only; the page's
 * bubbles land before the window's, each a full bubble whose Rewind counts
 * and names its own turn; a room replacement drops them; a session state in
 * the same room reads them again; the webview persists nothing loaded.
 * Made-up lines.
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

describe('WorkshopApp — show earlier turns', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const posted = (type: MessageType) => vscode.postMessage.mock.calls
    .map(([message]) => message)
    .filter((message) => message.type === type);
  const asked = (): WorkshopRequestEarlierTurnsPayload[] =>
    posted(MessageType.WORKSHOP_REQUEST_EARLIER_TURNS).map((message) => message.payload);
  const answer = (request: WorkshopRequestEarlierTurnsPayload, body: { page?: WorkshopEarlierTurnsPage; error?: string }) =>
    deliver({ type: MessageType.WORKSHOP_EARLIER_TURNS, source: 'extension.workshop', payload: { ...request, ...body }, timestamp: 1 });
  const control = () => screen.queryByRole('button', { name: /earlier turns/ });
  const announcer = () => document.querySelector<HTMLElement>('[data-pm-earlier-turns-announcer]')!;

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    render(<WorkshopApp />);
    deliver(session());
  });

  afterEach(() => jest.clearAllMocks());

  describe('room-search navigation', () => {
    const scroll = jest.fn();
    let originalScroll: typeof HTMLElement.prototype.scrollIntoView;
    beforeEach(() => {
      originalScroll = HTMLElement.prototype.scrollIntoView;
      HTMLElement.prototype.scrollIntoView = scroll;
      deliver(session({ liveSessionId: 'notebooks' }));
    });
    afterEach(() => { HTMLElement.prototype.scrollIntoView = originalScroll; });
    const send = () => {
      const composer = screen.getByRole('textbox');
      fireEvent.change(composer, { target: { value: 'Take me to the tea table.' } });
      fireEvent.keyDown(composer, { key: 'Enter' });
      const { submissionId, roomRevision } = posted(MessageType.WORKSHOP_SEND_MESSAGE).at(-1)!.payload;
      return { submissionId, roomRevision };
    };
    const reply = (n: number) => ({ ...turn(10), goToTurn: { ref: `current@notebooks/turn-${n}` } });
    const deliveredReply = (turn: WorkshopTurn, writerSubmission?: { submissionId: string; roomRevision: number }) =>
      deliver({ type: MessageType.WORKSHOP_TURN, source: 'extension.workshop', timestamp: 1, payload: { turn, writerSubmission } });

    it('moves once for the originating send, skips replay and keeps the chip for an intentional return', () => {
      const origin = send();
      const received = reply(6);
      deliveredReply(received, origin);
      expect(scroll.mock.instances).toEqual([bubble('turn-6')]);
      deliveredReply(received, origin);
      deliver(session({ liveSessionId: 'notebooks', turns: [...turns(5, 8), received] }));
      expect(scroll).toHaveBeenCalledTimes(1);
      fireEvent.click(within(bubble(received.id)).getByRole('button', { name: 'Go to message' }));
      expect(scroll.mock.instances).toEqual([bubble('turn-6'), bubble('turn-6')]);
    });

    it.each(['wheel', 'keyboard', 'touch', 'scrollbar', 'blur'])('a writer’s %s movement keeps their place when the reply arrives', action => {
      const origin = send();
      const thread = document.querySelector<HTMLElement>('.pm-ws-thread')!;
      Object.defineProperty(thread, 'scrollHeight', { configurable: true, value: 800 });
      thread.scrollTop = 120;
      if (action === 'wheel') { fireEvent.wheel(thread, { deltaY: -70 }); }
      if (action === 'keyboard') { fireEvent.keyDown(thread, { key: 'PageUp' }); }
      if (action === 'touch') { fireEvent.touchMove(thread); }
      if (action === 'scrollbar') {
        fireEvent.pointerDown(thread);
        thread.scrollTop = 119;
        fireEvent.scroll(thread);
        fireEvent.pointerUp(thread);
        thread.scrollTop = 120;
      }
      if (action === 'blur') { fireEvent(window, new Event('blur')); }
      deliveredReply(reply(1), origin);
      expect(asked()).toEqual([]);
      expect(scroll).not.toHaveBeenCalled();
      expect(thread.scrollTop).toBe(120);
      fireEvent.click(screen.getByRole('button', { name: 'Go to message' }));
      expect(asked().at(-1)?.targetTurnId).toBe('turn-1');
    });

    it('keeps normal following after the correlated stream cancels', () => {
      const origin = send();
      const payload = { domain: 'workshop', requestId: 'cancelled-send' };
      deliver({ type: MessageType.STREAM_STARTED, source: 'extension.workshop', timestamp: 1, payload });
      const thread = document.querySelector<HTMLElement>('.pm-ws-thread')!;
      fireEvent.wheel(thread, { deltaY: -30 });
      deliver({ type: MessageType.STREAM_COMPLETE, source: 'extension.workshop', timestamp: 2,
        payload: { ...payload, content: '', cancelled: true } });
      Object.defineProperty(thread, 'scrollHeight', { configurable: true, value: 800 });
      deliveredReply(reply(1), origin);
      expect(asked()).toHaveLength(0);
      expect(thread.scrollTop).toBe(800);
    });

    it('ignores a replay, another tab’s fresh reply, and a send from a replaced room', () => {
      const origin = send();
      const received = reply(6);
      deliver(session({ liveSessionId: 'notebooks', turns: [...turns(5, 8), received] }));
      deliveredReply(received);
      deliveredReply(received, { ...origin, submissionId: 'other-window' });
      expect(scroll).not.toHaveBeenCalled();
      deliver(session({ roomRevision: 2, liveSessionId: 'branch', turns: [...turns(5, 8), received] }));
      deliveredReply(received, origin);
      expect(scroll).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Go to message' }).hasAttribute('disabled')).toBe(true);
    });

    it('allows a manual jump made after sending to supersede the requested reply jump', () => {
      const old = { ...reply(7), id: 'turn-10' };
      deliver(session({ liveSessionId: 'notebooks', turns: [...turns(5, 8), old] }));
      const origin = send();
      fireEvent.click(screen.getByRole('button', { name: 'Go to message' }));
      deliveredReply({ ...reply(1), id: 'turn-12' }, origin);
      expect(scroll.mock.instances).toEqual([bubble('turn-7')]);
      expect(asked()).toEqual([]);
    });

    it('cancels a pending automatic earlier page if the writer moves before it lands', () => {
      deliveredReply(reply(1), send());
      expect(asked()).toHaveLength(1);
      fireEvent.wheel(document.querySelector('.pm-ws-thread')!);
      answer(asked()[0], { page: page(1, 4) });
      expect(scroll).not.toHaveBeenCalled();
      expect(bubble('turn-1')).toBeNull();
    });
  });

  describe('Find in chat', () => {
    const scroll = jest.fn();
    let previousScroll: typeof HTMLElement.prototype.scrollIntoView;
    beforeEach(() => {
      previousScroll = HTMLElement.prototype.scrollIntoView;
      HTMLElement.prototype.scrollIntoView = scroll;
      jest.useFakeTimers();
    });
    afterEach(() => {
      HTMLElement.prototype.scrollIntoView = previousScroll;
      jest.useRealTimers();
    });
    const search = (input: HTMLElement, query: string) => {
      fireEvent.change(input, { target: { value: query } });
      act(() => jest.advanceTimersByTime(250));
      return posted(MessageType.WORKSHOP_FIND_IN_CHAT).at(-1)!.payload;
    };
    const found = (request: { requestId: string; roomRevision: number }, hits: { turnId: string; matchCount: number }[], truncated = false) =>
      deliver({ type: MessageType.WORKSHOP_FIND_IN_CHAT_RESULT, source: 'extension.workshop',
        payload: { requestId: request.requestId, roomRevision: request.roomRevision, outcome: 'found', hits, truncated }, timestamp: 1 });

    it('handles the focused composer shortcut before the workbench key forwarder on window', () => {
      const relay = jest.fn((event: KeyboardEvent) => event.preventDefault());
      window.addEventListener('keydown', relay);
      try {
        const composer = screen.getByRole('textbox');
        composer.focus();
        fireEvent.keyDown(composer, { key: 'g', ctrlKey: true });
        expect(relay).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(composer, { key: 'f', ctrlKey: true });
        expect(relay).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Find in chat' }));
      } finally {
        window.removeEventListener('keydown', relay);
      }
    });

    it('walks occurrences in thread order, loads an earlier hit once and leaves typing focus in Find', () => {
      const composer = screen.getByRole('textbox');
      composer.focus();
      fireEvent.keyDown(composer, { key: 'f', metaKey: true });
      const input = screen.getByRole('textbox', { name: 'Find in chat' });
      expect(document.activeElement).toBe(input);
      const request = search(input, 'tea');
      found(request, [{ turnId: 'turn-3', matchCount: 1 }, { turnId: 'turn-7', matchCount: 2 }], true);
      expect(screen.getByText('1 of 3+ results')).toBeTruthy();
      expect(asked()).toHaveLength(1);
      expect(asked()[0].targetTurnId).toBe('turn-3');
      answer(asked()[0], { page: page(1, 4) });
      expect(scroll.mock.instances.at(-1)).toBe(bubble('turn-3'));
      expect(document.activeElement).toBe(input);
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.getByText('2 of 3+ results')).toBeTruthy();
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.getByText('3 of 3+ results')).toBeTruthy();
      expect(scroll.mock.instances.at(-1)).toBe(bubble('turn-7'));
      fireEvent.click(screen.getByRole('button', { name: 'Next result' }));
      expect(asked()).toHaveLength(1);
      expect(scroll.mock.instances.at(-1)).toBe(bubble('turn-3'));
      fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
      expect(screen.getByText('3 of 3+ results')).toBeTruthy();
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(screen.queryByRole('textbox', { name: 'Find in chat' })).toBeNull();
      expect(document.activeElement).toBe(composer);
      expect(JSON.stringify(vscode.setState.mock.calls)).not.toContain('"tea"');
    });

    it('drops superseded queries, late page refusals and answers after a room replacement', () => {
      fireEvent.keyDown(document, { key: 'f', ctrlKey: true });
      const input = screen.getByRole('textbox', { name: 'Find in chat' });
      const superseded = search(input, 'first');
      const current = search(input, 'next');
      found(superseded, [{ turnId: 'turn-1', matchCount: 1 }]);
      expect(asked()).toHaveLength(0);
      found(current, [{ turnId: 'turn-1', matchCount: 1 }]);
      const pending = asked()[0];
      const replacing = search(input, 'last');
      answer(pending, { error: 'Out of range.' });
      expect(posted(MessageType.WORKSHOP_REQUEST_TURN_PREVIEW)).toHaveLength(0);
      deliver(session({ roomRevision: 2 }));
      found(replacing, [{ turnId: 'turn-1', matchCount: 2 }]);
      expect(asked()).toHaveLength(1);
      expect(screen.queryByRole('textbox', { name: 'Find in chat' })).toBeNull();
    });

    it('debounces edits, accepts Unicode code points, and ignores answers for another room or closed bar', () => {
      fireEvent.keyDown(document, { key: 'f', ctrlKey: true });
      const input = screen.getByRole('textbox', { name: 'Find in chat' });
      fireEvent.change(input, { target: { value: 'provisional' } });
      const query = '🪻'.repeat(200);
      fireEvent.change(input, { target: { value: query + 'X' } });
      expect(posted(MessageType.WORKSHOP_FIND_IN_CHAT)).toHaveLength(0);
      act(() => jest.advanceTimersByTime(250));
      const requests = posted(MessageType.WORKSHOP_FIND_IN_CHAT);
      expect(requests).toHaveLength(1);
      const request = requests[0].payload;
      expect(request.query).toBe(query);
      found({ ...request, roomRevision: 2 }, [{ turnId: 'turn-1', matchCount: 1 }]);
      expect(asked()).toHaveLength(0);
      fireEvent.keyDown(input, { key: 'Escape' });
      found(request, [{ turnId: 'turn-1', matchCount: 1 }]);
      expect(asked()).toHaveLength(0);
      expect(JSON.stringify(vscode.setState.mock.calls)).not.toContain(query);
    });

    it('opens the reader when the host says a current hit is beyond the bounded jump', () => {
      fireEvent.keyDown(document, { key: 'f', ctrlKey: true });
      const input = screen.getByRole('textbox', { name: 'Find in chat' });
      found(search(input, 'tea'), [{ turnId: 'turn-1', matchCount: 1 }]);
      answer(asked()[0], { error: 'The turn is too far back to load into the thread.' });
      expect(posted(MessageType.WORKSHOP_REQUEST_TURN_PREVIEW).map(message => message.payload.turnId)).toEqual(['turn-1']);
    });
  });

  it('waits only on the provisional writer’s pill and enables the same button after commitment', () => {
    const old = { ...turn(5), messageAttachments: [{ id: 'ta-5', label: 'Selected Text', words: 3 }] };
    const fresh = { ...turn(7), messageAttachments: [{ id: 'ta-7', label: 'Selected Text', words: 2 }] };
    deliver(session({ turns: [old, turn(6), { ...fresh, sentAttachmentsPending: true }], activeRequestId: 'run-7' }));
    const current = within(bubble(fresh.id)).getByRole<HTMLButtonElement>('button', { name: /Available after the reply/ });
    expect(current.disabled).toBe(true);
    fireEvent.click(current);
    expect(posted(MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT)).toHaveLength(0);
    expect(within(bubble(old.id)).getByRole<HTMLButtonElement>('button', { name: /that was sent/ }).disabled).toBe(false);
    deliver(session({ turns: [old, turn(6), fresh, turn(8)] }));
    expect(current.disabled).toBe(false);
    fireEvent.click(current);
    expect(posted(MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT)[0].payload).toMatchObject({ turnId: fresh.id, artifactId: 'ta-7' });
  });

  it('opens an earlier writer’s sent selection by its own ids and shows literal text, lines and the cut', () => {
    fireEvent.click(control()!);
    const older = page(3, 4);
    older.turns[0].messageAttachments = [{ id: 'ta-1', label: 'Selected Text', relativePath: 'draft/chapter.md',
      words: 2, truncation: { keptWords: 2, totalWords: 9 }, selectedText: { snapshotId: 's1', startLine: 6, endLine: 9 } }];
    answer(asked()[0], { page: older });
    fireEvent.click(within(bubble('turn-3')).getByRole('button', { name: 'Show the Selected Text that was sent' }));
    const identity = posted(MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT)[0].payload;
    expect(identity).toEqual({ requestId: expect.any(String), roomRevision: 1, turnId: 'turn-3', artifactId: 'ta-1' });
    const content = '<writer-message> &lt;writer-message&gt; <img src=x onerror=boom()>\nSpacing  stays.';
    deliver({ type: MessageType.WORKSHOP_MESSAGE_ATTACHMENT_CONTENT, source: 'extension.workshop', timestamp: 1,
      payload: { ...identity, content, canOpenInEditor: false } });
    const sheet = within(screen.getByRole('dialog', { name: 'Selected Text' }));
    expect(sheet.getByLabelText('Sent attachment text').textContent).toBe(content);
    expect(sheet.getByLabelText('Sent attachment text').querySelector('img')).toBeNull();
    expect(sheet.getByText(/draft\/chapter.md · lines 6–9 · First 2 of 9 words/)).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Open current file' })).toBeNull();
    deliver(session({ roomRevision: 2 }));
    expect(screen.queryByRole('dialog', { name: 'Selected Text' })).toBeNull();
    expect(JSON.stringify(vscode.setState.mock.calls)).not.toContain('onerror');
  });

  it('shows the character cut when inspecting a sent single-word paste', () => {
    fireEvent.click(control()!);
    const older = page(3, 4);
    const attachment = {
      id: 'ta-2', label: 'Pasted text', words: 1,
      pastedText: { truncated: true, truncation: { keptWords: 1, totalWords: 1, keptCharacters: 5, totalCharacters: 8 } }
    };
    older.turns[0].messageAttachments = [attachment];
    answer(asked()[0], { page: older });
    fireEvent.click(within(bubble('turn-3')).getByRole('button', { name: 'Show the Pasted text that was sent' }));
    const identity = posted(MessageType.WORKSHOP_REQUEST_MESSAGE_ATTACHMENT)[0].payload;
    deliver({ type: MessageType.WORKSHOP_MESSAGE_ATTACHMENT_CONTENT, source: 'extension.workshop', timestamp: 1,
      payload: { ...identity, content: 'abcde', canOpenInEditor: false } });
    const sheet = within(screen.getByRole('dialog', { name: 'Pasted text' }));
    expect(sheet.getByLabelText('Sent attachment text').textContent).toBe('abcde');
    expect(sheet.getByText(/first 5 of 8 characters/)).toBeTruthy();
  });

  it('uses the current display name even with About you off and gives dated metadata to loaded and current bubbles', () => {
    const withName = (preferredAddress: string) => {
      const current = session();
      deliver({ ...current, payload: { ...current.payload,
        writerProfile: { enabled: false, preferredAddress, bio: '' }
      } });
    };
    const nameOn = (id: string) => bubble(id).querySelector('.pm-ws-turn-writer-name');
    expect(nameOn('turn-5')).toBeNull();
    withName('Okey Rivers');
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(3, 4) });

    for (const id of ['turn-3', 'turn-5', 'turn-7']) {
      expect(nameOn(id)?.textContent).toBe('Okey Rivers');
    }
    for (const n of [3, 4, 5, 6, 7, 8]) {
      const time = bubble(`turn-${n}`).querySelector('time');
      expect(time?.dateTime).toBe(new Date(n).toISOString());
      expect(time?.getAttribute('title')).toBe(new Intl.DateTimeFormat(undefined,
        { dateStyle: 'full', timeStyle: 'long' }).format(n));
      if (n % 2 === 0) {
        expect(nameOn(`turn-${n}`)).toBeNull();
      }
    }

    withName('Ada Rivers');
    expect(nameOn('turn-3')?.textContent).toBe('Ada Rivers');
    expect(nameOn('turn-5')?.textContent).toBe('Ada Rivers');
    expect(screen.queryByText('Okey Rivers')).toBeNull();
    expect(posted(MessageType.WORKSHOP_SEND_MESSAGE)).toHaveLength(0);

    withName('');
    expect(nameOn('turn-3')).toBeNull();
    expect(nameOn('turn-5')).toBeNull();
    expect(bubble('turn-5').querySelector('time')).toBeTruthy();
  });

  it('leads the thread with the count; a press posts ids only and waits', () => {
    expect(control()?.textContent).toBe('Show earlier turns (4 not shown)');
    expect(bubbleIds()).toEqual(['turn-5', 'turn-6', 'turn-7', 'turn-8']);

    fireEvent.click(control()!);

    expect(asked()).toEqual([{ requestId: expect.any(String), roomRevision: 1, beforeTurnId: 'turn-5' }]);
    expect(posted(MessageType.WORKSHOP_REQUEST_EARLIER_TURNS)[0].source).toBe('webview.workshop.earlierTurns');
    expect(control()?.textContent).toBe('Loading earlier turns…');
    expect(control()?.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(control()!);
    expect(asked()).toHaveLength(1);
  });

  it('draws a page before the window, counts what remains, and announces it once', () => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(3, 4) });

    expect(bubbleIds()).toEqual(['turn-3', 'turn-4', 'turn-5', 'turn-6', 'turn-7', 'turn-8']);
    expect(control()?.textContent).toBe('Show earlier turns (2 not shown)');
    expect(announcer().textContent).toBe('2 earlier turns shown.');

    fireEvent.click(control()!);
    expect(asked()[1]).toMatchObject({ roomRevision: 1, beforeTurnId: 'turn-3' });
    answer(asked()[1], { page: page(1, 2) });

    expect(bubbleIds()).toEqual(turns(1, 8).map((each) => each.id));
    // At the room's first turn the control and the notice go.
    expect(control()).toBeNull();
    expect(document.querySelector('.pm-ws-thread-hidden')).toBeNull();
    expect(screen.getAllByText('2 earlier turns shown.')).toHaveLength(1);
  });

  it('an earlier bubble rewinds: the dialog counts every turn after it, and the confirm names its turn', () => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(1, 4) });

    // turn-2 is Jill's first answer, outside the window.
    fireEvent.click(within(bubble('turn-2')).getByRole('button', { name: /Rewind to here/ }));
    const dialog = screen.getByRole('dialog', { name: 'Rewind to here?' });
    expect(dialog.textContent).toContain('6 turns will be removed.');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Rewind/ }));

    expect(posted(MessageType.WORKSHOP_REWIND_SESSION).map((message) => message.payload)).toEqual([{ turnId: 'turn-2' }]);
  });

  it('an earlier bubble offers Branch, bookmark and reactions through their own routes', () => {
    fireEvent.click(control()!);
    answer(asked()[0], {
      page: page(1, 4, { reactions: [{ turnId: 'turn-2', reaction: 'heart', author: { kind: 'writer' }, label: 'You' } as never] })
    });
    const earlier = within(bubble('turn-2'));

    expect(earlier.getByRole('button', { name: /Branch from here/ })).toBeTruthy();
    expect(bubble('turn-2').querySelectorAll('.pm-ws-reaction-item')).toHaveLength(1);
    fireEvent.click(earlier.getByRole('button', { name: /bookmark/i }));

    expect(posted(MessageType.WORKSHOP_SET_TURN_BOOKMARK).map((message) => message.payload))
      .toEqual([{ turnId: 'turn-2', bookmarked: true }]);
  });

  it.each([
    ['New', { turns: [], truncatedTurns: 0, totalTurns: 0, turnRewindability: {} }],
    ['Open', { turns: turns(5, 8), truncatedTurns: 4 }],
    ['Rewind', { turns: turns(5, 6), truncatedTurns: 4, totalTurns: 6 }],
    ['Branch', { turns: turns(5, 6), truncatedTurns: 4, totalTurns: 6 }]
  ])('%s replaces the room before a held answer: the earlier turns go, and the answer is dropped', (_operation, room) => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(3, 4) });
    fireEvent.click(control()!);
    const held = asked()[1];

    deliver(session({ ...room, roomRevision: 2 } as Partial<WorkshopSessionSnapshot>));

    expect(bubbleIds()).toEqual((room.turns as WorkshopTurn[]).map((each) => each.id));
    answer(held, { page: page(1, 2) });
    expect(bubbleIds()).toEqual((room.turns as WorkshopTurn[]).map((each) => each.id));
    expect(asked()).toHaveLength(2);
  });

  it('a session state in the same room reads the earlier turns again and shows what changed', () => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(1, 4) });

    // A reply arrived: turn-5 slid out of the window.
    deliver(session({ turns: turns(6, 9), turnRewindability: verdicts(turns(6, 9)), truncatedTurns: 5, totalTurns: 9 }));

    expect(bubbleIds()).toEqual(turns(1, 9).map((each) => each.id));
    expect(asked()[1]).toMatchObject({ roomRevision: 1, beforeTurnId: 'turn-6' });
    const reread = page(1, 5);
    reread.turns[1] = { ...turn(2), content: 'Answer 2, as the host holds it now.' };
    answer(asked()[1], { page: reread });

    expect(bubbleIds()).toEqual(turns(1, 9).map((each) => each.id));
    expect(bubble('turn-2').textContent).toContain('Answer 2, as the host holds it now.');
    expect(control()).toBeNull();
  });

  it('shows a refusal\'s words beside the control and keeps what it held', () => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(3, 4) });
    fireEvent.click(control()!);

    answer(asked()[1], { error: 'The room changed before its earlier turns could be shown.' });

    expect(document.querySelector('.pm-ws-thread-earlier-error')?.textContent)
      .toBe('The room changed before its earlier turns could be shown.');
    expect(control()?.textContent).toBe('Show earlier turns (2 not shown)');
    expect(bubbleIds()).toEqual(turns(3, 8).map((each) => each.id));
  });

  it('persists nothing it loaded', () => {
    fireEvent.click(control()!);
    answer(asked()[0], { page: page(1, 4) });

    const saved = JSON.stringify(vscode.setState.mock.calls);
    expect(saved).not.toContain('Question 1 about the tea table.');
    expect(saved).not.toContain('Answer 2 about the tea table.');
    expect(saved).not.toContain('turn-2');
  });
});
