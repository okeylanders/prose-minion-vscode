import { LogSink, SettingsStore } from '@/platform';
import {
  openRouterFailureFacts,
  OpenRouterApiError,
  OpenRouterClient,
  type OpenRouterInferenceUsage,
  OpenRouterMessage
} from '@providers/OpenRouterClient';
import type { InferenceCallEvidence, InferenceCallPurpose, InferenceServiceTiers, ModelServiceTier, UrlCitation } from '@messages';
import {
  ConversationArchiveEntryV1,
  ConversationExportTarget,
  ConversationHistoryCounts,
  ConversationImportOutcome,
  ConversationImportTarget,
  ConversationManager,
  ConversationNotFoundError,
  ConversationSystemMessageReplacement
} from './ConversationManager';
import { conversationCacheEstimate, type ConversationCacheEstimate } from './ConversationCacheMetadata';
import { getNonRenewingPromptCacheWindowMs } from '@providers/OpenRouterPromptCachePolicy';
import { adaptNativeToolCalls } from '@orchestration/AgentNativeToolCalls';
import {
  AgentCapabilityRejection,
  AgentNativeToolCall,
  AGENT_FINAL_REPLY_REFUSED,
  AGENT_RUN_INTERRUPTED_FINISH_REASON,
  AGENT_RUN_TRUNCATED_SUFFIX,
  isAgentRunIncomplete,
  AgentRunOptions,
  AnyAgentCapability,
  CapabilityArtifact,
  CapabilityDeliveredSource,
  CapabilityFulfillment,
  ContinuationRunRequest,
  ExecutionResult,
  InitialRunRequest,
  RunCompletionChoice,
  RunPolicy
} from './AgentRunContracts';
import {
  contextSourcesCommitLogLine,
  ContextSourceReadIdentity,
  StoredContextSourceEntry
} from '@orchestration/ContextSourceRecord';
import type { ConversationContextAccount } from '@orchestration/ContextTallyRecord';
import { measureConversationWindow } from '@orchestration/ConversationWindowMeasure';
import { agentUserContentExtraTokens } from '@orchestration/AgentUserContent';
import type { AgentUserContentResolver, CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { findExecutableMarkerIndex } from './ResourceReadXmlCodec';
import { trimmedAllowance, withThinkingTime } from '@orchestration/ReasoningRequest';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { getModelRunTokenLimits } from '@providers/ModelRunCapabilities';
import { AGENT_RUN_NO_REPLY_NOTE, AGENT_RUN_TRUNCATED_FIXED_SUFFIX, noReplyAtCeilingNotice } from '@shared/constants/agentRunTruncation';
import { untilAborted } from '@/utils/untilAborted';
import { wrapAgentFetchedArtifactEvidence } from '@/utils/workshopPromptFrames';
import { coerceClaudeCacheTtl } from '@messages';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import {
  AgentContextWindowExceededError,
  assertRequestFitsContext,
  exceedsContextWindow,
  estimateRequestTokens,
  measureContextWindow,
  withheldEvidenceNotice
} from '@orchestration/RequestContextPreflight';
import {
  ContextBudgetSnapshot,
  ContextSourceEntry,
  InferenceRequestObservation,
  TokenUsage
} from '@shared/types';

const EVIDENCE_KIND = { guides: 'craft guide read', projectContext: 'project resource read', workshopToolContext: 'Workshop resource read', workshopPersona: 'Workshop capability' } as const;

export type StatusCallback = (message: string, tickerMessage?: string) => void;
/** A completed provider request may omit its usage measurements. */
/**
 * One completed provider request: its legacy counters, and the call's own
 * facts (who billed it, BYOK or not) when the client read any (#88).
 */
export type TokenUsageCallback = (usage: TokenUsage | undefined, call?: InferenceCallEvidence) => void;

function windowCallEvidence(
  requestedModelId: string, servedModelId: string | undefined, usage: OpenRouterInferenceUsage | undefined
): InferenceCallEvidence | undefined {
  return usage ? { purpose: 'reply', requestedModelId, ...(servedModelId && { servedModelId }), ...usage } : undefined;
}

const failedRunEvidence = new WeakMap<object, readonly InferenceCallEvidence[]>();

/** Evidence of completed or potentially billed calls before a failed nested run ended. */
export function inferenceCallsFromError(error: unknown): readonly InferenceCallEvidence[] | undefined {
  return typeof error === 'object' && error !== null ? failedRunEvidence.get(error) : undefined;
}

/** Failed requests that asked for thinking room, as each was sent, for the words of a refusal over credits: whether Max Tokens set the ceiling. */
const requestsWithThinkingRoom = new WeakMap<object, { readonly ceilingIsSetting: boolean }>();

function noteThinkingRoom(error: unknown, allowance: number, ceilingIsSetting = false): void {
  if (allowance > 0 && typeof error === 'object' && error !== null) {
    requestsWithThinkingRoom.set(error, { ceilingIsSetting });
  }
}

/** Carry observed calls when a caller has to wrap or combine a run failure. */
export function recordInferenceCallsOnError(error: object, calls: readonly InferenceCallEvidence[]): void {
  if (calls.length) {
    failedRunEvidence.set(error, calls);
  }
}

/** A rejected request is excluded when the provider's outcome establishes there was no inference. */
function providerCallCouldHaveRun(error: unknown): boolean {
  if (error instanceof AgentRunUnavailableError) {
    return false;
  }
  if (!(error instanceof OpenRouterApiError)) {
    return true;
  }
  return error.inferenceStarted === true
    || (error.standardFallback === undefined && ![400, 401, 402, 403, 404, 413, 422, 429].includes(error.status ?? 0));
}

export type AgentRunUnavailableReason =
  | 'missing-credentials'
  | 'authentication'
  | 'insufficient-credits'
  | 'token-budget-exceeded'
  | 'context-window-exceeded'
  | 'rate-limited'
  | 'provider-unavailable';

/** A retryable/configurable inability to answer, never a conversation turn. */
export class AgentRunUnavailableError extends Error {
  constructor(
    readonly reason: AgentRunUnavailableReason,
    readonly providerDetails?: string,
    readonly retryAfterSeconds?: number,
    /** The refused request asked for thinking room, which the provider's reserve counts (addendum 2026-12-22b T11). */
    readonly reservedThinking = false,
    /** The reply's ceiling was the writer's own setting, so lowering it would help (`AgentRunOptions.maxTokensIsSetting`). */
    ceilingIsSetting = false
  ) {
    super(AgentRunUnavailableError.messageFor(reason, retryAfterSeconds, reservedThinking, ceilingIsSetting));
    this.name = 'AgentRunUnavailableError';
  }

  private static messageFor(
    reason: AgentRunUnavailableReason,
    retryAfterSeconds?: number,
    reservedThinking = false,
    ceilingIsSetting = false
  ): string {
    switch (reason) {
      case 'missing-credentials':
        return 'The AI agent is unavailable. Add your OpenRouter API key to continue.';
      case 'authentication':
        return 'OpenRouter rejected the saved API key. Update it and try again.';
      case 'insufficient-credits':
        return reservedThinking
          ? 'OpenRouter refused this request for insufficient credits. It reserves the most a request could cost, room for thinking included. Add credits, or lower the model\'s Reasoning in the model picker'
            + (ceilingIsSetting ? ' or Max Tokens in settings, and try again.' : ', and try again.')
          : 'The OpenRouter account or API key has insufficient credits. Add credits and try again.';
      case 'token-budget-exceeded':
        return 'OpenRouter stopped the request at its token budget. Shorten the request or adjust the API key limit before trying again.';
      case 'context-window-exceeded':
        return 'This request exceeds the selected model\'s estimated context window. Reduce standing context or the excerpt, or switch to a model with a larger window. For a long conversation, start a fresh room with fewer inputs. This inference was not sent.';
      case 'rate-limited':
        return retryAfterSeconds
          ? `OpenRouter is rate limiting requests. Try again in about ${retryAfterSeconds} seconds.`
          : 'OpenRouter is rate limiting requests. Wait a moment and try again.';
      case 'provider-unavailable':
        return 'The selected AI provider is temporarily unavailable. Try again shortly.';
    }
  }
}

interface TerminationContext {
  readonly signal?: AbortSignal;
  dispose(): void;
}

type InferenceTurnFacts = Pick<TurnResult,
  'calledServiceTier' | 'servedModelId' | 'servedServiceTier' | 'standardFallback' | 'inferenceUsage'>;

interface TurnResult {
  readonly content: string;
  readonly providerResponseId?: string;
  /** Sanitized content emitted incrementally for a capability-enabled turn. */
  readonly visibleContent?: string;
  readonly finishReason?: string;
  readonly usage?: TokenUsage;
  /** Completion tokens the provider reported as reasoning; absent when unreported. */
  readonly reasoningTokens?: number;
  readonly observation?: InferenceRequestObservation;
  /** The model the provider's response named; absent when it named none (D7). */
  readonly servedModelId?: string;
  readonly calledServiceTier?: ModelServiceTier;
  readonly servedServiceTier?: ModelServiceTier;
  readonly inferenceUsage?: OpenRouterInferenceUsage;
  readonly standardCacheRoute?: true;
  readonly standardFallback?: InferenceServiceTiers['standardFallback'];
  /** The engine wrote this turn's content in place of an unusable reply. */
  readonly hostFallback?: true;
  readonly cancelled: boolean;
  /** Candidate XML tool calls are withheld from visible streaming until validated. */
  readonly exactRequest?: unknown;
  /** A protocol-shaped response failed structural or allow-list validation. */
  readonly invalidRequest?: AgentCapabilityRejection;
  /** The reply carried native tool calls its capability could not translate. */
  readonly untranslatedNativeCall?: boolean;
  readonly citations?: UrlCitation[];
}

const TOOL_CALL_OPEN = '<prose-minion-tool-call';
/**
 * How long a narrated-intent opener is held before streaming resumes. Live
 * narrations before a call run one or two sentences; anything longer is a
 * genuine answer that merely opened with "Let me check…", and holding it
 * would silently defeat progressive streaming.
 */
const NARRATION_HOLD_CHARS = 300;
const isProtocolPreambleOnly = (content: string): boolean =>
  /^\s*(?:```(?:xml)?|<\?xml\s+[^?]*\?>)?\s*$/i.test(content);
const isNarratedCapabilityIntent = (content: string): boolean =>
  /^(?:i\s+(?:need|want|will|must|should|have)\b[\s\S]{0,120}\b(?:access|load|read|request|pull|consult|check|review|use|look\s+up|analy[sz]e|search)\b|let me\s+(?:access|load|read|request|pull|consult|check|review|look\s+up|analy[sz]e|search)\b)/i
    .test(content.trimStart());

/**
 * A visibility guard, not an XML parser. The shared SAX codec remains the
 * only authority that decides whether a whole response is executable. This
 * guard holds a short suffix so protocol markup cannot leak when it arrives
 * across streaming chunks, while ordinary prose keeps flowing immediately.
 */
class ToolCallStreamVisibilityGuard {
  private pending = '';
  private visible = '';
  private blocked = false;
  private withheld = '';

  consume(token: string): string {
    if (this.blocked) {
      this.withheld += token;
      return '';
    }
    this.pending += token;
    // Backtick-quoted markers are mentions, not calls, and keep streaming as
    // ordinary text; only an executable marker starts withholding.
    const toolCallIndex = findExecutableMarkerIndex(this.pending);
    if (toolCallIndex !== -1) {
      const safe = this.pending.slice(0, toolCallIndex);
      // A common invalid response copies the illustrative XML inside a
      // Markdown fence. Do not leave that fence as the user's entire answer;
      // withholding it lets the engine request a final prose recovery.
      const visibleSafe = isProtocolPreambleOnly(safe) || isNarratedCapabilityIntent(safe) ? '' : safe;
      this.visible += visibleSafe;
      this.withheld = (visibleSafe ? '' : safe) + this.pending.slice(toolCallIndex);
      this.pending = '';
      this.blocked = true;
      return visibleSafe;
    }

    // Some models narrate their lookup decision before emitting the XML call.
    // Hold that short planning preamble so it can be discarded if a call
    // follows, while ordinary analysis prose keeps streaming as before.
    if (this.pending.length <= NARRATION_HOLD_CHARS && isNarratedCapabilityIntent(this.pending)) {
      return '';
    }

    // Retain one char beyond a full marker so a preceding backtick stays
    // available for the mention check above.
    const safeLength = Math.max(0, this.pending.length - TOOL_CALL_OPEN.length);
    const safe = this.pending.slice(0, safeLength);
    this.pending = this.pending.slice(safeLength);
    this.visible += safe;
    return safe;
  }

  finish(): string {
    if (this.blocked) {
      return '';
    }
    const safe = this.pending;
    this.pending = '';
    this.visible += safe;
    return safe;
  }

  /**
   * Everything withheld since the marker. Called only when the completed
   * turn classified as ordinary prose ('none'), so an answer that turned out
   * to merely resemble the protocol is restored rather than truncated.
   */
  flushWithheld(): string {
    const flushed = this.withheld;
    this.withheld = '';
    if (flushed) {
      this.visible += flushed;
      this.blocked = false;
    }
    return flushed;
  }

  get content(): string {
    return this.visible;
  }
}

/**
 * The single per-turn engine. It owns transport, cancellation, retention,
 * bounded capability/correction rounds, output visibility, token accounting,
 * and atomic history commits. Capability adapters own protocol and I/O.
 */
export class AgentRunEngine {
  private providerLifetime = new AbortController();

  /** Wakes queued work as soon as this transport retires. In-flight work keeps its own signal. */
  get providerDetached(): AbortSignal {
    return this.providerLifetime.signal;
  }

  private readonly conversationCleanupInterval: NodeJS.Timeout;
  private openRouterClient?: OpenRouterClient;
  private model: string;
  /** Log once per uninterrupted period of missing metadata for the current model. */
  private contextPreflightUnavailableModel?: string;
  /**
   * Conversation ids with an in-flight run, marked for the entire span in
   * which a run reads or commits history (ADR 2026-07-20). The between-run
   * system-message replacement seam consults this set, so a mode change can
   * never swap a system prompt out from under a run that already read it.
   */
  private readonly activeConversationIds = new Set<string>();

  constructor(
    openRouterClient: OpenRouterClient | undefined,
    private readonly conversationManager: ConversationManager,
    private statusCallback?: StatusCallback,
    private readonly outputChannel?: LogSink,
    private tokenUsageCallback?: TokenUsageCallback,
    private readonly settings?: SettingsStore,
    initialModel?: string,
    private readonly readRunPreferences?: (model: string, explicitReasoning: boolean) => Promise<RunCompletionChoice>
  ) {
    this.openRouterClient = openRouterClient;
    this.model = initialModel ?? (
      typeof openRouterClient?.getModel === 'function' ? openRouterClient.getModel() : ''
    );
    this.conversationCleanupInterval = setInterval(() => {
      this.conversationManager.clearOldConversations(300000);
    }, 300000);
  }

  /** Swap the transport model without disturbing retained conversation state. */
  setModel(model: string): void {
    const normalized = model.trim();
    if (!normalized) {
      throw new Error('OpenRouter model id cannot be empty');
    }
    this.openRouterClient?.setModel(normalized);
    this.model = normalized;
  }

  getModel(): string {
    return this.model;
  }

  /** Attach or replace transport without replacing conversations or run identity. */
  attachProvider(openRouterClient: OpenRouterClient, model: string): void {
    openRouterClient.setModel(model);
    this.providerLifetime.abort();
    this.providerLifetime = new AbortController();
    this.openRouterClient = openRouterClient;
    this.model = model;
  }

  /** Enter offline mode. Existing conversations remain fully available locally. */
  detachProvider(): void {
    this.openRouterClient = undefined;
    this.providerLifetime.abort();
  }

  isProviderAvailable(): boolean {
    return this.openRouterClient !== undefined;
  }

  async runInitial(request: InitialRunRequest): Promise<ExecutionResult> {
    const provider = this.requireProvider();
    const capability = this.validateCapability(request);
    const runOptions = this.captureRunOptions(request.options ?? {}, provider);
    const conversationId = this.conversationManager.startConversation(request.toolName, request.systemMessage);
    // Active from creation: the first turn is already committed to reading
    // and committing this conversation, so no between-run replacement may
    // interleave with it (ADR 2026-07-20).
    this.activeConversationIds.add(conversationId);
    const retainedRequested = request.policy.retention === 'retain';
    let retained = false;

    if (retainedRequested) this.conversationManager.pinConversation(conversationId);
    this.outputChannel?.appendLine(
      `[AgentRunEngine] Starting ${request.policy.id} run for ${request.toolName} ` +
      `(capability: ${request.policy.capabilityCatalog}, retention: ${request.policy.retention})`
    );

    try {
      const options = await runOptions;
      const firstUserMessage = capability
        ? await capability.appendContract(request.userMessage)
        : request.userMessage;
      const result = await this.executeConversationTurn(
        conversationId,
        firstUserMessage,
        request.policy,
        capability,
        options,
        provider
      );
      retained = retainedRequested && !result.cancelled;
      if (retained) {
        this.outputChannel?.appendLine(`[AgentRunEngine] Retained conversation ${conversationId} for ${request.toolName}.`);
      }
      return { ...result, conversationId: retained ? conversationId : undefined };
    } finally {
      // Success, cancellation, and transport failure all settle through here,
      // so an id can never stay active after its run is over.
      this.activeConversationIds.delete(conversationId);
      if (!retained) this.conversationManager.deleteConversation(conversationId);
    }
  }

  /** Continue retained history through the same bounded per-turn engine. */
  async continueConversation(request: ContinuationRunRequest): Promise<ExecutionResult> {
    if (!this.conversationManager.hasConversation(request.conversationId)) {
      throw new ConversationNotFoundError(request.conversationId);
    }
    const provider = this.requireProvider();
    const capability = this.validateCapability(request);
    const runOptions = this.captureRunOptions(request.options ?? {}, provider);
    // Active before the first history read; released in the finally so that
    // cancellation and transport failure cannot leak the mark (ADR 2026-07-20).
    this.activeConversationIds.add(request.conversationId);
    try {
      const options = await runOptions;
      const userMessage = capability?.appendTurnContract
        ? await capability.appendTurnContract(request.userMessage)
        : request.userMessage;
      const result = await this.executeConversationTurn(
        request.conversationId,
        userMessage,
        request.policy,
        capability,
        options,
        provider
      );
      if (!result.cancelled) {
        this.outputChannel?.appendLine(`[AgentRunEngine] Continued conversation ${request.conversationId}.`);
      }
      return { ...result, conversationId: request.conversationId };
    } finally {
      this.activeConversationIds.delete(request.conversationId);
    }
  }

  private async captureRunOptions(options: AgentRunOptions, provider: OpenRouterClient): Promise<AgentRunOptions> {
    const model = this.requestModel(options, provider);
    const reasoning = options.reasoning ? { ...options.reasoning } : undefined;
    const captured = { ...options, ...(model && { model }), ...(reasoning && { reasoning }) };
    const explicitReasoning = Object.prototype.hasOwnProperty.call(options, 'reasoning');
    const explicitTier = Object.prototype.hasOwnProperty.call(options, 'serviceTier');
    if (!model || !this.readRunPreferences || (explicitTier && explicitReasoning)) {
      return captured;
    }
    // The read can wait for the catalog. A Stop ends the wait, and the aborted turn then sends nothing.
    const read = this.readRunPreferences(model, explicitReasoning);
    const preferences = options.signal ? await untilAborted(read, options.signal) : await read;
    if (preferences === 'aborted') {
      return captured;
    }
    return {
      ...captured,
      serviceTier: explicitTier ? captured.serviceTier : preferences.serviceTier,
      requestedServiceTier: explicitTier ? captured.requestedServiceTier : preferences.requestedServiceTier,
      reasoning: explicitReasoning ? captured.reasoning : preferences.reasoning,
      // The allowance belongs to the reasoning it came with: a caller that sent its own brings its own.
      thinkingAllowance: explicitReasoning ? captured.thinkingAllowance : preferences.thinkingAllowance
    };
  }

  /**
   * Execute one initial or retained user turn against a working transcript.
   * Intermediate calls/evidence are committed together with final prose only
   * after success, so cancellation and transport failure leave history clean.
   */
  private async executeConversationTurn(
    conversationId: string,
    userMessage: string,
    policy: RunPolicy,
    capability: AnyAgentCapability | undefined,
    options: AgentRunOptions,
    provider: OpenRouterClient
  ): Promise<ExecutionResult> {
    const termination = this.createTerminationContext(options);
    const runOptions = { ...options, signal: termination.signal ?? options.signal };
    const history = this.conversationManager.getMessages(conversationId);
    const routingKey = policy.retention === 'retain' ? this.conversationManager.getRoutingKey(conversationId) : undefined;
    const pendingMessages: OpenRouterMessage[] = [{ role: 'user', content: userMessage }];
    const artifacts: CapabilityArtifact[] = [];
    const usedGuides: string[] = [];
    const requestedResources: string[] = [];
    const collectedSources: StoredContextSourceEntry[] = [];
    let totalUsage: TokenUsage | undefined;
    let runCitations: UrlCitation[] | undefined;
    let latestObservation: InferenceRequestObservation | undefined;
    // Whether the latest call reported usage: only then does a total describe the history this turn commits (PR #285 F-02).
    let finalCallMeasured = false;
    let peakPromptTokens = 0;
    // Corrections since a capability request was last answered, and in the whole run (addendum 2026-12-24).
    let correctionTurns = 0;
    let runCorrectionTurns = 0;
    const maxRunCorrectionTurns = policy.maxCorrectionTurnsPerRun ?? policy.maxCorrectionTurns;
    const correctionsSpent = (): boolean => correctionTurns >= policy.maxCorrectionTurns || runCorrectionTurns >= maxRunCorrectionTurns;
    const countCorrection = (after: string): void => {
      correctionTurns += 1;
      runCorrectionTurns += 1;
      this.outputChannel?.appendLine(
        `[AgentRunEngine] ${policy.id} correction turn ${correctionTurns}/${policy.maxCorrectionTurns} ` +
        `(${runCorrectionTurns}/${maxRunCorrectionTurns} this run) after a rejected ${after}.`
      );
    };
    let remindCapabilityProtocol = false;
    // Captured before the first request, with nothing awaited between: a
    // selection change during the run must not relabel it (D7; PR #144 F-03).
    const requestedModelId = this.requestModel(runOptions, provider);
    const servedModelIds: string[] = [];
    const selectedServiceTier = runOptions.serviceTier;
    const requestedServiceTier = runOptions.requestedServiceTier ?? selectedServiceTier;
    const servedServiceTiers = new Set<ModelServiceTier>();
    const inferenceCalls: InferenceCallEvidence[] = [];
    let serviceTierUnreported = false;
    let standardFallback: InferenceServiceTiers['standardFallback'] = selectedServiceTier === 'standard'
      && requestedServiceTier !== undefined && requestedServiceTier !== selectedServiceTier ? 'unsupported' : undefined;
    const nonRenewingCacheWindowMs = routingKey ? getNonRenewingPromptCacheWindowMs(requestedModelId) : undefined;
    let cacheServiceTier: ModelServiceTier | undefined;
    let measuredTier = false;
    let firstCacheHit: ConversationCacheEstimate | undefined;

    // Only a model the provider named counts as served (Astra F-01): the
    // observation's modelId falls back to the requested model, and it exists
    // only when usage was reported.
    const recordServedModel = (turn: TurnResult): void => {
      if (turn.servedModelId && !servedModelIds.includes(turn.servedModelId)) {
        servedModelIds.push(turn.servedModelId);
      }
    };
    const recordObservation = (turn: TurnResult): void => {
      const observation = turn.observation;
      const actualServiceTier = turn.servedServiceTier ?? (turn.standardCacheRoute ? 'standard' : undefined);
      if (!measuredTier || actualServiceTier !== cacheServiceTier) {
        firstCacheHit = !measuredTier && actualServiceTier !== undefined && nonRenewingCacheWindowMs !== undefined
          ? this.getConversationCacheEstimate(conversationId, requestedModelId, actualServiceTier)
          : undefined;
        cacheServiceTier = actualServiceTier;
        measuredTier = true;
      }
      if (!turn.cancelled && turn.finishReason !== AGENT_RUN_INTERRUPTED_FINISH_REASON) {
        if (turn.servedServiceTier === undefined) {
          serviceTierUnreported = true;
        } else {
          servedServiceTiers.add(turn.servedServiceTier);
        }
        standardFallback ??= turn.standardFallback;
      }
      finalCallMeasured = observation !== undefined;
      if (!observation) {
        // Missing final-call telemetry cannot renew an earlier call's cache.
        if (latestObservation) {
          latestObservation = { ...latestObservation, estimatedCacheExpiresAt: undefined, cacheRequestModelId: undefined, cacheRequestServiceTier: undefined };
        }
        return;
      }
      if (actualServiceTier === undefined) {
        latestObservation = { ...observation, estimatedCacheExpiresAt: undefined, cacheRequestModelId: undefined, cacheRequestServiceTier: undefined };
        peakPromptTokens = Math.max(peakPromptTokens, observation.promptTokens);
        return;
      }
      const cacheTier = actualServiceTier !== 'standard' ? actualServiceTier : undefined;
      latestObservation = { ...observation, ...(observation.estimatedCacheExpiresAt !== undefined && { cacheRequestServiceTier: cacheTier }) };
      if (nonRenewingCacheWindowMs !== undefined) {
        const hit = conversationCacheEstimate(observation.estimatedCacheExpiresAt, observation.cacheRequestModelId, cacheTier);
        // An observed interval belongs to the retained prefix and the exact requested id.
        // The provider calculates every candidate expiry from dispatch, even if a response is slow.
        if (observation.contextCompression === 'applied') {
          firstCacheHit = undefined;
        } else if (hit?.cacheRequestModelId === requestedModelId) {
          const dispatchedAt = hit.estimatedCacheExpiresAt - nonRenewingCacheWindowMs;
          if (!firstCacheHit || dispatchedAt >= firstCacheHit.estimatedCacheExpiresAt) {
            firstCacheHit = hit;
          }
        }
        latestObservation = {
          ...observation,
          estimatedCacheExpiresAt: firstCacheHit?.estimatedCacheExpiresAt,
          cacheRequestModelId: firstCacheHit?.cacheRequestModelId,
          cacheRequestServiceTier: firstCacheHit?.cacheRequestServiceTier
        };
      }
      peakPromptTokens = Math.max(peakPromptTokens, observation.promptTokens);
    };

    const recordInferenceCall = (purpose: InferenceCallPurpose, turn: InferenceTurnFacts): void => {
      const calledServiceTier = turn.calledServiceTier ?? selectedServiceTier;
      const fallback = turn.standardFallback ?? (calledServiceTier === 'standard' && requestedServiceTier !== selectedServiceTier
        ? 'unsupported' : undefined);
      inferenceCalls.push({
        purpose,
        ...(requestedModelId && { requestedModelId }),
        ...(calledServiceTier && { calledServiceTier }),
        ...(turn.servedModelId && { servedModelId: turn.servedModelId }),
        ...(turn.servedServiceTier && { reportedServiceTier: turn.servedServiceTier }),
        ...(fallback && { standardFallback: fallback }),
        ...turn.inferenceUsage
      });
    };

    const recordNestedCalls = (nested: CapabilityFulfillment): void => {
      const traced = nested.inferenceCalls ?? [];
      for (const call of traced) {
        inferenceCalls.push({ ...call, purpose: 'capability' });
      }
      const reportedCount = nested.usage?.requestCount;
      const count = reportedCount !== undefined && Number.isSafeInteger(reportedCount) && reportedCount > 0
        ? reportedCount : nested.usage && traced.length === 0 ? 1 : 0;
      for (let missing = traced.length; missing < count; missing += 1) {
        inferenceCalls.push({ purpose: 'capability' });
      }
    };

    const currentMessages = (following: OpenRouterMessage[] = []): OpenRouterMessage[] => {
      const messages = [...history, ...pendingMessages, ...following];
      if (remindCapabilityProtocol) {
        const last = messages.length - 1;
        if (messages[last]?.role === 'user') {
          messages[last] = { ...messages[last], content: `${messages[last].content}\n\nUse the prose-minion-tool-call XML format for capabilities; do not use native tool calls.` };
        }
      }
      return messages;
    };
    const executeWithNativeCallRecovery = async (purpose: InferenceCallPurpose): Promise<TurnResult> => {
      let messages = currentMessages();
      let nativeCorrections = 0;
      for (;;) {
        const callPurpose = nativeCorrections === 0 ? purpose : 'correction';
        const turn = await this.executeTurn(messages, runOptions, capability, provider, failedTurn => {
          // A provider failure can carry exact usage or leave the bill unknown.
          recordInferenceCall(callPurpose, failedTurn);
        }, routingKey);
        recordInferenceCall(callPurpose, turn);
        recordServedModel(turn);
        recordObservation(turn);
        totalUsage = this.addUsage(totalUsage, turn.usage);
        runCitations = this.mergeUrlCitations(runCitations, turn.citations);

        // A native tool call is not our XML capability protocol. The capability
        // translates one when it maps (`translateNativeToolCalls`): the turn then
        // holds the request as text and is not empty. This is the fallback for
        // one that doesn't map, which is never run: ask for the existing protocol.
        // Only retry an empty turn: streamed prose cannot be retracted.
        const nativeCall = turn.finishReason === 'tool_calls' || turn.untranslatedNativeCall;
        if (!capability || turn.cancelled || !nativeCall || turn.content.trim()) return turn;
        if (nativeCorrections >= policy.maxCorrectionTurns) {
          const fallback = 'The assistant could not complete its tool request. Please try again; if the problem continues, try another model.';
          this.outputChannel?.appendLine(`[AgentRunEngine] ${policy.id} exhausted correction turns after an unsupported native tool call.`);
          runOptions.onToken?.(fallback);
          return { ...turn, content: fallback, visibleContent: fallback, hostFallback: true };
        }
        nativeCorrections += 1;
        remindCapabilityProtocol = true;
        this.outputChannel?.appendLine(`[AgentRunEngine] ${policy.id} retrying an unsupported native tool call using the capability protocol.`);
        messages = [
          ...messages,
          { role: 'assistant', content: '[An unsupported native tool call was returned and was not executed.]' },
          { role: 'user', content: 'Your native tool call was not executed. To use a capability, reply with the prose-minion-tool-call XML format specified in your instructions, not a native tool call. Otherwise answer directly.' }
        ];
      }
    };
    const runInstructedTurn = async (
      previous: TurnResult,
      instruction: string,
      purpose: InferenceCallPurpose
    ): Promise<TurnResult> => {
      pendingMessages.push(
        { role: 'assistant', content: this.privateSafe(capability, previous.content) },
        { role: 'user', content: instruction }
      );
      return executeWithNativeCallRecovery(purpose);
    };

    const recoverInvalidRequest = async (last: TurnResult): Promise<TurnResult> => {
      const rejection = last.invalidRequest;
      if (!capability || last.cancelled || !rejection) {
        return last;
      }
      artifacts.push(...(capability.handleInvalidRequest?.(rejection) ?? []));
      if (correctionsSpent()) {
        const fallback = 'The assistant could not complete its tool request. Please try again; if the problem continues, try another model.';
        this.outputChannel?.appendLine(
          `[AgentRunEngine] ${policy.id} has no correction turn left (${correctionTurns}/${policy.maxCorrectionTurns} in a row, ${runCorrectionTurns}/${maxRunCorrectionTurns} this run).`
        );
        runOptions.onToken?.(fallback);
        return { ...last, content: fallback, visibleContent: fallback, invalidRequest: undefined, hostFallback: true };
      }
      countCorrection('capability request');
      // The words may be awaited (ADR 2026-12-04 D9): asked only after the correction is counted, and a Stop meanwhile ends the run stopped.
      const instruction = await capability.invalidRequestInstruction(rejection);
      if (this.isAborted(runOptions.signal)) {
        return { ...last, cancelled: true, invalidRequest: undefined };
      }
      const recovered = await runInstructedTurn(last, instruction, 'correction');
      return recovered.invalidRequest ? recoverInvalidRequest(recovered) : recovered;
    };

    try {
      let last = await executeWithNativeCallRecovery('reply');
      last = await recoverInvalidRequest(last);
      let rounds = 0;

      let finalReplyRejected = false;
      const rejectedFinalReplies: Array<{ readonly index: number; readonly content: string }> = [];
      // The capability rounds and the forced final, then the owner's check of the final reply (`finalReplyCheck`):
      // a correction turn re-enters the rounds, so a corrected reply may still read before it answers.
      for (;;) {
        while (!last.cancelled && capability && last.exactRequest && rounds < policy.maxCapabilityRounds) {
          const request = last.exactRequest;
          rounds += 1;
          const reportStatus = options.onCapabilityStatus ?? this.statusCallback;
          reportStatus?.(
            capability.statusMessage(request),
            capability.statusTicker?.(request)
          );
          // Provider-measured cost attribution (Phase 7): the prompt-token
          // delta between this round's observation and the next one belongs
          // to the evidence delivered between them.
          const promptTokensBeforeEvidence = latestObservation?.promptTokens;
          const artifactId = policy.retention === 'retain'
            ? this.conversationManager.nextArtifactId(conversationId)
            : undefined;
          const frame = (body: string) => artifactId ? wrapAgentFetchedArtifactEvidence(artifactId, body) : body;
          const call: OpenRouterMessage = { role: 'assistant', content: this.privateSafe(capability, last.content) };
          const fulfillment = await this.fulfillCapability(capability, request, provider,
            body => currentMessages([call, { role: 'user', content: frame(body) }]), runOptions);
          // The model wrote a request the capability could read, so a later slip is a new one.
          correctionTurns = 0;
          totalUsage = this.addUsage(totalUsage, fulfillment.usage);
          recordNestedCalls(fulfillment);
          artifacts.push(...fulfillment.artifacts);
          if (capability.catalog === 'guides') usedGuides.push(...fulfillment.deliveredItems);
          if (capability.catalog === 'projectContext') requestedResources.push(...fulfillment.deliveredItems);
          if (capability.catalog === 'workshopToolContext') {
            // The composite catalog delivers both kinds in one round; each
            // artifact already declares which side it came from.
            for (const artifact of fulfillment.artifacts) {
              (artifact.catalog === 'guides' ? usedGuides : requestedResources).push(artifact.id);
            }
          }
          const evidence = frame(fulfillment.evidence);
          this.outputChannel?.appendLine(
            `[AgentRunEngine] Fulfilled ${capability.catalog} capability ${rounds}/${policy.maxCapabilityRounds} ` +
            `(${capability.requestLogSummary(request)}): ${fulfillment.evidence.length} evidence chars; ` +
            `delivered=${fulfillment.deliveredItems.length}` +
            (artifactId ? `; artifactId=${artifactId}` : '')
          );
          last = await runInstructedTurn(last, evidence, 'capability-follow-up');
          if (policy.retention === 'retain' && fulfillment.deliveredSources?.length) {
            collectedSources.push(...this.toContextSourceEntries(
              fulfillment.deliveredSources,
              capability.catalog === 'workshopPersona' ? 'host' : 'tool',
              promptTokensBeforeEvidence,
              latestObservation?.promptTokens,
              artifactId
            ));
          }
          last = await recoverInvalidRequest(last);
        }

        if (!last.cancelled && capability && last.exactRequest && policy.onCapabilityLimit === 'forceFinalResponse') {
          artifacts.push(...(capability.handleCapabilityLimit?.(last.exactRequest) ?? []));
          this.outputChannel?.appendLine(
            `[AgentRunEngine] ${policy.id} reached ${policy.maxCapabilityRounds} capability rounds; forcing final response.`
          );
          last = await runInstructedTurn(last, capability.limitInstruction(), 'correction');
          if (this.needsForcedFinalRetry(last)) {
            this.outputChannel?.appendLine(
              `[AgentRunEngine] ${policy.id} returned another capability call during its forced-final turn; retrying once.`
            );
            last = await runInstructedTurn(last, capability.limitInstruction(), 'correction');
          }
          last = await recoverInvalidRequest(last);
          if (this.needsForcedFinalRetry(last)) {
            const fallback = 'The assistant exhausted its capability-call limit without returning a final response. Please try again.';
            this.outputChannel?.appendLine(
              `[AgentRunEngine] ${policy.id} did not produce final prose after the forced-final retry.`
            );
            runOptions.onToken?.(fallback);
            last = {
              ...last,
              content: fallback,
              visibleContent: fallback,
              exactRequest: undefined,
              invalidRequest: undefined,
              hostFallback: true
            };
          }
        }

        if (last.cancelled || last.exactRequest || !runOptions.finalReplyCheck) {
          break;
        }
        // The check reads the reply as the run returns it, before any display notice (PR #252 F-01).
        const checked = this.toVisibleContent(last.content, undefined, capability, last.visibleContent);
        const verdict = runOptions.finalReplyCheck(checked, { incomplete: isAgentRunIncomplete(last.finishReason) });
        if (verdict === undefined) {
          break;
        }
        if (verdict === AGENT_FINAL_REPLY_REFUSED || correctionsSpent()) {
          finalReplyRejected = true;
          this.outputChannel?.appendLine(
            `[AgentRunEngine] ${policy.id} final reply ${verdict === AGENT_FINAL_REPLY_REFUSED ? 'refused' : 'rejected with no correction turn left'}; nothing retained.`
          );
          break;
        }
        countCorrection('final reply');
        // The correction request replays the rejected reply; retained history keeps the owner's form of it (PR #252 F-02).
        rejectedFinalReplies.push({ index: pendingMessages.length, content: checked });
        last = await recoverInvalidRequest(await runInstructedTurn(last, verdict, 'correction'));
      }

      let visibleContent = this.toVisibleContent(
        last.content,
        last.finishReason,
        capability,
        last.visibleContent,
        runOptions.maxTokensIsSetting
      );
      const cancelled = last.cancelled || this.isAborted(runOptions.signal);
      // A ceiling reached with no words written is not a report with a notice under it: the host says why.
      const spent = !cancelled && last.finishReason === 'length'
        && !this.toVisibleContent(last.content, undefined, capability, last.visibleContent);
      if ((!visibleContent || spent) && !cancelled) {
        visibleContent = spent
          ? noReplyAtCeilingNotice({ outputTokens: last.usage?.completionTokens, reasoningTokens: last.reasoningTokens }, runOptions.maxTokensIsSetting)
          : 'The assistant returned no usable final response. Please try again.';
        last = { ...last, hostFallback: true };
        runOptions.onToken?.(visibleContent);
        this.outputChannel?.appendLine(`[AgentRunEngine] ${policy.id} completed with no visible final prose.`);
      }
      if (!cancelled && !finalReplyRejected) {
        // The host's own line is never kept as the model's words (addendum 2026-12-22b T9).
        const retainedAssistantContent = last.hostFallback ? AGENT_RUN_NO_REPLY_NOTE
          : runOptions.retainedAssistantContentSanitizer?.(visibleContent) ?? visibleContent;
        if (runOptions.retainedAssistantContentSanitizer) {
          for (const rejected of rejectedFinalReplies) {
            pendingMessages[rejected.index] = { role: 'assistant', content: runOptions.retainedAssistantContentSanitizer(rejected.content) };
          }
        }
        pendingMessages.push({ role: 'assistant', content: retainedAssistantContent });
        const commitRetained = (): void => {
          this.conversationManager.addMessages(conversationId, pendingMessages);
          if (collectedSources.length > 0) {
            // Manifest rows commit ONLY beside a committed turn (Phase 7):
            // cancellation and transport failure preserve the prior manifest.
            this.conversationManager.appendContextSources(conversationId, collectedSources);
            this.outputChannel?.appendLine(contextSourcesCommitLogLine(conversationId, collectedSources));
          }
          // The owner's measure of this turn's opening message, at its index (ADR 2026-11-18 D6).
          const tally = runOptions.contextTally?.();
          if (tally) this.conversationManager.appendContextTally(conversationId, { messageIndex: history.length - 1, pieces: { ...tally } });
          if (finalCallMeasured && latestObservation && totalUsage) {
            const snapshot = this.toContextBudgetSnapshot(latestObservation, peakPromptTokens, totalUsage);
            this.conversationManager.setContextBudget(conversationId, snapshot);
            // One line per committed reading, so a moving gauge can be diagnosed
            // from the log: a different conversation id means a target switch,
            // the same id shrinking means the provider re-measured or compressed.
            this.outputChannel?.appendLine(
              `[AgentRunEngine] Context snapshot committed for ${conversationId}: ` +
              `context=${snapshot.contextTokens} (prompt ${snapshot.promptTokens} + completion ${snapshot.completionTokens}), ` +
              `model=${snapshot.modelId}, calls=${snapshot.callsThisTurn}, processed=${snapshot.turnProcessedTokens}, ` +
              `compression=${snapshot.contextCompression}`
            );
          } else {
            // The final call reported no usage: any total names an earlier history, so it goes (PR #285 F-02).
            this.conversationManager.setContextBudget(conversationId, undefined);
          }
        };
        if (runOptions.deferRetention) {
          // The owner commits once it adopts the reply, or never (`deferRetention`). A held commit belongs to the
          // history it was run against: once that history has moved on, it is dropped, never appended after a newer turn.
          let settled = false;
          runOptions.deferRetention(() => {
            const current = !settled && this.conversationManager.hasConversation(conversationId)
              && this.conversationManager.getMessages(conversationId).length === history.length;
            settled = true;
            if (!current) {
              this.outputChannel?.appendLine(`[AgentRunEngine] ${policy.id} held retention dropped for ${conversationId}: the conversation moved on.`);
              return false;
            }
            commitRetained();
            return true;
          });
        } else {
          commitRetained();
        }
      }

      return {
        rawContent: last.content,
        content: visibleContent,
        usedGuides: [...new Set(usedGuides)],
        requestedResources: [...new Set(requestedResources)],
        artifacts,
        usage: totalUsage,
        finishReason: last.finishReason,
        ...(last.reasoningTokens !== undefined ? { reasoningTokens: last.reasoningTokens } : {}),
        providerResponseId: last.providerResponseId,
        modelId: latestObservation?.modelId,
        ...(requestedModelId ? { models: { requestedModelId, servedModelIds: [...servedModelIds] } } : {}),
        ...(inferenceCalls.length && { inferenceCalls }),
        ...((standardFallback || requestedServiceTier === 'economy' || requestedServiceTier === 'fast'
          || [...servedServiceTiers].some(tier => tier !== 'standard'))
          ? { serviceTiers: {
            ...(requestedServiceTier && { requested: requestedServiceTier }),
            served: [...servedServiceTiers],
            ...(serviceTierUnreported ? { unreported: true as const } : {}),
            ...(standardFallback && { standardFallback })
          } } : {}),
        // Who wrote the final reply (Astra F-02): only a provider reply may
        // carry a model stamp, decided here rather than from its text.
        replySource: last.hostFallback ? 'host-fallback' : 'provider',
        citations: runCitations,
        cancelled,
        ...(finalReplyRejected ? { finalReplyRejected: true } : {})
      };
    } catch (error) {
      const failure = this.toUnavailableError(error);
      if (typeof failure === 'object' && failure !== null) {
        recordInferenceCallsOnError(failure, inferenceCalls);
      }
      throw failure;
    } finally {
      termination.dispose();
    }
  }

  discardConversation(conversationId: string): void {
    this.conversationManager.deleteConversation(conversationId);
  }

  /** True while a run is reading or committing this conversation's history. */
  isConversationActive(conversationId: string): boolean {
    return this.activeConversationIds.has(conversationId);
  }

  /**
   * Guarded between-run seam for the mode-change batch (ADR 2026-07-20). A
   * retained system message may be replaced atomically between runs but never
   * while a run is reading or committing that conversation, so any active
   * target rejects the whole batch here before the manager even validates it
   * — no conversation changes, active or idle.
   */
  replaceSystemMessagesBetweenRuns(replacements: readonly ConversationSystemMessageReplacement[]): void {
    const activeTargets = replacements
      .map(replacement => replacement.conversationId)
      .filter(conversationId => this.activeConversationIds.has(conversationId));
    if (activeTargets.length > 0) {
      throw new Error(
        `Cannot replace system messages while a run is active for conversation(s): ${[...new Set(activeTargets)].join(', ')}`
      );
    }
    this.conversationManager.replaceSystemMessages(replacements);
  }

  /**
   * Export committed retained history only while every target is settled.
   * The activity check and manager snapshot are deliberately synchronous, so
   * another run cannot begin between the guard and the copy.
   */
  exportConversationsBetweenRuns<K extends string>(
    targets: readonly ConversationExportTarget<K>[]
  ): ConversationArchiveEntryV1<K>[] {
    const activeTargets = targets
      .map(({ conversationId }) => conversationId)
      .filter((conversationId) => this.activeConversationIds.has(conversationId));
    if (activeTargets.length > 0) {
      throw new Error(
        `Cannot export conversations while a run is active for conversation(s): ${[...new Set(activeTargets)].join(', ')}`
      );
    }
    return this.conversationManager.exportConversations(targets);
  }

  /** Import validated archives with rebuilt system prompts and fresh ids. */
  importConversationsBetweenRuns<K extends string>(
    targets: readonly ConversationImportTarget<K>[]
  ): ConversationImportOutcome<K>[] {
    return this.conversationManager.importConversations(targets);
  }

  getConversationContextBudget(conversationId: string | undefined, effectiveModelId = this.model, serviceTier: ModelServiceTier = 'standard'): ContextBudgetSnapshot | undefined {
    const snapshot = this.conversationManager.getContextBudget(conversationId);
    if (snapshot?.cacheRequestModelId && (snapshot.cacheRequestModelId !== effectiveModelId
      || (snapshot.cacheRequestServiceTier ?? 'standard') !== serviceTier)) {
      return { ...snapshot, estimatedCacheExpiresAt: undefined, cacheRequestModelId: undefined, cacheRequestServiceTier: undefined };
    }
    return snapshot;
  }

  getConversationCacheEstimate(conversationId: string | undefined, effectiveModelId = this.model, serviceTier: ModelServiceTier = 'standard'): ConversationCacheEstimate | undefined {
    const estimate = this.conversationManager.getConversationCacheEstimate(conversationId);
    return estimate?.cacheRequestModelId === effectiveModelId
      && (estimate.cacheRequestServiceTier ?? 'standard') === serviceTier ? estimate : undefined;
  }

  getConversationContextSources(conversationId: string | undefined): ContextSourceEntry[] {
    return this.conversationManager.getContextSources(conversationId);
  }

  /** The preflight estimate of held messages alone, including the system prompt and what their parts cost. */
  estimateConversationInputTokens(conversationId: string | undefined, userContent?: AgentUserContentResolver): number | undefined {
    if (!conversationId || !this.conversationManager.hasConversation(conversationId)) return undefined;
    const messages = this.conversationManager.getMessages(conversationId);
    return estimateRequestTokens(messages, undefined, agentUserContentExtraTokens(messages, userContent));
  }

  /** Host-side only: what was recorded when a file was read (Workshop Wayfinding D4). */
  findConversationContextSourceRead(
    conversationId: string | undefined,
    identity: ContextSourceReadIdentity
  ): Pick<StoredContextSourceEntry, 'lineRange' | 'sourceFingerprint'> | undefined {
    return this.conversationManager.findContextSourceRead(conversationId, identity);
  }

  /** Committed history lengths, measured in archive units, for one retained conversation. */
  /** Host-side only: the held system message, the history's length and its tally (ADR 2026-11-18). */
  getConversationContextAccount(conversationId: string | undefined): ConversationContextAccount | undefined {
    return this.conversationManager.getContextAccount(conversationId);
  }

  /** The room a held conversation's next request would have with `userMessage` added, by the preflight's rule; undefined when unknown. */
  measureConversationWindow(
    conversationId: string,
    userMessage: string,
    options: Pick<AgentRunOptions, 'maxTokens' | 'tools' | 'model' | 'userContent'> = {}
  ): CapabilityContextWindow | undefined {
    return measureConversationWindow(() => this.conversationManager.getMessages(conversationId), {
      model: options.model ?? this.openRouterClient?.getModel?.() ?? this.model, userMessage, maxTokens: options.maxTokens, tools: options.tools,
      userContent: options.userContent
    });
  }

  getConversationHistoryCounts(conversationId: string): ConversationHistoryCounts | undefined {
    return this.conversationManager.getCommittedHistoryCounts(conversationId);
  }

  /**
   * Attribute one capability round's provider-measured prompt-token delta to
   * the sources it delivered (Phase 7). A single-source round gets the exact
   * delta; multi-source rounds apportion by size share and stay estimates;
   * missing observations fall back to size-only rows.
   */
  private toContextSourceEntries(
    delivered: readonly CapabilityDeliveredSource[],
    origin: 'host' | 'tool',
    promptTokensBefore: number | undefined,
    promptTokensAfter: number | undefined,
    artifactId: string | undefined
  ): StoredContextSourceEntry[] {
    const roundDelta = promptTokensBefore !== undefined &&
      promptTokensAfter !== undefined &&
      promptTokensAfter > promptTokensBefore
      ? promptTokensAfter - promptTokensBefore
      : undefined;
    const totalChars = delivered.reduce((total, source) => total + source.sizeChars, 0);
    return delivered.map((source) => {
      const exact = roundDelta !== undefined && delivered.length === 1;
      const apportioned = roundDelta !== undefined && delivered.length > 1
        ? Math.round(roundDelta * (totalChars > 0 ? source.sizeChars / totalChars : 1 / delivered.length))
        : undefined;
      return {
        kind: source.kind,
        origin,
        label: source.label,
        configuredResource: source.configuredResource ? { ...source.configuredResource } : undefined,
        sizeChars: source.sizeChars,
        promptTokensDelta: exact ? roundDelta : apportioned,
        isEstimate: !exact,
        artifactId,
        deliveredAt: Date.now(),
        // Provenance is written only when the capability observed it (D9).
        ...(source.turnId ? { turnId: source.turnId } : {}),
        ...(source.lineRange ? { lineRange: { ...source.lineRange } } : {}),
        ...(source.sourceFingerprint ? { sourceFingerprint: source.sourceFingerprint } : {})
      };
    });
  }

  setStatusCallback(callback?: StatusCallback): void {
    this.statusCallback = callback;
  }

  setTokenUsageCallback(callback?: TokenUsageCallback): void {
    this.tokenUsageCallback = callback;
  }

  dispose(): void {
    clearInterval(this.conversationCleanupInterval);
  }

  private validateCapability(
    request: Pick<InitialRunRequest | ContinuationRunRequest, 'policy' | 'capability'>
  ): AnyAgentCapability | undefined {
    if (request.policy.capabilityCatalog === 'none') {
      if (request.capability) throw new Error(`Run policy ${request.policy.id} forbids a capability adapter.`);
      return undefined;
    }
    if (!request.capability || request.capability.catalog !== request.policy.capabilityCatalog) {
      throw new Error(
        `Run policy ${request.policy.id} requires the ${request.policy.capabilityCatalog} capability adapter.`
      );
    }
    return request.capability;
  }

  /** Offer the read its window, then check the complete prospective request before announcing any evidence. */
  private async fulfillCapability(
    capability: AnyAgentCapability,
    request: unknown,
    provider: OpenRouterClient,
    messagesWith: (evidence: string) => OpenRouterMessage[],
    options: AgentRunOptions
  ): Promise<CapabilityFulfillment> {
    const liveWindow = () => OpenRouterModels.getCachedContextLength(this.requestModel(options, provider));
    const measure = (evidence: string, length: number) => {
      const messages = messagesWith(evidence);
      return measureContextWindow(messages, length, options.maxTokens, options.tools, agentUserContentExtraTokens(messages, options.userContent));
    };
    const initialLength = liveWindow();
    // The room offered to a read leaves out the thinking room the next call would really have, and never
    // more than half: thinking takes what is left, so on a small window it must not crowd the read out.
    const readRoom = (length: number): CapabilityContextWindow => {
      const window = measure('', length);
      const thinking = this.thinkingRoom(options, this.requestModel(options, provider), window.freeInputTokens / 2);
      return { ...window, outputTokens: window.outputTokens + thinking, freeInputTokens: window.freeInputTokens - thinking };
    };
    const readWindow: [] | [CapabilityContextWindow] = initialLength === undefined ? [] : [readRoom(initialLength)];
    const ready = capability.prepareEvidence
      ? await capability.prepareEvidence(request, ...readWindow)
      : await capability.fulfill(request, ...readWindow);
    const length = liveWindow();
    const complete = length === undefined ? undefined : measure(ready.evidence, length);
    let notice: string | undefined;
    if (complete && exceedsContextWindow(complete)) {
      const room = measure('', complete.contextLength).freeInputTokens;
      const operation = 'settle' in ready ? ready.operation : EVIDENCE_KIND[capability.catalog];
      notice = withheldEvidenceNotice(operation, room, 'settle' in ready && ready.indivisible);
    }
    if ('settle' in ready) { return ready.settle(notice); }
    return notice === undefined ? ready : {
      evidence: notice, artifacts: [], deliveredItems: [], usage: ready.usage, inferenceCalls: ready.inferenceCalls
    };
  }

  /**
   * The run's thinking allowance, trimmed to `freeTokens` and an output limit: a chosen Economy or Fast speed's own,
   * else the model's top one. A speed's limit that can't hold the reply itself says nothing about the endpoint that
   * will: it is the smallest of its pool, and OpenRouter skips it. For the same reason, never Standard's or Automatic's own limit: it is the smallest of many endpoints, one
   * tiny endpoint would leave no room (T12).
   */
  private thinkingRoom(options: AgentRunOptions, model: string, freeTokens: number | undefined): number {
    const replyTokens = options.maxTokens ?? PROMPT_BUDGETS.inferenceContext.defaultOutputTokens;
    const speedLimit = options.serviceTier === 'economy' || options.serviceTier === 'fast'
      ? getModelRunTokenLimits(model, options.serviceTier).output : undefined;
    return trimmedAllowance(options.thinkingAllowance, {
      replyTokens,
      freeTokens,
      outputLimit: speedLimit !== undefined && speedLimit > replyTokens ? speedLimit
        : OpenRouterModels.getCachedTopProviderLimits(model)?.max_completion_tokens ?? undefined
    });
  }

  /** The model the next request goes to: the run's pinned model, else the provider's now. */
  private requestModel(options: AgentRunOptions, provider: OpenRouterClient): string {
    return options.model ?? provider.getModel?.() ?? this.model;
  }

  private async executeTurn(
    messages: OpenRouterMessage[],
    options: AgentRunOptions,
    capability: AnyAgentCapability | undefined,
    provider: OpenRouterClient,
    onFailedRequest: (facts: InferenceTurnFacts) => void,
    routingKey?: string
  ): Promise<TurnResult> {
    try {
      return await this.executeProviderTurn(messages, options, capability, provider, routingKey);
    } catch (error) {
      const refusal = error instanceof OpenRouterApiError ? error.standardFallback : undefined;
      const retry = options.serviceTier === 'economy' ? refusal
        : options.serviceTier === 'fast' && refusal === 'unsupported' ? refusal : undefined;
      if (!retry || this.isAborted(options.signal)) {
        if (providerCallCouldHaveRun(error)) {
          onFailedRequest({
            calledServiceTier: options.serviceTier,
            ...openRouterFailureFacts(error)
          });
        }
        throw error;
      }
      try {
        const result = await this.executeProviderTurn(messages, { ...options, serviceTier: 'standard' }, capability, provider, routingKey);
        return { ...result, calledServiceTier: 'standard', standardFallback: retry };
      } catch (retryError) {
        if (providerCallCouldHaveRun(retryError)) {
          onFailedRequest({
            calledServiceTier: 'standard',
            standardFallback: retry,
            ...openRouterFailureFacts(retryError)
          });
        }
        throw retryError;
      }
    }
  }

  private async executeProviderTurn(
    messages: OpenRouterMessage[],
    options: AgentRunOptions,
    capability: AnyAgentCapability | undefined,
    provider: OpenRouterClient,
    routingKey?: string
  ): Promise<TurnResult> {
    if (this.openRouterClient !== provider) {
      throw new AgentRunUnavailableError('missing-credentials');
    }
    if (this.isAborted(options.signal)) {
      return { content: '', cancelled: true };
    }
    const model = this.requestModel(options, provider);
    const contextLength = OpenRouterModels.getCachedContextLength(model);
    let freeTokens: number | undefined;
    if (contextLength !== undefined) {
      this.contextPreflightUnavailableModel = undefined;
      try {
        // The reply's ceiling alone decides whether the request fits; thinking then takes what is left (addendum 2026-12-22 T5).
        freeTokens = assertRequestFitsContext(messages, contextLength, options.maxTokens, options.tools, agentUserContentExtraTokens(messages, options.userContent)).freeInputTokens;
      } catch (error) {
        this.outputChannel?.appendLine(`[AgentRunEngine] Context preflight refused request: ${error instanceof Error ? error.message : String(error)}`);
        if (error instanceof AgentContextWindowExceededError) {
          throw new AgentRunUnavailableError('context-window-exceeded', error.message);
        }
        throw error;
      }
    } else if (routingKey && this.contextPreflightUnavailableModel !== model) {
      this.outputChannel?.appendLine('[AgentRunEngine] Context preflight unavailable: no live model-window metadata; provider validation remains authoritative.');
      this.contextPreflightUnavailableModel = model;
    }
    const replyTokens = options.maxTokens ?? PROMPT_BUDGETS.inferenceContext.defaultOutputTokens;
    const allowance = this.thinkingRoom(options, model, freeTokens);
    if (allowance < (options.thinkingAllowance ?? 0)) {
      this.outputChannel?.appendLine(`[AgentRunEngine] Thinking room trimmed from ${options.thinkingAllowance} to ${allowance} tokens beside a ${replyTokens}-token reply.`);
    }
    // What a request reserves of the window is its reply: thinking takes only what is left, so the gauge never counts it.
    const reserved = (observation: InferenceRequestObservation | undefined) => observation && { ...observation, requestedMaxOutputTokens: replyTokens };
    const completionOptions = {
      temperature: options.temperature,
      maxTokens: allowance > 0 ? replyTokens + allowance : options.maxTokens,
      signal: options.signal,
      tools: options.tools,
      reasoning: options.reasoning,
      ...(options.serviceTier && { serviceTier: options.serviceTier }),
      ...(options.model ? { model: options.model } : {}),
      ...(options.userContent ? { userContent: options.userContent } : {}),
      ...(routingKey ? {
        routingKey,
        claudeCacheTtl: coerceClaudeCacheTtl(this.settings?.get<unknown>('proseMinion', 'claudeCacheTtl'))
      } : {})
    };
    if (options.admitProviderRequest && !options.admitProviderRequest(options.serviceTier)) {
      throw new AgentRunUnavailableError('provider-unavailable', 'The request no longer has approval to run.');
    }
    if (!options.onToken) {
      try {
        const response = await provider.createChatCompletion(messages, completionOptions);
        this.tokenUsageCallback?.(response.usage, windowCallEvidence(model, response.servedModelId, response.inferenceUsage));
        const native = adaptNativeToolCalls(capability, response.content, response.toolCalls, this.outputChannel);
        const inspection = capability?.inspectRequest(native.content);
        this.logCapabilityInspection(capability, inspection, native.content);
        return {
          ...(native.untranslated ? { untranslatedNativeCall: true } : {}),
          content: native.content,
          providerResponseId: response.id,
          finishReason: response.finishReason,
          usage: response.usage,
          ...(response.reasoningTokens !== undefined ? { reasoningTokens: response.reasoningTokens } : {}),
          observation: reserved(response.observation),
          inferenceUsage: response.inferenceUsage,
          ...(response.servedModelId ? { servedModelId: response.servedModelId } : {}),
          ...(response.servedServiceTier && { servedServiceTier: response.servedServiceTier }),
          ...(response.standardCacheRoute && { standardCacheRoute: true as const }),
          citations: response.citations,
          cancelled: this.isAborted(options.signal),
          exactRequest: inspection?.kind === 'request' ? inspection.request : undefined,
          invalidRequest: inspection?.kind === 'invalid' ? inspection : undefined
        };
      } catch (error) {
        if (this.isAbortError(error)) {
          return { content: '', cancelled: true };
        }
        noteThinkingRoom(error, allowance, options.maxTokensIsSetting);
        throw error;
      }
    }

    let content = '';
    let usage: TokenUsage | undefined;
    let reasoningTokens: number | undefined;
    let finishReason: string | undefined;
    let observation: InferenceRequestObservation | undefined;
    let servedModelId: string | undefined;
    let servedServiceTier: ModelServiceTier | undefined;
    let inferenceUsage: OpenRouterInferenceUsage | undefined;
    let standardCacheRoute: true | undefined;
    let providerResponseId: string | undefined;
    let citations: UrlCitation[] | undefined;
    let nativeToolCalls: readonly AgentNativeToolCall[] | undefined;
    let cancelled = false;
    let classification: 'undecided' | 'text' | 'candidate' = 'undecided';
    const visibilityGuard = capability ? new ToolCallStreamVisibilityGuard() : undefined;

    try {
      for await (const chunk of provider.createStreamingChatCompletion(messages, completionOptions)) {
        servedModelId = chunk.servedModelId ?? servedModelId;
        // Terminal metadata is authoritative, including an unrecognized or absent tier.
        servedServiceTier = chunk.done ? chunk.servedServiceTier : chunk.servedServiceTier ?? servedServiceTier;
        if (chunk.done) {
          standardCacheRoute = chunk.standardCacheRoute;
          providerResponseId = chunk.id ?? providerResponseId;
          usage = chunk.usage ?? usage;
          reasoningTokens = chunk.reasoningTokens ?? reasoningTokens;
          finishReason = chunk.finishReason ?? finishReason;
          observation = reserved(chunk.observation) ?? observation;
          inferenceUsage = chunk.inferenceUsage ?? inferenceUsage;
          citations = chunk.citations ?? citations;
          nativeToolCalls = chunk.toolCalls ?? nativeToolCalls;
          continue;
        }
        if (!chunk.token) continue;
        content += chunk.token;
        if (visibilityGuard) {
          const safe = visibilityGuard.consume(chunk.token);
          if (safe) {
            options.onToken(safe);
          }
          continue;
        }
        // Deliberately a different mechanism from ToolCallStreamVisibilityGuard:
        // capability-less turns (e.g. retained continuation) have no protocol
        // to enforce, so this only smooths the stream — an angle-bracket
        // opener buffers until validation, then the full content is revealed.
        // The guard, by contrast, gates capability turns and never reveals
        // executable protocol markup.
        if (classification === 'undecided') {
          const firstNonWhitespace = content.match(/\S/)?.[0];
          if (!firstNonWhitespace) continue;
          classification = firstNonWhitespace === '<' ? 'candidate' : 'text';
          if (classification === 'text') options.onToken(content);
          continue;
        }
        if (classification === 'text') options.onToken(chunk.token);
      }
    } catch (error) {
      const facts = openRouterFailureFacts(error);
      if (facts) {
        inferenceUsage = facts.inferenceUsage;
        reasoningTokens = inferenceUsage.reasoningTokens;
        servedModelId = facts.servedModelId ?? servedModelId;
        servedServiceTier = facts.servedServiceTier;
      }
      if (this.isAbortError(error)) {
        cancelled = true;
      } else if (
        error instanceof OpenRouterApiError
        && this.hasVisibleStreamedContent(content, classification, visibilityGuard)
      ) {
        finishReason = AGENT_RUN_INTERRUPTED_FINISH_REASON;
        this.outputChannel?.appendLine(
          `[AgentRunEngine] Provider interrupted a stream after visible content `
          + `(status=${error.status ?? 'unknown'}, type=${error.errorType ?? 'unknown'}); `
          + 'retaining the incomplete response.'
        );
      } else {
        noteThinkingRoom(error, allowance, options.maxTokensIsSetting);
        throw error;
      }
    }

    if (usage || (!cancelled && finishReason !== AGENT_RUN_INTERRUPTED_FINISH_REASON)) {
      this.tokenUsageCallback?.(usage, windowCallEvidence(model, servedModelId, inferenceUsage));
    }
    // A translated native call joins the reply as the text the model should have written, and passes the
    // visibility guard as typed text would: the request is withheld, a short narration before it discarded.
    const native = adaptNativeToolCalls(capability, content, cancelled ? undefined : nativeToolCalls, this.outputChannel);
    if (native.appended) {
      content = native.content;
      const safe = visibilityGuard?.consume(native.appended);
      if (safe) options.onToken(safe);
    }
    const inspection = capability?.inspectRequest(content);
    this.logCapabilityInspection(capability, inspection, content);
    const exactRequest = inspection?.kind === 'request' ? inspection.request : undefined;
    const invalidRequest = inspection?.kind === 'invalid' ? inspection : undefined;
    if (visibilityGuard && inspection?.kind === 'none') {
      // The guard withheld from the first marker-like sequence, but the
      // completed turn is ordinary prose that mentions the protocol —
      // restore the answer instead of truncating it.
      const flushed = visibilityGuard.flushWithheld();
      if (flushed) {
        options.onToken(flushed);
      }
    }
    const trailingVisibleContent = visibilityGuard?.finish();
    if (trailingVisibleContent) {
      options.onToken(trailingVisibleContent);
    }
    if (!capability && classification === 'candidate' && !exactRequest) {
      // Candidate XML is buffered until exact validation. A malformed request
      // is not executable and its protocol markup never reaches visible chat.
      const safe = this.stripAllToolCalls(content, capability);
      if (safe) options.onToken(safe);
    }
    return {
      content,
      providerResponseId,
      visibleContent: visibilityGuard?.content,
      finishReason,
      usage,
      ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
      observation,
      inferenceUsage,
      ...(servedModelId ? { servedModelId } : {}),
      ...(servedServiceTier && { servedServiceTier }),
      ...(standardCacheRoute && { standardCacheRoute }),
      citations,
      cancelled,
      exactRequest,
      invalidRequest,
      ...(native.untranslated ? { untranslatedNativeCall: true } : {})
    };
  }

  private requireProvider(): OpenRouterClient {
    if (!this.openRouterClient) {
      throw new AgentRunUnavailableError('missing-credentials');
    }
    return this.openRouterClient;
  }

  private toUnavailableError(error: unknown): unknown {
    if (!(error instanceof OpenRouterApiError)) {
      return error;
    }
    const { status, errorType, message, retryAfterSeconds } = error;
    if (status === 401 || errorType === 'authentication') {
      return new AgentRunUnavailableError('authentication', message);
    }
    if (
      status === 402 ||
      errorType === 'payment_required'
    ) {
      const reserve = requestsWithThinkingRoom.get(error);
      return new AgentRunUnavailableError('insufficient-credits', message, undefined, reserve !== undefined, reserve?.ceilingIsSetting);
    }
    if (errorType === 'token_limit_exceeded') {
      return new AgentRunUnavailableError('token-budget-exceeded', message);
    }
    if (status === 429 || errorType === 'rate_limit_exceeded') {
      return new AgentRunUnavailableError('rate-limited', message, retryAfterSeconds);
    }
    if (
      status === 408 ||
      (status !== undefined && status >= 500) ||
      ['network', 'provider_overloaded', 'provider_unavailable', 'timeout', 'server', 'unmapped']
        .includes(errorType ?? '')
    ) {
      return new AgentRunUnavailableError('provider-unavailable', message, retryAfterSeconds);
    }
    return error;
  }

  private toVisibleContent(
    content: string,
    finishReason?: string,
    capability?: AnyAgentCapability,
    streamedVisibleContent?: string,
    ceilingIsSetting = false
  ): string {
    const cleaned = (streamedVisibleContent ?? this.stripAllToolCalls(content, capability))
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (finishReason === 'length') {
      return `${cleaned}${ceilingIsSetting ? AGENT_RUN_TRUNCATED_SUFFIX : AGENT_RUN_TRUNCATED_FIXED_SUFFIX}`;
    }
    if (finishReason === AGENT_RUN_INTERRUPTED_FINISH_REASON) {
      return `${cleaned}\n\n---\n\n⚠️ The provider interrupted this response. The answer above was retained and may be incomplete.`;
    }
    return cleaned;
  }

  private hasVisibleStreamedContent(
    content: string,
    classification: 'undecided' | 'text' | 'candidate',
    visibilityGuard?: ToolCallStreamVisibilityGuard
  ): boolean {
    return visibilityGuard
      ? visibilityGuard.content.trim().length > 0
      : classification === 'text' && content.trim().length > 0;
  }

  private stripAllToolCalls(content: string, capability?: AnyAgentCapability): string {
    const capabilityClean = capability ? capability.stripToolCalls(content) : content;
    return capabilityClean.replace(/\n{3,}/g, '\n\n').trim();
  }

  private needsForcedFinalRetry(last: TurnResult): boolean {
    return Boolean(!last.cancelled && last.exactRequest);
  }

  /** An intermediate response as it may be replayed, retained or logged (ADR 2026-11-04 D6, D9). */
  private privateSafe(capability: AnyAgentCapability | undefined, content: string): string {
    return capability?.redactPrivateControls ? capability.redactPrivateControls(content) : content;
  }

  private logCapabilityInspection(
    capability: AnyAgentCapability | undefined,
    inspection: ReturnType<AnyAgentCapability['inspectRequest']> | undefined,
    content: string
  ): void {
    if (!capability || !inspection || inspection.kind === 'none') return;
    const context = capability.inspectionLogContext?.();
    const attribution = context ? ` ${context}` : '';
    if (inspection.kind === 'request') {
      this.outputChannel?.appendLine(
        `[AgentRunEngine] Accepted ${capability.catalog} capability request${attribution}: ${capability.requestLogSummary(inspection.request)}`
      );
      return;
    }

    const privateSummary = capability.privateRejectionLogSummary?.(inspection);
    if (privateSummary !== undefined) {
      this.outputChannel?.appendLine(
        `[AgentRunEngine] Rejected ${capability.catalog} capability request${attribution}: ${privateSummary}`
      );
      return;
    }

    const operation = 'operation' in inspection && typeof inspection.operation === 'string'
      ? ` operation=${inspection.operation}`
      : '';
    const field = 'field' in inspection && typeof inspection.field === 'string'
      ? ` field=${inspection.field}`
      : '';
    const markers = 'callMarkerCount' in inspection && typeof inspection.callMarkerCount === 'number'
      ? ` callMarkers=${inspection.callMarkerCount}`
      : '';
    this.outputChannel?.appendLine(
      `[AgentRunEngine] Rejected ${capability.catalog} capability request${attribution}:` +
      `${operation}${field} reason=${inspection.reason}${markers}.`
    );
    // The full dump may quote the writer's manuscript, and Output channels
    // get pasted into public bug reports — so it is opt-in, not always-on.
    if (!this.settings?.get<boolean>('proseMinion', 'debugLogging', false)) {
      this.outputChannel?.appendLine(
        '[AgentRunEngine] Enable the proseMinion.debugLogging setting to log full rejected responses (may contain manuscript text).'
      );
      return;
    }
    this.outputChannel?.appendLine(
      `[AgentRunEngine] BEGIN REJECTED CAPABILITY RESPONSE (${content.length} chars; may contain quoted user text)`
    );
    this.outputChannel?.appendLine(this.privateSafe(capability, content));
    this.outputChannel?.appendLine('[AgentRunEngine] END REJECTED CAPABILITY RESPONSE');
  }

  private addUsage(total: TokenUsage | undefined, usage: TokenUsage | undefined): TokenUsage | undefined {
    if (!usage) return total;
    if (!total) return { ...usage, requestCount: usage.requestCount ?? 1 };
    return {
      promptTokens: total.promptTokens + usage.promptTokens,
      completionTokens: total.completionTokens + usage.completionTokens,
      totalTokens: total.totalTokens + usage.totalTokens,
      requestCount: (total.requestCount ?? 1) + (usage.requestCount ?? 1),
      costUsd: typeof total.costUsd === 'number' || typeof usage.costUsd === 'number'
        ? (total.costUsd ?? 0) + (usage.costUsd ?? 0)
        : undefined,
      // A partial sum could make an unreported call look like a cache miss.
      cachedTokens: total.cachedTokens !== undefined && usage.cachedTokens !== undefined
        ? total.cachedTokens + usage.cachedTokens
        : undefined,
      cacheWriteTokens: total.cacheWriteTokens !== undefined && usage.cacheWriteTokens !== undefined
        ? total.cacheWriteTokens + usage.cacheWriteTokens
        : undefined
    };
  }

  private mergeUrlCitations(
    current: UrlCitation[] | undefined,
    additions: UrlCitation[] | undefined
  ): UrlCitation[] | undefined {
    if (!additions?.length) return current;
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

  private toContextBudgetSnapshot(
    observation: InferenceRequestObservation,
    peakPromptTokensThisTurn: number,
    turnUsage: TokenUsage
  ): ContextBudgetSnapshot {
    return {
      modelId: observation.modelId,
      contextTokens: observation.promptTokens + observation.completionTokens,
      promptTokens: observation.promptTokens,
      completionTokens: observation.completionTokens,
      peakPromptTokensThisTurn,
      requestedMaxOutputTokens: observation.requestedMaxOutputTokens,
      callsThisTurn: turnUsage.requestCount ?? 1,
      turnProcessedTokens: turnUsage.totalTokens,
      contextCompression: observation.contextCompression,
      ...(observation.estimatedCacheExpiresAt !== undefined
        ? {
          estimatedCacheExpiresAt: observation.estimatedCacheExpiresAt,
          cacheRequestModelId: observation.cacheRequestModelId,
          ...(observation.cacheRequestServiceTier && { cacheRequestServiceTier: observation.cacheRequestServiceTier })
        } : {}),
      measuredAt: observation.measuredAt
    };
  }

  private createTerminationContext(options: AgentRunOptions): TerminationContext {
    if (!options.timeoutMs && !options.signal) return { dispose: () => {} };
    const controller = new AbortController();
    let timeout: NodeJS.Timeout | undefined;
    const abort = (reason: unknown) => {
      if (!controller.signal.aborted) controller.abort(reason instanceof Error ? reason : new Error(String(reason ?? 'Aborted')));
    };
    const listener = () => abort(options.signal?.reason ?? new Error('Aborted'));
    if (options.signal) {
      if (options.signal.aborted) listener();
      else options.signal.addEventListener('abort', listener, { once: true });
    }
    if (options.timeoutMs) {
      const timeoutMs = withThinkingTime(options.timeoutMs, options.thinkingAllowance);
      timeout = setTimeout(() => abort(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
    }
    return {
      signal: controller.signal,
      dispose: () => {
        if (timeout) clearTimeout(timeout);
        options.signal?.removeEventListener('abort', listener);
      }
    };
  }

  private isAborted(signal?: AbortSignal): boolean {
    return signal?.aborted ?? false;
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
  }
}
