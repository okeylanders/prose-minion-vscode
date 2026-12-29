/**
 * Metrics domain handler
 * Handles prose statistics, style flags, and word frequency operations
 *
 * SPRINT 05 REFACTOR: Now injects measurement services directly (facade removed)
 * Implements ProseStats orchestration (application layer responsibility)
 */

import { LogSink } from '@/platform';
import type { ResolvedTextSource } from '@shared/types';
import { isTextSourceValidationError, TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { StandardsService } from '@services/resources/StandardsService';
import { AnalysisResultFactory } from '@/domain/models/AnalysisResult';
import {
  MeasureProseStatsMessage,
  MeasureStyleFlagsMessage,
  MeasureWordFrequencyMessage,
  MessageType,
  ErrorSource,
  MetricsResultMessage,
  ErrorMessage
} from '@messages';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '../MessageRouter';
import { CadenceRoute, type CadenceRouteDeps } from './CadenceRoute';

export class MetricsHandler {
  private readonly cadence?: CadenceRoute;

  constructor(
    private readonly proseStatsService: ProseStatsService,
    private readonly styleFlagsService: StyleFlagsService,
    private readonly wordFrequencyService: WordFrequencyService,
    private readonly standardsService: StandardsService,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly textSourceResolver: TextSourceResolver,
    cadence?: CadenceRouteDeps
  ) {
    this.cadence = cadence && new CadenceRoute(cadence, postMessage);
  }

  /**
   * Register message routes for metrics domain
   */
  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.MEASURE_PROSE_STATS, this.handleMeasureProseStats.bind(this));
    router.register(MessageType.MEASURE_STYLE_FLAGS, this.handleMeasureStyleFlags.bind(this));
    router.register(MessageType.MEASURE_WORD_FREQUENCY, this.handleMeasureWordFrequency.bind(this));
    this.cadence?.registerRoutes(router);
  }

  /** Read aloud's settings changed (ADR 2026-12-29 D8). */
  readAloudSettingsChanged(): void {
    this.cadence?.settingsChanged();
  }

  dispose(): void {
    this.cadence?.dispose();
  }

  // Helper methods (domain owns its message lifecycle)

  private sendMetricsResult(result: any, toolName: string): void {
    const message: MetricsResultMessage = {
      type: MessageType.METRICS_RESULT,
      source: 'extension.metrics',
      payload: {
        result,
        toolName
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.metrics',
      payload: {
        source,
        message,
        details
      },
      timestamp: Date.now()
    };
    void this.postMessage(errorMessage);
  }

  // Message handlers

  async handleMeasureProseStats(message: MeasureProseStatsMessage): Promise<void> {
    try {
      const resolved = await this.resolveRichTextForMetrics(message.payload);

      // SPRINT 05: Orchestrate ProseStats use case (application layer responsibility)
      // Step 1: Get base stats from ProseStatsService
      const stats = this.proseStatsService.analyze({ text: resolved.text });

      // Step 2: Multi-file aggregation (if manuscript/chapters mode)
      if (resolved.files && resolved.files.length > 0 && (resolved.mode === 'manuscript' || resolved.mode === 'chapters')) {
        const per = this.proseStatsService.analyzeFiles(resolved.files);
        const chapterWordCounts = per.map(p => p.stats.wordCount);
        const chapterCount = chapterWordCounts.length;
        const totalWords = chapterWordCounts.reduce((a, b) => a + b, 0);
        const avgChapterLength = chapterCount > 0 ? Math.round(totalWords / chapterCount) : 0;
        (stats as any).chapterCount = chapterCount;
        (stats as any).averageChapterLength = avgChapterLength;
        (stats as any).perChapterStats = per;
      }

      // Step 3: Standards enrichment
      const enriched = await this.standardsService.enrichWithStandards(stats);

      // Step 4: Wrap result and send
      const result = AnalysisResultFactory.createMetricsResult('prose_stats', enriched);
      this.sendMetricsResult(result.metrics, result.toolName);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MetricsHandler] Prose stats error: ${msg}`);
      this.sendTextSourceError('metrics.prose_stats', msg);
    }
  }

  async handleMeasureStyleFlags(message: MeasureStyleFlagsMessage): Promise<void> {
    try {
      const text = await this.resolveTextForMetrics(message.payload);
      // SPRINT 05: Direct delegation to StyleFlagsService
      const flags = this.styleFlagsService.analyze(text);
      const result = AnalysisResultFactory.createMetricsResult('style_flags', flags);
      this.sendMetricsResult(result.metrics, result.toolName);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MetricsHandler] Style flags error: ${msg}`);
      this.sendTextSourceError('metrics.style_flags', msg);
    }
  }

  async handleMeasureWordFrequency(message: MeasureWordFrequencyMessage): Promise<void> {
    try {
      const text = await this.resolveTextForMetrics(message.payload);
      // SPRINT 05: Direct delegation to WordFrequencyService
      const frequency = this.wordFrequencyService.analyze(text);
      const result = AnalysisResultFactory.createMetricsResult('word_frequency', frequency);
      this.sendMetricsResult(result.metrics, result.toolName);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MetricsHandler] Word frequency error: ${msg}`);
      this.sendTextSourceError('metrics.word_frequency', msg);
    }
  }

  private async resolveTextForMetrics(payload: { text?: string; source?: any }): Promise<string> {
    // Backward compatibility: if source not provided, use text
    if (!payload.source) {
      const t = (payload.text ?? '').trim();
      if (!t) {
        throw new Error('No text provided for metrics.');
      }
      return t;
    }

    const resolved = await this.textSourceResolver.resolve(payload.source);
    const text = (resolved.text ?? '').trim();
    if (!text) {
      throw new Error('Resolved source contains no text.');
    }
    return text;
  }

  private async resolveRichTextForMetrics(payload: { text?: string; source?: any }): Promise<{ text: string; files?: ResolvedTextSource['files']; mode?: string }> {
    if (!payload.source) {
      const text = await this.resolveTextForMetrics(payload);
      return { text };
    }
    // The files as read, so each chapter's figures come from its own file, never one found again by its name.
    const resolved = await this.textSourceResolver.resolve(payload.source, true);
    const text = (resolved.text ?? '').trim();
    if (!text) throw new Error('Resolved source contains no text.');
    const mode = payload.source?.mode;
    return { text, files: resolved.files, mode };
  }

  private sendTextSourceError(source: ErrorSource, message: string): void {
    if (isTextSourceValidationError(message)) {
      this.sendError(source, message);
      return;
    }

    this.sendError(source, 'Invalid selection or path', message);
  }
}
