/**
 * Configuration domain handler
 * Handles settings, model selection, and token tracking
 *
 * SPRINT 05 REFACTOR: Now injects AIResourceManager and analysis services directly (facade removed)
 */

import { workshopOptionalInstructionOfKey } from '@shared/constants/workshopOptionalInstructions';
import { LogSink, SettingsStore, ShellService } from '@/platform';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AIResourceRefresh } from '@orchestration/AIResourceRefresh';
import {
  MODEL_SCOPE_SETTING_KEYS,
  followingModelScopes,
  resolveModelScopeSelections
} from '@orchestration/ModelScopeSelections';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import { DictionaryService } from '@services/dictionary/DictionaryService';
import { ContextAssistantService } from '@services/analysis/ContextAssistantService';
import {
  RequestSettingsDataMessage,
  SettingsDataMessage,
  UpdateSettingMessage,
  SetModelSelectionMessage,
  RequestModelDataMessage,
  ModelDataMessage,
  ModelScope,
  ModelOption,
  isFollowingModelScope,
  RequestApiKeyMessage,
  ApiKeyStatusMessage,
  UpdateApiKeyMessage,
  DeleteApiKeyMessage,
  MessageType,
  ErrorSource,
  ErrorMessage,
  coerceClaudeCacheTtl,
  WORKSHOP_HELPER_DRAFTS_SETTING
} from '@messages';
import {
  MessageTransport,
  SecretsPort
} from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '../MessageRouter';
import { ModelRunPreferencesRoute } from './ModelRunPreferencesRoute';
import { serializeModelSettingWrite } from '@orchestration/ModelRunPreferences';
import { ContextPathsSuggestionRoute } from './ContextPathsSuggestionRoute';
import type { ContextPathSuggestions } from '@/application/services/contextPaths/ContextPathSuggestionService';
import {
  CATEGORY_MODELS,
  CuratedOpenRouterModel,
  OpenRouterModel,
  OpenRouterModels,
  parseOpenRouterTokenPrice,
  withoutOpenRouterRoutingSuffix
} from '@providers/OpenRouterModels';
import { getCachedModelRunCapabilities, getCachedTierPricing } from '@providers/ModelRunCapabilities';
import { getModelParameterMetadata } from '@providers/ModelParameterMetadata';
import { WORD_SEARCH_DEFAULTS } from '@shared/constants/wordSearchDefaults';
import {
  isWorkshopProjectMemoryListSize,
  WORKSHOP_MEMORY_LIST_SIZE_SETTING
} from '@shared/constants/workshopProjectMemoryListSizes';
import {
  isWorkshopMemorySuggestionLevel,
  WORKSHOP_MEMORY_SUGGESTIONS_SETTING
} from '@shared/constants/workshopMemorySuggestions';

/** Whether a model sees images, from the catalog (ADR 2026-12-09 D9, P1): absent when the catalog can't tell. */
function seesImagesOption(live: OpenRouterModel | undefined): Pick<ModelOption, 'seesImages'> {
  const seesImages = OpenRouterModels.seesImagesOf(live);
  return seesImages === undefined ? {} : { seesImages };
}

export class ConfigurationHandler {
  // Track webview-originated config updates to prevent echo-back
  private webviewOriginatedUpdates = new Set<string>();
  private modelBrowserRequested = false;

  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly aiResourceRefresh: AIResourceRefresh,
    private readonly assistantToolService: AssistantToolService,
    private readonly dictionaryService: DictionaryService,
    private readonly contextAssistantService: ContextAssistantService,
    private readonly secretsService: SecretsPort,
    private readonly settings: SettingsStore,
    private readonly shell: ShellService,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    /** "Suggest from my folders" (ADR 2026-11-19 D21): its route is registered here when given. */
    private readonly contextPathSuggestions?: ContextPathSuggestions,
    private readonly hasWorkshopConversation?: () => boolean
  ) {}

  /**
   * Register message routes for configuration domain
   */
  registerRoutes(router: MessageRouter): void {
    new ModelRunPreferencesRoute(this.settings, this.postMessage, this.hasWorkshopConversation).registerRoutes(router);
    router.register(MessageType.REQUEST_MODEL_DATA, this.handleRequestModelData.bind(this));
    router.register(MessageType.SET_MODEL_SELECTION, this.handleSetModelSelection.bind(this));
    router.register(MessageType.REQUEST_SETTINGS_DATA, this.handleRequestSettingsData.bind(this));
    router.register(MessageType.UPDATE_SETTING, this.handleUpdateSetting.bind(this));
    router.register(MessageType.RESET_TOKEN_USAGE, this.handleResetTokenUsage.bind(this));
    router.register(MessageType.REQUEST_API_KEY, this.handleRequestApiKey.bind(this));
    router.register(MessageType.UPDATE_API_KEY, this.handleUpdateApiKey.bind(this));
    router.register(MessageType.DELETE_API_KEY, this.handleDeleteApiKey.bind(this));
    if (this.contextPathSuggestions) {
      new ContextPathsSuggestionRoute(this.contextPathSuggestions, this.postMessage, this.outputChannel).registerRoutes(router);
    }
  }

  // Helper methods (domain owns its message lifecycle)

  /**
   * Get word search settings with correct defaults
   */
  public getWordSearchSettings() {
    return {
      contextWords: this.settings.get<number>('proseMinion', 'wordSearch.contextWords', WORD_SEARCH_DEFAULTS.contextWords),
      clusterWindow: this.settings.get<number>('proseMinion', 'wordSearch.clusterWindow', WORD_SEARCH_DEFAULTS.clusterWindow),
      minClusterSize: this.settings.get<number>('proseMinion', 'wordSearch.minClusterSize', WORD_SEARCH_DEFAULTS.minClusterSize),
      caseSensitive: this.settings.get<boolean>('proseMinion', 'wordSearch.caseSensitive', WORD_SEARCH_DEFAULTS.caseSensitive)
    };
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.configuration',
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
   * Mark a config key as webview-originated (to prevent echo-back)
   * The key will be cleared after 100ms
   */
  private markWebviewOriginatedUpdate(configKey: string): void {
    this.outputChannel.appendLine(
      `[ConfigurationHandler] Marking ${configKey} as webview-originated (will clear in 100ms)`
    );
    this.webviewOriginatedUpdates.add(configKey);
    setTimeout(() => {
      this.webviewOriginatedUpdates.delete(configKey);
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Cleared webview-originated flag for ${configKey}`
      );
    }, 100);
  }

  /**
   * Check if a config change should be broadcast to the webview
   * Returns false if the change was originated by the webview (to prevent echo-back)
   * For prefixes (e.g., 'proseMinion.wordFrequency'), checks if ANY nested key matches
   */
  public shouldBroadcastConfigChange(configKey: string): boolean {
    // Check exact match first
    if (this.webviewOriginatedUpdates.has(configKey)) {
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Blocking broadcast for ${configKey} (exact match in webview-originated set)`
      );
      return false;
    }

    // For prefix checks (e.g., 'proseMinion.wordFrequency'), check if ANY nested key matches
    // This handles cases where we detect a change at the prefix level but need to check
    // if ANY specific nested key (like 'proseMinion.wordFrequency.minCharacterLength') was webview-originated
    for (const key of this.webviewOriginatedUpdates) {
      if (key.startsWith(configKey + '.')) {
        this.outputChannel.appendLine(
          `[ConfigurationHandler] Blocking broadcast for ${configKey} (prefix match with ${key} in webview-originated set)`
        );
        return false; // Found a webview-originated update for this prefix
      }
    }

    return true;
  }

  async handleRequestSettingsData(message: RequestSettingsDataMessage): Promise<void> {
    try {
      const wordSearchSettings = this.getWordSearchSettings();
      const settings: Record<string, string | number | boolean> = {
        // Core (API key now in SecretStorage, not exposed here)
        'includeCraftGuides': this.settings.get<boolean>('proseMinion', 'includeCraftGuides') ?? true,
        'temperature': this.settings.get<number>('proseMinion', 'temperature') ?? 0.7,
        'maxTokens': this.settings.get<number>('proseMinion', 'maxTokens') ?? 10000,
        'claudeCacheTtl': coerceClaudeCacheTtl(this.settings.get<unknown>('proseMinion', 'claudeCacheTtl')),
        'applyContextWindowTrimming': this.settings.get<boolean>('proseMinion', 'applyContextWindowTrimming') ?? true,
        'ui.showTokenWidget': this.settings.get<boolean>('proseMinion', 'ui.showTokenWidget') ?? true,
        'ui.sidebarTheme': this.settings.get<string>('proseMinion', 'ui.sidebarTheme') ?? 'follow-vscode',
        // Publishing standards
        'publishingStandards.preset': this.settings.get<string>('proseMinion', 'publishingStandards.preset') ?? 'none',
        'publishingStandards.pageSizeKey': this.settings.get<string>('proseMinion', 'publishingStandards.pageSizeKey') ?? '',
        // Word Frequency
        'wordFrequency.topN': this.settings.get<number>('proseMinion', 'wordFrequency.topN') ?? 100,
        'wordFrequency.includeHapaxList': this.settings.get<boolean>('proseMinion', 'wordFrequency.includeHapaxList') ?? true,
        'wordFrequency.hapaxDisplayMax': this.settings.get<number>('proseMinion', 'wordFrequency.hapaxDisplayMax') ?? 300,
        'wordFrequency.includeStopwordsTable': this.settings.get<boolean>('proseMinion', 'wordFrequency.includeStopwordsTable') ?? true,
        'wordFrequency.contentWordsOnly': this.settings.get<boolean>('proseMinion', 'wordFrequency.contentWordsOnly') ?? true,
        'wordFrequency.posEnabled': this.settings.get<boolean>('proseMinion', 'wordFrequency.posEnabled') ?? true,
        'wordFrequency.includeBigrams': this.settings.get<boolean>('proseMinion', 'wordFrequency.includeBigrams') ?? true,
        'wordFrequency.includeTrigrams': this.settings.get<boolean>('proseMinion', 'wordFrequency.includeTrigrams') ?? true,
        'wordFrequency.enableLemmas': this.settings.get<boolean>('proseMinion', 'wordFrequency.enableLemmas') ?? false,
        'wordFrequency.lengthHistogramMaxChars': this.settings.get<number>('proseMinion', 'wordFrequency.lengthHistogramMaxChars') ?? 10,
        'wordFrequency.minCharacterLength': this.settings.get<number>('proseMinion', 'wordFrequency.minCharacterLength') ?? 1,
        // Word Search (using getWordSearchSettings method for consistency)
        'wordSearch.contextWords': wordSearchSettings.contextWords,
        'wordSearch.clusterWindow': wordSearchSettings.clusterWindow,
        'wordSearch.minClusterSize': wordSearchSettings.minClusterSize,
        'wordSearch.caseSensitive': wordSearchSettings.caseSensitive,
        'wordSearch.enableAssistantExpansion': this.settings.get<boolean>('proseMinion', 'wordSearch.enableAssistantExpansion') ?? false,
        // Context resource paths
        'contextPaths.characters': this.settings.get<string>('proseMinion', 'contextPaths.characters') ?? '',
        'contextPaths.locations': this.settings.get<string>('proseMinion', 'contextPaths.locations') ?? '',
        'contextPaths.themes': this.settings.get<string>('proseMinion', 'contextPaths.themes') ?? '',
        'contextPaths.things': this.settings.get<string>('proseMinion', 'contextPaths.things') ?? '',
        'contextPaths.chapters': this.settings.get<string>('proseMinion', 'contextPaths.chapters') ?? '',
        'contextPaths.manuscript': this.settings.get<string>('proseMinion', 'contextPaths.manuscript') ?? '',
        'contextPaths.projectBrief': this.settings.get<string>('proseMinion', 'contextPaths.projectBrief') ?? '',
        'contextPaths.general': this.settings.get<string>('proseMinion', 'contextPaths.general') ?? ''
      };

      const message_out: SettingsDataMessage = {
        type: MessageType.SETTINGS_DATA,
        source: 'extension.handler',
        payload: {
          settings
        },
        timestamp: Date.now()
      };
      this.postMessage(message_out);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.sendError('settings.general', 'Failed to load settings data', msg);
    }
  }

  async handleUpdateSetting(message: UpdateSettingMessage): Promise<void> {
    try {
      const { key, value } = message.payload;
      const allowedPrefixes = [
        'ui.',
        'publishingStandards.',
        'wordFrequency.',
        'wordSearch.',
        'contextPaths.'
      ];
      const allowedTop = new Set([
        'includeCraftGuides', 'temperature', 'maxTokens', 'applyContextWindowTrimming', 'claudeCacheTtl',
        // The Workshop Memory tab's "Suggest notes" row: a closed list, checked below.
        WORKSHOP_MEMORY_SUGGESTIONS_SETTING.key,
        // Its "List at the start of each conversation" row: a closed list too.
        WORKSHOP_MEMORY_LIST_SIZE_SETTING.key,
        // Its "Helper drafts" row (ADR 2026-11-05 amendment D8): a boolean.
        WORKSHOP_HELPER_DRAFTS_SETTING.key
      ]);

      // Advanced's optional instruction rows (ADR 2026-12-09 D8): one boolean per table entry, checked below.
      const optionalInstruction = workshopOptionalInstructionOfKey(key);
      const isAllowed = allowedTop.has(key) || optionalInstruction !== undefined || allowedPrefixes.some(prefix => key.startsWith(prefix));
      if (!isAllowed) {
        throw new Error(`Unsupported setting key: ${key}`);
      }
      if (key === 'claudeCacheTtl' && value !== '5m' && value !== '1h') {
        throw new Error('Claude cache duration must be 5m or 1h');
      }

      if (key === WORKSHOP_MEMORY_SUGGESTIONS_SETTING.key && !isWorkshopMemorySuggestionLevel(value)) {
        throw new Error('Suggest notes must be sparingly, readily or aggressively');
      }

      if (key === WORKSHOP_HELPER_DRAFTS_SETTING.key && typeof value !== 'boolean') {
        throw new Error('Helper drafts must be on or off');
      }

      if (optionalInstruction && typeof value !== 'boolean') {
        throw new Error(`${optionalInstruction.label} must be on or off`);
      }

      if (key === WORKSHOP_MEMORY_LIST_SIZE_SETTING.key && !isWorkshopProjectMemoryListSize(value)) {
        throw new Error('The memory list size must be standard, larger or largest');
      }

      // Mark this update as webview-originated to prevent echo-back
      this.markWebviewOriginatedUpdate(`proseMinion.${key}`);

      await this.settings.update('proseMinion', key, value);

      // Only send model data for UI-affecting settings (prevents overwriting settings overlay state during typing)
      if (key === 'ui.showTokenWidget') {
        await this.sendModelData();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.sendError('settings.general', 'Failed to update setting', msg);
    }
  }

  async handleResetTokenUsage(): Promise<void> {
    try {
      this.aiResourceManager.resetTokenUsage();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.sendError('settings.tokens', 'Failed to reset token usage', msg);
    }
  }

  async handleSetModelSelection(message: SetModelSelectionMessage): Promise<void> {
    try {
      const { scope, modelId } = message.payload;
      this.outputChannel.appendLine(
        `[ConfigurationHandler] handleSetModelSelection received: scope=${scope}, modelId=${modelId}`
      );
      const configKey = this.getConfigKeyForScope(scope);
      // `null` gives a following scope's own model up (Slice 4L): the setting is
      // removed, so it reads blank and the scope follows again. No other scope has
      // anything to follow, so none accepts it.
      if (modelId === null && !isFollowingModelScope(scope)) {
        throw new Error(`The ${scope} model cannot follow another scope`);
      }
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Config key for scope: ${configKey}`
      );

      // Mark this update as webview-originated to prevent echo-back
      this.markWebviewOriginatedUpdate(`proseMinion.${configKey}`);


      await serializeModelSettingWrite(this.settings, () => this.settings.update('proseMinion', configKey, modelId ?? undefined));
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Config saved: ${configKey} = ${modelId ?? '(follows)'}`
      );

      // Wait a moment for config to be readable (VSCode's config system is async)
      await new Promise(resolve => setTimeout(resolve, 50));

      // Send MODEL_DATA with the updated selection
      // (Config watcher will NOT send it to avoid race conditions).
      // Reuse the cached catalog — the refresh point is browser-open, not selection,
      // so a pick doesn't trigger a second full ~500KB catalog re-fetch.
      await this.sendModelData();
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Sent MODEL_DATA after model selection change`
      );
    } catch (error) {
      const { scope } = message.payload;
      const message_err = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Failed to update model selection for ${scope}: ${message_err}`
      );
      this.sendError('settings.model', 'Failed to update model selection', message_err);
    }
  }

  async handleRequestModelData(message: RequestModelDataMessage): Promise<void> {
    try {
      await this.sendModelData({ refreshCatalog: message.payload?.refresh === true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.sendError('settings.model', 'Failed to load model data', msg);
    }
  }

  /** Replace catalog quotes in an open browser when an endpoint lookup supplies firmer evidence. */
  refreshModelBrowserPrices(): Promise<void> | undefined {
    if (this.modelBrowserRequested) {
      return this.sendModelData();
    }
  }

  async sendModelData(options: { refreshCatalog?: boolean } = {}): Promise<void> {
    try {
      if (options.refreshCatalog) {
        this.modelBrowserRequested = true;
        OpenRouterModels.clearCache();
      }

      const recommended = OpenRouterModels.getRecommendedModels();
      const liveModels = await OpenRouterModels.fetchModels(this.outputChannel);
      const liveModelsById = new Map(liveModels.map(model => [model.id, model]));

      // A catalog made entirely of fallback entries means the live fetch failed.
      // Log the degraded state so the on-call sees WHY every card reads
      // "pricing unavailable" instead of a success line that hides it.
      const liveFetchDegraded = liveModels.length > 0 && liveModels.every(model => model.isFallback);
      if (liveFetchDegraded) {
        this.outputChannel.appendLine(
          `[ConfigurationHandler] WARN: live OpenRouter catalog unavailable — all ${liveModels.length} models using offline fallback (pricing/context hidden). Reopen the model browser to retry.`
        );
      }

      const modelOptions = this.buildModelOptions(recommended, liveModelsById);
      const categoryOptions = this.buildModelOptions(CATEGORY_MODELS, liveModelsById);

      const selections = this.getEffectiveModelSelections();
      this.outputChannel.appendLine(
        `[ConfigurationHandler] sendModelData: selections = ${JSON.stringify(selections)}`
      );

      const seen = new Set(modelOptions.map(option => option.id));
      Object.values(selections).forEach(modelId => {
        if (modelId && !seen.has(modelId)) {
          modelOptions.push(this.buildCustomModelOption(
            modelId,
            this.getLiveModel(modelId, liveModelsById)
          ));
          seen.add(modelId);
        }
      });

      const message: ModelDataMessage = {
        type: MessageType.MODEL_DATA,
        source: 'extension.handler',
        payload: {
          options: modelOptions,
          categoryOptions,
          selections,
          following: followingModelScopes(this.settings),
          ui: {
            showTokenWidget: this.settings.get<boolean>('proseMinion', 'ui.showTokenWidget') ?? true
          }
        },
        timestamp: Date.now()
      };

      this.outputChannel.appendLine(
        `[ConfigurationHandler] Sending MODEL_DATA with ${modelOptions.length} options and selections: ${JSON.stringify(selections)}`
      );
      void this.postMessage(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[ConfigurationHandler] Failed to load model data: ${message}`);
      this.sendError('settings.model', 'Failed to load model list', message);
    }
  }

  private buildModelOptions(
    curatedModels: CuratedOpenRouterModel[],
    liveModelsById: Map<string, OpenRouterModel>
  ): ModelOption[] {
    return curatedModels.map(model => this.buildModelOption(
      model,
      this.getLiveModel(model.id, liveModelsById)
    ));
  }

  private getLiveModel(
    modelId: string,
    liveModelsById: Map<string, OpenRouterModel>
  ): OpenRouterModel | undefined {
    const exact = liveModelsById.get(modelId);
    if (exact) {
      return exact;
    }

    // OpenRouter's dynamic routing suffixes alter provider selection rather
    // than model identity, so their catalog metadata lives under the base ID.
    const baseModelId = withoutOpenRouterRoutingSuffix(modelId);
    return baseModelId === modelId ? undefined : liveModelsById.get(baseModelId);
  }

  private buildModelOption(curated: CuratedOpenRouterModel, live?: OpenRouterModel): ModelOption {
    return {
      id: curated.id,
      label: curated.name,
      description: curated.description,
      family: curated.family,
      provider: this.getProviderName(curated.id),
      releaseDate: this.getReleaseDate(live),
      knowledgeCutoff: live?.knowledge_cutoff,
      expirationDate: live?.expiration_date,
      contextLength: live && !live.isFallback ? live.context_length : undefined,
      parameterCount: getModelParameterMetadata(curated.id),
      ...this.modelPrice(curated.id, live),
      liveDataAvailable: Boolean(live && !live.isFallback),
      ...seesImagesOption(live)
    };
  }

  private buildCustomModelOption(modelId: string, live?: OpenRouterModel): ModelOption {
    return {
      id: modelId,
      label: live?.name ?? modelId,
      description: live?.description ?? 'Custom model (from settings)',
      family: live?.family,
      provider: this.getProviderName(modelId),
      releaseDate: this.getReleaseDate(live),
      knowledgeCutoff: live?.knowledge_cutoff,
      expirationDate: live?.expiration_date,
      contextLength: live && !live.isFallback ? live.context_length : undefined,
      parameterCount: getModelParameterMetadata(modelId),
      ...this.modelPrice(modelId, live),
      liveDataAvailable: Boolean(live && !live.isFallback),
      ...seesImagesOption(live)
    };
  }

  private modelPrice(id: string, live?: OpenRouterModel): Pick<ModelOption, 'pricing' | 'pricingAvailable' | 'pricingBasis'> {
    // Rows compare a shared reference rate across scopes. A selected tier's relative price belongs to the options bar.
    if (getCachedModelRunCapabilities(id)) {
      const rate = getCachedTierPricing(id, 'standard');
      return rate ? {
        pricingAvailable: true, pricingBasis: 'standard',
        pricing: { prompt: String(rate.promptUsdPerToken), completion: String(rate.completionUsdPerToken) }
      } : { pricingAvailable: false };
    }
    if (!live || live.isFallback || live.id !== id || withoutOpenRouterRoutingSuffix(id) !== id ||
        parseOpenRouterTokenPrice(live.pricing?.prompt) === undefined || parseOpenRouterTokenPrice(live.pricing?.completion) === undefined) {
      return { pricingAvailable: false };
    }
    return { pricingAvailable: true, pricingBasis: 'catalog', pricing: live.pricing };
  }

  private getReleaseDate(live?: OpenRouterModel): string | undefined {
    if (!live?.created || live.isFallback) {
      return undefined;
    }

    return new Date(live.created * 1000).toISOString().slice(0, 10);
  }

  private getProviderName(modelId: string): string {
    return modelId.split('/')[0] ?? 'custom';
  }

  private getEffectiveModelSelections(): Partial<Record<ModelScope, string>> {
    const selections = resolveModelScopeSelections(this.settings);
    selections.assistant = selections.assistant.trim();

    // SPRINT 05: Get resolved model selections from AIResourceManager
    try {
      const resolved = this.aiResourceManager.getResolvedModelSelections();
      // The assistant picker changes the scope setting. Every room now sends its
      // own captured model, including while a resource hot-swap is pending.
      return { ...selections, ...resolved, assistant: selections.assistant };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Unable to read resolved model selections: ${message}`
      );
    }

    return selections;
  }

  private getConfigKeyForScope(scope: ModelScope): string {
    // The scope arrives from a webview: only a scope of the table names a setting.
    if (!Object.prototype.hasOwnProperty.call(MODEL_SCOPE_SETTING_KEYS, scope)) {
      throw new Error(`Unknown model scope: ${String(scope)}`);
    }
    return MODEL_SCOPE_SETTING_KEYS[scope];
  }

  private async refreshServiceConfiguration(): Promise<void> {
    this.outputChannel.appendLine(`[ConfigurationHandler] refreshServiceConfiguration called`);
    // SPRINT 05: Refresh configuration on all services that need it
    try {
      // Through the extension-lifetime owner, so this save and the change event it raises are one rebuild (PR #171 F-01).
      await this.aiResourceRefresh.refreshKey();
      await this.assistantToolService.refreshConfiguration();
      await this.dictionaryService.refreshConfiguration();
      await this.contextAssistantService.refreshConfiguration();
      this.outputChannel.appendLine(`[ConfigurationHandler] Service configuration refreshed`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[ConfigurationHandler] Failed to refresh service configuration: ${message}`
      );
    }
  }

  // API Key Management (SecretStorage)

  async handleRequestApiKey(message: RequestApiKeyMessage): Promise<void> {
    try {
      const apiKey = await this.secretsService.getApiKey();
      const response: ApiKeyStatusMessage = {
        type: MessageType.API_KEY_STATUS,
        source: 'extension.handler',
        payload: {
          hasSavedKey: !!apiKey
        },
        timestamp: Date.now()
      };
      this.postMessage(response);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[ConfigurationHandler] Error retrieving API key status: ${msg}`);
      this.sendError('settings.api_key', 'Failed to retrieve API key status', msg);
    }
  }

  async handleUpdateApiKey(message: UpdateApiKeyMessage): Promise<void> {
    try {
      const { apiKey } = message.payload;
      if (!apiKey || apiKey.trim().length === 0) {
        throw new Error('API key cannot be empty');
      }

      await this.secretsService.setApiKey(apiKey.trim());
      this.outputChannel.appendLine('[ConfigurationHandler] API key saved to secure storage');

      // Refresh service configuration to pick up new API key
      await this.refreshServiceConfiguration();

      // Send success status
      const response: ApiKeyStatusMessage = {
        type: MessageType.API_KEY_STATUS,
        source: 'extension.handler',
        payload: {
          hasSavedKey: true
        },
        timestamp: Date.now()
      };
      this.postMessage(response);

      // Show user notification
      void this.shell.showInformationMessage('API key saved securely');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[ConfigurationHandler] Error saving API key: ${msg}`);
      this.sendError('settings.api_key', 'Failed to save API key', msg);
    }
  }

  async handleDeleteApiKey(message: DeleteApiKeyMessage): Promise<void> {
    try {
      await this.secretsService.deleteApiKey();
      this.outputChannel.appendLine('[ConfigurationHandler] API key removed from secure storage');

      // Refresh service configuration
      await this.refreshServiceConfiguration();

      // Send success status
      const response: ApiKeyStatusMessage = {
        type: MessageType.API_KEY_STATUS,
        source: 'extension.configuration',
        payload: {
          hasSavedKey: false
        },
        timestamp: Date.now()
      };
      this.postMessage(response);

      // Show user notification
      void this.shell.showInformationMessage('API key cleared');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[ConfigurationHandler] Error deleting API key: ${msg}`);
      this.sendError('settings.api_key', 'Failed to delete API key', msg);
    }
  }
}
