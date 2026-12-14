/** @jest-environment jsdom */

/**
 * The thread's image controls stay one object while a reply streams (PR #449
 * P2-2): `WorkshopThread` and its bubbles are memoized, so a new object each
 * render would draw every bubble again on each streamed token.
 */

import * as React from 'react';
import { act, render } from '@testing-library/react';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  MessageType,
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

const seenTurnImages: unknown[] = [];
jest.mock('../../../presentation/webview/components/workshop/WorkshopThread', () => ({
  WorkshopThread: (props: { turnImages?: unknown }) => {
    seenTurnImages.push(props.turnImages);
    return null;
  }
}));

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { WorkshopApp } from '@/presentation/webview/WorkshopApp';

const writerTurn: WorkshopTurn = {
  id: 'turn-1',
  role: 'user',
  kind: 'message',
  participant: 'writer',
  artifact: 'persona_message',
  content: 'Does the lantern beat land?',
  timestamp: 1,
  excerptVersion: 0
};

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
      turns: [writerTurn],
      turnRewindability: {},
      totalTurns: 1,
      truncatedTurns: 0,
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

const deliver = (message: unknown) =>
  act(() => window.dispatchEvent(new MessageEvent('message', { data: message })));

const stream = (type: MessageType, payload: Record<string, unknown>) => deliver({
  type, source: 'extension.workshop', payload: { requestId: 'req-images', domain: 'workshop', ...payload }, timestamp: 0
});

describe('WorkshopApp: the thread\'s image controls (PR #449 P2-2)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    Element.prototype.scrollIntoView = jest.fn();
    seenTurnImages.length = 0;
  });

  afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  });

  it('hands the thread the same object on every render while a reply streams', () => {
    render(<WorkshopApp />);
    deliver(session());
    stream(MessageType.STREAM_STARTED, { personaReply: { label: 'Jill', modelId: 'provider/model' } });
    const before = seenTurnImages.length;
    for (const token of ['Let ', 'the ', 'father ', 'stay ', 'quiet.']) {
      stream(MessageType.STREAM_CHUNK, { token });
      act(() => { jest.advanceTimersByTime(1000); });
    }
    const streamed = seenTurnImages.slice(before - 1);
    expect(streamed.length).toBeGreaterThan(2);
    expect(streamed[0]).toBeDefined();
    expect(new Set(streamed).size).toBe(1);
  });
});
