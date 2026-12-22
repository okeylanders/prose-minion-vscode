/**
 * AIResourceManager
 *
 * Single Responsibility: Manage OpenRouterClient and AgentRunEngine lifecycle per model scope
 *
 * This is the most critical service in the refactor. It handles the complex lifecycle
 * of AI resources including:
 * - API key retrieval (SecretStorage with settings fallback)
 * - Model scope resolution (`ModelScopeSelections`: each scope's own setting,
 *   and the following scopes', which follow another scope until they have one)
 * - OpenRouterClient creation per scope
 * - AgentRunEngine lifecycle management
 * - StatusCallback propagation
 * - Resource disposal and cleanup
 *
 * CRITICAL: This service must preserve exact behavior from ProseAnalysisService
 */

import type { InferenceCallEvidence, InferenceCharges } from '@messages';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges, type InferenceCostView } from '@shared/utils/inferenceCost';
import { LogSink, SettingsStore } from '@/platform';
import { ListenerSet } from '@/utils/ListenerSet';
import { TokenUsage } from '@shared/types';
import { OpenRouterClient } from '@providers/OpenRouterClient';
import { AgentRunEngine, StatusCallback, TokenUsageCallback } from './AgentRunEngine';
import { ConversationManager } from './ConversationManager';
import { ModelScope } from '@shared/types';
import type { ModelRunCapabilities, ModelRunPreferences } from '@messages';
import { SecretStorageService } from '@/infrastructure/secrets/SecretStorageService';
import { ResourceLoaderService } from './ResourceLoaderService';
import { resolveModelScopeSelections } from './ModelScopeSelections';
import { usesModelReasoningPreference } from '@messages';
import type { RunCompletionChoice } from './AgentRunContracts';
import { getCachedReasoningFacts } from '@providers/ModelReasoningFacts';
import { effectiveScopedModelRunPreferences, readModelRunPreferences, reasoningChoice } from './ModelRunPreferences';
import { ensureModelRunCapabilities, getCachedModelRunCapabilities } from '@providers/ModelRunCapabilities';
import { OpenRouterModels, withoutOpenRouterRoutingSuffix } from '@providers/OpenRouterModels';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import { apiKeyFingerprint } from './apiKeyFingerprint';
import { GuideCapability } from './capabilities/GuideCapability';
import { ContextFileCapability } from './capabilities/ContextFileCapability';
import {
  WorkshopToolContextCapability,
  WorkshopToolContextCapabilityInput
} from './capabilities/WorkshopToolContextCapability';
import {
  ContextResourceProvider,
  ContextResourceProviderFactory
} from '@/domain/models/ContextGeneration';

/**
 * Bundle of AI resources for a specific model scope
 */
export interface AIResourceBundle {
  model: string;
  generation: number;
  engine: AgentRunEngine;
}

function completionPreferences(
  scope: ModelScope, modelId: string, saved: ModelRunPreferences, capabilities: ModelRunCapabilities | undefined
): RunCompletionChoice {
  const effective = effectiveScopedModelRunPreferences(scope, modelId, saved, capabilities, getCachedReasoningFacts(modelId));
  return {
    serviceTier: effective.serviceTier,
    // A pass or task that owns its reasoning gets no allowance here: it brings its own.
    ...(usesModelReasoningPreference(scope) ? reasoningChoice(modelId, effective.reasoningEffort) : { reasoning: undefined }),
    ...(capabilities && saved.serviceTier && saved.serviceTier !== effective.serviceTier
      && { requestedServiceTier: saved.serviceTier })
  };
}

const EMPTY_WINDOW_USAGE = { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 };

export class AIResourceManager {
  private aiResources: Partial<Record<ModelScope, AIResourceBundle>> = {};
  /** Assistant conversations and their engine survive provider/key outages. */
  private assistantEngine?: AgentRunEngine;
  private resolvedModels: Partial<Record<ModelScope, string>> = {};
  private generation = 0;
  /** Rebuilds started, in order: only the newest builds, since it read the key last (PR #169 F-01). */
  private rebuilds = 0;
  private initialized = false;
  private initialization?: Promise<void>;
  /** The fingerprint of the key the current resources were built with, never the key (PR #171 F-01). */
  private adoptedKey?: string;
  private statusCallback?: StatusCallback;
  private readonly tokenUsageListeners: ListenerSet<[TokenUsage | undefined, InferenceCallEvidence | undefined]>;
  private readonly tokenUsageResetListeners: ListenerSet<[]>;

  private windowUsage = { ...EMPTY_WINDOW_USAGE };
  /** The last request's charges, and who billed them (#88); undefined when nothing priced it. */
  private lastRequestCharges?: InferenceCharges;

  /** Every engine in this window reports here once per completed provider request. */
  readonly recordTokenUsage: TokenUsageCallback = (usage, call) => {
    if (usage) {
      this.windowUsage.promptTokens += usage.promptTokens;
      this.windowUsage.completionTokens += usage.completionTokens;
      this.windowUsage.totalTokens += usage.totalTokens;
      this.windowUsage.costUsd += usage.costUsd ?? 0;
    }
    this.lastRequestCharges = call ? summarizeInferenceCharges([call])
      : usage?.costUsd !== undefined ? { calls: 1, openRouter: { usd: usage.costUsd, unknownCalls: 0 } } : undefined;
    this.tokenUsageListeners.emit(usage, call);
  };

  /**
   * The window's counters, and the last request's cost in the one helper's
   * words: a BYOK call names the writer's key; a call OpenRouter billed with
   * no reported cost shows nothing, as before.
   */
  windowTokenUsage(): { totals: typeof EMPTY_WINDOW_USAGE; lastRequestCost?: InferenceCostView } {
    const view = this.lastRequestCharges
      && describeInferenceCharges(this.lastRequestCharges, catalogInferenceRates);
    return {
      totals: { ...this.windowUsage },
      ...(view && (view.complete || view.byok) && { lastRequestCost: view })
    };
  }

  constructor(
    private readonly resourceLoader: ResourceLoaderService,
    private readonly secretsService: SecretStorageService,
    private readonly settings: SettingsStore,
    private readonly contextResourceProviderFactory: ContextResourceProviderFactory,
    private readonly outputChannel?: LogSink
  ) {
    this.tokenUsageListeners = new ListenerSet(
      '[AIResourceManager] Token usage listener',
      outputChannel
    );
    this.tokenUsageResetListeners = new ListenerSet(
      '[AIResourceManager] Token usage reset listener',
      outputChannel
    );
  }

  /**
   * Initialize AI resources for all model scopes
   *
   * This method:
   * 1. Retrieves API key from SecretStorage (fallback to settings)
   * 2. Disposes existing resources
   * 3. Resolves model selections per scope with fallbacks
   * 4. Creates AIResourceBundle for each scope
   * 5. Propagates status callbacks
   */
  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (!this.initialization) {
      this.initialization = this.startRebuild();
    }
    await this.initialization;
  }

  /** Rebuild only for an explicit configuration change. */
  async refreshConfiguration(observed?: { apiKey: string | undefined }): Promise<void> {
    this.initialization = this.startRebuild(observed);
    await this.initialization;
  }

  /** Which key the current resources were built with, as `apiKeyFingerprint`; undefined before a build or after one failed. */
  adoptedKeyFingerprint(): string | undefined {
    return this.adoptedKey;
  }

  /**
   * Apply model-selection changes in place. Engines and their conversation
   * managers survive; only future provider requests use the new model.
   * Duplicate calls from multiple live webview surfaces are idempotent.
   */
  async refreshModelSelections(): Promise<void> {
    await this.ensureInitialized();
    const selections = this.resolveModelSelections();
    const normalizedSelections = {} as Record<ModelScope, string>;
    const changes = (Object.keys(selections) as ModelScope[]).flatMap((scope) => {
      const resource = this.aiResources[scope];
      const model = selections[scope].trim();
      if (!model) {
        const message = `Model hot-swap failed for ${scope}: OpenRouter model id cannot be empty`;
        this.outputChannel?.appendLine(`[AIResourceManager] ${message}`);
        throw new Error(message);
      }
      normalizedSelections[scope] = model;
      return resource && resource.model !== model
        ? [{ scope, resource, previousModel: resource.model, model }]
        : [];
    });

    const applied: typeof changes = [];
    try {
      for (const change of changes) {
        change.resource.engine.setModel(change.model);
        change.resource.model = change.model;
        applied.push(change);
      }
      this.resolvedModels = normalizedSelections;
      for (const change of changes) {
        this.outputChannel?.appendLine(
          `[AIResourceManager] Hot-swapped ${change.scope} model: ${change.previousModel} → ${change.model} (generation ${change.resource.generation}; conversations preserved)`
        );
      }
    } catch (error) {
      const failedScope = changes[applied.length]?.scope ?? 'unknown';
      for (const change of applied.reverse()) {
        change.resource.engine.setModel(change.previousModel);
        change.resource.model = change.previousModel;
      }
      this.outputChannel?.appendLine(
        `[AIResourceManager] Model hot-swap failed for ${failedScope}; applied scopes rolled back: ${error instanceof Error ? error.message : String(error)}`
      );
      throw error;
    }
  }

  /**
   * A failed build must not poison the singleton: clear the cached promise
   * on rejection so the next call retries instead of re-awaiting the corpse.
   */
  private startRebuild(observed?: { apiKey: string | undefined }): Promise<void> {
    const rebuild = ++this.rebuilds;
    return this.rebuildResources(rebuild, observed).catch(error => {
      if (rebuild === this.rebuilds) {
        this.initialization = undefined;
        this.adoptedKey = undefined;
      }
      this.outputChannel?.appendLine(
        `[AIResourceManager] Resource build failed; will retry on next use: ${error instanceof Error ? error.message : String(error)}`
      );
      throw error;
    });
  }

  /** `observed`: a key the caller read already (its refresh owner, which orders reads), built with exactly as given. */
  private async rebuildResources(rebuild: number, observed?: { apiKey: string | undefined }): Promise<void> {
    // Get API key from SecretStorage (fallback to settings for backward compatibility)
    let apiKey = observed ? observed.apiKey : await this.secretsService.getApiKey();
    if (!observed && !apiKey) {
      apiKey = this.settings.get<string>('proseMinion', 'openRouterApiKey');
    }
    // Trimmed, as `apiKeyFingerprint` reads it: the key sent is the key compared (the second re-review).
    apiKey = apiKey?.trim() || undefined;
    // Every webview refreshes on a key change, so rebuilds overlap. One that a
    // newer rebuild overtook while it read the key builds nothing: its key may
    // be the old one, and its transports would replace the newer ones. It
    // settles with the newest instead.
    if (rebuild !== this.rebuilds) {
      return this.initialization;
    }
    this.adoptedKey = apiKeyFingerprint(apiKey);

    // Non-conversational scopes remain disposable. The assistant engine owns
    // retained conversations, so only its provider attachment is replaced.
    this.disposeDisposableResources();
    this.generation += 1;

    const selections = this.resolveModelSelections();
    const assistantModel = selections.assistant;
    const assistantEngine = this.getOrCreateAssistantEngine(assistantModel);
    assistantEngine.setModel(assistantModel);

    // Check if API key is configured
    if (!OpenRouterClient.isConfigured(apiKey)) {
      assistantEngine.detachProvider();
      this.aiResources = {
        assistant: {
          model: assistantModel,
          generation: this.generation,
          engine: assistantEngine
        }
      };
      this.resolvedModels = selections;
      this.outputChannel?.appendLine(
        '[AIResourceManager] OpenRouter API key not configured. Assistant engine remains available offline; inference is disabled.'
      );
      this.initialized = true;
      return;
    }

    const dictionaryModel = selections.dictionary;
    const contextModel = selections.context;
    const categoryModel = selections.category;
    const widgetModel = selections.widget;
    // The Lightbox's own engine and client (Slice 4L), never the assistant's:
    // its model follows the assistant model until the writer picks one.
    const lightboxModel = selections.lightbox;
    // Proofread's own engine (ADR 2026-10-21 D6): an own scope, built only here.
    const proofreadModel = selections.proofread;
    // Craft Flags' own engine (ADR 2026-10-21, Slice 3c): it follows the assistant model until picked, as the Lightbox's does.
    const craftModel = selections.craft;
    const cadenceModel = selections.cadence;
    // The helper agent's own engine (ADR 2026-11-05 D3): it follows Proofread's model until picked.
    const helperModel = selections.helper;
    // Passage Search's own engine (ADR 2026-11-20 D14): it follows Category Search's model until picked.
    const passageSearchModel = selections.passageSearch;

    // Create AI resources for each scope
    assistantEngine.attachProvider(
      new OpenRouterClient(apiKey!, assistantModel, this.outputChannel),
      assistantModel
    );
    const assistantResources: AIResourceBundle = {
      model: assistantModel,
      generation: this.generation,
      engine: assistantEngine
    };
    const dictionaryResources = this.createResourceBundle(apiKey!, 'dictionary', dictionaryModel);
    const contextResources = this.createResourceBundle(apiKey!, 'context', contextModel);
    const categoryResources = this.createResourceBundle(apiKey!, 'category', categoryModel);
    const widgetResources = this.createResourceBundle(apiKey!, 'widget', widgetModel);
    const lightboxResources = this.createResourceBundle(apiKey!, 'lightbox', lightboxModel);
    const proofreadResources = this.createResourceBundle(apiKey!, 'proofread', proofreadModel);
    const craftResources = this.createResourceBundle(apiKey!, 'craft', craftModel);
    const cadenceResources = this.createResourceBundle(apiKey!, 'cadence', cadenceModel);
    const helperResources = this.createResourceBundle(apiKey!, 'helper', helperModel);
    const passageSearchResources = this.createResourceBundle(apiKey!, 'passageSearch', passageSearchModel);

    this.aiResources = {
      assistant: assistantResources,
      dictionary: dictionaryResources,
      context: contextResources,
      category: categoryResources,
      widget: widgetResources,
      lightbox: lightboxResources,
      proofread: proofreadResources,
      craft: craftResources,
      cadence: cadenceResources,
      helper: helperResources,
      passageSearch: passageSearchResources
    };

    // Note: Both statusCallback and tokenUsageCallback are passed in constructor
    // via createResourceBundle(), so no post-construction propagation needed

    // Store resolved models (with fallbacks applied)
    this.resolvedModels = {
      assistant: assistantModel,
      dictionary: dictionaryModel,
      context: contextModel,
      category: categoryModel,
      widget: widgetModel,
      lightbox: lightboxModel,
      proofread: proofreadModel,
      craft: craftModel,
      cadence: cadenceModel,
      helper: helperModel,
      passageSearch: passageSearchModel
    };
    this.initialized = true;
  }

  private resolveModelSelections(): Record<ModelScope, string> {
    return resolveModelScopeSelections(this.settings);
  }

  /**
   * Get the manager-owned agent-run engine for a specific model scope.
   *
   * @param scope - The model scope ('assistant', 'dictionary', 'context', 'category', 'widget', 'lightbox', 'proofread', 'craft', 'cadence', 'helper', 'passageSearch')
   * @returns AgentRunEngine if available, undefined otherwise
   */
  getEngine(scope: ModelScope): AgentRunEngine | undefined {
    return this.aiResources[scope]?.engine;
  }

  getGeneration(scope: ModelScope): number | undefined {
    return this.aiResources[scope]?.generation;
  }

  /** Build the bounded guides adapter used by explicitly guides-scoped routes. */
  createGuideCapability(): GuideCapability {
    return new GuideCapability(
      this.resourceLoader.getGuideRegistry(),
      this.resourceLoader.getGuideLoader(),
      this.settings,
      this.outputChannel
    );
  }

  /** Build the bounded project-context adapter used by context-scoped routes. */
  createContextFileCapability(provider: ContextResourceProvider): ContextFileCapability {
    return new ContextFileCapability(provider, this.settings, this.outputChannel);
  }

  /**
   * Build the composite source+neighbors+guides catalog for one Workshop tool
   * initial run (Sprint 12 Phase 6). Returns undefined when the run has
   * nothing to offer — guides disabled AND no resolved configured source —
   * so the caller falls back to the capability-free policy.
   */
  createWorkshopToolContextCapability(
    input: WorkshopToolContextCapabilityInput
  ): WorkshopToolContextCapability | undefined {
    if (!input.includeGuides && !input.source) {
      return undefined;
    }
    return new WorkshopToolContextCapability(
      this.resourceLoader.getGuideRegistry(),
      this.resourceLoader.getGuideLoader(),
      this.contextResourceProviderFactory,
      this.settings,
      input,
      this.outputChannel
    );
  }

  /**
   * Get the resolved model for a specific scope
   *
   * @param scope - The model scope ('assistant', 'dictionary', 'context')
   * @returns Resolved model string if available, undefined otherwise
   */
  getResolvedModel(scope: ModelScope): string | undefined {
    return this.resolvedModels[scope];
  }

  /**
   * Get all resolved model selections (with fallbacks applied)
   *
   * @returns Partial record of model scope to resolved model string
   */
  getResolvedModelSelections(): Partial<Record<ModelScope, string>> {
    return { ...this.resolvedModels };
  }

  /**
   * Set the status callback for guide loading notifications
   *
   * This callback is propagated to all AgentRunEngines.
   *
   * @param callback - Status callback function
   */
  setStatusCallback(callback?: StatusCallback): void {
    this.statusCallback = callback;
    Object.values(this.aiResources).forEach(resource => {
      resource?.engine.setStatusCallback(callback);
    });
  }

  /**
   * Subscribe to per-request token usage (centralized token tracking).
   *
   * Every engine reports through one stable fan-out, so multiple
   * webview MessageHandlers can track usage concurrently without stealing
   * each other's callback slot. Returns an unsubscribe function — callers own
   * their registration and MUST release it on dispose.
   */
  addTokenUsageListener(listener: TokenUsageCallback): () => void {
    return this.tokenUsageListeners.add(listener);
  }

  /** Reset every live webview's cumulative processed-usage meter together. */
  resetTokenUsage(): void {
    this.windowUsage = { ...EMPTY_WINDOW_USAGE };
    this.lastRequestCharges = undefined;
    this.tokenUsageResetListeners.emit();
  }

  addTokenUsageResetListener(listener: () => void): () => void {
    return this.tokenUsageResetListeners.add(listener);
  }

  /**
   * Dispose of all AI resources (cleanup)
   *
   * This disposes all AgentRunEngines and clears the resource map.
   */
  disposeResources(): void {
    this.disposeDisposableResources();
    this.assistantEngine?.dispose();
    this.assistantEngine = undefined;
    this.aiResources = {};
  }

  /**
   * Dispose of the service (cleanup)
   *
   * Public disposal method for external cleanup
   */
  dispose(): void {
    this.disposeResources();
    this.resolvedModels = {};
    this.initialized = false;
    this.initialization = undefined;
    this.adoptedKey = undefined;
    this.statusCallback = undefined;
    this.tokenUsageListeners.clear();
    this.tokenUsageResetListeners.clear();
  }

  /**
   * Create an AIResourceBundle for a specific model scope
   *
   * @param apiKey - OpenRouter API key
   * @param scope - Model scope ('assistant', 'dictionary', 'context')
   * @param model - Model identifier string
   * @returns AIResourceBundle if successful, undefined otherwise
   */
  private createResourceBundle(
    apiKey: string,
    scope: ModelScope,
    model: string
  ): AIResourceBundle | undefined {
    try {
      const client = new OpenRouterClient(apiKey, model, this.outputChannel);
      const conversationManager = new ConversationManager(this.outputChannel);
      const engine = new AgentRunEngine(
        client,
        conversationManager,
        this.statusCallback,
        this.outputChannel,
        this.recordTokenUsage,
        this.settings,
        model,
        (modelId, explicitReasoning) => this.captureRunPreferences(scope, modelId, explicitReasoning)
      );

      this.outputChannel?.appendLine(
        `[AIResourceManager] Initialized ${scope} model: ${model} (generation ${this.generation})`
      );

      return {
        model,
        generation: this.generation,
        engine
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel?.appendLine(
        `[AIResourceManager] Failed to initialize ${scope} model ${model}: ${message}`
      );
      return undefined;
    }
  }

  private getOrCreateAssistantEngine(model: string): AgentRunEngine {
    if (!this.assistantEngine) {
      this.assistantEngine = new AgentRunEngine(
        undefined,
        new ConversationManager(this.outputChannel),
        this.statusCallback,
        this.outputChannel,
        this.recordTokenUsage,
        this.settings,
        model,
        (modelId, explicitReasoning) => this.captureRunPreferences('assistant', modelId, explicitReasoning)
      );
    }
    return this.assistantEngine;
  }

  async captureRunPreferences(
    scope: ModelScope,
    modelId: string,
    explicitReasoning = false
  ): Promise<RunCompletionChoice> {
    // Captured before anything is awaited: a change during the read below belongs to the next run.
    const saved = readModelRunPreferences(this.settings, scope, modelId);
    // What a request sends depends on the catalog: before it is read, an always-reasoning model would be
    // sent nothing and think at the provider's own effort. The read is shared, bounded, and never rejects.
    if (!explicitReasoning && usesModelReasoningPreference(scope)) {
      await OpenRouterModels.fetchModels(this.outputChannel);
    }
    const cached = getCachedModelRunCapabilities(modelId);
    // Only a tier needs the endpoint listing: Economy or Fast to be admitted, and any tier on a routed id
    // to be priced. The catalog already says which efforts a model takes.
    const requiresCapabilities = saved.serviceTier !== undefined
      && (saved.serviceTier !== 'standard' || withoutOpenRouterRoutingSuffix(modelId.trim()) !== modelId.trim());
    const capabilities = cached ?? (requiresCapabilities ? await ensureModelRunCapabilities(modelId) : undefined);
    return completionPreferences(scope, modelId, saved, capabilities);
  }

  /** Recheck the options of a priced operation synchronously at its dispatch gate. */
  cachedRunPreferences(scope: ModelScope, modelId: string): RunCompletionChoice {
    return completionPreferences(scope, modelId, readModelRunPreferences(this.settings, scope, modelId), getCachedModelRunCapabilities(modelId));
  }

  private disposeDisposableResources(): void {
    for (const [scope, resource] of Object.entries(this.aiResources)) {
      if (scope !== 'assistant') {
        // A retired engine may still be held by a run in progress (a Lightbox
        // run keeps its engine for every call, the Opinion last): it starts no
        // new provider call after its key is removed or replaced, failing it as
        // missing credentials. A request already sent settles (PR #169 F-01).
        resource?.engine.detachProvider();
        resource?.engine.dispose();
      }
    }
    this.assistantEngine?.detachProvider();
    this.aiResources = {};
  }
}
