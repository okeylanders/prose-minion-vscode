import { ContextPathGroup, ContextSourceKind, TokenUsage } from '@shared/types';
import type {
  OpenRouterReasoningOptions,
  OpenRouterWebSearchTool
} from '@providers/OpenRouterClient';
import type { OpenRouterContentPart, OpenRouterUserContentParts } from '@providers/OpenRouterChatContracts';
import type { InferenceCallEvidence, InferenceReplySource, InferenceRunModels, InferenceServiceTiers, ModelServiceTier, UrlCitation } from '@messages';

/** The caller-selected capability surface available to one agent turn. */
export type CapabilityCatalog =
  | 'guides'
  | 'projectContext'
  | 'workshopPersona'
  | 'workshopToolContext'
  | 'none';

export type ConversationRetention = 'retain' | 'discard';

export type CapabilityLimitBehavior = 'forceFinalResponse' | 'returnLastResponse';

/**
 * The policy selected by every AI route. Capability and correction budgets
 * reset for each user turn, including retained-conversation continuations.
 */
export interface RunPolicy {
  readonly id: string;
  readonly capabilityCatalog: CapabilityCatalog;
  readonly retention: ConversationRetention;
  readonly maxCapabilityRounds: number;
  /** Corrections in a row: the count starts again once a capability request has been read and answered. */
  readonly maxCorrectionTurns: number;
  /** Corrections in the whole run, however many requests were answered between them. Absent, `maxCorrectionTurns`: the count never starts again. */
  readonly maxCorrectionTurnsPerRun?: number;
  readonly onCapabilityLimit: CapabilityLimitBehavior;
  readonly visibleArtifact: 'final-response' | 'status-only';
  readonly cleanupOwner: 'engine' | 'workshop-session';
}

/** A compact, attributable record of evidence delivered to a model. */
export interface CapabilityArtifact {
  readonly catalog: Exclude<CapabilityCatalog, 'none'>;
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly size: number;
  readonly reason: string;
}

/** Every capability rejection has a stable, log-safe reason. */
export interface AgentCapabilityRejection {
  readonly kind: 'invalid';
  readonly reason: string;
}

/**
 * A function call a provider returned as structure instead of text: a name
 * and the raw argument JSON, both exactly as the model wrote them and
 * neither trusted. The engine never reads or runs one; it hands them to the
 * capability's `translateNativeToolCalls`.
 */
export interface AgentNativeToolCall {
  readonly name: string;
  readonly arguments: string;
  /**
   * The provider boundary could not carry the call soundly (a name or
   * arguments that were not text, or over its bounds). Its `arguments` are
   * empty, not what the model sent: a translator must refuse it, never read
   * it as a call with no arguments.
   */
  readonly fault?: 'malformed' | 'oversized';
}

/**
 * A capability's answer to native calls. `translated` carries the request
 * in the capability's own text protocol, written as the model should have
 * written it; `reason` is a stable, log-safe fault kind, never model text.
 */
export type AgentNativeToolCallTranslation =
  | { readonly kind: 'translated'; readonly content: string }
  | { readonly kind: 'untranslatable'; readonly reason: string };

/** Provider-neutral inspection result for any typed capability operation. */
export type AgentCapabilityInspection<Request, Rejection extends AgentCapabilityRejection> =
  | { readonly kind: 'none' }
  | { readonly kind: 'request'; readonly request: Request }
  | Rejection;

/**
 * A capability's manifest contribution for ONE delivered item (Sprint 12
 * Phase 7). The capability owns kind/label/canonical-key provenance; the
 * engine adds origin, per-round prompt-token attribution, and timestamps.
 * Display-safe only — never an absolute path.
 */
export interface CapabilityDeliveredSource {
  readonly kind: Extract<ContextSourceKind, 'resource' | 'tool-evidence' | 'dictionary' | 'transcript' | 'memory' | 'history'>;
  readonly label: string;
  readonly configuredResource?: { readonly group: ContextPathGroup; readonly path: string };
  readonly sizeChars: number;
  /**
   * The capability card turn that recorded this call (Workshop Wayfinding
   * D4). Only a capability that mints a card sets it.
   */
  readonly turnId?: string;
  /** The lines a range read returned, 1-based and inclusive. */
  readonly lineRange?: { readonly start: number; readonly end: number };
  /** SHA-256 (hex) of the whole file's text at read time. Host-private. */
  readonly sourceFingerprint?: string;
}

/**
 * The room a model's context window has for one capability call's evidence,
 * by the context preflight's own estimate (ADR 2026-10-05 D11). The engine
 * supplies it when the model's live window is known; a capability that can
 * deliver a lot may bound itself by it, and the rest ignore it.
 */
export interface CapabilityContextWindow {
  /** The model's live context length, in tokens. */
  readonly contextLength: number;
  /**
   * The next request before its evidence: retained history, this turn's
   * messages, the call itself, and the evidence message's overhead.
   */
  readonly requestTokens: number;
  /** Reserved for the reply: the run's maxTokens, else the preflight's default. */
  readonly outputTokens: number;
  /** The preflight's safety headroom. */
  readonly headroomTokens: number;
  /** What evidence can add before the next request fails the preflight; never below zero. */
  readonly freeInputTokens: number;
}

export interface CapabilityFulfillment {
  readonly evidence: string;
  readonly artifacts: readonly CapabilityArtifact[];
  /** Log-safe identifiers delivered by this call (paths, operation labels, etc.). */
  readonly deliveredItems: readonly string[];
  /** Manifest rows for what this call actually delivered (Phase 7). */
  readonly deliveredSources?: readonly CapabilityDeliveredSource[];
  /** Nested provider usage, aggregated into the enclosing turn exactly once. */
  readonly usage?: TokenUsage;
  /** The same nested calls as usage, with provider evidence per call. */
  readonly inferenceCalls?: readonly InferenceCallEvidence[];
}

/** A ledger-owning adapter decides what to publish only after the engine checks the actual evidence request. */
export interface PreparedCapabilityEvidence {
  readonly evidence: string;
  readonly operation: string;
  readonly indivisible: boolean;
  settle(withheldNotice?: string): CapabilityFulfillment;
}

/**
 * A capability owns its protocol, validation, execution, evidence formatting,
 * and provenance. The engine owns turn mechanics and treats the request as an
 * opaque typed value returned by that same capability's inspector.
 */
export interface AgentCapability<
  Request = unknown,
  Rejection extends AgentCapabilityRejection = AgentCapabilityRejection
> {
  readonly catalog: Exclude<CapabilityCatalog, 'none'>;
  /** Enter the protocol/catalog contract into history on the initial turn. */
  appendContract(userMessage: string): Promise<string>;
  /** Optional compact reminder added to each retained continuation turn. */
  appendTurnContract?(userMessage: string): Promise<string>;
  inspectRequest(candidate: string): AgentCapabilityInspection<Request, Rejection>;
  /**
   * Optional adapter for provider-native function calls. A model may ask for
   * a capability as a structured tool call instead of the text protocol,
   * above all when the request carries provider tools of its own. The
   * engine gives the reply's calls, in order, to this method and never
   * interprets them. A translation is only text: the engine appends it to
   * the reply and the turn goes on exactly as if the model had typed it, so
   * `inspectRequest` stays the one validator, the round and correction
   * budgets apply unchanged, and retained history holds the text, never a
   * tool call. An implementation runs nothing, and translates one request:
   * the text protocol carries one a reply. Calls it cannot translate, and
   * every call of a capability without this method, take the engine's
   * bounded correction path.
   */
  translateNativeToolCalls?(calls: readonly AgentNativeToolCall[]): AgentNativeToolCallTranslation;
  /** `window` is present when the model's live context window is known. */
  fulfill(request: Request, window?: CapabilityContextWindow): Promise<CapabilityFulfillment>;
  /** For adapters that publish a capability card. Its settlement runs before the next provider call. */
  prepareEvidence?(request: Request, window?: CapabilityContextWindow): Promise<PreparedCapabilityEvidence>;
  stripToolCalls(content: string): string;
  statusMessage(request: Request): string;
  statusTicker?(request: Request): string | undefined;
  /** A bounded summary suitable for logs; never return full manuscript context. */
  requestLogSummary(request: Request): string;
  /** When provided for a rejection, log only this summary, even with debug logging enabled. */
  privateRejectionLogSummary?(rejection: Rejection): string | undefined;
  /** Stable per-turn identifiers added to accept/reject logs when available. */
  inspectionLogContext?(): string;
  /**
   * An assistant response with what the owning domain keeps private removed
   * (a Workshop project-memory proposal, ADR 2026-11-04 D6, D9). The engine
   * applies it to every intermediate response before it is replayed to the
   * provider (a correction, a capability round), retained in history, or
   * dumped in a diagnostic; the final response goes through the run's
   * `retainedAssistantContentSanitizer`. Never changes a capability call.
   */
  redactPrivateControls?(content: string): string;
  /** Optional visible provenance for structurally rejected requests. */
  handleInvalidRequest?(rejection: Rejection): readonly CapabilityArtifact[];
  /** Optional visible provenance when a valid request exceeds the round cap. */
  handleCapabilityLimit?(request: Request): readonly CapabilityArtifact[];
  /**
   * The words of a correction turn. May be awaited (ADR 2026-12-04 D9): the
   * engine asks for them only after it has counted the correction against
   * `maxCorrectionTurns`, and checks cancellation after the wait. The
   * capability bounds its own wait; the engine knows nothing of what it
   * asks.
   */
  invalidRequestInstruction(rejection: Rejection): string | Promise<string>;
  limitInstruction(): string;
}

/** Engine-internal existential pairing: inspect and fulfill belong to one adapter. */
export type AnyAgentCapability = AgentCapability<unknown, AgentCapabilityRejection>;

/**
 * Capabilities carry per-turn validation/budget state, so long-lived callers
 * hold a factory and mint a fresh instance for every user turn.
 */
export type AgentCapabilityFactory = () => AnyAgentCapability;

export type StreamingTokenCallback = (token: string) => void;

/** A final-reply check's answer that refuses the reply outright: no correction turn, nothing retained. */
export const AGENT_FINAL_REPLY_REFUSED = Symbol('agent-final-reply-refused');

/** What the engine tells a final-reply check about the reply beside its text. */
export interface AgentFinalReplyFacts {
  /** The provider stopped at its token ceiling, or interrupted the stream. */
  readonly incomplete: boolean;
}

export type AgentFinalReplyCheck = (
  content: string,
  reply: AgentFinalReplyFacts
) => string | typeof AGENT_FINAL_REPLY_REFUSED | undefined;

export interface AgentRunOptions {
  /** Called just before each provider request with its actual tier. A fallback asks separately
   * for Standard; returning false prevents that attempt from reaching the provider. */
  readonly admitProviderRequest?: (serviceTier?: ModelServiceTier) => boolean;
  /** The initiating room receives capability progress throughout this run. */
  readonly onCapabilityStatus?: (message: string, tickerMessage?: string) => void;
  readonly temperature?: number;
  readonly maxTokens?: number;
  /**
   * `maxTokens` came from the writer's own setting, so what the run says about
   * its ceiling may name Max Tokens. Absent, the ceiling is the caller's own
   * and changing the setting would not move it.
   */
  readonly maxTokensIsSetting?: true;
  /**
   * Room for thinking on top of `maxTokens`, which stays the reply's own
   * ceiling (addendum 2026-12-22 T1). It belongs to the `reasoning` it came
   * with, so a caller that carries one carries both. Each call trims it to
   * what the window and the model's output limit leave; it is never a reason
   * to refuse one.
   */
  readonly thinkingAllowance?: number;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly onToken?: StreamingTokenCallback;
  /** Provider server tools explicitly granted to this one inference request. */
  readonly tools?: OpenRouterWebSearchTool[];
  /** Optional provider-normalized reasoning budget for a bounded operation. */
  readonly reasoning?: OpenRouterReasoningOptions;
  /** Immutable for the run. An own undefined freezes Automatic routing; absence reads the scope setting. */
  readonly serviceTier?: ModelServiceTier;
  /** Original preference when capability resolution already selected Standard. */
  readonly requestedServiceTier?: ModelServiceTier;
  /**
   * Deterministic final-response cleanup applied only to the assistant message
   * committed into retained provider history. The returned `rawContent` and
   * visible result remain untouched so the owning domain can parse controls.
   */
  readonly retainedAssistantContentSanitizer?: (content: string) => string;
  /**
   * The owner's check of the run's final reply. It is given the reply as
   * the run will return it (`content`, once it holds no capability call),
   * before any truncation or interruption notice is appended, and whether
   * the provider cut it short (`incomplete`): a display notice is never part
   * of what is validated. It answers:
   * - nothing: the reply is accepted;
   * - an instruction: the engine replays it to the model as a correction
   *   turn, spending the policy's `maxCorrectionTurns` as a rejected
   *   capability request does, and checks the new reply the same way;
   * - `AGENT_FINAL_REPLY_REFUSED`: the reply is refused with no correction.
   * A reply refused, or still not accepted when no correction turn is left,
   * is returned with `finalReplyRejected`, and nothing is committed to
   * retained history: the conversation is as it was before the turn, as
   * after a cancellation. When a correction succeeds, the rejected reply is
   * retained through `retainedAssistantContentSanitizer`, as the final reply
   * is, so only the owner's retained form of it is kept; the model is still
   * shown its own reply in the correction request. A correction's tokens
   * stream through `onToken` after the first reply's, so a caller that shows
   * the stream should not set both.
   */
  readonly finalReplyCheck?: AgentFinalReplyCheck;
  /**
   * Hold this turn's retention until its owner adopts the reply. When set,
   * a run that would commit its exchange (its messages, context-source rows
   * and context snapshot) commits nothing, and hands the owner `commit`
   * instead, before it returns. The owner calls `commit` once, when it
   * adopts the reply, or never: an exchange never committed leaves the
   * conversation exactly as it was before the turn, with nothing to undo.
   * `commit` answers whether it retained the exchange. It retains nothing,
   * and answers false, when the conversation is gone or its history has
   * changed since the run read it, so a held exchange is never appended
   * after a newer turn. The owner must keep any other run off the
   * conversation until it has committed or let go. Not called for a
   * cancelled run or a rejected final reply, which retain nothing anyway.
   */
  readonly deferRetention?: (commit: () => boolean) => void;
  /**
   * The owner's measure of this turn's opening message (ADR 2026-11-18 D6):
   * piece id → estimated tokens, ids the owner's own. Asked once, when the
   * turn commits, and stored beside its manifest rows; a turn that commits
   * nothing never asks. The engine stores it and names no piece.
   */
  readonly contextTally?: () => Readonly<Record<string, number>> | undefined;
  /**
   * The model every request of this run goes to, whatever the engine's model
   * is by then (a hot-swap, or a following scope moving): the model a writer
   * approved with its price (Craft Flags, PR #177 F-01). The context
   * preflight measures against it too. Absent, the engine's own model.
   */
  readonly model?: string;
  /**
   * The parts each retained user message is sent as (ADR 2026-12-09 D7):
   * handed to the client with the round's other completion options, and
   * counted wherever the engine estimates a request (`extraTokens`). The
   * engine names no feature and reads no part; the retained message stays a
   * string. Absent, every message is sent as its text.
   */
  readonly userContent?: AgentUserContentResolver;
}

/** One part of a user message as a request sends it: text, or an image's bytes in base64. */
export type AgentContentPart = OpenRouterContentPart;

/** A run's owner's resolver of what its retained user messages are sent as. */
export interface AgentUserContentResolver extends OpenRouterUserContentParts {
  /** What a message's parts cost beyond its text, for the preflight and the estimates. */
  extraTokens(content: string): number;
}

export interface InitialRunRequest {
  readonly toolName: string;
  readonly systemMessage: string;
  readonly userMessage: string;
  readonly policy: RunPolicy;
  readonly options?: AgentRunOptions;
  /** Required exactly when policy.capabilityCatalog is not `none`. */
  readonly capability?: AnyAgentCapability;
}

export interface ContinuationRunRequest {
  readonly conversationId: string;
  readonly userMessage: string;
  readonly policy: RunPolicy;
  readonly options?: AgentRunOptions;
  /** Required exactly when policy.capabilityCatalog is not `none`. */
  readonly capability?: AnyAgentCapability;
}

export type AgentRunReplySource = InferenceReplySource;

export interface ExecutionResult {
  readonly serviceTiers?: InferenceServiceTiers;
  readonly inferenceCalls?: InferenceCallEvidence[];
  /**
   * Provider content before presentation cleanup or the human truncation
   * footer. Structured-output consumers parse this; visible surfaces use
   * `content`.
   */
  readonly rawContent?: string;
  readonly content: string;
  readonly usedGuides: string[];
  readonly requestedResources: string[];
  readonly artifacts: CapabilityArtifact[];
  readonly usage?: TokenUsage;
  readonly finishReason?: string;
  /**
   * The final inference call's completion tokens the provider reported as
   * reasoning; absent when unreported. Never part of `usage`: persisted
   * usage shapes list their fields exactly (ADR 2026-10-21, reasoning levels).
   */
  readonly reasoningTokens?: number;
  /** Provider generation id for the final inference call, when supplied. */
  readonly providerResponseId?: string;
  /** Actual provider-reported model id for the final inference call. */
  readonly modelId?: string;
  /**
   * The run's requested model, captured before its first request, and the
   * distinct provider-reported models across its requests, in order (Workshop
   * Wayfinding D7). Absent only when the engine had no model to request.
   */
  readonly models?: InferenceRunModels;
  /**
   * Who wrote `content`: the provider, or the engine in its place (an empty
   * reply, exhausted correction turns, an exhausted capability limit). Only
   * a provider reply may be attributed to a model (Workshop Wayfinding D7).
   */
  readonly replySource?: AgentRunReplySource;
  readonly cancelled?: boolean;
  /** The run's `finalReplyCheck` still refused the reply with no correction turn left; nothing was retained. */
  readonly finalReplyRejected?: boolean;
  readonly conversationId?: string;
  readonly citations?: UrlCitation[];
}

/** A provider ended a stream after user-visible prose had already arrived. */
export const AGENT_RUN_INTERRUPTED_FINISH_REASON = 'provider-interrupted' as const;

/** A scope's speed and reasoning as one run sends them, with the thinking room that reasoning needs. */
export type RunCompletionChoice = Pick<AgentRunOptions, 'serviceTier' | 'requestedServiceTier' | 'reasoning' | 'thinkingAllowance'>;

/** What the engine appends to a reply cut off at its output ceiling: a rule, then the notice. */
export { AGENT_RUN_TRUNCATED_NOTICE, AGENT_RUN_TRUNCATED_SUFFIX } from '@shared/constants/agentRunTruncation';

/** Presentation surfaces mark both token-ceiling and provider-interrupted replies as incomplete. */
export function isAgentRunIncomplete(finishReason?: string): boolean {
  return finishReason === 'length' || finishReason === AGENT_RUN_INTERRUPTED_FINISH_REASON;
}
