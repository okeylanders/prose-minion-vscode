/**
 * Analysis domain handler
 * Handles dialogue and prose analysis operations with streaming support
 *
 * SPRINT 05 REFACTOR: Now injects AssistantToolService directly (facade removed)
 * SPRINT 03 (Sub-Epic 4): Added streaming + cancellation support
 */

import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import { reportNotSavedReason, type ReportAttempt, type SavedReports } from '@/application/services/savedReports/SavedReports';
import { SettingsStore } from '@/platform';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import {
  type AssistantExcerptSource,
  AnalyzeDialogueMessage,
  AnalyzeProseMessage,
  AnalyzeWritingToolsMessage,
  CadenceScansionReportMessage,
  WritingToolsFocus,
  AnalysisResultMessage,
  AnalysisReportNotSavedMessage,
  StreamStartedMessage,
  CancelAnalysisRequestMessage,
  StatusMessage,
  ErrorMessage,
  ErrorSource,
  MessageType,
  StreamStartedPayload,
  StreamChunkMessage,
  StreamCompleteMessage
} from '@messages';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '../MessageRouter';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';
import { WRITING_TOOL_DEFINITIONS, isWritingToolId } from '@shared/constants/writingTools';

// Generate unique request IDs
let requestIdCounter = 0;
const generateRequestId = (type: string) => `${type}-${Date.now()}-${++requestIdCounter}`;

/** What the Cadence tab's Scansion Report reads of a held measurement. */
export interface CadencePassages {
  reportSource?: import('@/application/services/cadence/CadenceSnapshots').CadenceSnapshots['reportSource'];
  lookup(id: string): { readonly text: string; readonly source: { readonly fileName: string; readonly label: string; readonly startLine: number } } | undefined;
}

export class AnalysisHandler {
  // Track active abort controllers by request ID for cancellation
  private activeRequests = new Map<string, AbortController>();

  private readonly disposeStatusListener: () => void;

  constructor(
    private readonly assistantToolService: AssistantToolService,
    private readonly postMessage: MessageTransport,
    private readonly settings: SettingsStore,
    /** The window's measurements, for the Cadence tab's Scansion Report. Absent, that route refuses. */
    private readonly cadencePassages?: CadencePassages,
    private readonly reports?: Pick<SavedReports, 'assistant' | 'completed'>
  ) {
    // Guide-loading status is forwarded ONLY while this handler has a run in
    // flight: the service is shared across webviews (sidebar + Workshop), and
    // un-gated forwarding would strand another surface's "Loading craft
    // guides…" here with nothing to ever clear it.
    this.disposeStatusListener = this.assistantToolService.addStatusListener(
      (message, progress, tickerMessage) => {
        if (this.activeRequests.size > 0) {
          this.sendStatus(message, progress, tickerMessage);
        }
      }
    );
  }

  /**
   * Release the shared-service subscription and abort any in-flight runs.
   * Called by MessageHandler when its webview goes away — a disposed surface
   * must neither receive status nor keep burning tokens.
   */
  dispose(): void {
    this.disposeStatusListener();
    for (const controller of this.activeRequests.values()) {
      controller.abort();
    }
    this.activeRequests.clear();
  }

  /**
   * Register message routes for analysis domain
   */
  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.ANALYZE_DIALOGUE, this.handleAnalyzeDialogue.bind(this));
    router.register(MessageType.ANALYZE_PROSE, this.handleAnalyzeProse.bind(this));
    router.register(MessageType.ANALYZE_WRITING_TOOLS, this.handleAnalyzeWritingTools.bind(this));
    router.register(MessageType.CADENCE_SCANSION_REPORT, this.handleCadenceScansionReport.bind(this));
    router.register(MessageType.CANCEL_ANALYSIS_REQUEST, this.handleCancelRequest.bind(this));
  }

  /**
   * Handle cancel request for streaming operations
   */
  async handleCancelRequest(message: CancelAnalysisRequestMessage): Promise<void> {
    const { requestId, domain } = message.payload;

    // Only handle analysis domain cancellations
    if (domain !== 'analysis') return;

    const controller = this.activeRequests.get(requestId);
    if (controller) {
      controller.abort();
      this.activeRequests.delete(requestId);
      this.sendStatus('Analysis cancelled');
    }
  }

  // Helper methods (domain owns its message lifecycle)

  /**
   * Send stream started message so UI can enable cancel immediately
   */
  private sendStreamStarted(payload: StreamStartedPayload): void {
    const message: StreamStartedMessage = {
      type: MessageType.STREAM_STARTED,
      source: 'extension.analysis',
      payload,
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private sendAnalysisResult(result: string, toolName: string, usedGuides?: string[]): void {
    const message: AnalysisResultMessage = {
      type: MessageType.ANALYSIS_RESULT,
      source: 'extension.analysis',
      payload: {
        result,
        toolName,
        usedGuides
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
    this.sendStatus('');
  }

  private sendStatus(
    message: string,
    progress?: { current: number; total: number },
    tickerMessage?: string
  ): void {
    const statusMessage: StatusMessage = {
      type: MessageType.STATUS,
      source: 'extension.analysis',
      payload: {
        message,
        progress,
        tickerMessage
      },
      timestamp: Date.now()
    };
    void this.postMessage(statusMessage);
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.analysis',
      payload: {
        source,
        message,
        details
      },
      timestamp: Date.now()
    };
    void this.postMessage(errorMessage);
  }

  /**
   * Send a streaming token chunk to webview
   */
  private sendStreamChunk(requestId: string, token: string): void {
    const message: StreamChunkMessage = {
      type: MessageType.STREAM_CHUNK,
      source: 'extension.analysis',
      payload: {
        requestId,
        domain: 'analysis',
        token
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  /**
   * Send stream complete message to webview
   */
  private sendStreamComplete(
    requestId: string,
    content: string,
    cancelled: boolean = false,
    usage?: { promptTokens: number; completionTokens: number; totalTokens: number; costUsd?: number },
    truncated: boolean = false,
    finalizedScansion?: true
  ): void {
    const message: StreamCompleteMessage = {
      type: MessageType.STREAM_COMPLETE,
      source: 'extension.analysis',
      payload: {
        requestId,
        domain: 'analysis',
        content,
        cancelled,
        usage,
        truncated,
        ...(finalizedScansion && { finalizedScansion })
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
    this.sendStatus('');
  }

  /** The stream and compatibility message describe one completed analysis. Save one copy. */
  private finish(requestId: string, result: AnalysisResult, cancelled: boolean, capture?: ReportAttempt): void {
    this.sendStreamComplete(requestId, result.content, cancelled, result.usage, result.finishReason === 'length',
      cancelled ? result.finalizedScansion : undefined);
    if (cancelled) { return; }
    this.sendAnalysisResult(result.content, result.toolName, result.usedGuides);
    if (capture) { void this.saveReport(requestId, result, capture); }
  }

  /** The save outlives the run. The writer hears only that a report isn't saved, and why (ADR 2026-12-15 D4b). */
  private async saveReport(requestId: string, result: AnalysisResult, capture: ReportAttempt): Promise<void> {
    const reason = reportNotSavedReason(await this.reports?.completed(capture, result));
    if (!reason) { return; }
    const message: AnalysisReportNotSavedMessage = {
      type: MessageType.ANALYSIS_REPORT_NOT_SAVED, source: 'extension.analysis', payload: { requestId, reason }, timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  // Message handlers

  async handleAnalyzeDialogue(message: AnalyzeDialogueMessage): Promise<void> {
    const { text, contextText, excerptSource, focus } = message.payload;

    if (!text.trim()) {
      this.sendError('analysis.dialogue', 'Dialogue analysis requires text to analyze');
      return;
    }

    const requestId = generateRequestId('dialogue');
    const controller = new AbortController();
    this.activeRequests.set(requestId, controller);
    this.sendStreamStarted({ requestId, domain: 'analysis' });

    try {
      const includeCraftGuides = this.settings.get<boolean>('proseMinion', 'includeCraftGuides') ?? true;

      const loadingMessage = includeCraftGuides
        ? 'Loading prompts and craft guides...'
        : 'Loading prompts...';

      this.sendStatus(loadingMessage);
      await new Promise(resolve => setTimeout(resolve, 100)); // Brief delay to ensure UI updates

      this.sendStatus('Streaming dialogue analysis...');

      const capture = this.reports && await this.reports.assistant('dialogue', excerptSource, text);
      if (controller.signal.aborted) { return this.sendStreamComplete(requestId, '', true); }
      const result = await this.assistantToolService.analyzeDialogue(
        text,
        contextText,
        excerptSource,
        focus,
        {
          signal: controller.signal,
          onToken: (token: string) => {
            this.sendStreamChunk(requestId, token);
          }
        }
      );

      this.finish(requestId, result, controller.signal.aborted, capture);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);

      if (error instanceof Error && error.name === 'AbortError') {
        this.sendStreamComplete(requestId, '', true);
        this.sendStatus('Dialogue analysis cancelled');
      } else if (error instanceof AgentRunUnavailableError) {
        this.sendStreamComplete(requestId, '', true);
        this.sendError('analysis.dialogue', error.message, error.providerDetails);
      } else {
        this.sendError('analysis.dialogue', 'Failed to analyze dialogue', msg);
      }
    } finally {
      this.activeRequests.delete(requestId);
    }
  }

  async handleAnalyzeProse(message: AnalyzeProseMessage): Promise<void> {
    const { text, contextText, excerptSource } = message.payload;

    if (!text.trim()) {
      this.sendError('analysis.prose', 'Prose analysis requires text to analyze');
      return;
    }

    const requestId = generateRequestId('prose');
    const controller = new AbortController();
    this.activeRequests.set(requestId, controller);
    this.sendStreamStarted({ requestId, domain: 'analysis' });

    try {
      const includeCraftGuides = this.settings.get<boolean>('proseMinion', 'includeCraftGuides') ?? true;

      const loadingMessage = includeCraftGuides
        ? 'Loading prompts and craft guides...'
        : 'Loading prompts...';

      this.sendStatus(loadingMessage);
      await new Promise(resolve => setTimeout(resolve, 100)); // Brief delay to ensure UI updates

      this.sendStatus('Streaming prose analysis...');

      const capture = this.reports && await this.reports.assistant('prose', excerptSource, text);
      if (controller.signal.aborted) { return this.sendStreamComplete(requestId, '', true); }
      const result = await this.assistantToolService.analyzeProse(
        text,
        contextText,
        excerptSource,
        {
          signal: controller.signal,
          onToken: (token: string) => {
            this.sendStreamChunk(requestId, token);
          }
        }
      );

      this.finish(requestId, result, controller.signal.aborted, capture);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);

      if (error instanceof Error && error.name === 'AbortError') {
        this.sendStreamComplete(requestId, '', true);
        this.sendStatus('Prose analysis cancelled');
      } else if (error instanceof AgentRunUnavailableError) {
        this.sendStreamComplete(requestId, '', true);
        this.sendError('analysis.prose', error.message, error.providerDetails);
      } else {
        this.sendError('analysis.prose', 'Failed to analyze prose', msg);
      }
    } finally {
      this.activeRequests.delete(requestId);
    }
  }

  async handleAnalyzeWritingTools(message: AnalyzeWritingToolsMessage): Promise<void> {
    const { text, contextText, excerptSource, focus } = message.payload;

    if (!text.trim()) {
      this.sendError('analysis.writing_tools', 'Writing tools analysis requires text to analyze');
      return;
    }
    await this.runWritingTool(text, contextText, excerptSource, focus);
  }

  /** The Cadence tab's button: the Scansion writing tool on the passage a measurement froze, read host-side by id. */
  async handleCadenceScansionReport(message: CadenceScansionReportMessage): Promise<void> {
    const { snapshotId, contextText } = message.payload ?? {};
    const record = typeof snapshotId === 'string' && snapshotId.length <= 128 ? this.cadencePassages?.lookup(snapshotId) : undefined;
    if (!record) {
      this.sendError('analysis.writing_tools', 'This measurement is unavailable. Measure again, then run the Scansion Report.');
      return;
    }
    void this.postMessage({
      type: MessageType.CADENCE_SCANSION_STARTED,
      source: 'extension.analysis',
      // 'Untitled' is the host's exact name for a document with no file; a file named Untitled-notes.md keeps its label.
      payload: { snapshotId, excerpt: record.text, ...(record.source.fileName !== 'Untitled' && { sourceLabel: record.source.label }) },
      timestamp: Date.now()
    });
    await this.runWritingTool(
      record.text,
      typeof contextText === 'string' && contextText.trim() ? contextText : undefined,
      record.source.fileName === 'Untitled' ? undefined : { displayPath: record.source.fileName, startLine: record.source.startLine },
      'scansion', this.cadencePassages?.reportSource?.(snapshotId)
    );
  }

  private async runWritingTool(
    text: string, contextText: string | undefined, excerptSource: Omit<AssistantExcerptSource, 'uri'> | undefined, focus: WritingToolsFocus,
    measured?: ReturnType<NonNullable<CadencePassages['reportSource']>>
  ): Promise<void> {

    const requestId = generateRequestId(`writing_tools_${focus}`);
    const controller = new AbortController();
    this.activeRequests.set(requestId, controller);
    this.sendStreamStarted({ requestId, domain: 'analysis' });

    try {
      const includeCraftGuides = this.settings.get<boolean>('proseMinion', 'includeCraftGuides') ?? true;

      const loadingMessage = includeCraftGuides
        ? 'Loading prompts and craft guides...'
        : 'Loading prompts...';

      this.sendStatus(loadingMessage);
      await new Promise(resolve => setTimeout(resolve, 100)); // Brief delay to ensure UI updates

      // The focus is a wire value the type can't vouch for: an unknown one keeps its id, as before.
      const statusLabel = isWritingToolId(focus) ? WRITING_TOOL_DEFINITIONS[focus].statusLabel : String(focus);
      this.sendStatus(`Streaming ${statusLabel}...`);

      const capture = this.reports && await this.reports.assistant(focus, excerptSource, text, measured);
      if (controller.signal.aborted) { return this.sendStreamComplete(requestId, '', true); }
      const result = await this.assistantToolService.analyzeWritingTools(
        text,
        contextText,
        excerptSource,
        focus,
        {
          signal: controller.signal,
          onToken: (token: string) => {
            this.sendStreamChunk(requestId, token);
          }
        }
      );

      this.finish(requestId, result, controller.signal.aborted, capture);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);

      if (error instanceof Error && error.name === 'AbortError') {
        this.sendStreamComplete(requestId, '', true);
        this.sendStatus('Analysis cancelled');
      } else if (error instanceof AgentRunUnavailableError) {
        this.sendStreamComplete(requestId, '', true);
        this.sendError('analysis.writing_tools', error.message, error.providerDetails);
      } else {
        this.sendError('analysis.writing_tools', 'Failed to analyze with writing tools', msg);
      }
    } finally {
      this.activeRequests.delete(requestId);
    }
  }
}
