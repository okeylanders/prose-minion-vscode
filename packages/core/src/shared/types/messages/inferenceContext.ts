import type { ContextPathGroup } from '../context';
import type { ContextBreakdown } from './contextBreakdown';
import type { ModelServiceTier } from './modelRunPreferences';

/** Provider-neutral disclosure of whether context compression materially ran. */
export type ContextCompressionState = 'applied' | 'not-applied' | 'unknown';

/**
 * What a manifest row IS (Sprint 12 Phase 7). `pin` = the versioned excerpt;
 * `attachment` = standing context; `message-attachment` = a one-shot
 * thread-artifact (Phase 6B) that rode a single message; `resource` =
 * a configured project resource or craft guide an agent fetched;
 * `tool-evidence` = an analysis side-pass report; `dictionary` = Writer's
 * Dictionary evidence.
 */
export const CONTEXT_SOURCE_KINDS = [
  'pin',
  'attachment',
  'message-attachment',
  'resource',
  'tool-evidence',
  'dictionary',
  /** A saved Workshop session read through session recall (ADR 2026-10-05 §7). */
  'transcript',
  /** A saved project note read through project memory (ADR 2026-11-04 D12): "Project note". */
  'memory',
  /** A diff of a project file's git history (ADR 2026-11-19 D15): "File history". */
  'history'
] as const;

export type ContextSourceKind = typeof CONTEXT_SOURCE_KINDS[number];

/** Who put the material into this participant's context. */
export type ContextSourceOrigin = 'writer' | 'host' | 'tool';

/** Lines `start`–`end` of a file, 1-based and inclusive (`resource.read`'s numbering). */
export interface ContextSourceLineRange {
  start: number;
  end: number;
}

/**
 * One row of the "In context" manifest (Sprint 12 Phase 7): what a retained
 * participant is actually carrying, regardless of who put it there. Closed
 * and display-safe — raw absolute paths and conversation ids never enter
 * this contract. Cost is provider-measured (`promptTokensDelta`) where the
 * engine could attribute a capability round; `sizeChars` is the honest
 * fallback with `isEstimate: true`. The manifest observes — it never gates,
 * edits, or trims prompt content.
 */
export interface ContextSourceEntry {
  kind: ContextSourceKind;
  origin: ContextSourceOrigin;
  label: string;
  configuredResource?: { group: ContextPathGroup; path: string };
  sizeChars: number;
  /** Provider-measured tokens attributed to this delivery, when available. */
  promptTokensDelta?: number;
  isEstimate: boolean;
  excerptVersion?: number;
  /**
   * Superseded by a later delivery: an excerpt revision for pins, a re-delivery
   * of the same resource for agent-fetched rows. Rendered dimmed, never vanished.
   */
  stale?: boolean;
  /** Host-minted retained artifact that delivered this source, when applicable. */
  artifactId?: string;
  /** Epoch ms when the material entered this participant's context. */
  deliveredAt: number;
  /**
   * The capability card turn that delivered this row (Workshop Wayfinding
   * D4). Absent when the call minted no card, and on rows stored earlier.
   */
  turnId?: string;
  /** The lines a `resource.read` returned, when the row is one (D4). */
  lineRange?: ContextSourceLineRange;
}

/** Facts reported for one completed provider request. */
export interface InferenceRequestObservation {
  /** Conservative window estimate from reported activity; never a provider expiry. */
  estimatedCacheExpiresAt?: number;
  /** Requested routing/model id that this estimate belongs to, including aliases. */
  cacheRequestModelId?: string;
  /** The tier which served the hit. */
  cacheRequestServiceTier?: ModelServiceTier;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd?: number;
  requestedMaxOutputTokens: number;
  finishReason?: string;
  contextCompression: ContextCompressionState;
  measuredAt: number;
}

/**
 * Who wrote a run's final reply: the provider, or the host in its place
 * when the provider's reply was unusable. Only a provider reply may be
 * attributed to a model (Workshop Wayfinding D7).
 */
export type InferenceReplySource = 'provider' | 'host-fallback';

/**
 * Which models answered one run (Workshop Wayfinding D7). `requestedModelId`
 * is the model the run's first request was sent to, captured when the run
 * started; `servedModelIds` are the distinct provider-reported models across
 * the run's requests, in first-use order, and empty when none were reported.
 */
export interface InferenceRunModels {
  requestedModelId: string;
  servedModelIds: string[];
}

/** An inference's role within the retained reply. */
export const INFERENCE_CALL_PURPOSES = ['reply', 'capability-follow-up', 'correction', 'capability'] as const;
export type InferenceCallPurpose = typeof INFERENCE_CALL_PURPOSES[number];

/** One inference. Missing fields were not established by its report. */
export interface InferenceCallEvidence {
  purpose: InferenceCallPurpose;
  requestedModelId?: string;
  servedModelId?: string;
  calledServiceTier?: ModelServiceTier;
  reportedServiceTier?: ModelServiceTier;
  standardFallback?: 'capacity' | 'unsupported';
  /** OpenRouter's own charge, `usage.cost`; for a BYOK call, OpenRouter's fee. */
  billedCostUsd?: number;
  promptTokens?: number;
  cachedPromptTokens?: number;
  /** Prompt tokens written to a provider cache (`prompt_tokens_details.cache_write_tokens`). */
  cacheWriteTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  /** Whether the call ran on the writer's own provider key (`usage.is_byok`); absent when unreported. */
  byok?: boolean;
  /** The provider's charge to the writer's key, present only beside `byok: true`. */
  upstreamCostUsd?: number;
  /** The provider that served the call, as OpenRouter names it ("Anthropic"). */
  servedProvider?: string;
  /** The lifetime the request's cache mark named, kept only beside a reported cache write. */
  cacheWriteTtl?: InferenceCacheWriteTtl;
}

/**
 * Unpriced BYOK calls with complete counts, grouped by model and cache
 * lifetime so an estimate can be made when shown (ADR 2026-11-29 addendum D6e).
 */
export interface InferenceChargeGroup {
  modelId: string;
  cacheWriteTtl?: InferenceCacheWriteTtl;
  calls: number;
  promptTokens: number;
  cachedPromptTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
}

/**
 * One of the writer's own provider keys, and what its calls cost: a key per
 * serving provider, so a turn on two keys says what each one was billed
 * (ADR 2026-11-29 addendum D6d, D6e, as amended after Astra's re-review).
 */
export interface InferenceChargeKey {
  /**
   * The serving provider ("Anthropic"). Absent for the one neutral key that
   * holds calls naming no provider, and calls past the bound of named keys:
   * those are never attributed to a key they may not have used.
   */
  provider?: string;
  reportedUsd: number;
  reportedCalls: number;
  unpriced: InferenceChargeGroup[];
  unknownCalls: number;
}

/**
 * What a set of calls cost and who billed it, bounded and additive: the one
 * input to the cost words (ADR 2026-11-29 addendum D6c–D6e). Never holds an
 * estimate; an unknown part is counted, never zero.
 */
export interface InferenceCharges {
  calls: number;
  /** OpenRouter's own charges: the reported sum, and calls that reported none. */
  openRouter: { usd: number; unknownCalls: number };
  /**
   * Present when any call ran on the writer's own provider key: named keys
   * sorted by provider, at most `INFERENCE_CHARGE_LIMITS.providers`, then at
   * most one neutral key (no `provider`) last.
   */
  byok?: { keys: InferenceChargeKey[] };
}

/** A cache mark's lifetime; a 1-hour write has its own catalog rate. */
export const INFERENCE_CACHE_WRITE_TTLS = ['5m', '1h'] as const;
export type InferenceCacheWriteTtl = typeof INFERENCE_CACHE_WRITE_TTLS[number];

export interface InferenceServiceTiers {
  /** Absent for an automatic request without a named tier. */
  requested?: ModelServiceTier;
  /** Tiers reported by OpenRouter. */
  served: ModelServiceTier[];
  unreported?: true;
  standardFallback?: 'capacity' | 'unsupported';
}

/** Backward-looking context and processed-traffic telemetry for one logical turn. */
export interface ContextBudgetSnapshot {
  /** Latest request's cache-window estimate, ephemeral with the context reading. */
  estimatedCacheExpiresAt?: number;
  cacheRequestModelId?: string;
  cacheRequestServiceTier?: ModelServiceTier;
  modelId: string;
  /** Provider-measured retained context after the latest committed reply. */
  contextTokens: number;
  promptTokens: number;
  completionTokens: number;
  peakPromptTokensThisTurn: number;
  requestedMaxOutputTokens: number;
  callsThisTurn: number;
  turnProcessedTokens: number;
  contextCompression: ContextCompressionState;
  measuredAt: number;
}

/** Approximate price for reading the held context once at the selected tier's input rate. */
export interface WorkshopColdReadEstimate {
  usd: number;
  contextTokens: number;
  modelLabel: string;
  serviceTier: ModelServiceTier;
}

/** Safe Workshop projection. Private conversation keys never enter this contract. */
export interface LabeledContextBudgetSnapshot {
  label: string;
  snapshot?: ContextBudgetSnapshot;
  /** The retained participant’s cache countdown can survive a reload independently of the context meter. */
  cacheEstimate?: {
    estimatedCacheExpiresAt: number;
    cacheRequestModelId: string;
    cacheRequestServiceTier?: ModelServiceTier;
    coldRead?: WorkshopColdReadEstimate;
  };
  /**
   * The active participant's context-source manifest (Sprint 12 Phase 7):
   * writer-declared entries first, then agent-fetched deliveries in
   * delivery order.
   */
  sources?: ContextSourceEntry[];
  /** The participant's context by part (ADR 2026-11-18); absent for a tool sidecar. */
  breakdown?: ContextBreakdown;
}
