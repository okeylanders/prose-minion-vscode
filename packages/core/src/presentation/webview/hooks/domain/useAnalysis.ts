/**
 * useAnalysis - Domain hook for prose/dialogue analysis operations
 *
 * Manages analysis results, loading state, guides, and status messages.
 * Includes streaming support for progressive response display.
 */

import * as React from 'react';
import { useVSCodeApi } from '../useVSCodeApi';
import { usePersistedState } from '../usePersistence';
import { useStreaming } from '../useStreaming';
import { MessageType } from '@shared/types';
import {
  type AssistantExcerptSource,
  AnalysisResultMessage,
  AnalysisReportNotSavedMessage,
  StatusMessage,
  StreamStartedMessage,
  StreamChunkMessage,
  StreamCompleteMessage,
  ClearTransientApiKeyWarningMessage,
  isApiKeyNotConfiguredWarning
} from '@messages';
import { createCancelRequestMessage } from '@shared/streamingCancelMessages';
import { isReportNotSavedReason, type ReportNotSavedReason } from '@shared/constants/reportNotSavedWords';

export interface AnalysisSubmission {
  toolName: string;
  excerpt: string;
  context: string;
  excerptSource?: AssistantExcerptSource;
  /** A Cadence report carries the measured passage's display label. */
  relativePath?: string;
}

export interface AnalysisState {
  submission?: AnalysisSubmission;
  result: string;
  toolName: string | undefined;
  loading: boolean;
  usedGuides: string[];
  /** Why the result on screen has no saved report. Absent when it was saved, or had no file to save against. */
  reportNotSaved?: ReportNotSavedReason;
  tickerMessage: string;
  statusMessage: string;
  // Streaming state
  isStreaming: boolean;
  isBuffering: boolean;
  streamingContent: string;
  streamingChunkCount: number;
  streamingElapsedMs: number;
  streamingInitialLatencyMs?: number;
  streamingChunksPerSecond: number;
  currentRequestId: string | null;
}

export interface AnalysisActions {
  setSubmission: (submission: AnalysisSubmission) => void;
  handleAnalysisResult: (message: AnalysisResultMessage) => void;
  handleReportNotSaved: (message: AnalysisReportNotSavedMessage) => void;
  handleStatusMessage: (message: StatusMessage, contextLoadingRef?: React.MutableRefObject<boolean>) => void;
  setLoading: (loading: boolean) => void;
  clearResult: () => void;
  clearStatus: () => void;
  handleClearTransientApiKeyWarning: (message: ClearTransientApiKeyWarningMessage) => void;
  // Streaming actions
  handleStreamChunk: (message: StreamChunkMessage) => void;
  handleStreamComplete: (message: StreamCompleteMessage) => void;
  handleStreamStarted: (message: StreamStartedMessage) => void;
  startStreaming: (requestId: string) => void;
  cancelStreaming: () => void;
}

export interface AnalysisPersistence {
  analysisSubmission?: AnalysisSubmission;
  analysisResult: string;
  analysisToolName: string | undefined;
  analysisReportNotSaved?: ReportNotSavedReason;
  usedGuides: string[];
  tickerMessage: string;
  statusMessage: string;
}

export type UseAnalysisReturn = AnalysisState & AnalysisActions & { persistedState: AnalysisPersistence };

/**
 * Custom hook for managing analysis state and operations
 *
 * @example
 * ```tsx
 * const analysis = useAnalysis();
 *
 * // Handle analysis messages
 * useMessageRouter({
 *   [MessageType.ANALYSIS_RESULT]: analysis.handleAnalysisResult,
 *   [MessageType.STATUS]: (msg) => analysis.handleStatusMessage(msg, contextLoadingRef),
 * });
 *
 * // Use in AnalysisTab
 * <AnalysisTab
 *   result={analysis.result}
 *   isLoading={analysis.loading}
 *   onLoadingChange={analysis.setLoading}
 *   statusMessage={analysis.statusMessage}
 *   tickerMessage={analysis.tickerMessage}
 *   usedGuides={analysis.usedGuides}
 *   analysisToolName={analysis.toolName}
 * />
 * ```
 */
export const useAnalysis = (): UseAnalysisReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<{
    analysisSubmission?: AnalysisSubmission;
    analysisResult?: string;
    analysisToolName?: string;
    analysisReportNotSaved?: string;
    usedGuides?: string[];
    tickerMessage?: string;
    statusMessage?: string;
  }>();

  const [result, setResult] = React.useState<string>(
    isApiKeyNotConfiguredWarning(persisted?.analysisResult) ? '' : (persisted?.analysisResult ?? '')
  );
  const [submission, setSubmission] = React.useState(persisted?.analysisSubmission);
  const [toolName, setToolName] = React.useState<string | undefined>(persisted?.analysisToolName);
  const [loading, setLoadingState] = React.useState<boolean>(false);
  const [reportNotSaved, setReportNotSaved] = React.useState(() => {
    const reason = persisted?.analysisReportNotSaved;
    return isReportNotSavedReason(reason) ? reason : undefined;
  });
  // The run whose result is on screen. Only its own save says anything beside it.
  const finishedRequest = React.useRef<string | null>(null);
  const [usedGuides, setUsedGuides] = React.useState<string[]>(persisted?.usedGuides ?? []);
  const [tickerMessage, setTickerMessage] = React.useState<string>(persisted?.tickerMessage ?? '');
  const [statusMessage, setStatusMessage] = React.useState<string>(persisted?.statusMessage ?? '');

  // Streaming state (using useStreaming hook)
  const streaming = useStreaming();
  const [currentRequestId, setCurrentRequestId] = React.useState<string | null>(null);
  const ignoredRequestIdsRef = React.useRef<Set<string>>(new Set());

  const activeRequest = React.useRef<string | null>(null);
  const stoppedRequest = React.useRef<string | null>(null);
  const setLoading = React.useCallback((value: boolean) => {
    if (value) {
      stoppedRequest.current = null;
      finishedRequest.current = null;
      setReportNotSaved(undefined);
    }
    setLoadingState(value);
  }, []);

  // Clear result when analysis starts
  const clearResultWhenLoading = React.useCallback(() => {
    if (loading) {
      setResult('');
    }
  }, [loading]);

  React.useEffect(() => {
    clearResultWhenLoading();
  }, [clearResultWhenLoading]);

  const handleAnalysisResult = React.useCallback((message: AnalysisResultMessage) => {
    stoppedRequest.current = null;
    const { result, toolName, usedGuides } = message.payload;
    setResult(result);
    setToolName(toolName);
    setUsedGuides(usedGuides || []);
    setLoading(false);
    setStatusMessage(''); // Clear status message
    setTickerMessage(''); // Clear ticker message
  }, []);

  const handleReportNotSaved = React.useCallback(({ payload }: AnalysisReportNotSavedMessage) => {
    if (payload.requestId === finishedRequest.current && isReportNotSavedReason(payload.reason)) {
      setReportNotSaved(payload.reason);
    }
  }, []);

  const handleStatusMessage = React.useCallback(
    (message: StatusMessage, contextLoadingRef?: React.MutableRefObject<boolean>) => {
      const { message: statusText, tickerMessage } = message.payload;
      setStatusMessage(statusText);
      setTickerMessage(tickerMessage || '');

      if (contextLoadingRef && contextLoadingRef.current) {
        // Don't log during context loading
      } else {
        console.log('Status:', statusText, tickerMessage ? `(${tickerMessage})` : '');
      }
    },
    []
  );

  const clearResult = React.useCallback(() => {
    stoppedRequest.current = null;
    finishedRequest.current = null;
    setReportNotSaved(undefined);
    setResult('');
    setUsedGuides([]);
  }, []);

  const clearStatus = React.useCallback(() => {
    setStatusMessage('');
    setTickerMessage('');
  }, []);

  const handleClearTransientApiKeyWarning = React.useCallback((_message: ClearTransientApiKeyWarningMessage) => {
    setResult(current => isApiKeyNotConfiguredWarning(current) ? '' : current);
  }, []);

  // Streaming handlers
  const startStreaming = React.useCallback((requestId: string) => {
    // Cancel any existing stream first
    const previous = activeRequest.current;
    if (previous) {
      // Notify backend to stop the old stream
      vscode.postMessage(createCancelRequestMessage('analysis', previous, 'webview.analysis.preempt'));

      ignoredRequestIdsRef.current.add(previous);
      streaming.reset();
    }

    ignoredRequestIdsRef.current.delete(requestId);
    activeRequest.current = requestId;
    setCurrentRequestId(requestId);
    streaming.startStreaming();
    setLoading(true);
    setResult(''); // Clear previous result
  }, [setLoading, streaming, vscode]);

  const handleStreamStarted = React.useCallback((message: StreamStartedMessage) => {
    const { domain, requestId } = message.payload;
    if (domain !== 'analysis') {return;}
    startStreaming(requestId);
  }, [startStreaming]);

  const handleStreamChunk = React.useCallback((message: StreamChunkMessage) => {
    const { domain, token, requestId } = message.payload;
    // Only handle analysis domain chunks
    if (domain !== 'analysis') {return;}

    if (ignoredRequestIdsRef.current.has(requestId)) {return;}

    if (activeRequest.current && activeRequest.current !== requestId) {return;}
    if (!activeRequest.current) {startStreaming(requestId);}

    streaming.appendToken(token);
  }, [startStreaming, streaming]);

  const handleStreamComplete = React.useCallback((message: StreamCompleteMessage) => {
    const { domain, cancelled, requestId } = message.payload;
    // Only handle analysis domain completion
    if (domain !== 'analysis') {return;}

    const wasIgnored = ignoredRequestIdsRef.current.delete(requestId);
    const wasStopped = stoppedRequest.current === requestId;
    if (wasStopped) {stoppedRequest.current = null;}

    // Stop paints the buffered prose immediately. Only its own host-finalized report
    // may replace that partial while the writer has left it on screen.
    if (cancelled && message.payload.finalizedScansion &&
      (activeRequest.current === requestId || (wasStopped && !activeRequest.current))) {
      setResult(message.payload.content);
      setToolName('writing_tools_scansion');
    }
    if (wasIgnored || activeRequest.current !== requestId) {return;}

    streaming.endStreaming();
    activeRequest.current = null;
    finishedRequest.current = cancelled ? null : requestId;
    setCurrentRequestId(null);
    setLoading(false);
  }, [setLoading, streaming]);

  const cancelStreaming = React.useCallback(() => {
    stoppedRequest.current = activeRequest.current;
    if (activeRequest.current) {ignoredRequestIdsRef.current.add(activeRequest.current);}
    activeRequest.current = null;
    // Preserve already-streamed content instead of wiping it
    const partialContent = streaming.buffer;
    streaming.endStreaming();
    if (partialContent) {
      setResult(partialContent);
    }
    setCurrentRequestId(null);
    setLoading(false);
    setStatusMessage('');
  }, [setLoading, streaming]);

  return {
    // State
    result,
    submission,
    toolName,
    loading,
    usedGuides,
    reportNotSaved,
    tickerMessage,
    statusMessage,
    // Streaming state
    isStreaming: streaming.isStreaming,
    isBuffering: streaming.isBuffering,
    streamingContent: streaming.displayContent,
    streamingChunkCount: streaming.chunkCount,
    streamingElapsedMs: streaming.elapsedMs,
    streamingInitialLatencyMs: streaming.initialLatencyMs,
    streamingChunksPerSecond: streaming.chunksPerSecond,
    currentRequestId,

    // Actions
    setSubmission,
    handleAnalysisResult,
    handleReportNotSaved,
    handleStatusMessage,
    setLoading,
    clearResult,
    clearStatus,
    handleClearTransientApiKeyWarning,
    // Streaming actions
    handleStreamStarted,
    handleStreamChunk,
    handleStreamComplete,
    startStreaming,
    cancelStreaming,

    // Persistence
    persistedState: {
      // Don't persist the transient "no API key" warning as a durable result.
      analysisResult: isApiKeyNotConfiguredWarning(result) ? '' : result,
      analysisSubmission: result && !isApiKeyNotConfiguredWarning(result) ? submission : undefined,
      analysisToolName: toolName,
      ...(result && reportNotSaved && { analysisReportNotSaved: reportNotSaved }),
      usedGuides,
      tickerMessage,
      statusMessage,
    },
  };
};
