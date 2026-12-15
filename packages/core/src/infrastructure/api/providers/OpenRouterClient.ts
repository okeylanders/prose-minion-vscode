import { openRouterEventData } from '@providers/OpenRouterEventStream';
/**
 * OpenRouter API Client
 * Handles communication with OpenRouter API for AI-powered analysis
 */

import { LogSink } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  ContextCompressionState,
  InferenceRequestObservation,
  TokenUsage
} from '@shared/types';
import { isHttpUrl, type UrlCitation, type ClaudeCacheTtl, type InferenceCallEvidence, type ModelServiceTier } from '@messages';
import type { OpenRouterMessage, OpenRouterRequestMessage, OpenRouterToolCall, OpenRouterUserContentParts } from '@providers/OpenRouterChatContracts';
import { withOpenRouterUserContentParts } from '@providers/OpenRouterUserContentBlocks';
import { OpenRouterToolCallAssembler, readOpenRouterToolCalls } from '@providers/OpenRouterToolCalls';
import {
  prepareOpenRouterPromptCacheRequest,
  getOpenRouterPromptCacheTtlSeconds,
  shouldStartOpenRouterPromptCacheEstimate,
  OpenRouterPreparedMessages
} from '@providers/OpenRouterPromptCachePolicy';

export type { OpenRouterMessage, OpenRouterToolCall } from '@providers/OpenRouterChatContracts';

const UNSTRUCTURED_ERROR_BODY_CHARACTERS = 1_000;

export interface OpenRouterRequest extends Omit<OpenRouterPreparedMessages, 'messages'> {
  messages: readonly OpenRouterRequestMessage[];
  model: string;
  temperature?: number;
  max_tokens?: number;
  service_tier?: 'default' | 'flex' | 'priority';
  reasoning?: OpenRouterReasoningOptions;
  usage?: { include: boolean };
}

export interface OpenRouterCompletionOptions {
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  tools?: OpenRouterWebSearchTool[];
  reasoning?: OpenRouterReasoningOptions;
  /** Opaque routing hint for retained history. Never include the raw value in logs or wire payloads. */
  routingKey?: string;
  claudeCacheTtl?: ClaudeCacheTtl;
  /**
   * The model this one request goes to, whatever the client's model is by
   * then: a run the writer approved at a named model and price (Craft Flags,
   * PR #177 F-01). Absent, the client's own model.
   */
  model?: string;
  serviceTier?: ModelServiceTier;
  /**
   * The parts each retained user message is sent as (ADR 2026-12-09 D7),
   * asked while the request is built. Absent, every message is its text.
   */
  userContent?: OpenRouterUserContentParts;
}

/**
 * How much a reasoning model may think: an effort, or a token budget
 * (`maxTokens`, sent as `reasoning.max_tokens`; Draft Edit's reasoning
 * levels, ADR 2026-10-21). OpenRouter normalizes either across providers;
 * a model may honor it closely, roughly or not at all.
 */
export type OpenRouterReasoningOptions =
  | { effort: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'none'; exclude?: boolean }
  | { maxTokens: number; exclude?: boolean };

export interface OpenRouterWebSearchTool {
  type: 'openrouter:web_search';
  parameters: {
    engine: 'auto';
    max_uses: number;
    max_total_results: number;
  };
}

export interface OpenRouterResponse {
  id: string;
  model: string;
  choices: Array<{
    message: {
      role: string;
      content: unknown;
      annotations?: unknown;
      // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire field.
      tool_calls?: unknown;
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    // Some providers may include cost fields via OpenRouter
    cost?: number;
    cost_details?: {
      upstream_inference_cost?: number;
    };
    prompt_tokens_details?: {
      cached_tokens?: number;
      cache_write_tokens?: number;
    };
  };
  openrouter_metadata?: unknown;
  service_tier?: unknown;
}

interface OpenRouterErrorPayload {
  code?: unknown;
  message?: unknown;
  metadata?: {
    error_type?: unknown;
    provider_code?: unknown;
  };
}

/** The wire shape of a reasoning setting: a token budget goes as `max_tokens`. */
function toReasoningRequest(reasoning: OpenRouterReasoningOptions): Record<string, unknown> {
  const exclude = reasoning.exclude !== undefined ? { exclude: reasoning.exclude } : {};
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire field.
  return 'maxTokens' in reasoning ? { max_tokens: reasoning.maxTokens, ...exclude } : { effort: reasoning.effort, ...exclude };
}

export type OpenRouterInferenceUsage = Pick<InferenceCallEvidence,
  'billedCostUsd' | 'promptTokens' | 'cachedPromptTokens' | 'outputTokens' | 'reasoningTokens'>;

function usageField(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function reportedTokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** Strict wire facts for the receipt, independent of the legacy counters' aliases/defaults. */
function readInferenceUsage(raw: unknown): OpenRouterInferenceUsage {
  const cost = usageField(raw, 'cost');
  const billedCostUsd = typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : undefined;
  const promptTokens = reportedTokenCount(usageField(raw, 'prompt_tokens'));
  const cachedPromptTokens = reportedTokenCount(usageField(usageField(raw, 'prompt_tokens_details'), 'cached_tokens'));
  const outputTokens = reportedTokenCount(usageField(raw, 'completion_tokens'));
  const reasoningTokens = reportedTokenCount(usageField(usageField(raw, 'completion_tokens_details'), 'reasoning_tokens'));
  return {
    ...(billedCostUsd !== undefined && { billedCostUsd }),
    ...(promptTokens !== undefined && { promptTokens }),
    ...(cachedPromptTokens !== undefined && { cachedPromptTokens }),
    ...(outputTokens !== undefined && { outputTokens }),
    ...(reasoningTokens !== undefined && { reasoningTokens })
  };
}

interface OpenRouterInferenceFacts {
  readonly inferenceUsage: OpenRouterInferenceUsage;
  readonly servedModelId?: string;
  readonly servedServiceTier?: ModelServiceTier;
}

/** A structured provider failure that callers can classify without parsing copy. */
export class OpenRouterApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly errorType?: string,
    readonly retryAfterSeconds?: number,
    readonly standardFallback?: StandardFallback,
    readonly inferenceStarted?: true,
    readonly inferenceFacts?: OpenRouterInferenceFacts
  ) {
    super(message);
    this.name = 'OpenRouterApiError';
  }
}

/** A reader failure keeps the physical stream's facts and its cancellation classification. */
class OpenRouterStreamReadError extends Error {
  constructor(readonly cause: unknown, readonly inferenceFacts: OpenRouterInferenceFacts) {
    super(isRecord(cause) && typeof cause.message === 'string' ? cause.message : 'OpenRouter stream interrupted');
    this.name = isRecord(cause) && typeof cause.name === 'string' ? cause.name : 'Error';
  }
}

export function openRouterFailureFacts(error: unknown): OpenRouterInferenceFacts | undefined {
  if (error instanceof OpenRouterApiError || error instanceof OpenRouterStreamReadError) {
    return error.inferenceFacts;
  }
  return undefined;
}

type StandardFallback = 'capacity' | 'unsupported';

const SERVICE_TIER_REFUSAL_TYPES = new Set(['unsupported_service_tier', 'service_tier_not_supported']);
const SERVICE_TIER_CAPACITY_TYPES = new Set(['service_tier_capacity_exceeded', 'flex_capacity_exceeded', 'insufficient_capacity']);

function requestServiceTier(tier: ModelServiceTier | undefined): Pick<OpenRouterRequest, 'service_tier'> {
  if (tier === 'economy') {
    return { service_tier: 'flex' };
  }
  if (tier === 'fast') {
    return { service_tier: 'priority' };
  }
  return tier === 'standard' ? { service_tier: 'default' } : {};
}

function reportedServiceTier(value: unknown): ModelServiceTier | undefined {
  switch (value) {
    case 'default':
    case 'standard': return 'standard';
    case 'flex': return 'economy';
    case 'priority':
    case 'fast': return 'fast';
    default: return undefined;
  }
}

/** Only a structured, pre-generation tier refusal can authorize a replay. */
function standardFallback(
  status: number | undefined, errorType: string | undefined, providerCode: unknown
): StandardFallback | undefined {
  const matches = (codes: ReadonlySet<string>) =>
    (errorType !== undefined && codes.has(errorType)) || (typeof providerCode === 'string' && codes.has(providerCode));
  if ((status === 400 || status === 422) && matches(SERVICE_TIER_REFUSAL_TYPES)) {
    return 'unsupported';
  }
  if ((status === 503 && errorType === 'provider_overloaded')
    || ((status === 429 || status === 503) && matches(SERVICE_TIER_CAPACITY_TYPES))) {
    return 'capacity';
  }
  return undefined;
}

const PRE_GENERATION_FIELDS = new Set([
  'id', 'model', 'object', 'created', 'provider', 'service_tier', 'system_fingerprint',
  'openrouter_metadata', 'choices', 'usage', 'error'
]);
const PRE_GENERATION_CHOICE_FIELDS = new Set(['index', 'delta', 'finish_reason', 'native_finish_reason', 'logprobs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isEmptyDelta(delta: unknown): boolean {
  if (!isRecord(delta)) {
    return false;
  }
  return Object.entries(delta).every(([field, value]) => {
    switch (field) {
      case 'role':
        return value === 'assistant';
      case 'content':
      case 'refusal':
      case 'reasoning':
      case 'reasoning_content':
        return value === null || value === '';
      case 'annotations':
      case 'tool_calls':
      case 'reasoning_details':
        return value === null || (Array.isArray(value) && value.length === 0);
      default:
        return false;
    }
  });
}

/** Only a well-shaped metadata/role event can prove that it contains no generation. */
function isPreGenerationEnvelope(value: unknown): boolean {
  if (!isRecord(value) || Object.keys(value).some(field => !PRE_GENERATION_FIELDS.has(field)) || value.usage != null) {
    return false;
  }
  for (const key of ['id', 'model', 'object', 'provider', 'service_tier', 'system_fingerprint']) {
    if (value[key] != null && typeof value[key] !== 'string') {
      return false;
    }
  }
  if ((value.created != null && typeof value.created !== 'number')
    || (value.error != null && !isRecord(value.error))
    || (value.openrouter_metadata != null && !isRecord(value.openrouter_metadata))) {
    return false;
  }
  if (value.choices === undefined) {
    return true;
  }
  return Array.isArray(value.choices) && value.choices.every(choice =>
    isRecord(choice) && Object.keys(choice).every(field => PRE_GENERATION_CHOICE_FIELDS.has(field))
    && (choice.index === undefined || (typeof choice.index === 'number' && Number.isSafeInteger(choice.index) && choice.index >= 0))
    && choice.finish_reason == null && choice.native_finish_reason == null && choice.logprobs == null
    && isEmptyDelta(choice.delta)
  );
}

/** Normalize only the material context-compression fact; discard all raw router metadata. */
export const normalizeContextCompression = (metadata: unknown): ContextCompressionState => {
  if (metadata === undefined || metadata === null) return 'unknown';
  if (typeof metadata !== 'object' || Array.isArray(metadata)) return 'unknown';
  // Only an explicit pipeline that omits the stage proves "not applied";
  // metadata without a readable pipeline is schema drift, not evidence.
  const pipeline = (metadata as { pipeline?: unknown }).pipeline;
  if (!Array.isArray(pipeline)) return 'unknown';
  return pipeline.some(stage => (
    typeof stage === 'object' &&
    stage !== null &&
    !Array.isArray(stage) &&
    (stage as { type?: unknown }).type === 'context_compression'
  )) ? 'applied' : 'not-applied';
};

export class OpenRouterClient {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://openrouter.ai/api/v1';
  private model: string;
  private readonly outputChannel?: LogSink;

  constructor(apiKey: string, model?: string, outputChannel?: LogSink) {
    this.apiKey = apiKey;
    this.model = model || 'z-ai/glm-4.6';
    this.outputChannel = outputChannel;
  }

  getModel(): string {
    return this.model;
  }

  /** Future requests use the new model; an already-dispatched fetch is unchanged. */
  setModel(model: string): void {
    const normalized = model.trim();
    if (!normalized) {
      throw new Error('OpenRouter model id cannot be empty');
    }
    this.model = normalized;
  }

  /** The cache policy's messages, then each user message the resolver answers for as its parts. */
  private async prepareMessages(
    model: string,
    messages: readonly OpenRouterMessage[],
    options?: OpenRouterCompletionOptions
  ): Promise<Omit<OpenRouterPreparedMessages, 'messages'> & { messages: readonly OpenRouterRequestMessage[] }> {
    const prepared = prepareOpenRouterPromptCacheRequest(model, messages, options?.routingKey, options?.claudeCacheTtl);
    return { ...prepared, messages: await withOpenRouterUserContentParts(prepared.messages, messages, options?.userContent) };
  }

  async createChatCompletion(
    messages: OpenRouterMessage[],
    options?: OpenRouterCompletionOptions
  ): Promise<{
    content: string;
    finishReason?: string;
    usage?: TokenUsage;
    /** Completion tokens the provider reported as reasoning; absent when unreported. */
    reasoningTokens?: number;
    observation?: InferenceRequestObservation;
    /**
     * The model the provider's response named, absent when it named none.
     * Never the requested model: `observation.modelId` keeps that fallback
     * for context telemetry, and a model stamp must not (ADR 2026-11-03 D7).
     */
    servedModelId?: string;
    servedServiceTier?: ModelServiceTier;
    inferenceUsage?: OpenRouterInferenceUsage;
    /** Explicit Standard routing with an absent response tier. Cache identity only. */
    standardCacheRoute?: true;
    id?: string;
    citations?: UrlCitation[];
    /**
     * Function calls the model returned as structure, beside the content and
     * apart from web-search citations; absent when it made none. A reply
     * that is only a call has empty `content`.
     */
    toolCalls?: OpenRouterToolCall[];
  }> {
    const requestedModel = options?.model ?? this.model;
    const requestedMaxOutputTokens = options?.maxTokens ?? PROMPT_BUDGETS.inferenceContext.defaultOutputTokens;
    // A request with no content resolver is built without a wait, as it always was.
    const prepared = options?.userContent
      ? await this.prepareMessages(requestedModel, messages, options)
      : prepareOpenRouterPromptCacheRequest(requestedModel, messages, options?.routingKey, options?.claudeCacheTtl);
    const requestStartedAt = Date.now();
    const response = await this.fetchCompletion({
      model: requestedModel,
      ...prepared,
      ...requestServiceTier(options?.serviceTier),
      temperature: options?.temperature ?? 0.7,
      max_tokens: requestedMaxOutputTokens,
      usage: { include: true },
      ...(options?.reasoning ? { reasoning: toReasoningRequest(options.reasoning) } : {}),
      ...(options?.tools ? { tools: options.tools } : {})
    }, options?.signal);

    if (!response.ok) {
      throw await this.readApiError(response);
    }

    const data = (await response.json()) as OpenRouterResponse & { error?: OpenRouterErrorPayload };

    if (data.error) {
      const preGeneration = isPreGenerationEnvelope(data);
      const inference = preGeneration ? undefined : this.readInferenceFacts(data);
      throw this.toApiError(data.error, undefined, undefined, preGeneration, inference);
    }

    // An HTTP success can carry billed usage even when it has no answer.
    if (!Array.isArray(data.choices) || !isRecord(data.choices[0]?.message)) {
      throw new OpenRouterApiError('No response from OpenRouter API', undefined, undefined, undefined,
        undefined, true, this.readInferenceFacts(data));
    }

    const usage = this.toTokenUsage(data.usage);
    const inferenceUsage = readInferenceUsage(data.usage);
    const { reasoningTokens } = inferenceUsage;
    const servedModelId = reportedModelId(data.model);
    const servedServiceTier = reportedServiceTier(data.service_tier);
    const standardCacheRoute = options?.serviceTier === 'standard' && data.service_tier === undefined;
    const toolCalls = readOpenRouterToolCalls(data.choices[0].message.tool_calls);
    return {
      id: data.id,
      ...(servedServiceTier && { servedServiceTier }),
      ...(standardCacheRoute && { standardCacheRoute: true as const }),
      ...(servedModelId ? { servedModelId } : {}),
      ...(toolCalls ? { toolCalls } : {}),
      content: this.toAssistantContent(data.choices[0].message.content, toolCalls?.length ?? 0),
      finishReason: data.choices[0]?.finish_reason,
      usage,
      inferenceUsage,
      ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
      citations: this.toUrlCitations(data.choices[0].message.annotations),
      observation: usage ? this.toObservation(
        data.model || requestedModel,
        requestedMaxOutputTokens,
        usage,
        data.choices[0]?.finish_reason,
        data.openrouter_metadata,
        this.estimateCacheExpiry(requestedModel, data.model || requestedModel, options, usage, requestStartedAt),
        requestedModel,
        servedServiceTier ?? (standardCacheRoute ? 'standard' : undefined)
      ) : undefined
    };
  }

  /**
   * OpenRouter's OpenAI-compatible response permits `message.content: null`
   * when a provider finishes without emitting a final answer. Normalize that
   * provider edge here so downstream orchestration can keep an honest string
   * contract and report an empty response instead of crashing during cleanup.
   */
  private toAssistantContent(content: unknown, toolCallCount = 0): string {
    if (typeof content === 'string') return content;
    this.outputChannel?.appendLine(
      `[OpenRouterClient] Provider returned ${content === null ? 'null' : typeof content} assistant content` +
      (toolCallCount > 0 ? ` beside ${toolCallCount} native tool call(s)` : '') +
      '; treating it as an empty response.'
    );
    return '';
  }

  /**
   * Create a streaming chat completion using Server-Sent Events (SSE).
   * Yields tokens progressively as they arrive from the server.
   * When cancelled via signal, server stops generating (saves tokens).
   */
  async *createStreamingChatCompletion(
    messages: OpenRouterMessage[],
    options?: OpenRouterCompletionOptions
  ): AsyncGenerator<{
    token: string;
    done: boolean;
    id?: string;
    usage?: TokenUsage;
    reasoningTokens?: number;
    finishReason?: string;
    observation?: InferenceRequestObservation;
    /** As for `createChatCompletion`: on content and terminal chunks, once a frame named it. */
    servedModelId?: string;
    servedServiceTier?: ModelServiceTier;
    inferenceUsage?: OpenRouterInferenceUsage;
    /** Explicit Standard routing with an absent response tier. Cache identity only. */
    standardCacheRoute?: true;
    citations?: UrlCitation[];
    /** On the terminal chunk only: the stream's function calls, stitched whole. */
    toolCalls?: OpenRouterToolCall[];
  }> {
    const requestedModel = options?.model ?? this.model;
    const requestedMaxOutputTokens = options?.maxTokens ?? PROMPT_BUDGETS.inferenceContext.defaultOutputTokens;
    // A request with no content resolver is built without a wait, as it always was.
    const prepared = options?.userContent
      ? await this.prepareMessages(requestedModel, messages, options)
      : prepareOpenRouterPromptCacheRequest(requestedModel, messages, options?.routingKey, options?.claudeCacheTtl);
    const requestStartedAt = Date.now();
    const response = await this.fetchCompletion({
      model: requestedModel,
      ...prepared,
      stream: true,
      ...requestServiceTier(options?.serviceTier),
      temperature: options?.temperature ?? 0.7,
      max_tokens: requestedMaxOutputTokens,
      stream_options: { include_usage: true },
      ...(options?.reasoning ? { reasoning: toReasoningRequest(options.reasoning) } : {}),
      ...(options?.tools ? { tools: options.tools } : {})
    }, options?.signal);

    if (!response.ok) {
      throw await this.readApiError(response);
    }

    if (!response.body) {
      throw new Error('No response body from OpenRouter API');
    }

    let servedServiceTier: ModelServiceTier | undefined;
    let inferenceUsage: OpenRouterInferenceUsage = {};
    let servedModelId: string | undefined;
    const reader = response.body.getReader();

    try {
      let finishReason: string | undefined;
      let usage: TokenUsage | undefined;
      let rawServiceTier: unknown;
      let inferenceStarted = false;
      let responseModel = requestedModel;
      // Tests and non-browser host adapters may provide a minimal fetch shape
      // without Headers; stream frames still carry the canonical response id.
      let responseId = response.headers?.get('X-Generation-Id') ?? undefined;
      let routerMetadata: unknown;
      let terminalEmitted = false;
      let citations: UrlCitation[] | undefined;
      const toolCallAssembler = new OpenRouterToolCallAssembler();
      const terminal = () => {
        const toolCalls = toolCallAssembler.finish();
        return { ...terminalFacts(), ...(toolCalls ? { toolCalls } : {}) };
      };
      const terminalFacts = () => {
        const standardCacheRoute = options?.serviceTier === 'standard' && rawServiceTier === undefined;
        return {
          token: '',
          done: true,
          id: responseId,
          usage,
          ...(servedServiceTier && { servedServiceTier }),
          ...(standardCacheRoute && { standardCacheRoute: true as const }),
          inferenceUsage,
          ...(inferenceUsage.reasoningTokens !== undefined ? { reasoningTokens: inferenceUsage.reasoningTokens } : {}),
          finishReason,
          ...(servedModelId ? { servedModelId } : {}),
          observation: usage ? this.toObservation(
            responseModel,
            requestedMaxOutputTokens,
            usage,
            finishReason,
            routerMetadata,
            this.estimateCacheExpiry(requestedModel, responseModel, options, usage, requestStartedAt),
            requestedModel,
            servedServiceTier ?? (standardCacheRoute ? 'standard' : undefined)
          ) : undefined,
          citations
        };
      };
      for await (const data of openRouterEventData(reader)) {
        if (data === '[DONE]') {
          terminalEmitted = true;
          yield terminal();
          return;
        }

        try {
          const parsed = JSON.parse(data);
          inferenceStarted ||= !isPreGenerationEnvelope(parsed);
          if (typeof parsed.id === 'string' && parsed.id) {
            responseId = parsed.id;
          }
          const delta = parsed.choices?.[0]?.delta;
          const token = delta?.content || '';
          const finish = parsed.choices?.[0]?.finish_reason;
          const priorTier = servedServiceTier;
          if (parsed.service_tier !== undefined) {
            rawServiceTier = parsed.service_tier;
            servedServiceTier = reportedServiceTier(rawServiceTier);
          }
          const namesNewTier = priorTier !== servedServiceTier;

          if (finish) {
            finishReason = finish;
          }
          if (parsed.usage) {
            // Providers can send accounting in several partial frames. Only a validated update replaces a known field.
            inferenceUsage = { ...inferenceUsage, ...readInferenceUsage(parsed.usage) };
          }
          const chunkModel = reportedModelId(parsed.model);
          const namesNewModel = chunkModel !== undefined && chunkModel !== servedModelId;
          if (chunkModel) {
            responseModel = chunkModel;
            servedModelId = chunkModel;
          }
          if (parsed.error) {
            const inference = inferenceStarted ? { inferenceUsage, servedModelId, servedServiceTier } : undefined;
            throw this.toApiError(parsed.error, undefined, undefined, !inferenceStarted, inference);
          }
          const chunkUsage = this.toTokenUsage(parsed.usage);
          if (chunkUsage) {
            usage = chunkUsage;
          }
          if (parsed.openrouter_metadata !== undefined) routerMetadata = parsed.openrouter_metadata;
          const chunkCitations = this.toUrlCitations(
            delta?.annotations ?? parsed.choices?.[0]?.message?.annotations
          );
          if (chunkCitations?.length) citations = this.mergeUrlCitations(citations, chunkCitations);
          toolCallAssembler.add(delta?.tool_calls);

          if (token) {
            // The model rides with the content too, so a stream the provider
            // breaks off after content still says who wrote it (D7).
            yield { token, done: false, ...(servedModelId && { servedModelId }), ...(servedServiceTier && { servedServiceTier }) };
          } else if (namesNewModel || namesNewTier) {
            // A frame that only names the model still reaches the caller at
            // once: a stream that ends or errors before its terminal chunk
            // must not lose it (Astra F-03).
            yield { token: '', done: false, ...(servedModelId && { servedModelId }), ...(servedServiceTier && { servedServiceTier }) };
          }
        } catch (error) {
          if (error instanceof OpenRouterApiError) {
            throw error;
          }
          // Unreadable data cannot establish that the provider did no work.
          inferenceStarted = true;
          this.outputChannel?.appendLine('[OpenRouterClient] Skipped unreadable event-stream data');
        }
      }
      if (!terminalEmitted && (finishReason || usage)) yield terminal();
    } catch (error) {
      // Cancel the underlying stream body on abort
      if (response.body) {
        await response.body.cancel().catch(() => {});
      }
      if (error instanceof OpenRouterApiError) {
        throw error;
      }
      throw new OpenRouterStreamReadError(error, { inferenceUsage, servedModelId, servedServiceTier });
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Check if API key is configured
   */
  static isConfigured(apiKey?: string): boolean {
    return Boolean(apiKey && apiKey.trim().length > 0);
  }

  private async fetchCompletion(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    try {
      return await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'HTTP-Referer': 'https://github.com/okeylanders/prose-minion-vscode',
          'X-Title': 'Prose Minion VS Code Extension',
          'X-OpenRouter-Metadata': 'enabled'
        },
        signal,
        body: JSON.stringify(body)
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new OpenRouterApiError(
        `OpenRouter request could not reach the provider: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        'network'
      );
    }
  }

  private async readApiError(response: Response): Promise<OpenRouterApiError> {
    const body = await response.text();
    let payload: OpenRouterErrorPayload | undefined;
    let parsed: (Partial<OpenRouterResponse> & { error?: OpenRouterErrorPayload }) | undefined;
    try {
      parsed = JSON.parse(body);
      payload = isRecord(parsed?.error) ? parsed.error : undefined;
    } catch {
      // Plain-text/HTML gateway bodies are third-party diagnostics. Keep a
      // bounded, one-line excerpt so they cannot flood the Output channel or
      // masquerade as Prose Minion-authored copy in the webview.
    }
    // An unreadable envelope can't establish that no billable work began.
    const preGeneration = payload !== undefined && isPreGenerationEnvelope(parsed);
    const inference = preGeneration ? undefined : this.readInferenceFacts(parsed);
    const retryAfter = Number(response.headers?.get('Retry-After'));
    return this.toApiError(
      payload ?? { message: this.unstructuredErrorBody(body) },
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      preGeneration,
      inference
    );
  }

  private readInferenceFacts(data?: Partial<OpenRouterResponse>): OpenRouterInferenceFacts {
    return {
      inferenceUsage: readInferenceUsage(data?.usage),
      servedModelId: reportedModelId(data?.model),
      servedServiceTier: reportedServiceTier(data?.service_tier)
    };
  }

  private unstructuredErrorBody(body: string): string {
    const normalized = body.replace(/\s+/g, ' ').trim();
    if (!normalized) {
      return 'Unstructured provider response contained no readable text.';
    }
    const truncated = normalized.length > UNSTRUCTURED_ERROR_BODY_CHARACTERS;
    const excerpt = normalized.slice(0, UNSTRUCTURED_ERROR_BODY_CHARACTERS);
    return `Unstructured provider response: ${excerpt}${truncated ? '…' : ''}`;
  }

  private toApiError(
    payload: OpenRouterErrorPayload,
    fallbackStatus?: number,
    retryAfterSeconds?: number,
    preGeneration = false,
    inference?: OpenRouterInferenceFacts
  ): OpenRouterApiError {
    const payloadStatus = typeof payload.code === 'number' ? payload.code : undefined;
    const status = fallbackStatus && fallbackStatus !== 200 ? fallbackStatus : payloadStatus;
    const message = typeof payload.message === 'string' && payload.message.trim()
      ? payload.message.trim()
      : 'OpenRouter could not complete the request.';
    const errorType = typeof payload.metadata?.error_type === 'string'
      ? payload.metadata.error_type
      : undefined;
    return new OpenRouterApiError(
      `OpenRouter API error${status ? ` ${status}` : ''}: ${message}`,
      status,
      errorType,
      retryAfterSeconds,
      preGeneration ? standardFallback(status, errorType, payload.metadata?.provider_code) : undefined,
      inference ? true : undefined,
      inference
    );
  }

  private toTokenUsage(raw: any): TokenUsage | undefined {
    if (!raw) return undefined;
    const cost = raw.cost ?? raw.costUsd ?? raw.cost_usd;
    const costNum = cost !== undefined && cost !== null ? Number(cost) : undefined;
    const reportedTokens = (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
    return {
      promptTokens: Number(raw.prompt_tokens) || 0,
      completionTokens: Number(raw.completion_tokens) || 0,
      totalTokens: Number(raw.total_tokens) || 0,
      costUsd: Number.isFinite(costNum) ? costNum : undefined,
      cachedTokens: reportedTokens(raw.prompt_tokens_details?.cached_tokens),
      cacheWriteTokens: reportedTokens(raw.prompt_tokens_details?.cache_write_tokens)
    };
  }

  private toUrlCitations(raw: unknown): UrlCitation[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    const citations = raw.flatMap((annotation): UrlCitation[] => {
      if (typeof annotation !== 'object' || annotation === null) {
        return [];
      }
      const source = (annotation as { url_citation?: unknown }).url_citation;
      if (typeof source !== 'object' || source === null) {
        return [];
      }
      const value = source as Record<string, unknown>;
      if (!isHttpUrl(value.url)) {
        return [];
      }
      return [{
        url: value.url,
        title: typeof value.title === 'string' ? value.title : undefined,
        startIndex: typeof value.start_index === 'number' ? value.start_index : undefined,
        endIndex: typeof value.end_index === 'number' ? value.end_index : undefined
      }];
    });
    const dropped = raw.length - citations.length;
    if (dropped > 0) {
      this.outputChannel?.appendLine(`[OpenRouterClient] Dropped ${dropped}/${raw.length} unparseable citation annotation(s)`);
    }
    const merged = this.mergeUrlCitations(undefined, citations);
    if (merged?.length) {
      this.outputChannel?.appendLine(
        `[OpenRouterClient] Parsed ${merged.length} web citation(s) from ${raw.length} annotation(s)`
      );
    }
    return merged;
  }

  private mergeUrlCitations(
    current: UrlCitation[] | undefined,
    additions: UrlCitation[]
  ): UrlCitation[] | undefined {
    // `merged` is a shallow copy, so its entries are still shared with `current`
    // and `additions`. Copy on insert and replace on backfill so a caller holding
    // either array never observes a citation changing under it.
    const merged = [...(current ?? [])];
    for (const citation of additions) {
      const index = merged.findIndex((entry) => entry.url === citation.url);
      if (index < 0) {
        merged.push({ ...citation });
      } else if (!merged[index].title?.trim() && citation.title?.trim()) {
        merged[index] = { ...merged[index], title: citation.title };
      }
    }
    return merged.length > 0 ? merged : undefined;
  }

  private estimateCacheExpiry(
    requestedModel: string,
    responseModel: string,
    options: OpenRouterCompletionOptions | undefined,
    usage: TokenUsage,
    requestStartedAt: number
  ): number | undefined {
    if (!options?.routingKey || !shouldStartOpenRouterPromptCacheEstimate(requestedModel, usage)) {
      return undefined;
    }
    const ttl = getOpenRouterPromptCacheTtlSeconds(requestedModel, options.claudeCacheTtl);
    if (ttl === undefined || ttl !== getOpenRouterPromptCacheTtlSeconds(responseModel, options.claudeCacheTtl)) {
      return undefined;
    }
    // Dispatch time is conservative for both confirmed activity and assumed
    // Muse admission: a long generation must not extend the displayed window.
    return requestStartedAt + ttl * 1000;
  }

  private toObservation(
    modelId: string,
    requestedMaxOutputTokens: number,
    usage: TokenUsage,
    finishReason: string | undefined,
    routerMetadata: unknown,
    estimatedCacheExpiresAt?: number,
    cacheRequestModelId?: string,
    cacheServiceTier?: ModelServiceTier
  ): InferenceRequestObservation {
    const contextCompression = normalizeContextCompression(routerMetadata);
    if (routerMetadata !== undefined && contextCompression === 'unknown') {
      this.outputChannel?.appendLine(
        '[OpenRouterClient] Router metadata schema did not contain a readable pipeline; context compression is unknown.'
      );
    }
    return {
      modelId,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      totalTokens: usage.totalTokens,
      costUsd: usage.costUsd,
      requestedMaxOutputTokens,
      finishReason,
      contextCompression,
      ...(contextCompression !== 'applied' && estimatedCacheExpiresAt !== undefined && cacheServiceTier !== undefined
        ? { estimatedCacheExpiresAt, cacheRequestModelId, ...(cacheServiceTier !== 'standard' && { cacheRequestServiceTier: cacheServiceTier }) } : {}),
      measuredAt: Date.now()
    };
  }
}

/** A response's `model` only when the provider actually named one. */
function reportedModelId(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}
