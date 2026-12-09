/**
 * @jest-environment jsdom
 */

/**
 * Combined room/session characterization — the webview half of Sprint 2's reload-safety criterion
 * (PR #67 review #1: the one domain hook that shipped without a test).
 *
 * Behavior under test:
 * - mount requests the host session; a snapshot rehydrates the whole thread,
 *   including ADOPTING a mid-run request after a reload,
 * - the streaming lifecycle under domain 'workshop' (foreign domains and
 *   stale requestIds ignored),
 * - the settled handshake: the live bubble SURVIVES stream-complete and
 *   retires only when the assistant turn lands (the flicker regression net),
 * - cancelled/error paths clear immediately via the authoritative snapshot,
 * - STATUS/ERROR source filtering keeps sidebar noise out of the Workshop.
 */

import { renderHook, act } from '@testing-library/react';
import { useWorkshopRoom } from '@hooks/domain/workshop/useWorkshopRoom';
import { useWorkshopSessions } from '@hooks/domain/workshop/useWorkshopSessions';
import { MessageType } from '@shared/types';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  DEFAULT_WORKSHOP_WRITER_PROFILE
} from '@messages';
import type {
  ErrorMessage,
  StatusMessage,
  StreamChunkMessage,
  StreamCompleteMessage,
  StreamStartedMessage,
  WorkshopSessionSaveStatusMessage,
  WorkshopSessionSummary,
  WorkshopSessionSnapshot,
  WorkshopSessionActionResultMessage,
  WorkshopSessionsDataMessage,
  WorkshopSessionStateMessage,
  WorkshopTurn,
  WorkshopTurnMessage
} from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

const sessionState = (session: Partial<WorkshopSessionSnapshot>): WorkshopSessionStateMessage => {
  const turns = session.turns ?? [];
  return {
    type: MessageType.WORKSHOP_SESSION_STATE,
    source: 'extension.workshop',
    payload: {
      session: {
        // Sprint 13A: scope is explicit session state. These fixtures describe
        // passage sessions unless a case overrides it.
        scope: 'excerpt',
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
        turns,
        turnRewindability: {},
        totalTurns: turns.length,
        truncatedTurns: 0,
        roomHasMemory: false,
        participants: {
          host: { personaId: 'jill', hasConversation: false },
          toolSidecars: [],
          personaGuests: [],
          chatTarget: { kind: 'host' }
        },
        conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR },
        ...session
      },
      writerProfile: { ...DEFAULT_WORKSHOP_WRITER_PROFILE },
      webResearch: { enabled: false },
      persistence: { available: true, degradedConversationKeys: [] }
    },
    timestamp: 0
  };
};

const makeTurn = (overrides: Partial<WorkshopTurn>): WorkshopTurn => ({
  id: 'turn-1-user-1000',
  role: 'user',
  kind: 'tool_run',
  participant: 'writer',
  artifact: 'tool_request',
  toolId: 'prose',
  toolLabel: 'Prose',
  content: 'Run **Prose** on the pinned excerpt.',
  timestamp: 1000,
  excerptVersion: 1,
  ...overrides
});

const turnMessage = (turn: WorkshopTurn): WorkshopTurnMessage => ({
  type: MessageType.WORKSHOP_TURN,
  source: 'extension.workshop',
  payload: { turn },
  timestamp: 0
});

const streamStarted = (requestId: string, domain = 'workshop'): StreamStartedMessage => ({
  type: MessageType.STREAM_STARTED,
  source: 'extension.workshop',
  payload: { requestId, domain: domain as never },
  timestamp: 0
});

const streamChunk = (requestId: string, token: string, domain = 'workshop'): StreamChunkMessage => ({
  type: MessageType.STREAM_CHUNK,
  source: 'extension.workshop',
  payload: { requestId, domain: domain as never, token },
  timestamp: 0
});

const streamComplete = (
  requestId: string,
  cancelled: boolean,
  content = ''
): StreamCompleteMessage => ({
  type: MessageType.STREAM_COMPLETE,
  source: 'extension.workshop',
  payload: { requestId, domain: 'workshop', content, cancelled },
  timestamp: 0
});

const useWorkshop = () => {
  const room = useWorkshopRoom();
  const sessions = useWorkshopSessions(room.replacementPort);
  return { ...room, ...sessions };
};

describe('useWorkshopRoom + useWorkshopSessions', () => {
  let mockVSCode: ReturnType<typeof createMockVSCode>;

  beforeEach(() => {
    jest.useFakeTimers();
    mockVSCode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(mockVSCode);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const excerptSnapshot = () => ({
    text: 'Pinned prose.',
    version: 1,
    source: { kind: 'file' as const, relativePath: 'ch1.md' },
    pinnedAt: 1
  });

  const posted = (type: MessageType) =>
    mockVSCode.postMessage.mock.calls.map((c) => c[0]).filter((m) => m.type === type);

  it('tracks the Context wizard under its own streaming domain', () => {
    const { result } = renderHook(() => useWorkshop());
    expect(result.current.wizardRunning).toBe(false);

    act(() => result.current.runContextWizard());
    expect(posted(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD)).toHaveLength(1);

    act(() => result.current.handleStreamStarted(streamStarted('wiz-1', 'workshop-context')));
    expect(result.current.wizardRunning).toBe(true);
    // The wizard never paints the thread's live bubble.
    expect(result.current.isStreaming).toBe(false);

    act(() => result.current.cancelContextWizard());
    const cancel = posted(MessageType.CANCEL_WORKSHOP_REQUEST).at(-1);
    expect(cancel.payload).toMatchObject({ requestId: 'wiz-1', domain: 'workshop-context' });

    act(() => result.current.handleStreamComplete({
      type: MessageType.STREAM_COMPLETE,
      source: 'extension.workshop',
      payload: { requestId: 'wiz-1', domain: 'workshop-context' as never, content: '', cancelled: true },
      timestamp: 0
    }));
    expect(result.current.wizardRunning).toBe(false);
  });

  it('requests the host session on mount (reload rehydration entry point)', () => {
    renderHook(() => useWorkshop());

    const requests = posted(MessageType.WORKSHOP_REQUEST_SESSION);
    expect(requests).toHaveLength(1);
    expect(requests[0].source).toBe('webview.workshop');
  });

  it('adopts persistence availability and degraded-memory truth from the host', () => {
    const { result } = renderHook(() => useWorkshop());
    const state = sessionState({});
    state.payload.persistence = {
      available: false,
      unavailableReason: 'multi-root',
      currentCheckpointProtected: true,
      currentCheckpointError: 'current.json failed schema validation',
      degradedConversationKeys: ['host', 'guest:margot']
    };

    act(() => result.current.handleSessionState(state));

    expect(result.current.persistenceAvailable).toBe(false);
    expect(result.current.persistenceUnavailableReason).toBe('multi-root');
    expect(result.current.currentCheckpointProtected).toBe(true);
    expect(result.current.currentCheckpointError)
      .toBe('current.json failed schema validation');
    expect(result.current.degradedConversationKeys).toEqual(['host', 'guest:margot']);
  });

  it('posts typed session-browser actions without optimistic host state', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.saveSession('Chapter five room');
      result.current.saveSession('Chapter five room updated', 'session-save');
      result.current.openSession('session-open');
      result.current.renameSession('session-rename', 'New title');
      result.current.duplicateSession('session-copy', 'Copy title');
      result.current.revealSession('session-reveal');
      result.current.deleteSession('session-delete');
    });

    expect(posted(MessageType.WORKSHOP_SAVE_SESSION).map((entry) => entry.payload))
      .toEqual([
        { title: 'Chapter five room' },
        { title: 'Chapter five room updated', sessionId: 'session-save' }
      ]);
    expect(posted(MessageType.WORKSHOP_OPEN_SESSION).at(-1).payload)
      .toEqual({ sessionId: 'session-open' });
    expect(posted(MessageType.WORKSHOP_RENAME_SESSION).at(-1).payload)
      .toEqual({ sessionId: 'session-rename', title: 'New title' });
    expect(posted(MessageType.WORKSHOP_DUPLICATE_SESSION).at(-1).payload)
      .toEqual({ sessionId: 'session-copy', title: 'Copy title' });
    expect(posted(MessageType.WORKSHOP_REVEAL_SESSION).at(-1).payload)
      .toEqual({ sessionId: 'session-reveal' });
    expect(posted(MessageType.WORKSHOP_DELETE_SESSION).at(-1).payload)
      .toEqual({ sessionId: 'session-delete' });
  });

  it('keeps only the newest bounded session-browser response', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => result.current.requestSessions('raven'));
    const request = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1);
    expect(request.payload.query).toBe('raven');
    expect(result.current.sessionsPending).toBe(true);

    const response = (
      requestId: string,
      title: string
    ): WorkshopSessionsDataMessage => ({
      type: MessageType.WORKSHOP_SESSIONS_DATA,
      source: 'extension.workshop',
      payload: {
        requestId,
        available: true,
        searchTruncated: true,
        sessions: [{
          sessionId: title,
          title,
          fileName: `${title}.json`,
          kind: 'named',
          startedAt: 1,
          updatedAt: 2,
          timezone: 'America/Chicago',
          hostPersonaId: 'jill',
          participantPersonaIds: ['jill'],
          turnCount: 3,
          excerptWordCount: 42
        }]
      },
      timestamp: 0
    });

    act(() => result.current.handleSessionsData(response('stale-request', 'stale')));
    expect(result.current.savedSessionSummaries).toEqual([]);
    expect(result.current.sessionsPending).toBe(true);

    act(() => result.current.handleSessionsData(response(request.payload.requestId, 'current')));
    expect(result.current.savedSessionSummaries.map((session) => session.title))
      .toEqual(['current']);
    expect(result.current.sessionsPending).toBe(false);
    expect(result.current.sessionsSearchTruncated).toBe(true);
  });

  it('keeps the active named-room identity stable while browser search filters it out', () => {
    const { result } = renderHook(() => useWorkshop());
    const named: WorkshopSessionSummary = {
      sessionId: 'living-room',
      title: 'Pentecost — auditorium beat',
      fileName: 'living-room.json',
      kind: 'named',
      startedAt: 1,
      updatedAt: 2,
      savedAt: 2,
      timezone: 'America/Chicago',
      hostPersonaId: 'jill',
      participantPersonaIds: ['jill'],
      turnCount: 4,
      excerptWordCount: 1751
    };
    const respond = (
      requestId: string,
      current: WorkshopSessionSummary | undefined,
      sessions: WorkshopSessionSummary[]
    ): void => {
      result.current.handleSessionsData({
        type: MessageType.WORKSHOP_SESSIONS_DATA,
        source: 'extension.workshop',
        payload: { requestId, available: true, current, sessions },
        timestamp: 0
      });
    };

    act(() => result.current.requestSessions(''));
    let requestId = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1).payload.requestId;
    act(() => respond(requestId, { ...named, kind: 'current', fileName: 'current.json' }, [named]));
    expect(result.current.activeNamedSessionSummary).toEqual(named);

    act(() => result.current.requestSessions('something else'));
    requestId = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1).payload.requestId;
    act(() => respond(requestId, undefined, []));
    expect(result.current.activeNamedSessionSummary).toEqual(named);

    act(() => result.current.requestSessions(''));
    requestId = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1).payload.requestId;
    act(() => respond(requestId, {
      ...named,
      sessionId: 'fresh-current',
      title: 'Untitled session',
      kind: 'current',
      fileName: 'current.json'
    }, []));
    expect(result.current.activeNamedSessionSummary).toBeUndefined();
  });

  it('updates or clears the active header identity from successful exact actions', () => {
    const { result } = renderHook(() => useWorkshop());
    const named: WorkshopSessionSummary = {
      sessionId: 'living-room',
      title: 'Before',
      fileName: 'living-room.json',
      kind: 'named',
      startedAt: 1,
      updatedAt: 2,
      timezone: 'America/Chicago',
      hostPersonaId: 'jill',
      participantPersonaIds: ['jill'],
      turnCount: 4,
      excerptWordCount: 1751
    };
    act(() => result.current.requestSessions(''));
    const requestId = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1).payload.requestId;
    act(() => result.current.handleSessionsData({
      type: MessageType.WORKSHOP_SESSIONS_DATA,
      source: 'extension.workshop',
      payload: {
        requestId,
        available: true,
        current: { ...named, kind: 'current', fileName: 'current.json' },
        sessions: [named]
      },
      timestamp: 0
    }));

    act(() => result.current.renameSession('living-room', 'After'));
    act(() => result.current.handleSessionActionResult({
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'rename', ok: true, message: 'Renamed.' },
      timestamp: 0
    }));
    expect(result.current.activeNamedSessionSummary?.title).toBe('After');

    act(() => result.current.deleteSession('living-room'));
    act(() => result.current.handleSessionActionResult({
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'delete', ok: true, message: 'Deleted.' },
      timestamp: 0
    }));
    expect(result.current.activeNamedSessionSummary).toBeUndefined();
  });

  it('settles the browser pending state when the host reports a bounded read failure', () => {
    const { result } = renderHook(() => useWorkshop());
    act(() => result.current.requestSessions());
    const requestId = posted(MessageType.WORKSHOP_LIST_SESSIONS).at(-1).payload.requestId;

    act(() => result.current.handleSessionsData({
      type: MessageType.WORKSHOP_SESSIONS_DATA,
      source: 'extension.workshop',
      payload: {
        requestId,
        available: true,
        error: 'session directory is unreadable',
        sessions: []
      },
      timestamp: 0
    }));

    expect(result.current.sessionsPending).toBe(false);
    expect(result.current.sessionsError).toBe('session directory is unreadable');
    expect(result.current.sessionsSearchTruncated).toBe(false);
  });

  it('holds one session action result until the app consumes it', () => {
    const { result } = renderHook(() => useWorkshop());
    const response: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: {
        action: 'open',
        ok: true,
        message: 'Session opened with conversation memory restored.'
      },
      timestamp: 0
    };

    act(() => result.current.openSession('saved-room'));
    expect(result.current.sessionActionPending).toBe('open');

    act(() => result.current.handleSessionActionResult(response));
    expect(result.current.sessionActionResult).toEqual(response.payload);
    expect(result.current.sessionActionPending).toBeUndefined();

    act(() => result.current.consumeSessionActionResult());
    expect(result.current.sessionActionResult).toBeUndefined();
  });

  it('holds the host\'s suggested-file-edits mode, and posts a mode only when one is picked (ADR 2026-11-05 D11; PR #236 F-02)', () => {
    const { result } = renderHook(() => useWorkshop());
    expect(result.current.fileEditsMode).toBe('ask');
    const state = sessionState({});
    act(() => result.current.handleSessionState({ ...state, payload: { ...state.payload, fileEdits: 'off' } }));
    expect(result.current.fileEditsMode).toBe('off');
    act(() => result.current.setConversationSettings(DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, DEFAULT_WORKSHOP_WRITER_PROFILE));
    // Never filled from the mode this webview last heard: that may be stale.
    expect(posted(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS).at(-1).payload).not.toHaveProperty('fileEdits');
    expect(posted(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS).at(-1).payload).not.toHaveProperty('projectMemory');
    act(() => result.current.setConversationSettings(
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, DEFAULT_WORKSHOP_WRITER_PROFILE, undefined, undefined, 'ask'
    ));
    expect(posted(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS).at(-1).payload.fileEdits).toBe('ask');
    // The host's mode, not the draft, until the host answers.
    expect(result.current.fileEditsMode).toBe('off');
  });

  it('submits one complete conversation behavior object without optimistic state', () => {
    const { result } = renderHook(() => useWorkshop());
    const selected = {
      interactionMode: 'analysis' as const,
      expressionLevel: 'subtle' as const,
      relationalDepth: 'reserved' as const,
      carryCuesThroughSession: false,
      proactiveAssistance: true
    };

    act(() => result.current.setConversationSettings(
      selected,
      DEFAULT_WORKSHOP_WRITER_PROFILE
    ));

    expect(posted(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS).at(-1).payload)
      .toEqual({
        behavior: selected,
        writerProfile: DEFAULT_WORKSHOP_WRITER_PROFILE
        ,webResearch: { enabled: false }
        // No mode picked: neither is sent, so the host leaves both as they stand (PR #236 F-02).
      });
    expect(result.current.conversationBehavior).toEqual(
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );
  });

  it('posts explicit writer-owned task actions', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => result.current.todoAction({
      action: 'add',
      sourceTurnId: 'turn-report',
      findingKey: 'finding-1'
    }));

    expect(posted(MessageType.WORKSHOP_TODO_ACTION)[0].payload).toEqual({
      action: 'add',
      sourceTurnId: 'turn-report',
      findingKey: 'finding-1'
    });
  });

  it('rehydrates the whole thread from a session snapshot', () => {
    const { result } = renderHook(() => useWorkshop());
    const turns = [
      makeTurn({ id: 't1' }),
      makeTurn({ id: 't2', role: 'assistant', content: 'Analysis…' })
    ];

    act(() => {
      result.current.handleSessionState(
        sessionState({
          excerpt: {
            text: 'Pinned prose.',
            version: 1,
            source: { kind: 'file', relativePath: 'ch1.md' },
            pinnedAt: 1
          },
          contextAttachments: [{
            id: 'ctx-1',
            kind: 'text' as const,
            origin: 'writer' as const,
            label: 'Mara note\u2026',
            words: 6,
            addedAt: 1
          }],
          pendingHostUpdate: { context: true },
          todos: [{
            id: 'todo-1',
            text: 'Fix the cup continuity.',
            status: 'open',
            source: {
              kind: 'tool_report',
              turnId: 't2',
              participantLabel: 'Continuity',
              toolId: 'continuity',
              findingKey: 'finding-1',
              findingText: 'Fix the cup continuity.',
              excerptVersion: 1
            },
            createdAt: 1,
            stale: false
          }],
          turns
        })
      );
    });

    expect(result.current.sessionReady).toBe(true);
    expect(result.current.excerpt?.source).toEqual({
      kind: 'file',
      relativePath: 'ch1.md'
    });
    expect(result.current.contextAttachments).toEqual([
      expect.objectContaining({ id: 'ctx-1', label: 'Mara note\u2026', words: 6 })
    ]);
    expect(result.current.contextPending).toBe(true);
    expect(result.current.turns.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(result.current.todos[0]).toMatchObject({ id: 'todo-1', status: 'open' });
    expect(result.current.isRunning).toBe(false);
  });

  it('restores the selected tool separately from the in-flight run', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleSessionState(
        sessionState({
          excerpt: { text: 'Pinned prose.', version: 1, source: { kind: 'manual' }, pinnedAt: 1 },
          turns: [makeTurn({ id: 't1', toolId: 'gestures', toolLabel: 'Gestures' })],
          selectedToolId: 'gestures',
          roomHasMemory: true
        })
      );
    });

    expect(result.current.selectedToolId).toBe('gestures');
    expect(result.current.activeToolId).toBeNull();
    expect(result.current.isRunning).toBe(false);
    expect(result.current.canMessage).toBe(true);
  });

  it('adopts a mid-run request from the snapshot so post-reload chunks attach', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleSessionState(
        sessionState({
          excerpt: { text: 'Pinned prose.', version: 1, source: { kind: 'manual' }, pinnedAt: 1 },
          turns: [makeTurn({ id: 't1', toolId: 'cliche', toolLabel: 'Cliché' })],
          activeToolId: 'cliche',
          activeRequestId: 'req-live'
        })
      );
    });

    expect(result.current.currentRequestId).toBe('req-live');
    expect(result.current.activeToolId).toBe('cliche');
    expect(result.current.isRunning).toBe(true);
    expect(result.current.isStreaming).toBe(true);

    // Chunks for the adopted request land; the completed turn arrives whole.
    act(() => {
      result.current.handleStreamChunk(streamChunk('req-live', 'more '));
    });
    expect(result.current.streamingChunkCount).toBe(1);
  });

  it('appends turns and dedupes by id (live increment + snapshot overlap)', () => {
    const { result } = renderHook(() => useWorkshop());
    const turn = makeTurn({ id: 'dup' });

    act(() => {
      result.current.handleTurn(turnMessage(turn));
      result.current.handleTurn(turnMessage(turn));
    });

    expect(result.current.turns).toHaveLength(1);
  });

  it('ignores foreign-domain and stale-request stream events', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-analysis', 'analysis'));
    });
    expect(result.current.isStreaming).toBe(false);

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    act(() => {
      result.current.handleStreamChunk(streamChunk('req-1', 'mine'));
      result.current.handleStreamChunk(streamChunk('req-stale', 'not mine'));
      result.current.handleStreamChunk(streamChunk('req-1', 'dictionary', 'dictionary'));
    });

    expect(result.current.streamingChunkCount).toBe(1);

    // A stale completion must not end the live stream either.
    act(() => {
      result.current.handleStreamComplete(streamComplete('req-stale', false, 'zombie'));
    });
    expect(result.current.isStreaming).toBe(true);
  });

  it('keeps the live bubble after COMPLETE and retires it only when the assistant turn lands', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    act(() => {
      result.current.handleStreamChunk(streamChunk('req-1', 'Streamed analysis text'));
    });
    act(() => {
      result.current.handleStreamComplete(streamComplete('req-1', false, 'Streamed analysis text'));
    });

    // Stream is over but the turn hasn't arrived: the bubble's content must
    // SURVIVE this window (PR #67 review #16 — the flicker was it resetting
    // here). endStreaming publishes the full buffer as displayContent.
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.currentRequestId).toBeNull();
    expect(result.current.streamingContent).toBe('Streamed analysis text');

    // The assistant turn lands → the bubble retires (content cleared).
    act(() => {
      result.current.handleTurn(
        turnMessage(makeTurn({ id: 'a1', role: 'assistant', content: 'Streamed analysis text' }))
      );
    });
    expect(result.current.turns).toHaveLength(1);
    expect(result.current.streamingContent).toBe('');
  });

  it('clears immediately on a cancelled completion (preempt/reset/failure path)', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    act(() => {
      result.current.handleStreamChunk(streamChunk('req-1', 'partial'));
    });
    act(() => {
      result.current.handleStreamComplete(streamComplete('req-1', true));
    });

    expect(result.current.isStreaming).toBe(false);
    expect(result.current.currentRequestId).toBeNull();
    expect(result.current.streamingContent).toBe('');
  });

  it('a no-run snapshot is authoritative: retires a live bubble after the error path', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    act(() => {
      result.current.handleStreamChunk(streamChunk('req-1', 'done'));
    });
    act(() => {
      result.current.handleStreamComplete(streamComplete('req-1', false, 'done'));
    });
    expect(result.current.streamingContent).toBe('done');

    // Handler error path posts a snapshot with no active run and no turn.
    act(() => {
      result.current.handleSessionState(sessionState({ turns: [makeTurn({ id: 't1' })] }));
    });

    expect(result.current.streamingContent).toBe('');
    expect(result.current.isRunning).toBe(false);
  });

  it('accepts only workshop-sourced STATUS (sidebar progress stays out)', () => {
    const { result } = renderHook(() => useWorkshop());

    const status = (source: string, message: string): StatusMessage => ({
      type: MessageType.STATUS,
      source: source as never,
      payload: { message },
      timestamp: 0
    });

    act(() => {
      result.current.handleStatusMessage(status('extension.dictionary', 'Generating block 3/7…'));
    });
    expect(result.current.statusMessage).toBe('');

    act(() => {
      result.current.handleStatusMessage(status('extension.workshop', 'Streaming Prose…'));
    });
    expect(result.current.statusMessage).toBe('Streaming Prose…');
  });

  it.each(['open', 'new', 'scan'] as const)(
    'clears the previous room status at %s start and preserves the new scan result',
    (action) => {
      const { result } = renderHook(() => useWorkshop());
      const status = (message: string): StatusMessage => ({
        type: MessageType.STATUS,
        source: 'extension.workshop',
        payload: { message, tickerMessage: message },
        timestamp: 0
      });
      const scan = (scanning: boolean) => result.current.handleSessionContextScan({
        type: MessageType.WORKSHOP_SESSION_CONTEXT_SCAN,
        source: 'extension.workshop',
        payload: { scanning },
        timestamp: 0
      });
      act(() => result.current.handleStatusMessage(status('Refreshed 1 context file: chapter-6.4.md')));

      act(() => {
        if (action === 'open') {
          result.current.openSession('fresh-analysis');
        } else if (action === 'new') {
          result.current.resetSession('carry');
        } else {
          scan(true);
        }
      });
      expect(result.current.statusMessage).toBe('');
      expect(result.current.tickerMessage).toBe('');

      // An unchanged scan emits no status: the previous room must stay cleared.
      act(() => {
        scan(false);
        result.current.handleSessionState(sessionState({}));
      });
      expect(result.current.statusMessage).toBe('');
      expect(result.current.tickerMessage).toBe('');

      act(() => scan(true));
      act(() => result.current.handleStatusMessage(status('Refreshed 1 context file: chapter-6.3.md')));
      act(() => {
        scan(false);
        result.current.handleSessionState(sessionState({}));
        result.current.handleSessionActionResult({
          type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
          source: 'extension.workshop',
          payload: { action: 'open', ok: true, message: 'Session opened.' },
          timestamp: 0
        });
      });
      expect(result.current.statusMessage).toBe('Refreshed 1 context file: chapter-6.3.md');
      expect(result.current.tickerMessage).toBe('Refreshed 1 context file: chapter-6.3.md');
    }
  );

  it('accepts only workshop-sourced ERROR payloads and clears them on the next run', () => {
    const { result } = renderHook(() => useWorkshop());

    const error = (source: string): ErrorMessage => ({
      type: MessageType.ERROR,
      source: 'extension.workshop',
      payload: { source: source as never, message: 'Failed to run Prose', details: 'boom' },
      timestamp: 0
    });

    act(() => {
      result.current.handleErrorMessage(error('analysis.prose'));
    });
    expect(result.current.errorMessage).toBe('');

    act(() => {
      result.current.handleErrorMessage(error('workshop.run_tool'));
    });
    expect(result.current.errorMessage).toBe('Failed to run Prose — boom');

    act(() => {
      result.current.runTool('prose');
    });
    expect(result.current.errorMessage).toBe('');
  });

  it('actions post the right wire messages', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.pinExcerpt('Some prose.', {
        kind: 'editor-selection',
        sourceUri: 'file:///ch1.md',
        relativePath: 'ch1.md',
        startLine: 12,
        endLine: 18
      });
      result.current.runTool('gestures');
      result.current.quickAction('gestures', 'report-gestures', '3 variations');
      result.current.resetSession('carry');
      result.current.sendMessage('Now tighten variation two.');
      result.current.pinFromFile();
      result.current.rereadExcerpt();
      result.current.addContextText('Project context.');
      result.current.addContextFile();
      result.current.refreshContextFiles();
      result.current.removeContextAttachment('ctx-1');
      result.current.requestContextCatalog();
      result.current.searchContextResources('raven');
      result.current.addContextResources([{ group: 'characters', path: 'Characters/raven.md' }]);
      result.current.setExcerptResource({ group: 'chapters', path: 'Drafts/chapter-5.9.md' });
    });

    const pin = posted(MessageType.WORKSHOP_SET_EXCERPT)[0];
    expect(pin.payload).toEqual({
      text: 'Some prose.',
      source: {
        kind: 'editor-selection',
        sourceUri: 'file:///ch1.md',
        relativePath: 'ch1.md',
        startLine: 12,
        endLine: 18
      }
    });
    expect(posted(MessageType.WORKSHOP_RUN_TOOL)[0].payload).toEqual({ toolId: 'gestures' });
    expect(posted(MessageType.WORKSHOP_QUICK_ACTION)[0].payload).toEqual({
      toolId: 'gestures',
      reportTurnId: 'report-gestures',
      label: '3 variations'
    });
    expect(posted(MessageType.WORKSHOP_RESET_SESSION)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_SEND_MESSAGE)[0].payload).toEqual({
      text: 'Now tighten variation two.', submissionId: expect.any(String), roomRevision: expect.any(Number)
    });
    expect(posted(MessageType.WORKSHOP_PICK_EXCERPT_FILE)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_REREAD_EXCERPT)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_ADD_CONTEXT_TEXT)[0].payload).toEqual({ text: 'Project context.' });
    expect(posted(MessageType.WORKSHOP_ADD_CONTEXT_FILE)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_REFRESH_CONTEXT_FILES)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_REMOVE_CONTEXT_ATTACHMENT)[0].payload).toEqual({ id: 'ctx-1' });
    expect(posted(MessageType.WORKSHOP_REQUEST_CONTEXT_CATALOG)).toHaveLength(1);
    expect(posted(MessageType.WORKSHOP_SEARCH_CONTEXT_RESOURCES)[0].payload).toEqual({ query: 'raven' });
    expect(posted(MessageType.WORKSHOP_ADD_CONTEXT_RESOURCES)[0].payload).toEqual({
      items: [{ group: 'characters', path: 'Characters/raven.md' }]
    });
    expect(posted(MessageType.WORKSHOP_SET_EXCERPT_RESOURCE)[0].payload).toEqual({
      group: 'chapters',
      path: 'Drafts/chapter-5.9.md'
    });
  });

  it('clears the visible thread immediately for New and restores it if replacement fails', () => {
    const { result } = renderHook(() => useWorkshop());
    const priorTurns = [
      makeTurn({ id: 'old-writer' }),
      makeTurn({ id: 'old-host', role: 'assistant', content: 'Prior conversation.' })
    ];
    act(() => result.current.handleSessionState(sessionState({ turns: priorTurns })));

    act(() => result.current.resetSession('carry'));

    expect(result.current.turns).toEqual([]);
    expect(result.current.sessionActionPending).toBe('new');

    const failed: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'new', ok: false, message: 'current promotion failed' },
      timestamp: 0
    };
    act(() => result.current.handleSessionActionResult(failed));

    expect(result.current.turns).toEqual(priorTurns);
  });

  it('mirrors the host-owned session save status', () => {
    const { result } = renderHook(() => useWorkshop());
    const saving: WorkshopSessionSaveStatusMessage = {
      type: MessageType.WORKSHOP_SESSION_SAVE_STATUS,
      source: 'extension.workshop',
      payload: { sessionId: 'named-room', status: 'saving' },
      timestamp: 0
    };

    act(() => result.current.handleSessionSaveStatus(saving));

    expect(result.current.sessionSaveStatus).toEqual({
      sessionId: 'named-room',
      status: 'saving'
    });
  });

  it('preserves participant-local degradation reasons from the host snapshot', () => {
    const { result } = renderHook(() => useWorkshop());
    const state = sessionState({});
    state.payload.persistence.degradedConversationKeys = ['host'];
    state.payload.persistence.degradedConversations = [{
      key: 'host',
      reason: 'The provider no longer recognizes that conversation.'
    }];

    act(() => result.current.handleSessionState(state));

    expect(result.current.degradedConversations).toEqual([{
      key: 'host',
      reason: 'The provider no longer recognizes that conversation.'
    }]);
  });

  it('posts persona selection and direct-target changes, then restores both from a host snapshot', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => {
      result.current.selectPersona('quinn');
      result.current.setChatTarget({ kind: 'tool', toolId: 'continuity' });
      result.current.handleSessionState(sessionState({
        excerpt: { text: 'A pinned excerpt.', version: 1, source: { kind: 'manual' }, pinnedAt: 1 },
        participants: {
          host: { personaId: 'quinn', hasConversation: true },
          toolSidecars: [{
            toolId: 'continuity',
            hasConversation: true,
            latestReportTurnId: 'report-continuity',
            availableForDirectFollowUp: true,
            activeTarget: true
          }],
          personaGuests: [],
          chatTarget: { kind: 'tool', toolId: 'continuity' }
        },
        roomHasMemory: true
      }));
    });

    expect(posted(MessageType.WORKSHOP_SELECT_PERSONA)[0].payload).toEqual({ personaId: 'quinn' });
    expect(posted(MessageType.WORKSHOP_SET_CHAT_TARGET)[0].payload).toEqual({ kind: 'tool', toolId: 'continuity' });
    expect(result.current.selectedPersonaId).toBe('quinn');
    expect(result.current.hasHostConversation).toBe(true);
    expect(result.current.chatTarget).toEqual({ kind: 'tool', toolId: 'continuity' });
    expect(result.current.isPersonaSelectionLocked).toBe(true);
  });

  it('posts the writer-authored opening when inviting a guest', () => {
    const { result } = renderHook(() => useWorkshop());

    act(() => result.current.inviteGuest('margot', 'Where does the viewpoint drift?'));

    expect(posted(MessageType.WORKSHOP_INVITE_GUEST)[0].payload).toEqual({
      personaId: 'margot',
      openingMessage: 'Where does the viewpoint drift?'
    });
  });

  // ── Persona composer enablement + cancel wire ────────────────────────────

  it('enables the composer for a pinned excerpt before a host conversation starts', () => {
    const { result } = renderHook(() => useWorkshop());
    expect(result.current.canMessage).toBe(false);

    act(() => {
      result.current.handleSessionState(sessionState({
        excerpt: { text: 'A pinned excerpt.', version: 1, source: { kind: 'manual' }, pinnedAt: 1 },
        participants: {
          host: { personaId: 'jill', hasConversation: false },
          toolSidecars: [],
          personaGuests: [],
          chatTarget: { kind: 'host' }
        }
      }));
    });
    expect(result.current.hasHostConversation).toBe(false);
    expect(result.current.canMessage).toBe(true);

    // A live run suspends follow-ups without losing the conversation.
    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    expect(result.current.canMessage).toBe(false);
    expect(result.current.hasHostConversation).toBe(false);
  });

  it('cancelRun posts the workshop cancel message for the live request only', () => {
    const { result } = renderHook(() => useWorkshop());

    // No live run: nothing posted.
    act(() => {
      result.current.cancelRun();
    });
    expect(posted(MessageType.CANCEL_WORKSHOP_REQUEST)).toHaveLength(0);

    act(() => {
      result.current.handleStreamStarted(streamStarted('req-1'));
    });
    act(() => {
      result.current.cancelRun();
    });
    const cancels = posted(MessageType.CANCEL_WORKSHOP_REQUEST);
    expect(cancels).toHaveLength(1);
    expect(cancels[0].payload).toEqual({ requestId: 'req-1', domain: 'workshop' });

    // Settled window (stream done, turn pending): nothing left to cancel.
    act(() => {
      result.current.handleStreamComplete(streamComplete('req-1', false, 'done'));
    });
    act(() => {
      result.current.cancelRun();
    });
    expect(posted(MessageType.CANCEL_WORKSHOP_REQUEST)).toHaveLength(1);
  });

  // ── Sprint 3: bounded snapshots (PR #67 review #12) ──────────────────────

  it('a truncated snapshot replaces held turns with the authoritative visible window', () => {
    const { result } = renderHook(() => useWorkshop());
    const t1 = makeTurn({ id: 't1' });
    const t2 = makeTurn({ id: 't2', role: 'assistant', content: 'first analysis' });
    const t3 = makeTurn({ id: 't3' });
    const t4 = makeTurn({ id: 't4', role: 'assistant', content: 'second analysis' });

    // The webview accumulated the whole thread live.
    act(() => {
      [t1, t2, t3, t4].forEach((t) => result.current.handleTurn(turnMessage(t)));
    });

    // Host snapshot windows to the last two turns (older two truncated).
    act(() => {
      result.current.handleSessionState(
        sessionState({ turns: [t3, t4], totalTurns: 4, truncatedTurns: 2 })
      );
    });

    // The full ledger remains host-side; the webview exposes the bounded window.
    expect(result.current.turns.map((t) => t.id)).toEqual(['t3', 't4']);
    expect(result.current.hiddenTurns).toBe(2);
  });

  it('a truncated snapshot on a FRESH mount reports the hidden turns', () => {
    const { result } = renderHook(() => useWorkshop());
    const t3 = makeTurn({ id: 't3' });
    const t4 = makeTurn({ id: 't4', role: 'assistant', content: 'latest analysis' });

    // Reload of a marathon thread: only the window arrives.
    act(() => {
      result.current.handleSessionState(
        sessionState({ turns: [t3, t4], totalTurns: 4, truncatedTurns: 2 })
      );
    });

    expect(result.current.turns.map((t) => t.id)).toEqual(['t3', 't4']);
    expect(result.current.hiddenTurns).toBe(2);
  });
  /**
   * Sprint 13A §1 — the hook mirrors SCOPE, and every gate reads it rather
   * than guessing from excerpt presence.
   */
  describe('session scope', () => {
    it('mirrors scope and the shelf from the host snapshot', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.handleSessionState(sessionState({
        scope: 'open',
        excerpt: undefined,
        shelvedExcerpt: excerptSnapshot()
      })));

      expect(result.current.scope).toBe('open');
      expect(result.current.shelvedExcerpt?.version).toBe(1);
    });

    /**
     * The scope lock (ADR 2026-07-25) reaches the webview as `roomHasMemory`
     * — the same predicate the aggregate locks on, not a second guess at it.
     */
    it('mirrors the scope lock so surfaces can stop offering path changes', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.handleSessionState(sessionState({ scope: 'open' })));
      expect(result.current.roomHasMemory).toBe(false);

      act(() => result.current.handleSessionState(sessionState({
        scope: 'open',
        roomHasMemory: true
      })));
      expect(result.current.roomHasMemory).toBe(true);
    });

    it('permits messaging an excerpt-free open conversation', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.handleSessionState(sessionState({
        scope: 'open',
        participantSubjectReady: true,
        excerpt: undefined
      })));

      expect(result.current.canMessage).toBe(true);
    });

    it('refuses messaging until the writer picks a path, even with an excerpt', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.handleSessionState(sessionState({
        scope: null,
        participantSubjectReady: false,
        excerpt: excerptSnapshot()
      })));

      expect(result.current.canMessage).toBe(false);
    });

    it('posts the writer’s explicit scope choice and re-pin', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.setSessionScope('open'));
      act(() => result.current.repinExcerpt());

      expect(posted(MessageType.WORKSHOP_SET_SESSION_SCOPE).at(-1)?.payload)
        .toEqual({ scope: 'open' });
      expect(posted(MessageType.WORKSHOP_REPIN_EXCERPT)).toHaveLength(1);
    });
  });

  /**
   * Continue on a carried passage (epic Everyday Conveniences, item E): for
   * a file-backed one the host reads the file and chooses the path as ONE
   * operation, so it is asked in one message (PR #260 F-01). Two messages
   * would leave the room send-ready on the old passage while the file is read.
   */
  describe('continuing with a carried passage', () => {
    const wireOrder = () =>
      mockVSCode.postMessage.mock.calls
        .map((c) => c[0].type)
        .filter((type) =>
          type === MessageType.WORKSHOP_SET_SESSION_SCOPE
          || type === MessageType.WORKSHOP_REREAD_EXCERPT);

    it('asks for the passage path and the file\'s current text in one message', () => {
      const { result } = renderHook(() => useWorkshop());
      act(() => result.current.handleSessionState(sessionState({
        scope: null,
        excerpt: excerptSnapshot()
      })));

      act(() => result.current.continueWithExcerpt());

      expect(wireOrder()).toEqual([MessageType.WORKSHOP_SET_SESSION_SCOPE]);
      expect(posted(MessageType.WORKSHOP_SET_SESSION_SCOPE).at(-1)?.payload)
        .toEqual({ scope: 'excerpt', rereadFile: true });
    });

    it('asks the same for a file-backed passage that waited on the shelf', () => {
      const { result } = renderHook(() => useWorkshop());
      act(() => result.current.handleSessionState(sessionState({
        scope: null,
        excerpt: undefined,
        shelvedExcerpt: excerptSnapshot()
      })));

      act(() => result.current.continueWithExcerpt());

      expect(wireOrder()).toEqual([MessageType.WORKSHOP_SET_SESSION_SCOPE]);
      expect(posted(MessageType.WORKSHOP_SET_SESSION_SCOPE).at(-1)?.payload)
        .toEqual({ scope: 'excerpt', rereadFile: true });
    });

    it('continues a pasted passage as it stands, with no re-read', () => {
      const { result } = renderHook(() => useWorkshop());
      act(() => result.current.handleSessionState(sessionState({
        scope: null,
        excerpt: { ...excerptSnapshot(), source: { kind: 'manual' as const } }
      })));

      act(() => result.current.continueWithExcerpt());

      expect(wireOrder()).toEqual([MessageType.WORKSHOP_SET_SESSION_SCOPE]);
      expect(posted(MessageType.WORKSHOP_SET_SESSION_SCOPE).at(-1)?.payload)
        .toEqual({ scope: 'excerpt' });
    });

    it('keeps the composer closed until the host answers Continue', () => {
      const { result } = renderHook(() => useWorkshop());
      act(() => result.current.handleSessionState(sessionState({
        scope: null,
        participantSubjectReady: false,
        excerpt: excerptSnapshot()
      })));

      act(() => result.current.continueWithExcerpt());

      expect(result.current.scope).toBeNull();
      expect(result.current.canMessage).toBe(false);
    });
  });

  describe('room starts', () => {
    it('posts each start as written, and nothing else', () => {
      const { result } = renderHook(() => useWorkshop());

      for (const start of ['carry', 'full-reset', 'empty'] as const) {
        act(() => result.current.resetSession(start));
        expect(posted(MessageType.WORKSHOP_RESET_SESSION).at(-1)?.payload).toEqual({ start });
      }
    });
  });

  describe('attachment bodies for the Edit/Preview sheet', () => {
    it('marks the request pending, then adopts the matching reply', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.requestContextAttachment('ctx-1'));
      expect(result.current.attachmentContent).toEqual({ id: 'ctx-1', canOpenInEditor: false });

      act(() => result.current.handleContextAttachmentContent({
        type: MessageType.WORKSHOP_CONTEXT_ATTACHMENT_CONTENT,
        source: 'extension.workshop',
        payload: { id: 'ctx-1', content: 'Kayla picks at her cuff.', canOpenInEditor: true },
        timestamp: 1
      } as any));

      expect(result.current.attachmentContent).toMatchObject({
        id: 'ctx-1',
        content: 'Kayla picks at her cuff.',
        canOpenInEditor: true
      });
    });

    it('discards a late reply for an attachment the writer already closed', () => {
      const { result } = renderHook(() => useWorkshop());

      act(() => result.current.requestContextAttachment('ctx-2'));
      act(() => result.current.handleContextAttachmentContent({
        type: MessageType.WORKSHOP_CONTEXT_ATTACHMENT_CONTENT,
        source: 'extension.workshop',
        payload: { id: 'ctx-1', content: 'Stale body.', canOpenInEditor: false },
        timestamp: 1
      } as any));

      expect(result.current.attachmentContent).toEqual({ id: 'ctx-2', canOpenInEditor: false });
    });
  });

  it('says whether an acknowledgement answers the send still pending, the only one a composer line may take (PR #449 P3-6)', () => {
    const { result } = renderHook(() => useWorkshop());
    let answers: boolean[] = [];
    const acknowledge = (submissionId: string) => act(() => {
      answers = [...answers, result.current.handleSendAcknowledged({
        type: MessageType.WORKSHOP_SEND_ACKNOWLEDGED, source: 'extension.workshop', timestamp: 0,
        payload: { submissionId, roomRevision: 7, accepted: false }
      })];
    });
    act(() => { result.current.handleSessionState(sessionState({ roomRevision: 7 })); });
    act(() => { result.current.sendMessage('First.', undefined, 7); });
    const first = posted(MessageType.WORKSHOP_SEND_MESSAGE)[0].payload;
    acknowledge(first.submissionId);
    act(() => { result.current.sendMessage('Second.', undefined, 7); });
    const second = posted(MessageType.WORKSHOP_SEND_MESSAGE)[1].payload;
    acknowledge('someone-else');
    acknowledge(second.submissionId);
    acknowledge(second.submissionId);
    expect(answers).toEqual([true, false, true, false]);
  });

  it.each([true, false])('settles a draft from a replaced room once without unlocking a new submission (accepted=%s)', (accepted) => {
    const { result } = renderHook(() => useWorkshop());
    const acknowledge = (submissionId: string, roomRevision: number, accepted: boolean) =>
      act(() => result.current.handleSendAcknowledged({
        type: MessageType.WORKSHOP_SEND_ACKNOWLEDGED, source: 'extension.workshop', timestamp: 0,
        payload: { submissionId, roomRevision, accepted }
      }));
    act(() => {
      result.current.handleSessionState(sessionState({ roomRevision: 7 }));
      expect(result.current.sendMessage('Draft in the first room.', undefined, 7)).toBe(true);
      expect(result.current.sendMessage('duplicate', undefined, 7)).toBe(false);
    });
    const first = posted(MessageType.WORKSHOP_SEND_MESSAGE)[0].payload;
    expect(first).toMatchObject({ text: 'Draft in the first room.', roomRevision: 7 });
    act(() => result.current.handleSessionState(sessionState({ roomRevision: 8 })));
    act(() => { result.current.sendMessage('Read this.', undefined, 8); });
    const second = posted(MessageType.WORKSHOP_SEND_MESSAGE)[1].payload;
    acknowledge(first.submissionId, 8, false);
    expect(result.current.composerDraftSeed).toBeUndefined();
    acknowledge(first.submissionId, 7, accepted);
    const restored = result.current.composerDraftSeed;
    if (accepted) {
      expect(restored).toBeUndefined();
    } else {
      expect(restored).toMatchObject({ text: 'Draft in the first room.', keepDraft: true });
    }
    acknowledge(first.submissionId, 7, false);
    expect(result.current.composerDraftSeed).toBe(restored);
    act(() => { expect(result.current.sendMessage('Duplicate in second room')).toBe(false); });
    expect(result.current.submissionPending).toBe(true);
    acknowledge(second.submissionId, 7, false);
    expect(result.current.submissionPending).toBe(true);
    acknowledge(second.submissionId, 8, false);
    expect(result.current.submissionPending).toBe(false);
    expect(result.current.composerDraftSeed).toMatchObject({ text: 'Read this.', keepDraft: true });
    act(() => { result.current.sendMessage('Retry', undefined, 8); });
    const retry = posted(MessageType.WORKSHOP_SEND_MESSAGE)[2].payload;
    acknowledge(second.submissionId, 8, true);
    expect(result.current.submissionPending).toBe(true);
    acknowledge(retry.submissionId, 8, true);
    expect(result.current.submissionPending).toBe(false);
  });
});
