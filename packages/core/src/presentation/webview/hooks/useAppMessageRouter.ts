/**
 * useAppMessageRouter — the App's extension→webview message switchboard.
 *
 * Lifted verbatim out of App.tsx, where it was a ~140-line inline
 * `useMessageRouter({ ... })` literal — the single biggest block in the file.
 *
 * `buildAppMessageRoutes` is a PURE function of the App's domain hooks + the two
 * UI setters, so the routing table is unit-testable without rendering App (see
 * useAppMessageRouter.test.ts). Behavior is unchanged: App now calls
 * `useAppMessageRouter(deps)` instead of inlining the same object literal, and
 * the underlying `useMessageRouter` still keeps the listener stable via a ref.
 */

import * as React from 'react';
import { MessageType, TabId } from '@shared/types';
import { useMessageRouter, MessageHandlerMap } from './useMessageRouter';

import type { RecentWorkshopSessions, UnsavedWorkshopSessions } from './domain/useWorkshopSessions';
import type { SavedReportsController } from './domain/useSavedReports';
import { UseAnalysisReturn } from './domain/useAnalysis';
import type { UseCadenceReturn } from './domain/useCadence';
import type { UseScansionReportReturn } from './domain/useScansionReport';
import { UseMetricsReturn } from './domain/useMetrics';
import { UseDictionaryReturn } from './domain/useDictionary';
import { UseDictionaryHistoryReturn } from './domain/useDictionaryHistory';
import { UseContextReturn } from './domain/useContext';
import { UseSearchReturn } from './domain/useSearch';
import { PASSAGE_SEARCH_SOURCE, UsePassageSearchReturn } from './domain/usePassageSearch';
import { scopeSourceKindOfError, settleScopeSourceRequest } from '@utils/scopeSourceRequests';
import { UseSettingsReturn } from './domain/useSettings';
import { UseSelectionReturn } from './domain/useSelection';
import { UsePublishingSettingsReturn } from './domain/usePublishingSettings';
import { UseWordSearchSettingsReturn } from './domain/useWordSearchSettings';
import { UseWordFrequencySettingsReturn } from './domain/useWordFrequencySettings';
import { UseTokensSettingsReturn } from './domain/useTokensSettings';
import { UseThemeSettingsReturn } from './domain/useThemeSettings';
import { UseTokenTrackingReturn } from './domain/useTokenTracking';
import { UseContextPathsSettingsReturn } from './domain/useContextPathsSettings';
import { UseContextPathsSuggestionReturn } from './domain/useContextPathsSuggestion';
import { UseModelsSettingsReturn } from './domain/useModelsSettings';
import { UseAccountBalanceReturn } from './domain/useAccountBalance';

/** Everything the route map closes over: the domain hooks + the two UI setters. */
export interface AppMessageRouterDeps {
  analysis: UseAnalysisReturn;
  savedReports?: Pick<SavedReportsController, 'handleReply' | 'handleExported' | 'handleExportError'>;
  recentSessions: RecentWorkshopSessions;
  unsavedSessions: UnsavedWorkshopSessions;
  metrics: UseMetricsReturn;
  cadence: UseCadenceReturn;
  /** The Cadence tab's Scansion Report; absent in surfaces without it. */
  scansion?: Pick<UseScansionReportReturn, 'handleStarted'>;
  dictionary: UseDictionaryReturn;
  dictionaryHistory: UseDictionaryHistoryReturn;
  context: UseContextReturn;
  search: UseSearchReturn;
  passageSearch: UsePassageSearchReturn;
  settings: UseSettingsReturn;
  selection: UseSelectionReturn;
  publishingSettings: UsePublishingSettingsReturn;
  wordSearchSettings: UseWordSearchSettingsReturn;
  wordFrequencySettings: UseWordFrequencySettingsReturn;
  tokensSettings: UseTokensSettingsReturn;
  themeSettings: UseThemeSettingsReturn;
  tokenTracking: UseTokenTrackingReturn;
  contextPathsSettings: UseContextPathsSettingsReturn;
  contextPathsSuggestion: UseContextPathsSuggestionReturn;
  modelsSettings: UseModelsSettingsReturn;
  accountBalance: UseAccountBalanceReturn;
  setActiveTab: React.Dispatch<React.SetStateAction<TabId>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
}

/**
 * Build the MessageType → handler map. Pure: same deps in, same routes out.
 * Kept as a standalone function (not inlined in the hook) so tests can assert
 * the full route set + delegation without a React render.
 */
export const buildAppMessageRoutes = (deps: AppMessageRouterDeps): MessageHandlerMap => {
  const {
    analysis, metrics, cadence, scansion, dictionary, dictionaryHistory, context, search, passageSearch, settings, selection,
    publishingSettings, wordSearchSettings, wordFrequencySettings, tokensSettings,
    themeSettings, tokenTracking, contextPathsSettings, contextPathsSuggestion, modelsSettings, accountBalance,
    setActiveTab, setError,
  } = deps;

  return {
    [MessageType.RECENT_WORKSHOP_SESSIONS_RESULT]: deps.recentSessions.receive,
    [MessageType.UNSAVED_WORKSHOP_SESSIONS_RESULT]: deps.unsavedSessions.receive,
    [MessageType.SAVED_REPORTS_REPLY]: msg => deps.savedReports?.handleReply(msg),
    [MessageType.ASSISTANT_EXCERPT_FILE_REPLY]: msg => selection.filePicker.handleReply(msg),
    [MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT]: msg => selection.handleFoundSource(msg),
    [MessageType.SELECTION_UPDATED]: (msg) => selection.handleSelectionUpdated(msg, setActiveTab),
    [MessageType.SELECTION_DATA]: (msg) => selection.handleSelectionData(msg, setActiveTab, context.setContextText),
    [MessageType.ANALYSIS_REPORT_NOT_SAVED]: analysis.handleReportNotSaved,
    [MessageType.ANALYSIS_RESULT]: (msg) => {
      analysis.handleAnalysisResult(msg);
      setError(''); // Clear error on success
    },
    [MessageType.CADENCE_SCANSION_STARTED]: (msg) => scansion?.handleStarted(msg),
    [MessageType.CADENCE_SOURCE]: cadence.handleSource,
    [MessageType.CADENCE_MEASURE_RESULT]: cadence.handleMeasureResult,
    [MessageType.CADENCE_ACTION_RESULT]: cadence.handleActionResult,
    [MessageType.CADENCE_LISTEN_ESTIMATE]: cadence.handleListenEstimate,
    [MessageType.CADENCE_LISTEN_PROGRESS]: cadence.handleListenProgress,
    [MessageType.CADENCE_LISTEN_RESULT]: cadence.handleListenResult,
    [MessageType.READ_ALOUD_ESTIMATE]: cadence.readAloud.handleEstimate,
    [MessageType.READ_ALOUD_FOUND]: cadence.readAloud.handleFound,
    [MessageType.READ_ALOUD_RESULT]: cadence.readAloud.handleResult,
    [MessageType.READ_ALOUD_MODELS]: cadence.readAloud.voices.handleModels,
    [MessageType.READ_ALOUD_VOICES]: cadence.readAloud.voices.handleVoices,
    [MessageType.READ_ALOUD_CHOSEN]: cadence.readAloud.voices.handleChosen,
    [MessageType.READ_ALOUD_SAMPLE_RESULT]: cadence.readAloud.voices.handleSample,
    [MessageType.READ_ALOUD_PROGRESS]: cadence.readAloud.handleProgress,
    [MessageType.READ_ALOUD_COST]: cadence.readAloud.handleCost,
    [MessageType.READ_ALOUD_AUDIO_STATE]: cadence.readAloud.handleAudioState,
    [MessageType.METRICS_RESULT]: (msg) => {
      metrics.handleMetricsResult(msg);
      setError(''); // Clear error on success
    },
    [MessageType.SEARCH_RESULT]: (msg) => {
      search.handleSearchResult(msg);
      setError(''); // Clear error on success
    },
    [MessageType.CATEGORY_SEARCH_RESULT]: (msg) => {
      search.handleCategorySearchResult(msg);
      setError(''); // Clear error on success
    },
    [MessageType.DICTIONARY_RESULT]: (msg) => {
      // Only the result that settles the lookup this view awaits applies. The
      // host replays its cached result each time the sidebar is shown again,
      // whatever its outcome, and a cancelled or superseded lookup's result
      // can still arrive; either would overwrite a newer or restored view.
      if (!dictionary.isAwaitedResult(msg)) {
        return;
      }
      dictionary.handleDictionaryResult(msg);
      dictionaryHistory.followRecordedEntry(msg.payload.historyEntryId);
      setError(''); // Clear error on success
    },
    [MessageType.FAST_GENERATE_DICTIONARY_RESULT]: (msg) => {
      dictionary.handleFastGenerateResult(msg);
      dictionaryHistory.followRecordedEntry(msg.payload.historyEntryId);
      setError(''); // Clear error on success
    },
    [MessageType.PASSAGE_SEARCH_PLAN]: (msg) => passageSearch.handlePlan(msg),
    [MessageType.PASSAGE_SEARCH_PROGRESS]: (msg) => passageSearch.handleProgress(msg),
    [MessageType.PASSAGE_SEARCH_RESULT]: (msg) => passageSearch.handleResult(msg),
    [MessageType.PASSAGE_SEARCH_ORGANIZE_PLAN]: (msg) => passageSearch.handleOrganizePlan(msg),
    [MessageType.PASSAGE_SEARCH_REPORT_RESULT]: (msg) => passageSearch.handleReportResult(msg),
    [MessageType.PASSAGE_SEARCH_OPEN_INSTANCE_RESULT]: (msg) => passageSearch.handleOpenInstanceResult(msg),
    [MessageType.DICTIONARY_HISTORY]: dictionaryHistory.handleHistory,
    [MessageType.DICTIONARY_HISTORY_ENTRY]: dictionaryHistory.handleHistoryEntry,
    [MessageType.DICTIONARY_HISTORY_SEARCH_RESULT]: dictionaryHistory.handleHistorySearchResult,
    [MessageType.CONTEXT_PATHS_SUGGESTION]: contextPathsSuggestion.handleSuggestion,
    [MessageType.CONTEXT_PATHS_APPLIED]: contextPathsSuggestion.handleApplied,
    [MessageType.CONTEXT_PATHS_STATUS]: contextPathsSuggestion.handleStatus,
    [MessageType.STREAM_STARTED]: (msg) => {
      const domain = msg.payload.domain;
      if (domain === 'dictionary') {
        dictionary.handleStreamStarted(msg);
      } else if (domain === 'analysis') {
        analysis.handleStreamStarted(msg);
      } else if (domain === 'context') {
        context.handleStreamStarted(msg);
      }
    },
    [MessageType.STREAM_CHUNK]: (msg) => {
      // Route streaming chunks based on domain
      const domain = msg.payload.domain;
      if (domain === 'dictionary') {
        dictionary.handleStreamChunk(msg);
      } else if (domain === 'analysis') {
        analysis.handleStreamChunk(msg);
      } else if (domain === 'context') {
        context.handleStreamChunk(msg);
      }
    },
    [MessageType.STREAM_COMPLETE]: (msg) => {
      // Route stream complete based on domain
      const domain = msg.payload.domain;
      if (domain === 'dictionary') {
        dictionary.handleStreamComplete(msg);
        setError(''); // Clear error on success
      } else if (domain === 'analysis') {
        analysis.handleStreamComplete(msg);
        setError(''); // Clear error on success
      } else if (domain === 'context') {
        context.handleStreamComplete(msg);
        setError(''); // Clear error on success
      }
    },
    [MessageType.CONTEXT_RESULT]: (msg) => {
      context.handleContextResult(msg);
      setError(''); // Clear error on success
    },
    // Each scope fill goes to the scope box that asked for it (`scopeSourceRequests`): Passage Search's own
    // to its hook, by ticket; every other, and one no request was noted for, to the shared Metrics field.
    [MessageType.ACTIVE_FILE]: (msg) => {
      const request = settleScopeSourceRequest('activeFile');
      if (request?.owner === PASSAGE_SEARCH_SOURCE) {
        passageSearch.takeScopeSource(msg, request.ticket);
      } else {
        metrics.handleActiveFile(msg);
      }
    },
    [MessageType.MANUSCRIPT_GLOBS]: (msg) => {
      const request = settleScopeSourceRequest('manuscript');
      if (request?.owner === PASSAGE_SEARCH_SOURCE) {
        passageSearch.takeScopeSource(msg, request.ticket);
      } else {
        metrics.handleManuscriptGlobs(msg);
      }
    },
    [MessageType.CHAPTER_GLOBS]: (msg) => {
      const request = settleScopeSourceRequest('chapters');
      if (request?.owner === PASSAGE_SEARCH_SOURCE) {
        passageSearch.takeScopeSource(msg, request.ticket);
      } else {
        metrics.handleChapterGlobs(msg);
      }
    },
    [MessageType.STATUS]: (msg) => {
      // Route status messages based on source
      if (msg.source === 'extension.dictionary') {
        dictionary.handleStatusMessage(msg);
      } else if (msg.source === 'extension.analysis') {
        analysis.handleStatusMessage(msg, context.loadingRef);
      } else if (msg.source === 'extension.search') {
        search.handleStatusMessage(msg);
      } else {
        // Default to analysis for backward compatibility
        analysis.handleStatusMessage(msg, context.loadingRef);
      }
    },
    [MessageType.SETTINGS_DATA]: (msg) => {
      settings.handleSettingsData(msg);
      wordSearchSettings.handleSettingsData(msg);
      wordFrequencySettings.handleSettingsData(msg);
      tokensSettings.handleSettingsData(msg);
      contextPathsSettings.handleSettingsData(msg);
      modelsSettings.handleSettingsData(msg);
      themeSettings.handleSettingsData(msg);
    },
    [MessageType.API_KEY_STATUS]: settings.handleApiKeyStatus,
    [MessageType.MODEL_DATA]: (msg) => {
      tokensSettings.handleModelData(msg);
      modelsSettings.handleModelData(msg);
    },
    [MessageType.PUBLISHING_STANDARDS_DATA]: publishingSettings.handlePublishingStandardsData,
    [MessageType.OPEN_SETTINGS]: settings.open,
    [MessageType.OPEN_SETTINGS_TOGGLE]: settings.toggle,
    [MessageType.TOKEN_USAGE_UPDATE]: tokenTracking.handleTokenUsageUpdate,
    [MessageType.ACCOUNT_BALANCE_DATA]: accountBalance.handleAccountBalanceData,
    [MessageType.CLEAR_TRANSIENT_API_KEY_WARNING]: (msg) => {
      analysis.handleClearTransientApiKeyWarning(msg);
      dictionary.handleClearTransientApiKeyWarning(msg);
      context.handleClearTransientApiKeyWarning(msg);
    },
    // Settings and an opened saved report cover the sidebar status line, so each shows its own acknowledgement.
    [MessageType.COPY_RESULT_SUCCESS]: (msg) => {
      settings.handleSupportCopySuccess(msg);
      deps.savedReports?.handleExported(msg);
    },
    [MessageType.SAVE_RESULT_SUCCESS]: msg => deps.savedReports?.handleExported(msg),
    [MessageType.ERROR]: (msg) => {
      settings.handleSupportCopyError(msg);
      deps.savedReports?.handleExportError(msg);
      const { source, message: errorMessage } = msg.payload;
      setError(errorMessage);

      // Clear loading state only for the domain that errored
      // This prevents cross-tab error interference (e.g., analysis still running when search errors)
      const errorSource = source || 'unknown';

      // A failed scope fill settles the request it answers, and no other: one still pending keeps its answer.
      const failedFill = scopeSourceKindOfError(errorSource);
      const failedRequest = failedFill && settleScopeSourceRequest(failedFill);
      if (failedRequest?.owner === PASSAGE_SEARCH_SOURCE) {
        passageSearch.abandonScopeSource(failedRequest.ticket);
      }

      if (errorSource.startsWith('metrics.')) {
        // Any metrics subtool error clears metrics loading
        (['prose_stats', 'style_flags', 'word_frequency'] as const).forEach(tool => metrics.setLoadingForTool(tool, false));
      } else if (errorSource === 'search' || errorSource.startsWith('extension.search')) {
        search.setLoading(false);
        search.setCategorySearchLoading(false);
      } else if (errorSource === 'analysis') {
        analysis.setLoading(false);
      } else if (errorSource === 'dictionary') {
        dictionary.setLoading(false);
        dictionary.setFastGenerating(false);
      } else if (errorSource === 'context') {
        context.setLoading(false);
      } else if (errorSource.startsWith('settings.') || errorSource.startsWith('file_ops.') || errorSource.startsWith('ui.') || errorSource === 'publishing') {
        // Settings, file ops, UI, publishing errors don't have loading states to clear
        // Error message display is sufficient
      } else {
        // Unknown source - clear all as fallback for safety
        analysis.setLoading(false);
        (['prose_stats', 'style_flags', 'word_frequency'] as const).forEach(tool => metrics.setLoadingForTool(tool, false));
        dictionary.setLoading(false);
        dictionary.setFastGenerating(false);
        context.setLoading(false);
        search.setLoadingForSubtool('word', false);
        search.setCategorySearchLoading(false);
      }
    },
  };
};

/**
 * Hook form: wires the built route map into the stable window-message listener.
 * Identical render semantics to the old inline literal (a fresh map per render,
 * stored in a ref by useMessageRouter).
 */
export const useAppMessageRouter = (deps: AppMessageRouterDeps): void => {
  useMessageRouter(buildAppMessageRoutes(deps));
};
