/**
 * Domain model for analysis results
 * Represents the output from prose analysis tools ( Prose Excerpt Assistant )
 */

import type { InferenceCallEvidence, InferenceReplySource, InferenceRunModels, InferenceServiceTiers, ModelScope, UrlCitation } from '@messages';

export interface AnalysisResult {
  readonly toolName: string;
  readonly content: string;
  readonly timestamp: Date;
  readonly usedGuides?: string[];  // Array of guide paths that were used
  /** Display-safe configured-resource paths delivered to the run (Sprint 12 Phase 6). */
  readonly requestedResources?: string[];
  readonly usage?: TokenUsage;
  readonly serviceTiers?: InferenceServiceTiers;
  readonly inferenceCalls?: InferenceCallEvidence[];
  readonly finishReason?: string;
  /** Retained conversation id, when the run asked for continuation (Workshop multi-turn). */
  readonly conversationId?: string;
  readonly citations?: UrlCitation[];
  /** The scope the run used, its requested model and the models that served it. */
  readonly model?: AnalysisRunModel;
  /** Who wrote `content`; only a `provider` reply may carry a model stamp. */
  readonly replySource?: InferenceReplySource;
  /**
   * The run had web search tools attached, whether or not it searched or
   * cited (ADR 2026-11-04 D8, the web-research hold). Absent means none.
   */
  readonly webResearchAttached?: true;
  /**
   * The host refused to run the tool, and `content` is its reason in host
   * words. Nothing was sent to a model, and there is no report.
   */
  readonly hostRefusal?: true;
  /** The host assembled the original measurements into this Scansion report. */
  readonly finalizedScansion?: true;
}

/** A run's models (`ExecutionResult.models`) with the scope whose selection was requested. */
export interface AnalysisRunModel extends InferenceRunModels {
  readonly scope: ModelScope;
}

export interface MetricsResult {
  readonly toolName: string;
  readonly metrics: Record<string, any>;
  readonly timestamp: Date;
}

export interface AnalysisResultOptions {
  usedGuides?: string[];
  requestedResources?: string[];
  usage?: TokenUsage;
  serviceTiers?: InferenceServiceTiers;
  inferenceCalls?: InferenceCallEvidence[];
  finishReason?: string;
  conversationId?: string;
  citations?: UrlCitation[];
  model?: AnalysisRunModel;
  replySource?: InferenceReplySource;
  webResearchAttached?: true;
  hostRefusal?: true;
  finalizedScansion?: true;
}

export class AnalysisResultFactory {
  static createAnalysisResult(
    toolName: string,
    content: string,
    options: AnalysisResultOptions = {}
  ): AnalysisResult {
    return {
      toolName,
      content,
      timestamp: new Date(),
      ...options
    };
  }

  static createMetricsResult(toolName: string, metrics: Record<string, any>): MetricsResult {
    return {
      toolName,
      metrics,
      timestamp: new Date()
    };
  }
}
import { TokenUsage } from '@shared/types';
