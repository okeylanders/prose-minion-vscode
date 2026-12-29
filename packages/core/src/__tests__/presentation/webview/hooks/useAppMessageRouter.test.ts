/**
 * Characterization test for the App message-router map.
 *
 * Pins the full set of routes (so a dropped/renamed route fails loudly) plus a
 * few representative delegations — the domain/source-routed ones (STREAM_CHUNK,
 * STATUS, ERROR) are where a refactor is most likely to go wrong. Pure function,
 * no React render needed.
 */

import { buildAppMessageRoutes, AppMessageRouterDeps } from '@hooks/useAppMessageRouter';
import { noteScopeSourceRequest, resetScopeSourceRequests } from '@utils/scopeSourceRequests';
import { MessageType } from '@shared/types';

// The exact routes App wires. Update this list ONLY when intentionally adding
// or removing a route — an accidental drop should fail the first test.
const EXPECTED_ROUTES: MessageType[] = [
  MessageType.RECENT_WORKSHOP_SESSIONS_RESULT,
  MessageType.UNSAVED_WORKSHOP_SESSIONS_RESULT,
  MessageType.SELECTION_UPDATED,
  MessageType.SELECTION_DATA,
  MessageType.ASSISTANT_EXCERPT_FILE_REPLY,
  MessageType.SAVED_REPORTS_REPLY,
  MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT,
  MessageType.ANALYSIS_RESULT,
  MessageType.ANALYSIS_REPORT_NOT_SAVED,
  MessageType.METRICS_RESULT,
  MessageType.CADENCE_SCANSION_STARTED,
  MessageType.CADENCE_SOURCE,
  MessageType.CADENCE_MEASURE_RESULT,
  MessageType.CADENCE_ACTION_RESULT,
  MessageType.CADENCE_LISTEN_ESTIMATE,
  MessageType.CADENCE_LISTEN_PROGRESS,
  MessageType.CADENCE_LISTEN_RESULT, MessageType.READ_ALOUD_MODELS, MessageType.READ_ALOUD_VOICES, MessageType.READ_ALOUD_CHOSEN, MessageType.READ_ALOUD_SAMPLE_RESULT,
  MessageType.READ_ALOUD_ESTIMATE, MessageType.READ_ALOUD_FOUND,
  MessageType.READ_ALOUD_RESULT, MessageType.READ_ALOUD_PROGRESS, MessageType.READ_ALOUD_COST, MessageType.READ_ALOUD_AUDIO_STATE,
  MessageType.SEARCH_RESULT,
  MessageType.CATEGORY_SEARCH_RESULT,
  MessageType.PASSAGE_SEARCH_PLAN,
  MessageType.PASSAGE_SEARCH_PROGRESS,
  MessageType.PASSAGE_SEARCH_RESULT,
  MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN,
  MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT,
  MessageType.PASSAGE_SEARCH_REPORT_RESULT,
  MessageType.DICTIONARY_RESULT,
  MessageType.FAST_GENERATE_DICTIONARY_RESULT,
  MessageType.DICTIONARY_HISTORY,
  MessageType.DICTIONARY_HISTORY_ENTRY,
  MessageType.DICTIONARY_HISTORY_SEARCH_RESULT,
  MessageType.CONTEXT_PATHS_SUGGESTION,
  MessageType.CONTEXT_PATHS_APPLIED,
  MessageType.CONTEXT_PATHS_STATUS,
  MessageType.STREAM_STARTED,
  MessageType.STREAM_CHUNK,
  MessageType.STREAM_COMPLETE,
  MessageType.CONTEXT_RESULT,
  MessageType.ACTIVE_FILE,
  MessageType.MANUSCRIPT_GLOBS,
  MessageType.CHAPTER_GLOBS,
  MessageType.STATUS,
  MessageType.SETTINGS_DATA,
  MessageType.API_KEY_STATUS,
  MessageType.MODEL_DATA,
  MessageType.PUBLISHING_STANDARDS_DATA,
  MessageType.OPEN_SETTINGS,
  MessageType.OPEN_SETTINGS_TOGGLE,
  MessageType.TOKEN_USAGE_UPDATE,
  MessageType.ACCOUNT_BALANCE_DATA,
  MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
  MessageType.COPY_RESULT_SUCCESS,
  MessageType.SAVE_RESULT_SUCCESS,
  MessageType.ERROR,
];

const makeDeps = () => {
  const deps = {
    analysis: {
      handleAnalysisResult: jest.fn(), handleStreamStarted: jest.fn(), handleStreamChunk: jest.fn(),
      handleStreamComplete: jest.fn(), handleStatusMessage: jest.fn(), setLoading: jest.fn(),
      handleClearTransientApiKeyWarning: jest.fn(),
    },
    cadence: { handleSource: jest.fn(), handleMeasureResult: jest.fn(), handleActionResult: jest.fn(),
      handleListenEstimate: jest.fn(), handleListenProgress: jest.fn(), handleListenResult: jest.fn(),
      readAloud: { handleEstimate: jest.fn(), handleFound: jest.fn(), handleResult: jest.fn(), handleProgress: jest.fn(), handleCost: jest.fn(), handleAudioState: jest.fn(),
        voices: { handleModels: jest.fn(), handleVoices: jest.fn(), handleChosen: jest.fn(), handleSample: jest.fn() } } },
    metrics: {
      handleMetricsResult: jest.fn(), handleActiveFile: jest.fn(), handleManuscriptGlobs: jest.fn(),
      handleChapterGlobs: jest.fn(), setLoadingForTool: jest.fn(),
    },
    dictionary: {
      handleDictionaryResult: jest.fn(), isAwaitedResult: jest.fn(() => true), handleFastGenerateResult: jest.fn(), handleStreamStarted: jest.fn(),
      handleStreamChunk: jest.fn(), handleStreamComplete: jest.fn(), handleStatusMessage: jest.fn(),
      handleClearTransientApiKeyWarning: jest.fn(), setLoading: jest.fn(), setFastGenerating: jest.fn(),
    },
    dictionaryHistory: {
      handleHistory: jest.fn(), handleHistoryEntry: jest.fn(), followRecordedEntry: jest.fn(),
      handleHistorySearchResult: jest.fn(),
    },
    context: {
      handleStreamStarted: jest.fn(), handleStreamChunk: jest.fn(), handleStreamComplete: jest.fn(),
      handleContextResult: jest.fn(), setContextText: jest.fn(), setLoading: jest.fn(), loadingRef: { current: false },
      handleClearTransientApiKeyWarning: jest.fn(),
    },
    search: {
      handleSearchResult: jest.fn(), handleCategorySearchResult: jest.fn(), handleStatusMessage: jest.fn(),
      setLoading: jest.fn(), setCategorySearchLoading: jest.fn(), setLoadingForSubtool: jest.fn(),
    },
    passageSearch: {
      handlePlan: jest.fn(), handleProgress: jest.fn(), handleResult: jest.fn(),
      handleOrganizePlan: jest.fn(), handleOpenInstanceResult: jest.fn(), handleReportResult: jest.fn(),
      takeScopeSource: jest.fn(() => false), abandonScopeSource: jest.fn(),
    },
    settings: { handleSettingsData: jest.fn(), handleApiKeyStatus: jest.fn(), handleSupportCopySuccess: jest.fn(), handleSupportCopyError: jest.fn(), open: jest.fn(), toggle: jest.fn() },
    savedReports: { handleReply: jest.fn(), handleExported: jest.fn(), handleExportError: jest.fn() },
    selection: { handleSelectionUpdated: jest.fn(), handleSelectionData: jest.fn(), filePicker: {handleReply: jest.fn()} },
    publishingSettings: { handlePublishingStandardsData: jest.fn() },
    wordSearchSettings: { handleSettingsData: jest.fn() },
    wordFrequencySettings: { handleSettingsData: jest.fn() },
    tokensSettings: { handleSettingsData: jest.fn(), handleModelData: jest.fn() },
    themeSettings: { handleSettingsData: jest.fn() },
    tokenTracking: { handleTokenUsageUpdate: jest.fn() },
    contextPathsSettings: { handleSettingsData: jest.fn() },
    recentSessions: { receive: jest.fn() }, unsavedSessions: { receive: jest.fn() },
    contextPathsSuggestion: { handleSuggestion: jest.fn(), handleApplied: jest.fn(), handleStatus: jest.fn() },
    modelsSettings: { handleSettingsData: jest.fn(), handleModelData: jest.fn() },
    accountBalance: { handleAccountBalanceData: jest.fn() },
    setActiveTab: jest.fn(),
    setError: jest.fn(),
  } as unknown as AppMessageRouterDeps;
  return deps;
};

describe('buildAppMessageRoutes', () => {
  it('wires exactly the expected route set', () => {
    const routes = buildAppMessageRoutes(makeDeps());
    expect(Object.keys(routes).sort()).toEqual([...EXPECTED_ROUTES].sort());
  });

  it.each([
    [MessageType.CADENCE_SOURCE, 'handleSource'],
    [MessageType.CADENCE_MEASURE_RESULT, 'handleMeasureResult'],
    [MessageType.CADENCE_ACTION_RESULT, 'handleActionResult'],
    [MessageType.CADENCE_LISTEN_ESTIMATE, 'handleListenEstimate'],
    [MessageType.CADENCE_LISTEN_PROGRESS, 'handleListenProgress'],
    [MessageType.CADENCE_LISTEN_RESULT, 'handleListenResult'],
  ] as const)('delivers %s to the Cadence hook', (type, handler) => {
    const deps = makeDeps();
    const message = { type, payload: { requestId: 'pending' } };
    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.cadence[handler]).toHaveBeenCalledWith(message);
  });

  it.each([
    [MessageType.READ_ALOUD_ESTIMATE, 'handleEstimate'], [MessageType.READ_ALOUD_FOUND, 'handleFound'],
    [MessageType.READ_ALOUD_RESULT, 'handleResult'], [MessageType.READ_ALOUD_PROGRESS, 'handleProgress'], [MessageType.READ_ALOUD_COST, 'handleCost'], [MessageType.READ_ALOUD_AUDIO_STATE, 'handleAudioState']
  ] as const)('delivers %s to Read aloud', (type, handler) => {
    const deps = makeDeps();
    const message = { type, payload: { requestId: 'pending' } };
    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.cadence.readAloud[handler]).toHaveBeenCalledWith(message);
  });

  it.each([
    [MessageType.READ_ALOUD_MODELS, 'handleModels'], [MessageType.READ_ALOUD_VOICES, 'handleVoices'],
    [MessageType.READ_ALOUD_CHOSEN, 'handleChosen'], [MessageType.READ_ALOUD_SAMPLE_RESULT, 'handleSample']
  ] as const)('delivers %s to the voice browsers', (type, handler) => {
    const deps = makeDeps();
    const message = { type, payload: { requestId: 'pending' } };
    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.cadence.readAloud.voices[handler]).toHaveBeenCalledWith(message);
  });

  it('delivers a correlated whole-file reply to the Assistant picker', () => {
    const deps = makeDeps();
    const message = { type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY, source: 'extension.ui',
      timestamp: 1, payload: {requestId: 'pending', kind: 'cancelled'} } as const;
    buildAppMessageRoutes(deps)[MessageType.ASSISTANT_EXCERPT_FILE_REPLY]!(message);
    expect(deps.selection.filePicker.handleReply).toHaveBeenCalledWith(message);
  });

  it('delivers saved report replies to the current sidebar controller', () => {
    const deps = makeDeps();
    const message = { type: MessageType.SAVED_REPORTS_REPLY, source: 'extension.analysis', timestamp: 1,
      payload: { requestId: 'report-1', kind: 'unavailable' } } as const;
    buildAppMessageRoutes(deps)[MessageType.SAVED_REPORTS_REPLY]!(message);
    expect(deps.savedReports?.handleReply).toHaveBeenCalledWith(message);
  });

  it('tells an opened saved report what became of its Copy or Save, and Settings too', () => {
    const deps = makeDeps();
    const routes = buildAppMessageRoutes(deps);
    const copied = { type: MessageType.COPY_RESULT_SUCCESS, payload: { toolName: 'writing_tools_fresh' } } as never;
    const saved = { type: MessageType.SAVE_RESULT_SUCCESS, payload: { toolName: 'writing_tools_fresh', filePath: 'a.md' } } as never;
    const failed = { type: MessageType.ERROR, payload: { source: 'file_ops.save', message: 'Failed to save result' } } as never;
    routes[MessageType.COPY_RESULT_SUCCESS]!(copied);
    routes[MessageType.SAVE_RESULT_SUCCESS]!(saved);
    routes[MessageType.ERROR]!(failed);
    expect(deps.savedReports?.handleExported).toHaveBeenNthCalledWith(1, copied);
    expect(deps.savedReports?.handleExported).toHaveBeenNthCalledWith(2, saved);
    expect(deps.savedReports?.handleExportError).toHaveBeenCalledWith(failed);
    expect(deps.settings.handleSupportCopySuccess).toHaveBeenCalledWith(copied);
    expect(deps.setError).toHaveBeenCalledWith('Failed to save result');
  });

  it('ANALYSIS_RESULT delegates to analysis and clears the error', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.ANALYSIS_RESULT]!({ type: MessageType.ANALYSIS_RESULT, payload: {} } as never);
    expect(deps.analysis.handleAnalysisResult).toHaveBeenCalled();
    expect(deps.setError).toHaveBeenCalledWith('');
  });

  it('SETTINGS_DATA fans out to all seven settings consumers', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.SETTINGS_DATA]!({ type: MessageType.SETTINGS_DATA, payload: { settings: {} } } as never);
    expect(deps.settings.handleSettingsData).toHaveBeenCalled();
    expect(deps.wordSearchSettings.handleSettingsData).toHaveBeenCalled();
    expect(deps.wordFrequencySettings.handleSettingsData).toHaveBeenCalled();
    expect(deps.tokensSettings.handleSettingsData).toHaveBeenCalled();
    expect(deps.contextPathsSettings.handleSettingsData).toHaveBeenCalled();
    expect(deps.modelsSettings.handleSettingsData).toHaveBeenCalled();
    expect(deps.themeSettings.handleSettingsData).toHaveBeenCalled();
  });

  it('STREAM_CHUNK routes to the named domain only', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.STREAM_CHUNK]!({ payload: { domain: 'context' } } as never);
    expect(deps.context.handleStreamChunk).toHaveBeenCalled();
    expect(deps.analysis.handleStreamChunk).not.toHaveBeenCalled();
    expect(deps.dictionary.handleStreamChunk).not.toHaveBeenCalled();
  });

  it('CLEAR_TRANSIENT_API_KEY_WARNING fans out to AI result domains', () => {
    const deps = makeDeps();
    const message = {
      type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
      source: 'extension.handler',
      payload: {},
      timestamp: 123
    };

    buildAppMessageRoutes(deps)[MessageType.CLEAR_TRANSIENT_API_KEY_WARNING]!(message as never);

    expect(deps.analysis.handleClearTransientApiKeyWarning).toHaveBeenCalledWith(message);
    expect(deps.dictionary.handleClearTransientApiKeyWarning).toHaveBeenCalledWith(message);
    expect(deps.context.handleClearTransientApiKeyWarning).toHaveBeenCalledWith(message);
  });

  // STATUS is source-routed (the docblock above names it a top refactor-risk spot):
  // it dispatches to a different domain handler per `message.source`, with an
  // analysis fallback for backward compatibility. Pin the dispatch, not just the route.
  it('STATUS routes to the dictionary domain for source extension.dictionary', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.STATUS]!(
      { type: MessageType.STATUS, source: 'extension.dictionary', payload: {} } as never
    );
    expect(deps.dictionary.handleStatusMessage).toHaveBeenCalled();
    expect(deps.analysis.handleStatusMessage).not.toHaveBeenCalled();
    expect(deps.search.handleStatusMessage).not.toHaveBeenCalled();
  });

  it('STATUS routes to the search domain for source extension.search', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.STATUS]!(
      { type: MessageType.STATUS, source: 'extension.search', payload: {} } as never
    );
    expect(deps.search.handleStatusMessage).toHaveBeenCalled();
    expect(deps.dictionary.handleStatusMessage).not.toHaveBeenCalled();
    expect(deps.analysis.handleStatusMessage).not.toHaveBeenCalled();
  });

  it('STATUS falls back to the analysis domain for an unrecognized source', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.STATUS]!(
      { type: MessageType.STATUS, source: 'extension.somethingElse', payload: {} } as never
    );
    expect(deps.analysis.handleStatusMessage).toHaveBeenCalled();
    expect(deps.dictionary.handleStatusMessage).not.toHaveBeenCalled();
    expect(deps.search.handleStatusMessage).not.toHaveBeenCalled();
  });

  it('routes the dictionary history list and entry replies to the history hook', () => {
    const deps = makeDeps();
    const routes = buildAppMessageRoutes(deps);
    const list = { type: MessageType.DICTIONARY_HISTORY, payload: { entries: [] } };
    const entry = { type: MessageType.DICTIONARY_HISTORY_ENTRY, payload: { status: 'missing', id: 'h1' } };

    routes[MessageType.DICTIONARY_HISTORY]!(list as never);
    routes[MessageType.DICTIONARY_HISTORY_ENTRY]!(entry as never);

    expect(deps.dictionaryHistory.handleHistory).toHaveBeenCalledWith(list);
    expect(deps.dictionaryHistory.handleHistoryEntry).toHaveBeenCalledWith(entry);
  });

  it('routes a definitions search answer to the history hook', () => {
    const deps = makeDeps();
    const routes = buildAppMessageRoutes(deps);
    const answer = {
      type: MessageType.DICTIONARY_HISTORY_SEARCH_RESULT,
      payload: { requestId: 'dhs-alice:1', status: 'found', matches: [] }
    };

    routes[MessageType.DICTIONARY_HISTORY_SEARCH_RESULT]!(answer as never);

    expect(deps.dictionaryHistory.handleHistorySearchResult).toHaveBeenCalledWith(answer);
  });

  it.each([
    [MessageType.PASSAGE_SEARCH_PLAN, 'handlePlan'],
    [MessageType.PASSAGE_SEARCH_PROGRESS, 'handleProgress'],
    [MessageType.PASSAGE_SEARCH_RESULT, 'handleResult'],
    [MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN, 'handleOrganizePlan'],
    [MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT, 'handleOpenInstanceResult'],
    [MessageType.PASSAGE_SEARCH_REPORT_RESULT, 'handleReportResult']
  ] as const)('%s goes to the Passage Search hook', (type, handler) => {
    const deps = makeDeps();
    const message = { type, payload: { requestId: 'ps-alice:1' } };

    buildAppMessageRoutes(deps)[type]!(message as never);

    expect(deps.passageSearch[handler]).toHaveBeenCalledWith(message);
  });

  it.each([
    [MessageType.ACTIVE_FILE, 'handleActiveFile', 'activeFile'],
    [MessageType.MANUSCRIPT_GLOBS, 'handleManuscriptGlobs', 'manuscript'],
    [MessageType.CHAPTER_GLOBS, 'handleChapterGlobs', 'chapters']
  ] as const)('%s goes to the scope box that asked: Passage Search\'s by ticket, any other to the shared Metrics field', (type, handler, kind) => {
    resetScopeSourceRequests();
    const deps = makeDeps();
    const message = { type, payload: {} };

    // No request noted: where it went before the ledger.
    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.metrics[handler]).toHaveBeenCalledTimes(1);

    noteScopeSourceRequest(kind, 'webview.search.category');
    const ticket = noteScopeSourceRequest(kind, 'webview.search.passage');
    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.metrics[handler]).toHaveBeenCalledTimes(2);
    expect(deps.passageSearch.takeScopeSource).not.toHaveBeenCalled();

    buildAppMessageRoutes(deps)[type]!(message as never);
    expect(deps.passageSearch.takeScopeSource).toHaveBeenCalledWith(message, ticket);
    expect(deps.metrics[handler]).toHaveBeenCalledTimes(2);
  });

  it.each([
    [MessageType.DICTIONARY_RESULT, 'handleDictionaryResult'],
    [MessageType.FAST_GENERATE_DICTIONARY_RESULT, 'handleFastGenerateResult']
  ] as const)('%s shows the result and follows the entry it was recorded as', (type, handler) => {
    const deps = makeDeps();
    const message = { type, payload: { result: 'entry', historyEntryId: 'h7' } };

    buildAppMessageRoutes(deps)[type]!(message as never);

    expect(deps.dictionary[handler]).toHaveBeenCalledWith(message);
    expect(deps.dictionaryHistory.followRecordedEntry).toHaveBeenCalledWith('h7');
    expect(deps.setError).toHaveBeenCalledWith('');
  });

  it('follows an unrecorded result as live (no history id)', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.DICTIONARY_RESULT]!(
      { type: MessageType.DICTIONARY_RESULT, payload: { result: 'Error: boom' } } as never
    );

    expect(deps.dictionary.handleDictionaryResult).toHaveBeenCalled();
    expect(deps.dictionaryHistory.followRecordedEntry).toHaveBeenCalledWith(undefined);
  });

  it('ignores a DICTIONARY_RESULT that does not settle the awaited lookup (replay, superseded, cancelled)', () => {
    const deps = makeDeps();
    (deps.dictionary.isAwaitedResult as jest.Mock).mockReturnValue(false);

    buildAppMessageRoutes(deps)[MessageType.DICTIONARY_RESULT]!(
      { type: MessageType.DICTIONARY_RESULT, payload: { requestId: 'dict-old', result: 'Error: boom' } } as never
    );

    expect(deps.dictionary.handleDictionaryResult).not.toHaveBeenCalled();
    expect(deps.dictionaryHistory.followRecordedEntry).not.toHaveBeenCalled();
    expect(deps.setError).not.toHaveBeenCalled();
  });

  it('ERROR sets the message and clears only the erroring domain', () => {
    const deps = makeDeps();
    buildAppMessageRoutes(deps)[MessageType.ERROR]!({ payload: { source: 'dictionary', message: 'boom' } } as never);
    expect(deps.setError).toHaveBeenCalledWith('boom');
    expect(deps.dictionary.setLoading).toHaveBeenCalledWith(false);
    expect(deps.dictionary.setFastGenerating).toHaveBeenCalledWith(false);
    expect(deps.analysis.setLoading).not.toHaveBeenCalled();
    expect(deps.passageSearch.abandonScopeSource).not.toHaveBeenCalled();
  });

  it.each([
    ['sources.active_file', 'activeFile'],
    ['sources.manuscript_globs', 'manuscript'],
    ['sources.chapter_globs', 'chapters']
  ] as const)('ERROR from %s settles the fill request it answers, and tells Passage Search only of its own', (source, kind) => {
    resetScopeSourceRequests();
    const deps = makeDeps();
    const fail = () => buildAppMessageRoutes(deps)[MessageType.ERROR]!({ payload: { source, message: 'Failed to get active file' } } as never);

    noteScopeSourceRequest(kind, 'webview.metrics.tab');
    const ticket = noteScopeSourceRequest(kind, 'webview.search.passage');
    fail();
    expect(deps.passageSearch.abandonScopeSource).not.toHaveBeenCalled();
    expect(deps.setError).toHaveBeenCalledWith('Failed to get active file');
    fail();
    expect(deps.passageSearch.abandonScopeSource).toHaveBeenCalledWith(ticket);
    fail();
    expect(deps.passageSearch.abandonScopeSource).toHaveBeenCalledTimes(1);
  });
});
