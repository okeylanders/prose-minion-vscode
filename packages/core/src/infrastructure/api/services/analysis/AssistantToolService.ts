/**
 * AssistantToolService
 *
 * Single Responsibility: Wrap AI-powered assistant tools (dialogue and prose analysis)
 *
 * This service provides a unified interface for AI-powered content analysis:
 * - DialogueMicrobeatAssistant: Analyzes dialogue and suggests tags/action beats
 * - ProseAssistant: General prose analysis and improvement suggestions
 *
 * This wrapper:
 * - Centralizes assistant tool orchestration
 * - Handles AI resource management and initialization
 * - Provides clean extension point for analysis features
 * - Maintains consistent abstraction level across the codebase
 */

import { coerceWorkshopOptionalInstructions, type WorkshopOptionalInstructionStates } from '@shared/constants/workshopOptionalInstructions';
import type { PassageAssistantInput } from '@/tools/assist/promptedPassageAssistant';
import type { ConversationCacheEstimate } from '@orchestration/ConversationCacheMetadata';
import { LogSink } from '@/platform';
import { ListenerSet } from '@/utils/ListenerSet';
import { DialogueMicrobeatAssistant } from '@/tools/assist/dialogueMicrobeatAssistant';
import { ProseAssistant } from '@/tools/assist/proseAssistant';
import { WritingToolsAssistant } from '@/tools/assist/writingToolsAssistant';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import type {
  ContextSourceReadIdentity,
  StoredContextSourceEntry
} from '@orchestration/ContextSourceRecord';
import { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import { prepareReportBatchCall } from './ReportBatchCall';
import { ToolOptionsProvider } from '../shared/ToolOptionsProvider';
import { AnalysisResult, AnalysisResultFactory, AnalysisRunModel } from '@/domain/models/AnalysisResult';
import {
  API_KEY_NOT_CONFIGURED_HEADING,
  ContextBudgetSnapshot,
  ContextSourceEntry,
  DialogueFocus,
  StatusEmitter,
  WorkshopToolId,
  WritingToolsFocus
} from '@messages';
import {
  AgentRunEngine,
  AgentRunUnavailableError,
  inferenceCallsFromError
} from '@orchestration/AgentRunEngine';
import {
  AgentRunOptions,
  RunCompletionChoice,
  AgentUserContentResolver,
  AgentFinalReplyCheck,
  CapabilityContextWindow,
  AnyAgentCapability,
  ExecutionResult,
  StreamingTokenCallback
} from '@orchestration/AgentRunContracts';
import { AGENT_RUN_POLICIES, resolveWorkshopParticipantPolicy } from '@orchestration/AgentRunPolicies';
import type {
  ConfiguredResourceRef,
  ModelServiceTier,
  WorkshopConversationBehavior,
  WorkshopExcerpt,
  WorkshopPersonaId,
  WorkshopWriterProfile
} from '@messages';
import {
  getWorkshopPersona,
  WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_HOST_BASE_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import type {
  ConversationArchiveEntryV1,
  ConversationExportTarget,
  ConversationHistoryCounts,
  ConversationImportOutcome,
  ConversationImportTarget,
  ConversationSystemMessageReplacement
} from '@orchestration/ConversationManager';
import { trimToWordLimit } from '@/utils/textUtils';
import {
  buildWorkshopOpenConversationFrame,
  neutralizeReservedPersonaPromptDelimiters
} from '@/utils/workshopPromptFrames';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  DEFAULT_WORKSHOP_MEMORY_SUGGESTION_LEVEL,
  type WorkshopMemorySuggestionLevel
} from '@shared/constants/workshopMemorySuggestions';
import { assembleWorkshopPersonaSystemPrompt } from '@services/analysis/WorkshopPersonaSystemPrompt';
import { buildWorkshopPersonaUserMessage } from '@services/analysis/WorkshopPersonaUserMessage';
import type { WorkshopContextTallyRecorder } from '@services/analysis/WorkshopContextTally';
import { WorkshopConversationMeasure, WorkshopSystemPromptMeasures } from '@services/analysis/WorkshopSystemPromptMeasures';
import { sanitizeWorkshopReplyForRetention } from '@/utils/workshopReplyControls';
import type { OpenRouterWebSearchTool } from '@providers/OpenRouterClient';
import type { ScansionReports } from '@services/analysis/scansion/ScansionReports';

/**
 * Options for streaming analysis operations
 */
export interface AnalysisStreamingOptions extends RunCompletionChoice, Pick<AgentRunOptions, 'userContent'> {
  /** Model captured by the caller for this persona run. */
  model?: string;
  /** AbortSignal for cancellation support */
  signal?: AbortSignal;
  /** Callback for streaming tokens (enables streaming mode) */
  onToken?: StreamingTokenCallback;
  /**
   * Retain the conversation after a successful run for multi-turn
   * continuation (Workshop). The result carries the conversationId to
   * continue via continueConversation(); single-shot callers omit this.
   */
  retainConversation?: boolean;
  /** Workshop's visible resource provenance, inserted before Scansion's measured tail. */
  scansionDeliveredContext?: (delivery: Pick<AnalysisResult, 'requestedResources' | 'usedGuides'>) => string | undefined;
  /** Per-turn Workshop host capability; absent for retained tool sidecars. */
  capability?: AnyAgentCapability;
  /**
   * Workshop tool initial runs (Sprint 12 Phase 6): the pinned excerpt's
   * canonical configured-resource key, when its source resolved to one. Mints
   * the bounded composite source+neighbors+guides catalog for the run.
   * Meaningful only with retainConversation; sidebar runs never set it.
   */
  workshopSource?: ConfiguredResourceRef;
  /** Opt-in, per-turn server-side web search for Workshop persona conversations. */
  webResearch?: boolean;
  /**
   * A Workshop persona turn whose final reply its owner checks and words
   * (the engine's `finalReplyCheck`): `check` returns a correction
   * instruction or nothing, and `retained` is what retained history keeps in
   * place of the reply. Absent, the reply is retained by the Workshop's
   * usual sanitizer. `deferRetention` is the engine's: the owner commits
   * the exchange once it adopts the reply, or never.
   */
  finalReply?: {
    check: AgentFinalReplyCheck;
    retained: (content: string) => string;
    deferRetention?: (commit: () => boolean) => void;
  };
  /** The engine's, for a run whose reply needs no check: the owner commits the exchange once it adopts the reply, or never. */
  deferRetention?: (commit: () => boolean) => void;
  /** The run's measure of its opening message, committed with the turn (ADR 2026-11-18 D6). */
  contextTally?: WorkshopContextTallyRecorder;
}

export interface WorkshopHostStreamingOptions extends AnalysisStreamingOptions {
  capability: AnyAgentCapability;
}

/** Inputs that form the first retained exchange with a Workshop persona host. */
export interface WorkshopPersonaConversationInput {
  personaId: WorkshopPersonaId;
  /**
   * The pinned passage, when this room has one. ABSENT in an open conversation
   * (Sprint 13A §1): an excerpt-free session is a real scope, so the envelope
   * carries the honesty frame instead of a fabricated blank excerpt.
   */
  excerpt?: WorkshopExcerpt;
  message: string;
  /**
   * The room's complete selected behavior (ADR 2026-07-20). Mode,
   * expression, and relational depth jointly select the retained
   * system-prompt resource set.
   */
  behavior: WorkshopConversationBehavior;
  /** Current global profile; never retained in Workshop session state. */
  writerProfile: WorkshopWriterProfile;
  /** Current session-owned prose directives for the fresh retained host. */
  standingDirectiveFrames?: readonly string[];
  /** True only for application-built envelopes whose dynamic fields are pre-encoded. */
  messageIsTrustedEnvelope?: boolean;
  /**
   * Pre-assembled `<context-attachments>` frame from
   * buildWorkshopContextAttachmentsFrame — already neutralized and within the
   * aggregate budget; embedded verbatim (Sprint 12).
   */
  contextAttachmentsFrame?: string;
  /**
   * Pre-assembled `<workshop-excerpt-source>` frame from
   * buildWorkshopExcerptSourceFrame — the ONE display-safe source frame every
   * delivery path shares (Sprint 12 Phase 6); embedded verbatim. Absent for
   * manual excerpts, whose provenance is honestly "not provided".
   */
  excerptSourceFrame?: string;
  /**
   * Pre-built `<workshop-interaction>` behavior frame (ADR 2026-07-20) —
   * extension-authored, embedded verbatim beside the writer message like its
   * sibling frames. A transition frame also rides when the room's mode
   * changed before this conversation's first turn.
   */
  interactionFrame?: string;
  activationFrame?: string;
  transitionFrame?: string;
  /** Trusted host-authored temporal context for this first retained turn. */
  timeFrame?: string;
}

/** One retained persona conversation to re-prompt on a system-level behavior change. */
export interface WorkshopBehaviorReplacementTarget {
  conversationId: string;
  personaId: WorkshopPersonaId;
  /** Selects the host or guest base contract for the rebuilt prompt. */
  role: 'host' | 'guest';
}

type WorkshopConversationRoleDescriptor =
  | { role: 'host'; personaId: WorkshopPersonaId }
  | { role: 'guest'; personaId: WorkshopPersonaId }
  | { role: 'tool'; toolId: WorkshopToolId };

export type WorkshopConversationExportTarget<K extends string = string> =
  ConversationExportTarget<K> & WorkshopConversationRoleDescriptor;

export type WorkshopConversationImportTarget<K extends string = string> = {
  entry: ConversationArchiveEntryV1<K>;
} & WorkshopConversationRoleDescriptor;

export interface WorkshopConversationImportOptions {
  behavior: WorkshopConversationBehavior;
  writerProfile: WorkshopWriterProfile;
  /** Current renderings from normalized session-owned standing directives. */
  standingDirectiveFrames?: readonly string[];
}

/** Inputs for the first retained exchange with an explicitly invited guest. */
export interface WorkshopGuestConversationInput {
  personaId: WorkshopPersonaId;
  /** Deterministic, bounded room envelope built by the Workshop handler. */
  message: string;
  /** The room's complete selected behavior — guests share the room contract. */
  behavior: WorkshopConversationBehavior;
  writerProfile: WorkshopWriterProfile;
  /** Current session-owned prose directives for the fresh retained guest. */
  standingDirectiveFrames?: readonly string[];
}

/**
 * Every run this service makes goes to the assistant-scope engine
 * (`currentAssistantEngine`, and the assistants bound to it), so its models
 * are the assistant scope's (Workshop Wayfinding D7).
 */
function assistantRunModel(result: ExecutionResult): AnalysisRunModel | undefined {
  return result.models
    ? {
        scope: 'assistant',
        requestedModelId: result.models.requestedModelId,
        servedModelIds: [...result.models.servedModelIds]
      }
    : undefined;
}

/**
 * Service wrapper for AI-powered assistant analysis
 *
 * Provides dialogue and prose analysis capabilities:
 * - Dialogue: Tags, microbeats, action beats with configurable focus
 * - Prose: Writing quality, style, and improvement suggestions
 * - Writing Tools: Cliche analysis, continuity check, style consistency, editor
 * - Craft guides integration (optional)
 * - Context-aware analysis with source file tracking
 */
export class AssistantToolService {
  private dialogueAssistant?: DialogueMicrobeatAssistant;
  private proseAssistant?: ProseAssistant;
  private writingToolsAssistant?: WritingToolsAssistant;
  /** The stable assistant engine; provider availability may change beneath it. */
  private assistantEngine?: AgentRunEngine;
  private syncWorkshopWriterProfile?: (conversationId: string) => Promise<void> | undefined;
  private readonly statusListeners: ListenerSet<Parameters<StatusEmitter>>;
  /**
   * Whether persona prompts teach the `memory.*` grammar now (ADR 2026-11-04
   * D8): the project-memory library's answer, bound at the composition root,
   * which builds that library after this service. Off until it is bound.
   */
  private workshopProjectMemoryGrammar: () => boolean = () => false;
  /** Whether persona prompts teach the file-edit trailer now (ADR 2026-11-05 D9); off until bound. */
  private workshopFileEditsGrammar: () => boolean = () => false;
  private scansionReports: ScansionReports | undefined;
  private workshopReactionsGrammar: () => boolean = () => false;
  /** Which optional instruction sets persona prompts teach (ADR 2026-12-09 D8); each default until bound. */
  private workshopOptionalInstructions: () => WorkshopOptionalInstructionStates = () => coerceWorkshopOptionalInstructions(() => undefined);
  /** How readily personas suggest notes (`proseMinion.workshop.memory.suggestions`); the default until bound. */
  private workshopMemorySuggestionLevel: () => WorkshopMemorySuggestionLevel = () => DEFAULT_WORKSHOP_MEMORY_SUGGESTION_LEVEL;
  /** Each assembled persona prompt's sections, by its text (ADR 2026-11-18 D4). */
  private readonly systemPromptMeasures = new WorkshopSystemPromptMeasures();

  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly resourceLoader: ResourceLoaderService,
    private readonly toolOptions: ToolOptionsProvider,
    private readonly workshopWidgetRecommendationInstruction: string,
    private readonly outputChannel?: LogSink,
    scope: 'window' | 'room' = 'window'
  ) {
    this.statusListeners = new ListenerSet(
      '[AssistantToolService] Status listener',
      outputChannel
    );
    // Other model scopes retain the window's existing progress destination.
    // A Workshop facade reports its capability progress on the owning run.
    if (scope === 'window') {
      this.aiResourceManager.setStatusCallback(this.reportCapabilityStatus);
    }
    // Assistants will be initialized when AI resources are available
    this.initializeAssistants().catch(error => {
      this.outputChannel?.appendLine(`[AssistantToolService] Startup initialization failed; retried on next use: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  private readonly reportCapabilityStatus = (message: string, tickerMessage?: string): void => {
    this.statusListeners.emit(message, undefined, tickerMessage);
  };

  /** Reuse provider resources while binding prompt settings and progress to a single room. */
  forWorkshopRoom(): AssistantToolService {
    const room = new AssistantToolService(
      this.aiResourceManager, this.resourceLoader, this.toolOptions,
      this.workshopWidgetRecommendationInstruction, this.outputChannel, 'room'
    );
    room.scansionReports = this.scansionReports;
    return room;
  }

  /** Bind the Scansion tool's host side (the measure-first step); called once, in `extension.ts`. Room facades share it. */
  setScansionReports(reports: ScansionReports): void {
    this.scansionReports = reports;
  }

  /** Room-owned guard before a retained persona prompt goes back to the provider. */
  setWorkshopWriterProfileSync(sync: (conversationId: string) => Promise<void> | undefined): void {
    this.syncWorkshopWriterProfile = sync;
  }

  /** Bind the project-memory grammar check; called once, in `extension.ts`. */
  setWorkshopProjectMemoryGrammar(teachesGrammar: () => boolean): void {
    this.workshopProjectMemoryGrammar = teachesGrammar;
  }

  /** Bind the file-edit trailer check (the `fileEdits` setting); called once, in `extension.ts`. */
  setWorkshopFileEditsGrammar(teachesGrammar: () => boolean): void {
    this.workshopFileEditsGrammar = teachesGrammar;
  }

  /** Bind the persona-reaction permission check (ADR 2026-11-07 Q8); called once, in `extension.ts`. */
  setWorkshopReactionsGrammar(teachesGrammar: () => boolean): void {
    this.workshopReactionsGrammar = teachesGrammar;
  }

  /** Bind the optional instruction sets' states (ADR 2026-12-09 D8); called once, in `extension.ts`. */
  setWorkshopOptionalInstructions(states: () => WorkshopOptionalInstructionStates): void {
    this.workshopOptionalInstructions = states;
  }

  /** Bind the memory-suggestion level, read when a persona prompt is built; called once, in `extension.ts`. */
  setWorkshopMemorySuggestionLevel(level: () => WorkshopMemorySuggestionLevel): void {
    this.workshopMemorySuggestionLevel = level;
  }

  addStatusListener(listener: StatusEmitter): () => void {
    return this.statusListeners.add(listener);
  }

  /**
   * Bind assistant tools to the manager-owned engine generation.
   *
   * Called during construction and when configuration changes
   */
  private async initializeAssistants(): Promise<void> {
    await this.aiResourceManager.ensureInitialized();

    // Get the manager-owned engine and capture the
    // generation — the assistants AND the continuation path must agree on
    // one instance (see assistantOrchestrator).
    const engine = this.aiResourceManager.getEngine('assistant');
    this.assistantEngine = engine;

    if (engine) {
      const promptLoader = this.resourceLoader.getPromptLoader();
      // Each run mints its own capability so concurrent runs (sidebar +
      // Workshop, or back-to-back assists) never share allowlist state.
      const createGuideCapability = () => this.aiResourceManager.createGuideCapability();

      // Initialize dialogue assistant
      this.dialogueAssistant = new DialogueMicrobeatAssistant(
        engine,
        promptLoader,
        createGuideCapability,
        this.outputChannel
      );

      // Initialize prose assistant
      this.proseAssistant = new ProseAssistant(
        engine,
        promptLoader,
        createGuideCapability
      );

      // Initialize writing tools assistant
      this.writingToolsAssistant = new WritingToolsAssistant(
        engine,
        promptLoader,
        createGuideCapability,
        this.outputChannel
      );
    } else {
      // No orchestrator available (no API key configured)
      this.dialogueAssistant = undefined;
      this.proseAssistant = undefined;
      this.writingToolsAssistant = undefined;
    }
  }

  /**
   * Reinitialize assistants after configuration changes
   *
   * Should be called when model selections or API key changes
   */
  async refreshConfiguration(): Promise<void> {
    await this.initializeAssistants();
  }

  /** A whole-file batch authorizes a single, pre-rendered request without guide follow-ups. */
  prepareReportBatchCall(
    toolId: WorkshopToolId, text: string, label: string, signal: AbortSignal, systemPrompts?: Map<string, string>
  ) {
    return prepareReportBatchCall({
      manager: this.aiResourceManager, engine: this.currentAssistantEngine(), options: this.toolOptions,
      dialogue: this.dialogueAssistant, prose: this.proseAssistant, writing: this.writingToolsAssistant,
      scansion: this.scansionReports
    }, toolId, text, label, signal, systemPrompts);
  }

  private currentAssistantEngine(): AgentRunEngine | undefined {
    return this.assistantEngine ?? this.aiResourceManager.getEngine('assistant');
  }

  /**
   * Analyze dialogue with AI assistant
   *
   * @param text - Dialogue text to analyze
   * @param contextText - Optional surrounding context
   * @param excerptSource - Optional source display path and excerpt line range
   * @param focus - Dialogue focus: 'dialogue', 'microbeats', or 'both' (default)
   * @param streamingOptions - Optional streaming configuration (signal, onToken)
   * @returns Analysis result with suggestions and optional usage metrics
   */
  async analyzeDialogue(
    text: string,
    contextText?: string,
    excerptSource?: PassageAssistantInput['excerptSource'],
    focus?: DialogueFocus,
    streamingOptions?: AnalysisStreamingOptions
  ): Promise<AnalysisResult> {
    if (!this.dialogueAssistant) {
      return AnalysisResultFactory.createAnalysisResult(
        'dialogue_analysis',
        this.getApiKeyWarning()
      );
    }

    try {
      // Get options from ToolOptionsProvider
      const options = this.toolOptions.getOptions(focus);

      // Log analysis focus for transparency
      const isStreaming = !!streamingOptions?.onToken;
      this.outputChannel?.appendLine(
        `[AssistantToolService] Dialogue Analysis - Focus: ${options.focus} | Craft Guides: ${options.includeCraftGuides ? 'enabled' : 'disabled'} | Streaming: ${isStreaming}`
      );

      const executionResult = await this.dialogueAssistant.analyze(
        {
          text,
          contextText,
          excerptSource
        },
        {
          ...options,
          // ToolOptionsProvider serves several product profiles; this public
          // route is already typed to DialogueFocus, so do not let a broader
          // AssistantFocus reach the dialogue prompt registry.
          focus: focus ?? 'both',
          signal: streamingOptions?.signal,
          onCapabilityStatus: this.reportCapabilityStatus,
          onToken: streamingOptions?.onToken,
          retainConversation: streamingOptions?.retainConversation,
          workshopCapability: this.createWorkshopToolCapability(
            streamingOptions,
            options.includeCraftGuides
          )
        }
      );

      // Note: orchestrator now catches AbortError internally and returns partial content
      // The executionResult.content will contain whatever was received before cancellation
      return AnalysisResultFactory.createAnalysisResult(
        'dialogue_analysis',
        executionResult.content,
        {
          usedGuides: executionResult.usedGuides,
          usage: executionResult.usage,
          ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
          finishReason: executionResult.finishReason,
          conversationId: executionResult.conversationId,
          model: assistantRunModel(executionResult),
          replySource: executionResult.replySource,
          requestedResources: executionResult.requestedResources
        }
      );
    } catch (error) {
      if (error instanceof AgentRunUnavailableError) throw error;
      // AbortError is now caught in the orchestrator, so this is only for other errors
      const inferenceCalls = inferenceCallsFromError(error);
      return AnalysisResultFactory.createAnalysisResult(
        'dialogue_analysis',
        `Error: ${error instanceof Error ? error.message : String(error)}`,
        inferenceCalls ? { inferenceCalls: [...inferenceCalls] } : undefined
      );
    }
  }

  /**
   * Analyze with Writing Tools assistant (cliche, continuity, style, editor)
   *
   * @param text - Text to analyze
   * @param contextText - Optional surrounding context
   * @param excerptSource - Optional source display path and excerpt line range
   * @param focus - Writing tools focus: 'cliche', 'continuity', 'style', or 'editor'
   * @param streamingOptions - Optional streaming configuration (signal, onToken)
   * @returns Analysis result with suggestions and optional usage metrics
   */
  async analyzeWritingTools(
    text: string,
    contextText?: string,
    excerptSource?: PassageAssistantInput['excerptSource'],
    focus: WritingToolsFocus = 'editor',
    streamingOptions?: AnalysisStreamingOptions
  ): Promise<AnalysisResult> {
    // Scansion is measured before anything is sent: no measurement, no model call.
    const scansion = focus === 'scansion'
      ? await this.scansionReports?.prepare(text, streamingOptions?.signal,
        excerptSource?.lineLayoutVerified === false ? undefined : excerptSource?.startLine)
        ?? { status: 'refused' as const, message: 'Error: Scansion is unavailable in this window.' }
      : undefined;
    if (scansion?.status === 'refused') {
      return AnalysisResultFactory.createAnalysisResult(`writing_tools_${focus}`, scansion.message, { hostRefusal: true });
    }

    if (!this.writingToolsAssistant) {
      return AnalysisResultFactory.createAnalysisResult(
        `writing_tools_${focus}`,
        this.getApiKeyWarning()
      );
    }

    try {
      const options = this.toolOptions.getOptions(focus);

      const isStreaming = !!streamingOptions?.onToken;
      this.outputChannel?.appendLine(
        `[AssistantToolService] Writing Tools - Focus: ${focus} | Craft Guides: ${options.includeCraftGuides ? 'enabled' : 'disabled'} | Streaming: ${isStreaming}`
      );

      const executionResult = await this.writingToolsAssistant.analyze(
        {
          text,
          contextText,
          excerptSource,
          ...(scansion && { supplements: [{ heading: 'Host Measurements', body: scansion.supplement }] })
        },
        {
          focus,
          includeCraftGuides: options.includeCraftGuides,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
          signal: streamingOptions?.signal,
          onCapabilityStatus: this.reportCapabilityStatus,
          onToken: streamingOptions?.onToken,
          retainConversation: streamingOptions?.retainConversation,
          workshopCapability: this.createWorkshopToolCapability(
            streamingOptions,
            options.includeCraftGuides
          )
        }
      );

      // Note: orchestrator now catches AbortError internally and returns partial content
      return AnalysisResultFactory.createAnalysisResult(
        `writing_tools_${focus}`,
        scansion
          ? await this.scansionReport(scansion.section, executionResult, streamingOptions)
          : executionResult.content,
        {
          ...(scansion && { finalizedScansion: true as const }),
          usedGuides: executionResult.usedGuides,
          usage: executionResult.usage,
          ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
          finishReason: executionResult.finishReason,
          conversationId: executionResult.conversationId,
          model: assistantRunModel(executionResult),
          replySource: executionResult.replySource,
          requestedResources: executionResult.requestedResources
        }
      );
    } catch (error) {
      if (error instanceof AgentRunUnavailableError) throw error;
      // AbortError is now caught in the orchestrator, so this is only for other errors
      const inferenceCalls = inferenceCallsFromError(error);
      return AnalysisResultFactory.createAnalysisResult(
        `writing_tools_${focus}`,
        `Error: ${error instanceof Error ? error.message : String(error)}`,
        inferenceCalls ? { inferenceCalls: [...inferenceCalls] } : undefined
      );
    }
  }

  /** Stream the same tail the stored report receives, even after a stopped reply. */
  private async scansionReport(
    section: string, result: Pick<AnalysisResult, 'content' | 'requestedResources' | 'usedGuides'>, options?: AnalysisStreamingOptions
  ): Promise<string> {
    const deliveredContext = options?.scansionDeliveredContext?.({
      requestedResources: result.requestedResources, usedGuides: result.usedGuides
    });
    const tail = await this.scansionReports?.finish(result.content, section, options?.signal, deliveredContext) ?? section;
    const suffix = (result.content ? '\n\n' : '') + tail;
    options?.onToken?.(suffix);
    return result.content + suffix;
  }

  /**
   * Analyze prose with AI assistant
   *
   * @param text - Prose text to analyze
   * @param contextText - Optional surrounding context
   * @param excerptSource - Optional source display path and excerpt line range
   * @param streamingOptions - Optional streaming configuration (signal, onToken)
   * @returns Analysis result with suggestions and optional usage metrics
   */
  async analyzeProse(
    text: string,
    contextText?: string,
    excerptSource?: PassageAssistantInput['excerptSource'],
    streamingOptions?: AnalysisStreamingOptions
  ): Promise<AnalysisResult> {
    if (!this.proseAssistant) {
      return AnalysisResultFactory.createAnalysisResult(
        'prose_analysis',
        this.getApiKeyWarning()
      );
    }

    try {
      // Get options from ToolOptionsProvider
      const options = this.toolOptions.getOptions();

      // Log analysis for transparency
      const isStreaming = !!streamingOptions?.onToken;
      this.outputChannel?.appendLine(
        `[AssistantToolService] Prose Analysis - Craft Guides: ${options.includeCraftGuides ? 'enabled' : 'disabled'} | Streaming: ${isStreaming}`
      );

      const executionResult = await this.proseAssistant.analyze(
        {
          text,
          contextText,
          excerptSource
        },
        {
          ...options,
          signal: streamingOptions?.signal,
          onCapabilityStatus: this.reportCapabilityStatus,
          onToken: streamingOptions?.onToken,
          retainConversation: streamingOptions?.retainConversation,
          workshopCapability: this.createWorkshopToolCapability(
            streamingOptions,
            options.includeCraftGuides
          )
        }
      );

      // Note: orchestrator now catches AbortError internally and returns partial content
      return AnalysisResultFactory.createAnalysisResult(
        'prose_analysis',
        executionResult.content,
        {
          usedGuides: executionResult.usedGuides,
          usage: executionResult.usage,
          ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
          finishReason: executionResult.finishReason,
          conversationId: executionResult.conversationId,
          model: assistantRunModel(executionResult),
          replySource: executionResult.replySource,
          requestedResources: executionResult.requestedResources
        }
      );
    } catch (error) {
      if (error instanceof AgentRunUnavailableError) throw error;
      // AbortError is now caught in the orchestrator, so this is only for other errors
      const inferenceCalls = inferenceCallsFromError(error);
      return AnalysisResultFactory.createAnalysisResult(
        'prose_analysis',
        `Error: ${error instanceof Error ? error.message : String(error)}`,
        inferenceCalls ? { inferenceCalls: [...inferenceCalls] } : undefined
      );
    }
  }

  /**
   * Start the selected Workshop persona on the captured assistant generation.
   * Its immutable system prompt is the shared product contract plus the
   * selected curated persona prompt; a follow-up goes through the same
   * captured orchestrator in continueConversation().
   */
  async startWorkshopPersonaConversation(
    input: WorkshopPersonaConversationInput,
    streamingOptions: WorkshopHostStreamingOptions
  ): Promise<AnalysisResult> {
    const engine = this.currentAssistantEngine();
    if (!engine) {
      return AnalysisResultFactory.createAnalysisResult(
        'workshop_persona',
        this.getApiKeyWarning()
      );
    }

    const persona = getWorkshopPersona(input.personaId);
    if (!persona) {
      throw new Error(`Unknown Workshop persona: ${input.personaId}`);
    }
    const options = this.toolOptions.getOptions();
    const systemPrompt = await this.buildWorkshopPersonaSystemMessage(
      'host',
      persona.id,
      input.behavior,
      input.writerProfile,
      input.standingDirectiveFrames
    );
    const userMessage = buildWorkshopPersonaUserMessage(input, streamingOptions.contextTally);

    this.outputChannel?.appendLine(
      `[AssistantToolService] Starting Workshop host ${persona.id} | Streaming: ${!!streamingOptions?.onToken}`
    );

    const webTools = this.workshopWebSearchTools(streamingOptions?.webResearch);
    const executionResult = await engine.runInitial({
      toolName: `workshop_persona_${persona.id}`,
      systemMessage: systemPrompt,
      userMessage,
      policy: AGENT_RUN_POLICIES.workshopHost,
      capability: streamingOptions.capability,
      options: {
        ...(streamingOptions?.model && {
          model: streamingOptions.model,
          serviceTier: streamingOptions.serviceTier,
          requestedServiceTier: streamingOptions.requestedServiceTier,
          reasoning: streamingOptions.reasoning,
          thinkingAllowance: streamingOptions.thinkingAllowance
        }),
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        maxTokensIsSetting: true,
        signal: streamingOptions?.signal,
        onCapabilityStatus: this.reportCapabilityStatus,
        onToken: streamingOptions?.onToken,
        tools: webTools,
        retainedAssistantContentSanitizer: streamingOptions.finalReply?.retained ?? sanitizeWorkshopReplyForRetention,
        finalReplyCheck: streamingOptions.finalReply?.check,
        deferRetention: streamingOptions.finalReply?.deferRetention ?? streamingOptions.deferRetention,
        contextTally: streamingOptions.contextTally && (() => streamingOptions.contextTally?.snapshot()),
        // What a persona's messages are sent as: an image's marker as the picture or a line (ADR 2026-12-09 D7).
        ...(streamingOptions?.userContent && { userContent: streamingOptions.userContent })
      }
    });

    return AnalysisResultFactory.createAnalysisResult(
      'workshop_persona',
      executionResult.content,
      {
        usedGuides: executionResult.usedGuides,
        usage: executionResult.usage,
        ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
        finishReason: executionResult.finishReason,
        conversationId: executionResult.conversationId,
        model: assistantRunModel(executionResult),
        serviceTiers: executionResult.serviceTiers,
        replySource: executionResult.replySource,
        citations: executionResult.citations,
        ...(webTools ? { webResearchAttached: true as const } : {})
      }
    );
  }

  /**
   * Start an isolated Workshop guest sidecar. The handler owns the bounded
   * room snapshot; this service owns only prompt assembly and the retained
   * provider conversation. Sprint 13C: a guest carries its own
   * participant-owned capability (dictionary, configured resources, excerpt
   * analysis) when the handler mints one.
   */
  async startWorkshopGuestConversation(
    input: WorkshopGuestConversationInput,
    streamingOptions: AnalysisStreamingOptions = {}
  ): Promise<AnalysisResult> {
    const engine = this.currentAssistantEngine();
    if (!engine) {
      return AnalysisResultFactory.createAnalysisResult(
        'workshop_guest',
        this.getApiKeyWarning()
      );
    }

    const persona = getWorkshopPersona(input.personaId);
    if (!persona) {
      throw new Error(`Unknown Workshop persona: ${input.personaId}`);
    }
    const options = this.toolOptions.getOptions();
    const systemPrompt = await this.buildWorkshopPersonaSystemMessage(
      'guest',
      persona.id,
      input.behavior,
      input.writerProfile,
      input.standingDirectiveFrames
    );

    this.outputChannel?.appendLine(
      `[AssistantToolService] Starting Workshop guest ${persona.id} | Streaming: ${!!streamingOptions.onToken}`
    );

    const webTools = this.workshopWebSearchTools(streamingOptions.webResearch);
    const executionResult = await engine.runInitial({
      toolName: `workshop_guest_${persona.id}`,
      systemMessage: systemPrompt,
      userMessage: input.message,
      policy: resolveWorkshopParticipantPolicy(streamingOptions.capability),
      ...(streamingOptions.capability ? { capability: streamingOptions.capability } : {}),
      options: {
        ...(streamingOptions?.model && {
          model: streamingOptions.model,
          serviceTier: streamingOptions.serviceTier,
          requestedServiceTier: streamingOptions.requestedServiceTier,
          reasoning: streamingOptions.reasoning,
          thinkingAllowance: streamingOptions.thinkingAllowance
        }),
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        maxTokensIsSetting: true,
        signal: streamingOptions.signal,
        onCapabilityStatus: this.reportCapabilityStatus,
        onToken: streamingOptions.onToken,
        tools: webTools,
        retainedAssistantContentSanitizer: sanitizeWorkshopReplyForRetention,
        contextTally: streamingOptions.contextTally && (() => streamingOptions.contextTally?.snapshot()),
        // What a persona's messages are sent as: an image's marker as the picture or a line (ADR 2026-12-09 D7).
        ...(streamingOptions?.userContent && { userContent: streamingOptions.userContent })
      }
    });

    return AnalysisResultFactory.createAnalysisResult(
      'workshop_guest',
      executionResult.content,
      {
        usedGuides: executionResult.usedGuides,
        usage: executionResult.usage,
        ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
        finishReason: executionResult.finishReason,
        conversationId: executionResult.conversationId,
        model: assistantRunModel(executionResult),
        serviceTiers: executionResult.serviceTiers,
        replySource: executionResult.replySource,
        citations: executionResult.citations,
        ...(webTools ? { webResearchAttached: true as const } : {})
      }
    );
  }

  /**
   * Continue a retained assistant-scope conversation with a free-text
   * follow-up (Workshop multi-turn, ADR 2026-07-03 Sprint 3).
   *
   * Unlike the analyze* methods this does NOT catch errors into content
   * strings: the Workshop handler owns the error UX (error rail vs thread)
   * and needs ConversationNotFoundError to survive intact so it can tell
   * "conversation expired" apart from a transport failure.
   */
  async continueConversation(
    conversationId: string,
    userMessage: string,
    streamingOptions?: AnalysisStreamingOptions
  ): Promise<AnalysisResult> {
    const engine = this.currentAssistantEngine();
    if (!engine) {
      return AnalysisResultFactory.createAnalysisResult(
        'workshop_follow_up',
        this.getApiKeyWarning()
      );
    }

    const profileSync = this.syncWorkshopWriterProfile?.(conversationId);
    if (profileSync) {
      await profileSync;
    }
    const options = this.toolOptions.getOptions();
    this.outputChannel?.appendLine(
      `[AssistantToolService] Continuing conversation ${conversationId} | Streaming: ${!!streamingOptions?.onToken}`
    );

    const capability = streamingOptions?.capability;
    const webTools = this.workshopWebSearchTools(streamingOptions?.webResearch);
    const executionResult = await engine.continueConversation({
      conversationId,
      userMessage,
      policy: resolveWorkshopParticipantPolicy(capability),
      capability,
      options: {
        ...(streamingOptions?.model && {
          model: streamingOptions.model,
          serviceTier: streamingOptions.serviceTier,
          requestedServiceTier: streamingOptions.requestedServiceTier,
          reasoning: streamingOptions.reasoning,
          thinkingAllowance: streamingOptions.thinkingAllowance
        }),
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        maxTokensIsSetting: true,
        signal: streamingOptions?.signal,
        onCapabilityStatus: this.reportCapabilityStatus,
        onToken: streamingOptions?.onToken,
        tools: webTools,
        retainedAssistantContentSanitizer: streamingOptions?.finalReply?.retained
          ?? (content => sanitizeWorkshopReplyForRetention(content, capability?.catalog === 'workshopPersona')),
        finalReplyCheck: streamingOptions?.finalReply?.check,
        deferRetention: streamingOptions?.finalReply?.deferRetention ?? streamingOptions?.deferRetention,
        contextTally: streamingOptions?.contextTally && (() => streamingOptions.contextTally?.snapshot()),
        // What a persona's messages are sent as: an image's marker as the picture or a line (ADR 2026-12-09 D7).
        ...(streamingOptions?.userContent && { userContent: streamingOptions.userContent })
      }
    });

    return AnalysisResultFactory.createAnalysisResult(
      'workshop_follow_up',
      executionResult.content,
      {
        usedGuides: executionResult.usedGuides,
        usage: executionResult.usage,
        ...(executionResult.inferenceCalls && { inferenceCalls: [...executionResult.inferenceCalls] }),
        finishReason: executionResult.finishReason,
        conversationId: executionResult.conversationId,
        model: assistantRunModel(executionResult),
        serviceTiers: executionResult.serviceTiers,
        replySource: executionResult.replySource,
        citations: executionResult.citations,
        ...(webTools ? { webResearchAttached: true as const } : {})
      }
    );
  }

  private workshopWebSearchTools(enabled: boolean | undefined): OpenRouterWebSearchTool[] | undefined {
    if (!enabled) return undefined;
    this.outputChannel?.appendLine(
      '[AssistantToolService] Attaching OpenRouter web research tool (max uses=2, max results=10)'
    );
    return [{
      type: 'openrouter:web_search',
      parameters: { engine: 'auto', max_uses: 2, max_total_results: 10 }
    }];
  }

  /**
   * Rebuild and atomically replace the system messages of the room's retained
   * persona conversations for newly selected system-level behavior
   * (ADR 2026-07-20 §2). This service owns Workshop prompt assembly, so it
   * prepares every replacement prompt BEFORE invoking the engine's guarded
   * batch: an assembly failure (unknown persona, unreadable resource) throws
   * with no conversation touched, and the engine/manager batch itself
   * validates completely before mutating. Committing the room's behavior
   * object afterwards is the caller's job — a throw here must leave the
   * previous behavior active.
   */
  async replaceWorkshopConversationSettings(
    targets: readonly WorkshopBehaviorReplacementTarget[],
    behavior: WorkshopConversationBehavior,
    writerProfile: WorkshopWriterProfile,
    standingDirectiveFrames: readonly string[] = []
  ): Promise<void> {
    if (targets.length === 0) {
      return;
    }
    const engine = this.currentAssistantEngine();
    if (!engine) {
      throw new Error(
        'Assistant engine unavailable; cannot replace Workshop persona system messages.'
      );
    }
    const replacements: ConversationSystemMessageReplacement[] = [];
    for (const target of targets) {
      const systemMessage = await this.buildWorkshopPersonaSystemMessage(
        target.role,
        target.personaId,
        behavior,
        writerProfile,
        standingDirectiveFrames
      );
      replacements.push({ conversationId: target.conversationId, systemMessage });
    }
    engine.replaceSystemMessagesBetweenRuns(replacements);
  }

  /**
   * Export the captured assistant generation's committed Workshop histories.
   * Role descriptors remain application metadata; the generic manager only
   * receives stable logical keys and runtime ids.
   */
  exportWorkshopConversationArchive<K extends string>(
    targets: readonly WorkshopConversationExportTarget<K>[]
  ): ConversationArchiveEntryV1<K>[] {
    const engine = this.currentAssistantEngine();
    if (!engine) {
      throw new Error('Assistant engine unavailable; cannot export Workshop conversations.');
    }
    const archive = engine.exportConversationsBetweenRuns(
      targets.map(({ key, conversationId }) => ({ key, conversationId }))
    );
    archive.forEach((entry, index) => {
      const expected = this.workshopToolName(targets[index]);
      if (entry.toolName !== expected) {
        throw new Error(
          `Conversation ${entry.key} belongs to ${entry.toolName}; expected ${expected}`
        );
      }
    });
    return archive;
  }

  /**
   * Rebuild current prompts and independently import every valid Workshop
   * participant. Prompt assembly failure degrades only its own logical key.
   */
  async importWorkshopConversationArchive<K extends string>(
    targets: readonly WorkshopConversationImportTarget<K>[],
    options: WorkshopConversationImportOptions
  ): Promise<ConversationImportOutcome<K>[]> {
    const engine = this.currentAssistantEngine();
    if (!engine) {
      return targets.map(({ entry }) => ({
        key: entry.key,
        status: 'degraded',
        reason: 'Assistant engine unavailable; cannot import Workshop conversation.'
      }));
    }

    const prepared: ConversationImportTarget<K>[] = [];
    const promptFailures = new Map<K, ConversationImportOutcome<K>>();
    for (const target of targets) {
      try {
        const expectedToolName = this.workshopToolName(target);
        if (target.entry.toolName !== expectedToolName) {
          throw new Error(
            `Archived tool name ${target.entry.toolName} does not match ${expectedToolName}`
          );
        }
        const systemMessage = target.role === 'tool'
          ? await this.buildWorkshopToolSystemMessage(target.toolId)
          : await this.buildWorkshopPersonaSystemMessage(
              target.role,
              target.personaId,
              options.behavior,
              options.writerProfile,
              options.standingDirectiveFrames
            );
        prepared.push({ entry: target.entry, systemMessage });
      } catch (error) {
        promptFailures.set(target.entry.key, {
          key: target.entry.key,
          status: 'degraded',
          reason: `Current system prompt could not be rebuilt: ${
            error instanceof Error ? error.message : String(error)
          }`
        });
      }
    }

    const imported = engine.importConversationsBetweenRuns(prepared);
    const importedByKey = new Map(imported.map((outcome) => [outcome.key, outcome]));
    return targets.map(({ entry }) =>
      promptFailures.get(entry.key) ??
      importedByKey.get(entry.key) ?? {
        key: entry.key,
        status: 'degraded',
        reason: `Conversation ${entry.key} was not imported`
      }
    );
  }

  private async buildWorkshopPersonaSystemMessage(
    role: 'host' | 'guest',
    personaId: WorkshopPersonaId,
    behavior: WorkshopConversationBehavior,
    writerProfile: WorkshopWriterProfile,
    standingDirectiveFrames: readonly string[] = []
  ): Promise<string> {
    const persona = getWorkshopPersona(personaId);
    if (!persona) {
      throw new Error(`Unknown Workshop persona: ${personaId}`);
    }
    const assembled = await assembleWorkshopPersonaSystemPrompt(this.resourceLoader.getPromptLoader(), {
      role, persona, behavior, writerProfile, standingDirectiveFrames,
      grammars: {
        projectMemory: this.workshopProjectMemoryGrammar(),
        memorySuggestions: this.workshopMemorySuggestionLevel(),
        fileEdits: this.workshopFileEditsGrammar(),
        personaReactions: this.workshopReactionsGrammar(),
        optionalInstructions: this.workshopOptionalInstructions()
      },
      widgetRecommendationInstruction: this.workshopWidgetRecommendationInstruction
    });
    this.systemPromptMeasures.record(assembled);
    return assembled.text;
  }

  /** One shipped prompt file, as a persona's prompt loads it: a trailer's grammar for the helper (ADR 2026-12-04 D8). */
  loadWorkshopPromptFile(path: string): Promise<string> {
    return this.resourceLoader.getPromptLoader().loadPrompts([path]);
  }

  /**
   * Reconstruct a retained analysis sidecar from current prompt resources.
   * The deterministic role wrapper keeps this seam independent of the
   * presentation profiles while using the same resource paths and shared
   * prompt bundle as fresh tool runs.
   */
  private async buildWorkshopToolSystemMessage(toolId: WorkshopToolId): Promise<string> {
    const promptLoader = this.resourceLoader.getPromptLoader();
    const sharedPrompts = await promptLoader.loadSharedPrompts();
    const paths = toolId === 'dialogue'
      ? [
          'dialog-microbeat-assistant/00-dialog-microbeat-assistant.md',
          'dialog-microbeat-assistant/01-dialogue-tags-and-microbeats.md',
          'dialog-microbeat-assistant/focus/both.md'
        ]
      : toolId === 'prose'
        ? ['prose-assistant/00-prose-assistant.md']
        : [
            'writing-tools-assistant/00-writing-tools-base.md',
            `writing-tools-assistant/focus/${toolId}.md`
          ];
    const toolPrompts = await promptLoader.loadPrompts(paths);
    const role = `You are the retained Prose Minion Workshop ${toolId} analysis sidecar. Continue in the same specialist role using the current product instructions below.`;
    return [role, toolPrompts, sharedPrompts].filter(Boolean).join('\n\n---\n\n');
  }

  private workshopToolName(target: WorkshopConversationRoleDescriptor): string {
    if (target.role === 'host') return `workshop_persona_${target.personaId}`;
    if (target.role === 'guest') return `workshop_guest_${target.personaId}`;
    if (target.toolId === 'dialogue') return 'dialogue-microbeat-assistant';
    if (target.toolId === 'prose') return 'prose-assistant';
    return `writing-tools-${target.toolId}`;
  }

  /**
   * Delete a retained conversation (workshop reset, or replacement by a new
   * tool run). Targets the CAPTURED orchestrator generation — the one whose
   * manager actually holds the conversation. No-op when the orchestrator is
   * gone or the id is unknown — disposal must be safe from any teardown path.
   */
  discardConversation(conversationId: string): void {
    this.currentAssistantEngine()?.discardConversation(conversationId);
  }

  getConversationContextBudget(conversationId: string | undefined, model?: string, serviceTier?: ModelServiceTier): ContextBudgetSnapshot | undefined {
    return this.currentAssistantEngine()?.getConversationContextBudget(conversationId, model, serviceTier);
  }

  /** Agent-fetched manifest rows for a retained conversation (Phase 7). */
  getConversationCacheEstimate(conversationId: string | undefined, model?: string, serviceTier?: ModelServiceTier): ConversationCacheEstimate | undefined {
    return this.currentAssistantEngine()?.getConversationCacheEstimate(conversationId, model, serviceTier);
  }

  getConversationContextSources(conversationId: string | undefined): ContextSourceEntry[] {
    return this.currentAssistantEngine()?.getConversationContextSources(conversationId) ?? [];
  }

  estimateConversationInputTokens(conversationId: string | undefined, userContent?: AgentUserContentResolver): number | undefined {
    return this.currentAssistantEngine()?.estimateConversationInputTokens(conversationId, userContent);
  }

  /** Host-side only: the line range and fingerprint recorded for one read-in row (Wayfinding D4). */
  findConversationContextSourceRead(
    conversationId: string | undefined,
    identity: ContextSourceReadIdentity
  ): Pick<StoredContextSourceEntry, 'lineRange' | 'sourceFingerprint'> | undefined {
    return this.currentAssistantEngine()?.findConversationContextSourceRead(conversationId, identity);
  }

  /**
   * Committed history lengths of one retained Workshop conversation, read at
   * a run's completion boundary for its retained-history mark (ADR
   * 2026-09-30 §3). Result mapping after the engine commit is synchronous, so
   * this observes exactly the history the completing run just committed.
   * Undefined names a conversation the captured engine generation lacks.
   */
  /** What a participant's context holds, by part, for the panel; display-safe (ADR 2026-11-18). */
  measureWorkshopConversation(conversationId: string | undefined): WorkshopConversationMeasure | undefined {
    return this.systemPromptMeasures.measure(this.currentAssistantEngine()?.getConversationContextAccount(conversationId));
  }

  /**
   * The room a retained Workshop conversation has for its next message, were `userMessage` in it: the context
   * preflight's own measure. Undefined for a conversation not yet started, or a model whose window is not known.
   */
  measureWorkshopReplyWindow(
    conversationId: string | undefined,
    userMessage: string,
    model?: string,
    userContent?: AgentUserContentResolver
  ): CapabilityContextWindow | undefined {
    return conversationId === undefined ? undefined : this.currentAssistantEngine()?.measureConversationWindow(
      conversationId, userMessage, { maxTokens: this.toolOptions.getOptions().maxTokens, ...(model && { model }), ...(userContent && { userContent }) });
  }

  readWorkshopRetainedHistory(conversationId: string): ConversationHistoryCounts | undefined {
    return this.currentAssistantEngine()?.getConversationHistoryCounts(conversationId);
  }

  /**
   * Mint the composite source+neighbors+guides catalog for one retained
   * Workshop tool run (Sprint 12 Phase 6). Sidebar runs never retain, so
   * they never reach this and keep their guide-only capability.
   */
  private createWorkshopToolCapability(
    streamingOptions: AnalysisStreamingOptions | undefined,
    includeCraftGuides: boolean | undefined
  ): AnyAgentCapability | undefined {
    if (!streamingOptions?.retainConversation) {
      return undefined;
    }
    return this.aiResourceManager.createWorkshopToolContextCapability({
      source: streamingOptions.workshopSource,
      includeGuides: includeCraftGuides !== false
    });
  }

  /**
   * Get warning message for missing API key
   */
  private getApiKeyWarning(): string {
    return `${API_KEY_NOT_CONFIGURED_HEADING}

To use AI-powered analysis tools, you need to configure your OpenRouter API key:

1. Get an API key from https://openrouter.ai/
2. Click the ⚙️ gear icon at the top of the Prose Minion view
3. Enter your API key in the "OpenRouter API Key" field
4. Click Save
5. Select your preferred models for assistants and utilities

The measurement tools (Prose Statistics, Style Flags, Word Frequency) work without an API key.`;
  }
}
