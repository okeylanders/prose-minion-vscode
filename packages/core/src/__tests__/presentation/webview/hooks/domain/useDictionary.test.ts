/**
 * @jest-environment jsdom
 */

/**
 * useDictionary Contract Tests
 *
 * Validates Tripartite Interface pattern for dictionary operations.
 */

import { act, renderHook } from '@testing-library/react';
import {
  DictionaryState,
  DictionaryActions,
  DictionaryPersistence,
  DictionaryView,
  UseDictionaryReturn,
  useDictionary
} from '@/presentation/webview/hooks/domain/useDictionary';
import {
  API_KEY_NOT_CONFIGURED_HEADING,
  ClearTransientApiKeyWarningMessage,
  DictionaryLookupRequest,
  DictionaryResultMessage,
  MessageType,
  StreamCompleteMessage,
  StreamStartedMessage
} from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('../../../../../presentation/webview/hooks/useVSCodeApi');
jest.mock('../../../../../presentation/webview/hooks/usePersistence');

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';

const streamStarted = (requestId: string): StreamStartedMessage => ({
  type: MessageType.STREAM_STARTED,
  source: 'extension.dictionary',
  payload: { requestId, domain: 'dictionary' },
  timestamp: 1
});

const streamComplete = (requestId: string, cancelled = false): StreamCompleteMessage => ({
  type: MessageType.STREAM_COMPLETE,
  source: 'extension.dictionary',
  payload: { requestId, domain: 'dictionary', content: '', cancelled },
  timestamp: 2
});

const dictionaryResult = (requestId: string, result: string, historyEntryId?: string): DictionaryResultMessage => ({
  type: MessageType.DICTIONARY_RESULT,
  source: 'extension.dictionary',
  payload: { requestId, result, toolName: 'dictionary_lookup', ...(historyEntryId ? { historyEntryId } : {}) },
  timestamp: 3
});

/**
 * Drive a standard lookup to its result the way the host does: the stream
 * starts, then completion and result arrive back to back in one act, before
 * React re-renders.
 */
const settleLookup = (hook: { current: UseDictionaryReturn }, requestId: string, result: string): void => {
  act(() => hook.current.handleStreamStarted(streamStarted(requestId)));
  act(() => {
    hook.current.handleStreamComplete(streamComplete(requestId));
    hook.current.handleDictionaryResult(dictionaryResult(requestId, result));
  });
};

describe('useDictionary - Type Contracts', () => {
  describe('Tripartite Interface Pattern', () => {
    it('should define State interface', () => {
      const state: DictionaryState = {
        result: '',
        toolName: undefined,
        lookupSubject: null,
        loading: false,
        word: '',
        context: '',
        includeEncyclopedia: true,
        includePalettes: true,
        wordEdited: false,
        sourceUri: '',
        relativePath: '',
        statusMessage: '',
        isFastGenerating: false,
        progress: undefined,
        lastFastGenerationMetadata: null,
        missingSections: '',
        tickerMessage: '',
        // Streaming state
        isStreaming: false,
        isBuffering: false,
        streamingContent: '',
        streamingChunkCount: 0,
        streamingElapsedMs: 0,
        streamingInitialLatencyMs: undefined,
        streamingChunksPerSecond: 0,
        currentRequestId: null
      };

      expect(state).toHaveProperty('result');
      expect(state).toHaveProperty('loading');
      expect(state).toHaveProperty('word');
      expect(state).toHaveProperty('context');
      expect(state).toHaveProperty('wordEdited');
      expect(state).toHaveProperty('sourceUri');
      expect(state).toHaveProperty('isFastGenerating');
      expect(state).toHaveProperty('progress');
      expect(state).toHaveProperty('tickerMessage');
      expect(state).toHaveProperty('isStreaming');
      expect(state).toHaveProperty('isBuffering');
      expect(state).toHaveProperty('streamingContent');
    });

    it('should define Actions interface', () => {
      const actions: DictionaryActions = {
        handleDictionaryResult: jest.fn(),
        handleStatusMessage: jest.fn(),
        setLoading: jest.fn(),
        setWord: jest.fn(),
        setContext: jest.fn(),
        setIncludeEncyclopedia: jest.fn(),
        setIncludePalettes: jest.fn(),
        setWordEdited: jest.fn(),
        setSource: jest.fn(),
        setLookupSubject: jest.fn(),
        restoreView: jest.fn(),
        clearResult: jest.fn(),
        handleClearTransientApiKeyWarning: jest.fn(),
        handleFastGenerateResult: jest.fn(),
        setFastGenerating: jest.fn(),
        // Streaming actions
        handleStreamStarted: jest.fn(),
        handleStreamChunk: jest.fn(),
        handleStreamComplete: jest.fn(),
        isAwaitedResult: jest.fn(),
        startStreaming: jest.fn(),
        cancelStreaming: jest.fn()
      };

      expect(typeof actions.handleDictionaryResult).toBe('function');
      expect(typeof actions.setWord).toBe('function');
      expect(typeof actions.clearResult).toBe('function');
      expect(typeof actions.setLookupSubject).toBe('function');
      expect(typeof actions.restoreView).toBe('function');
      expect(typeof actions.handleClearTransientApiKeyWarning).toBe('function');
      expect(typeof actions.handleFastGenerateResult).toBe('function');
      expect(typeof actions.setFastGenerating).toBe('function');
      expect(typeof actions.handleStreamStarted).toBe('function');
      expect(typeof actions.handleStreamChunk).toBe('function');
      expect(typeof actions.handleStreamComplete).toBe('function');
      expect(typeof actions.cancelStreaming).toBe('function');
    });

    it('should define Persistence interface', () => {
      const persistence: DictionaryPersistence = {
        utilitiesResult: '',
        dictionaryToolName: undefined,
        dictionaryWord: '',
        dictionaryContext: '',
        dictionaryIncludeEncyclopedia: true,
        dictionaryIncludePalettes: true,
        dictionaryWordEdited: false,
        dictionarySourceUri: '',
        dictionaryRelativePath: '',
        dictionaryStatusMessage: '',
        dictionaryLookupSubject: null
      };

      expect(persistence).toHaveProperty('utilitiesResult');
      expect(persistence).toHaveProperty('dictionaryWord');
      expect(persistence).toHaveProperty('dictionaryContext');
      expect(persistence).toHaveProperty('dictionaryToolName');
      expect(persistence).toHaveProperty('dictionaryLookupSubject');
    });
  });
});

describe('useDictionary - Encyclopedia Preference', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('includes the encyclopedia by default for existing dictionary users', () => {
    const { result } = renderHook(() => useDictionary());

    expect(result.current.includeEncyclopedia).toBe(true);
    expect(result.current.persistedState.dictionaryIncludeEncyclopedia).toBe(true);
  });

  it.each([false, true])('restores a saved encyclopedia preference of %s', (includeEncyclopedia) => {
    (usePersistedState as jest.Mock).mockReturnValue({
      dictionaryIncludeEncyclopedia: includeEncyclopedia
    });

    const { result } = renderHook(() => useDictionary());

    expect(result.current.includeEncyclopedia).toBe(includeEncyclopedia);
  });

  it('persists changes so the next webview restores the same choice', () => {
    const { result, unmount } = renderHook(() => useDictionary());

    act(() => result.current.setIncludeEncyclopedia(false));

    expect(result.current.includeEncyclopedia).toBe(false);
    const persistedState = result.current.persistedState;
    unmount();
    (usePersistedState as jest.Mock).mockReturnValue(persistedState);

    const restored = renderHook(() => useDictionary());
    expect(restored.result.current.includeEncyclopedia).toBe(false);
  });
});

describe('useDictionary - Chromatic Palettes Preference', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('includes palettes by default', () => {
    const { result } = renderHook(() => useDictionary());

    expect(result.current.includePalettes).toBe(true);
    expect(result.current.persistedState.dictionaryIncludePalettes).toBe(true);
  });

  it.each([false, true])('restores a saved palette preference of %s', (includePalettes) => {
    (usePersistedState as jest.Mock).mockReturnValue({
      dictionaryIncludePalettes: includePalettes
    });

    const { result } = renderHook(() => useDictionary());

    expect(result.current.includePalettes).toBe(includePalettes);
  });

  it('persists the palette choice independently of the encyclopedia choice', () => {
    const { result, unmount } = renderHook(() => useDictionary());

    act(() => result.current.setIncludePalettes(false));

    expect(result.current.includePalettes).toBe(false);
    expect(result.current.includeEncyclopedia).toBe(true);
    const persistedState = result.current.persistedState;
    unmount();
    (usePersistedState as jest.Mock).mockReturnValue(persistedState);

    const restored = renderHook(() => useDictionary());
    expect(restored.result.current.includePalettes).toBe(false);
    expect(restored.result.current.includeEncyclopedia).toBe(true);
  });
});

describe('useDictionary - Transient Warning Persistence', () => {
  let mockVSCode: ReturnType<typeof createMockVSCode>;

  beforeEach(() => {
    mockVSCode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(mockVSCode);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('does not seed or persist a stale API-key warning as a dictionary result', () => {
    (usePersistedState as jest.Mock).mockReturnValue({
      utilitiesResult: `${API_KEY_NOT_CONFIGURED_HEADING}\n\nAdd your key to look up words.`,
      dictionaryToolName: 'dictionary_lookup'
    });

    const { result } = renderHook(() => useDictionary());

    expect(result.current.result).toBe('');
    expect(result.current.persistedState.utilitiesResult).toBe('');
    expect(result.current.persistedState.dictionaryToolName).toBe('dictionary_lookup');
  });

  it('persists ordinary dictionary results', () => {
    (usePersistedState as jest.Mock).mockReturnValue({
      utilitiesResult: 'A real dictionary result.'
    });

    const { result } = renderHook(() => useDictionary());

    expect(result.current.result).toBe('A real dictionary result.');
    expect(result.current.persistedState.utilitiesResult).toBe('A real dictionary result.');
  });

  it('clears a live API-key warning without clearing ordinary dictionary output', () => {
    (usePersistedState as jest.Mock).mockReturnValue({});

    const { result } = renderHook(() => useDictionary());
    const clearMessage: ClearTransientApiKeyWarningMessage = {
      type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
      source: 'extension.handler',
      payload: {},
      timestamp: 123
    };

    settleLookup(result, 'dict-1', `${API_KEY_NOT_CONFIGURED_HEADING}\n\nAdd your key to look up words.`);
    act(() => result.current.handleClearTransientApiKeyWarning(clearMessage));
    expect(result.current.result).toBe('');

    settleLookup(result, 'dict-2', 'Real dictionary output.');
    act(() => result.current.handleClearTransientApiKeyWarning(clearMessage));
    expect(result.current.result).toBe('Real dictionary output.');
  });
});

describe('useDictionary - Streaming Cancellation', () => {
  let mockVSCode: ReturnType<typeof createMockVSCode>;

  beforeEach(() => {
    mockVSCode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(mockVSCode);
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('preserves streamed dictionary content when cancelling', () => {
    const { result } = renderHook(() => useDictionary());

    act(() => result.current.startStreaming('dict-1'));
    act(() => result.current.handleStreamChunk({
      type: MessageType.STREAM_CHUNK,
      source: 'extension.test',
      payload: { domain: 'dictionary', requestId: 'dict-1', token: 'partial ' },
      timestamp: Date.now()
    }));
    act(() => result.current.handleStreamChunk({
      type: MessageType.STREAM_CHUNK,
      source: 'extension.test',
      payload: { domain: 'dictionary', requestId: 'dict-1', token: 'definition' },
      timestamp: Date.now()
    }));

    act(() => result.current.cancelStreaming());

    expect(result.current.result).toBe('partial definition');
    expect(result.current.loading).toBe(false);
    expect(result.current.isStreaming).toBe(false);
  });

  it('keeps the result empty when cancelling before any dictionary chunks arrive', () => {
    const { result } = renderHook(() => useDictionary());

    settleLookup(result, 'dict-1', 'Previous dictionary output.');
    expect(result.current.result).toBe('Previous dictionary output.');

    act(() => result.current.startStreaming('dict-2'));
    act(() => result.current.cancelStreaming());

    expect(result.current.result).toBe('');
    expect(result.current.loading).toBe(false);
    expect(result.current.isStreaming).toBe(false);
  });
});

describe('useDictionary - Restoring a history view', () => {
  const subject: DictionaryLookupRequest = {
    word: 'petrichor',
    context: 'Rain on hot stone.',
    includeEncyclopedia: false,
    includePalettes: true,
    mode: 'fast',
    sourceUri: 'file:///novel/ch1.md',
    relativePath: 'ch1.md'
  };
  const view: DictionaryView = {
    word: 'petrichor',
    context: 'Rain on hot stone.',
    includeEncyclopedia: false,
    includePalettes: true,
    sourceUri: 'file:///novel/ch1.md',
    relativePath: 'ch1.md',
    result: '# petrichor\n\nThe smell of rain.',
    toolName: 'dictionary_fast_generate',
    lookupSubject: subject
  };

  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('starts with no lookup subject', () => {
    const { result } = renderHook(() => useDictionary());

    expect(result.current.lookupSubject).toBeNull();
    expect(result.current.persistedState.dictionaryLookupSubject).toBeNull();
  });

  it('restoreView sets every view field, marks the word edited, and clears the status line', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStatusMessage({
      type: MessageType.STATUS,
      source: 'extension.dictionary',
      payload: { message: 'Looking up…' },
      timestamp: 1
    }));

    act(() => result.current.restoreView(view));

    expect(result.current.word).toBe(view.word);
    expect(result.current.context).toBe(view.context);
    expect(result.current.includeEncyclopedia).toBe(false);
    expect(result.current.includePalettes).toBe(true);
    expect(result.current.sourceUri).toBe(view.sourceUri);
    expect(result.current.relativePath).toBe(view.relativePath);
    expect(result.current.result).toBe(view.result);
    expect(result.current.toolName).toBe(view.toolName);
    expect(result.current.lookupSubject).toEqual(subject);
    expect(result.current.wordEdited).toBe(true);
    expect(result.current.statusMessage).toBe('');
  });

  it('restoreView leaves loading, streaming, and fast generation untouched', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.setFastGenerating(true));
    act(() => result.current.startStreaming('dict-9'));

    act(() => result.current.restoreView(view));

    expect(result.current.loading).toBe(true);
    expect(result.current.isFastGenerating).toBe(true);
    expect(result.current.isStreaming).toBe(true);
    expect(result.current.currentRequestId).toBe('dict-9');
  });

  it('persists the lookup subject so Copy and Save still name it after a reload', () => {
    const { result, unmount } = renderHook(() => useDictionary());

    act(() => result.current.setLookupSubject(subject));

    expect(result.current.persistedState.dictionaryLookupSubject).toEqual(subject);
    const persistedState = result.current.persistedState;
    unmount();
    (usePersistedState as jest.Mock).mockReturnValue(persistedState);

    const restored = renderHook(() => useDictionary());
    expect(restored.result.current.lookupSubject).toEqual(subject);
  });
});

/**
 * Astra F-01 and F-02: a final result applies only to the lookup it settles.
 * The host replays its cached result whenever the sidebar is shown again,
 * whatever the outcome, and a cancelled or superseded lookup's result can
 * still arrive. Neither may replace a newer or restored view.
 */
describe('useDictionary - result ownership', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
    (usePersistedState as jest.Mock).mockReturnValue({});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const umbra: DictionaryView = {
    word: 'umbra',
    context: '',
    includeEncyclopedia: true,
    includePalettes: true,
    sourceUri: '',
    relativePath: '',
    result: '# umbra',
    toolName: 'dictionary_lookup',
    lookupSubject: { word: 'umbra', context: '', includeEncyclopedia: true, includePalettes: true, mode: 'standard' }
  };

  it('stays loading after a completed stream until that stream\'s result settles it', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStreamStarted(streamStarted('dict-1')));

    act(() => result.current.handleStreamComplete(streamComplete('dict-1')));

    expect(result.current.isStreaming).toBe(false);
    expect(result.current.loading).toBe(true);
    expect(result.current.isAwaitedResult(dictionaryResult('dict-1', '# first'))).toBe(true);

    act(() => result.current.handleDictionaryResult(dictionaryResult('dict-1', '# first')));

    expect(result.current.loading).toBe(false);
    expect(result.current.result).toBe('# first');
  });

  it('ignores a result for a lookup it is not awaiting, then applies its own', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStreamStarted(streamStarted('dict-2')));
    act(() => result.current.handleStreamComplete(streamComplete('dict-2')));

    act(() => result.current.handleDictionaryResult(dictionaryResult('dict-1', '# superseded')));
    expect(result.current.result).toBe('');
    expect(result.current.loading).toBe(true);

    act(() => result.current.handleDictionaryResult(dictionaryResult('dict-2', '# current')));
    expect(result.current.result).toBe('# current');
    expect(result.current.loading).toBe(false);
  });

  it.each([
    ['a failed lookup', 'Error: provider unavailable'],
    ['an unconfigured lookup', `${API_KEY_NOT_CONFIGURED_HEADING}\n\nAdd your key.`],
    ['a recorded lookup', '# newest entry']
  ])('ignores a replay of %s after a history entry was restored', (_label, content) => {
    const { result } = renderHook(() => useDictionary());
    settleLookup(result, 'dict-1', content);
    expect(result.current.result).toBe(content);

    act(() => result.current.restoreView(umbra));
    act(() => result.current.handleDictionaryResult(dictionaryResult('dict-1', content)));

    expect(result.current.result).toBe('# umbra');
    expect(result.current.lookupSubject?.word).toBe('umbra');
  });

  it('releases a cancelled completion at once and awaits nothing', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStreamStarted(streamStarted('dict-1')));

    act(() => result.current.handleStreamComplete(streamComplete('dict-1', true)));

    expect(result.current.loading).toBe(false);
    expect(result.current.isAwaitedResult(dictionaryResult('dict-1', '# late'))).toBe(false);
  });

  it('ignores the late completion and result of a lookup it cancelled', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStreamStarted(streamStarted('dict-1')));
    act(() => result.current.handleStreamChunk({
      type: MessageType.STREAM_CHUNK,
      source: 'extension.dictionary',
      payload: { domain: 'dictionary', requestId: 'dict-1', token: 'partial' },
      timestamp: 1
    }));
    act(() => result.current.cancelStreaming());

    // The provider had already finished: the host completes the stream normally.
    act(() => {
      result.current.handleStreamComplete(streamComplete('dict-1'));
      result.current.handleDictionaryResult(dictionaryResult('dict-1', '# full entry'));
    });

    expect(result.current.result).toBe('partial');
    expect(result.current.loading).toBe(false);
  });

  it('lets a new stream supersede a result still awaited', () => {
    const { result } = renderHook(() => useDictionary());
    act(() => result.current.handleStreamStarted(streamStarted('dict-1')));
    act(() => result.current.handleStreamComplete(streamComplete('dict-1')));

    act(() => result.current.handleStreamStarted(streamStarted('dict-2')));

    expect(result.current.isAwaitedResult(dictionaryResult('dict-1', '# old'))).toBe(false);
  });
});
