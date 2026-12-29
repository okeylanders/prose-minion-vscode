/**
 * Message handler - Application layer
 * Routes messages from webview to domain handlers
 * Wires injected services into domain-specific handlers.
 */

import { SavedReportsHandler } from './domain/SavedReportsHandler';
import { SAVED_REPORTS_SETTING } from '@/application/services/savedReports/SavedReports';
import { LogSink, Platform } from '@/platform';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { prepareWorkshopModelCapabilities } from '@/application/services/workshop/WorkshopEffectiveModel';
import { MODEL_RUN_PREFERENCES_KEY, readModelRunPreferences } from '@orchestration/ModelRunPreferences';
import { onModelRunCapabilitiesChanged } from '@providers/ModelRunCapabilities';
import { resolveOwnModelSelection } from '@orchestration/ModelScopeSelections';
import type { LightboxSourceTicket } from '@/infrastructure/lightbox/LightboxService';
import {
  WebviewToExtensionMessage,
  MessageType,
  AnalysisResultMessage,
  MetricsResultMessage,
  DictionaryResultMessage,
  ContextResultMessage,
  SearchResultMessage,
  CategorySearchResultMessage,
  ErrorMessage,
  ErrorSource,
  StatusMessage,
  ExtensionToWebviewMessage,
  TokenUsageUpdateMessage,
  WorkshopSessionStateMessage,
  WORKSHOP_CONVERSATION_BEHAVIOR_SETTING,
  WORKSHOP_WRITER_PROFILE_SETTING,
  WORKSHOP_WEB_RESEARCH_SETTING,
  WORKSHOP_PROJECT_MEMORY_SETTING,
  WORKSHOP_FILE_EDITS_SETTING,
  WORKSHOP_PERSONA_REACTIONS_SETTING,
  WORKSHOP_HELPER_DRAFTS_SETTING,
  WORKSHOP_HELPER_DRAFTS_LEGACY_KEY,
  LightboxSetSourcePayload
} from '@messages';
import {
  CoreServices,
  WindowServices,
  MessageTransport,
  ResultCache,
  WorkshopUiActions
} from '@handlers/MessageHandlerContracts';

// Message routing
import { MessageRouter } from './MessageRouter';

// Domain handlers
import { AnalysisHandler } from './domain/AnalysisHandler';
import { DictionaryHandler } from './domain/DictionaryHandler';
import { ContextHandler } from './domain/ContextHandler';
import { MetricsHandler } from './domain/MetricsHandler';
import { SearchHandler } from './domain/SearchHandler';
import { ConfigurationHandler } from './domain/ConfigurationHandler';
import { WORKSHOP_MEMORY_SUGGESTIONS_SETTING } from '@shared/constants/workshopMemorySuggestions';
import { WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_SECTION, WORKSHOP_OPTIONAL_INSTRUCTIONS, workshopOptionalInstructionKey } from '@shared/constants/workshopOptionalInstructions';
import { PublishingHandler } from './domain/PublishingHandler';
import { SourcesHandler } from './domain/SourcesHandler';
import { AssistantExcerptFiles } from './domain/AssistantExcerptFiles';
import { UIHandler } from './domain/UIHandler';
import { FileOperationsHandler } from './domain/FileOperationsHandler';
import { AccountBalanceHandler } from './domain/AccountBalanceHandler';
import { WorkshopRoomHandler } from './domain/workshop/WorkshopRoomHandler';
import { workshopHelperDraftsSettingMessage } from './domain/workshop/WorkshopMemoryDraftHandler';
import { workshopMemoryListSizeSettingMessage } from './domain/workshop/WorkshopProjectMemoryManagerHandler';
import { WORKSHOP_MEMORY_LIST_SIZE_SETTING } from '@shared/constants/workshopProjectMemoryListSizes';
import { LightboxHandler } from './domain/LightboxHandler';
import { workshopLightboxTray } from '@/application/services/workshop/WorkshopLightboxTray';
import { LightboxReadingHandler } from './domain/LightboxReadingHandler';
import { LightboxPassageHandler } from './domain/LightboxPassageHandler';
import { LightboxBoardsHandler } from './domain/LightboxBoardsHandler';

export class MessageHandler {
  private readonly resultCache: ResultCache = {};

  // Message router (Strategy pattern)
  private readonly router: MessageRouter;

  // Domain handlers
  private readonly analysisHandler: AnalysisHandler;
  private readonly savedReportsHandler?: SavedReportsHandler;
  private readonly dictionaryHandler: DictionaryHandler;
  private readonly contextHandler: ContextHandler;
  private readonly metricsHandler: MetricsHandler;
  private readonly searchHandler: SearchHandler;
  private readonly configurationHandler: ConfigurationHandler;
  private readonly publishingHandler: PublishingHandler;
  private readonly sourcesHandler: SourcesHandler;
  private readonly uiHandler: UIHandler;
  private readonly fileOperationsHandler: FileOperationsHandler;
  private readonly accountBalanceHandler: AccountBalanceHandler;
  private readonly workshopHandler?: WorkshopRoomHandler;
  private readonly lightboxHandler: LightboxHandler;
  private readonly lightboxReadingHandler: LightboxReadingHandler;
  private readonly lightboxPassageHandler: LightboxPassageHandler;
  private readonly lightboxBoardsHandler: LightboxBoardsHandler;

  // Per-instance registrations on SHARED services (sidebar + Workshop panel
  // each run a MessageHandler over the one CoreServices bundle). Dispose
  // releases exactly these — never service-wide state another surface uses.
  private readonly disposeTokenUsageListener: () => void;
  private readonly disposeProcessedUsageResetListener: () => void;
  private readonly disposeDictionaryStatusListener: () => void;
  private readonly disposeSearchStatusListener: () => void;
  private readonly playback?: { playing(): void; dispose(): void };
  private readonly disposeModelCapabilitiesListener?: () => void;
  private readonly disposeCatalogListener?: () => void;
  private readonly disposeBalanceListener: () => void;
  private readonly disposeSecretListener: () => void;

  // Settings key constants for config watcher
  private readonly GENERAL_SETTINGS_KEYS = [
    'proseMinion.includeCraftGuides',
    'proseMinion.temperature',
    'proseMinion.maxTokens',
    'proseMinion.claudeCacheTtl',
    'proseMinion.applyContextWindowTrimming'
  ] as const;

  private readonly WORD_SEARCH_KEYS = [
    'proseMinion.wordSearch.contextWords',
    'proseMinion.wordSearch.clusterWindow',
    'proseMinion.wordSearch.minClusterSize',
    'proseMinion.wordSearch.caseSensitive',
    'proseMinion.wordSearch.enableAssistantExpansion'
  ] as const;

  private readonly WORD_FREQUENCY_KEYS = [
    'proseMinion.wordFrequency.topN',
    'proseMinion.wordFrequency.includeHapaxList',
    'proseMinion.wordFrequency.hapaxDisplayMax',
    'proseMinion.wordFrequency.includeStopwordsTable',
    'proseMinion.wordFrequency.contentWordsOnly',
    'proseMinion.wordFrequency.posEnabled',
    'proseMinion.wordFrequency.includeBigrams',
    'proseMinion.wordFrequency.includeTrigrams',
    'proseMinion.wordFrequency.enableLemmas',
    'proseMinion.wordFrequency.lengthHistogramMaxChars',
    'proseMinion.wordFrequency.minCharacterLength'
  ] as const;

  private readonly CONTEXT_PATH_KEYS = [
    'proseMinion.contextPaths.characters',
    'proseMinion.contextPaths.locations',
    'proseMinion.contextPaths.themes',
    'proseMinion.contextPaths.things',
    'proseMinion.contextPaths.chapters',
    'proseMinion.contextPaths.manuscript',
    'proseMinion.contextPaths.projectBrief',
    'proseMinion.contextPaths.general'
  ] as const;

  private readonly MODEL_KEYS = [
    'proseMinion.assistantModel',
    'proseMinion.dictionaryModel',
    'proseMinion.contextModel',
    'proseMinion.categoryModel',
    'proseMinion.widgetModel',
    'proseMinion.lightboxModel',
    'proseMinion.proofreadModel',
    'proseMinion.craftModel',
    'proseMinion.cadenceModel',
    'proseMinion.helperModel',
    'proseMinion.passageSearchModel'
  ] as const;

  private readonly UI_KEYS = [
    'proseMinion.ui.showTokenWidget'
  ] as const;

  // The palette every surface reads (ADR 2026-10-19 D2 addendum, #80). A
  // change goes out as SETTINGS_DATA, which the sidebar and every full tab
  // route, so an open tab switches with no reload.
  private readonly THEME_KEYS = [
    'proseMinion.ui.theme'
  ] as const;

  private readonly PUBLISHING_STANDARDS_KEYS = [
    'proseMinion.publishingStandards.preset',
    'proseMinion.publishingStandards.pageSizeKey'
  ] as const;

  constructor(
    private readonly services: CoreServices | WindowServices,
    // Raw webview transport (the shell binds it to `webview.postMessage`); keeps
    // MessageHandler vscode-free. NOTE: domain handlers must receive the wrapped
    // `this.postMessage` (logging + result cache), NOT this raw `transport` — the
    // distinct name is deliberate so the unwrapped one isn't grabbed by accident.
    private readonly transport: MessageTransport,
    private readonly platform: Platform,
    private readonly outputChannel: LogSink,
    private readonly uiActions: WorkshopUiActions = {}
  ) {
    const {
      assistantToolService,
      dictionaryService,
      dictionaryHistoryStore,
      contextAssistantService,
      proseStatsService,
      styleFlagsService,
      wordFrequencyService,
      wordSearchService,
      standardsService,
      aiResourceManager,
      secretsService,
      textSourceResolver,
      categorySearchService,
      accountBalanceService,
      workshopContextIntakeService,
      lightboxService,
      lightboxReadingRunner,
      lightboxContextShelf,
      lightboxBoardLibrary
    } = services;
    const room = 'workshopSessionService' in services ? services : undefined;

    // Each surface receives the same window snapshot, including views opened after a run.
    this.disposeTokenUsageListener = aiResourceManager.addTokenUsageListener(usage => {
      this.postWindowTokenUsage();
      if (usage && usage.totalTokens > 0) {
        this.services.accountBalanceService.scheduleRefresh();
      }
    });
    this.disposeProcessedUsageResetListener = aiResourceManager.addTokenUsageResetListener(
      () => this.postWindowTokenUsage()
    );

    this.analysisHandler = new AnalysisHandler(
      assistantToolService,
      this.postMessage.bind(this),
      this.platform.settings,
      services.cadenceSnapshots,
      services.savedReports
    );

    this.dictionaryHandler = new DictionaryHandler(
      dictionaryService,
      dictionaryHistoryStore,
      this.postMessage.bind(this),
      outputChannel
    );

    // Subscribe dictionary generation progress into this webview's status rail
    this.disposeDictionaryStatusListener = dictionaryService.addStatusListener(
      this.sendDictionaryStatus.bind(this)
    );

    this.contextHandler = new ContextHandler(
      contextAssistantService,
      this.postMessage.bind(this)
    );

    this.metricsHandler = new MetricsHandler(
      proseStatsService,
      styleFlagsService,
      wordFrequencyService,
      standardsService,
      this.postMessage.bind(this),
      outputChannel,
      textSourceResolver,
      { snapshots: services.cadenceSnapshots, writer: services.cadencePronunciations, listen: services.cadenceListen,
        shell: platform.shell, editor: platform.editor,
        // In a Workshop tab the voices and the player belong to a persona's card.
        readAloud: room ? undefined : uiActions.audio && { service: services.readAloud, choices: services.readAloudChoices, reports: services.savedReports, host: uiActions.audio } }
    );

    // Only one player sounds at a time in a window.
    this.playback = uiActions.audio && services.readAloudPlayback.join(() =>
      void this.postMessage({ type: MessageType.READ_ALOUD_PAUSE, source: 'extension.audio', payload: {}, timestamp: Date.now() }));

    this.disposeSearchStatusListener = categorySearchService.addStatusListener(
      this.sendSearchStatus.bind(this)
    );

    this.searchHandler = new SearchHandler(
      wordSearchService,
      this.postMessage.bind(this),
      outputChannel,
      textSourceResolver,
      categorySearchService,
      { engine: this.services.passageSearchEngine, shell: this.platform.shell, fileSystem: this.platform.fileSystem, workspace: this.platform.workspace }
    );

    this.configurationHandler = new ConfigurationHandler(
      aiResourceManager,
      this.services.aiResourceRefresh,
      assistantToolService,
      dictionaryService,
      contextAssistantService,
      secretsService,
      this.platform.settings,
      this.platform.shell,
      this.postMessage.bind(this),
      outputChannel,
      this.services.contextPathSuggestions,
      this.services.hasWorkshopConversation
    );

    this.postWindowTokenUsage();

    this.publishingHandler = new PublishingHandler(
      standardsService,
      this.postMessage.bind(this),
      this.platform.settings
    );

    this.sourcesHandler = new SourcesHandler(
      this.postMessage.bind(this),
      this.platform.settings,
      this.platform.editor
    );

    this.uiHandler = new UIHandler(
      this.postMessage.bind(this),
      outputChannel,
      this.platform.fileSystem,
      this.platform.workspace,
      this.platform.shell,
      this.platform.editor,
      this.platform.globalState,
      this.uiActions,
      this.services.assistantExcerptFinder,
      new AssistantExcerptFiles(workshopContextIntakeService, this.platform.workspace, this.platform.fileSystem, this.platform.shell,
        uri => this.platform.documents.hasUnsavedChanges?.(uri) === true)
    );

    this.fileOperationsHandler = new FileOperationsHandler(
      this.postMessage.bind(this),
      this.platform.fileSystem,
      this.platform.workspace,
      this.platform.shell,
      outputChannel
    );

    this.accountBalanceHandler = new AccountBalanceHandler(
      this.postMessage.bind(this),
      accountBalanceService,
      outputChannel
    );

    // Workshop editor tab (ADR 2026-07-03) — the 12th domain, composed exactly
    // like the other 11: injected services + platform ports, nothing
    // constructed here beyond the handler itself. Shell owns host pickers and
    // session file actions; the intake service owns file/workspace mechanics.
    if (room && (!this.uiActions.surface || this.uiActions.surface === 'workshop')) {
      const {
        workshopSessionService,
        workshopRoomDeliveryService,
        workshopPersonaCapabilityFactory,
        workshopToolSidePass,
        workshopConversationSettingsService,
        workshopSessionTimeService,
        workshopSessionPersistenceCoordinator,
        workshopTranscriptExportService,
        gesturePlaygroundService,
        creativeVariationsService,
        showVsTellService,
        lexicalGravityModelService,
        lexicalGravityLensRepository,
        workshopStandingDirectiveService,
        projectMemory,
        workshopPinnedContext,
        workshopTranscriptRecallService,
        fileEditStaging,
        projectFileEditGateway,
        helperAgentService,
        editorSelectionSnapshots,
        workshopSavedSessionTodos,
        workshopSavedScreens,
        contextPathProposals,
        workshopPassageSearch,
        workshopSessionFiles
      } = room;
      this.workshopHandler = new WorkshopRoomHandler(
        assistantToolService,
        contextAssistantService,
        workshopSessionService,
        workshopRoomDeliveryService,
        workshopToolSidePass,
        workshopPersonaCapabilityFactory,
        this.postMessage.bind(this),
        this.platform.shell,
        workshopContextIntakeService,
        workshopConversationSettingsService,
        workshopSessionTimeService,
        workshopSessionPersistenceCoordinator,
        workshopTranscriptExportService,
        {
          gesturePlayground: gesturePlaygroundService,
          creativeVariations: creativeVariationsService,
          showVsTell: showVsTellService,
          standingDirectives: workshopStandingDirectiveService,
          lexicalGravity: {
            model: lexicalGravityModelService,
            repository: lexicalGravityLensRepository
          }
        },
        outputChannel,
        projectMemory,
        workshopPinnedContext,
        workshopTranscriptRecallService,
        fileEditStaging,
        projectFileEditGateway,
        { helper: helperAgentService, settings: this.platform.settings },
        editorSelectionSnapshots,
        workshopSavedSessionTodos,
        workshopSavedScreens,
        contextPathProposals,
        workshopPassageSearch,
        this.uiActions.revealWorkshopRoom,
        this.uiActions.reserveWorkshopBranch,
        room.workshopHighlights,
        () => resolveOwnModelSelection(this.platform.settings, 'assistant').trim(),
        id => readModelRunPreferences(this.platform.settings, 'assistant', id),
        prepareWorkshopModelCapabilities,
        this.uiActions.openSavedWorkshopSession,
        workshopSessionFiles,
        this.uiActions.closeWorkshopRoom,
        room.workshopImageAssets && { assets: room.workshopImageAssets, stagedFiles: room.workshopImageStagedFiles },
        room.draftEditRunStarter,
        room.reportBatch,
        room.projectFileCreateService,
        room.savedReports,
        this.uiActions.audio && { service: services.readAloud, choices: services.readAloudChoices, reports: services.savedReports, host: this.uiActions.audio,
          measures: services.cadenceSnapshots, files: room.readAloudFiles }
      );
      this.disposeCatalogListener = OpenRouterModels.onCatalogChanged(() => this.workshopHandler?.refreshModelState());
    }
    this.disposeModelCapabilitiesListener = onModelRunCapabilitiesChanged(() => {
      this.workshopHandler?.refreshModelState();
      void this.configurationHandler.refreshModelBrowserPrices();
    });
    // Lightbox editor tab (ADR 2026-10-19 D10) — the 13th domain, composed
    // like the others. The shell owns the file picker; the service owns boards.
    this.lightboxHandler = new LightboxHandler(
      lightboxService,
      textSourceResolver,
      this.platform.shell,
      // Choose from project: the configured catalog the Workshop's selector reads, inside the open folders.
      { catalog: workshopContextIntakeService, workspace: this.platform.workspace },
      this.postMessage.bind(this),
      outputChannel,
      this.uiActions.handOffToWorkshop,
      {
        tray: this.uiActions.workshopTray ?? (room && workshopLightboxTray(room.workshopSessionService)),
        openWorkshop: this.uiActions.openWorkshop,
        captureWorkshopHandoff: this.uiActions.captureWorkshopHandoff
      }
    );
    // Its readings (Slice 2B) beside it: lenses, estimate, runs, context files.
    this.lightboxReadingHandler = new LightboxReadingHandler(
      lightboxService,
      lightboxReadingRunner,
      lightboxContextShelf,
      textSourceResolver,
      this.platform.shell,
      // Context from the project picker: the same catalog, inside the open folders.
      { catalog: workshopContextIntakeService, workspace: this.platform.workspace },
      this.postMessage.bind(this),
      outputChannel,
      // Slice 5A: a run that landed readings saves its board; 5A.1: a spark set aside saves at once.
      lightboxBoardLibrary
    );
    // The inspector's passages (Slice 4E): the text a pinned paragraph or counted item stands in, by board id.
    this.lightboxPassageHandler = new LightboxPassageHandler(lightboxService, this.postMessage.bind(this), outputChannel);
    // Saved boards (Slice 5A): the rail's shelf, open, delete and (5A.1) rename, over the composition root's library.
    // 5A.2: the Boards menu and browser across chapters, and "Open a board file…" through the shell's picker.
    this.lightboxBoardsHandler = new LightboxBoardsHandler(lightboxBoardLibrary, this.platform.shell, this.postMessage.bind(this), outputChannel);
    // Post-AI-request refresh: the debounced fetch (scheduled by the window usage listener)
    // broadcasts fresh balances to the webview through the same handler.
    this.disposeBalanceListener = accountBalanceService.addRefreshListener(
      (payload) => this.accountBalanceHandler.post(payload)
    );
    // Self-heal the AI services when the stored key changes (set / clear /
    // first-launch migration). The balance widget already reads the key live;
    // this gives the assistant, dictionary, and context paths the same recovery
    // instead of staying disabled until a model-setting change or reload.
    const secretSubscription = this.services.secretsService.onDidChange(() => {
      void this.refreshServiceConfigurationAfterSecretChange();
    });
    this.disposeSecretListener = () => secretSubscription.dispose();

    // Initialize message router and register handler routes
    this.router = new MessageRouter(outputChannel);

    // Domain handlers self-register their routes (Strategy pattern)
    this.analysisHandler.registerRoutes(this.router);
    if (this.uiActions.surface === 'sidebar' && services.savedReports) {
      this.savedReportsHandler = new SavedReportsHandler(services.savedReports, platform.editor, this.postMessage.bind(this));
      this.savedReportsHandler.registerRoutes(this.router);
    }
    this.dictionaryHandler.registerRoutes(this.router);
    this.contextHandler.registerRoutes(this.router);
    this.metricsHandler.registerRoutes(this.router);
    if (this.playback) { this.router.register(MessageType.READ_ALOUD_PLAYING, async () => { this.playback?.playing(); }); }
    this.searchHandler.registerRoutes(this.router);
    this.configurationHandler.registerRoutes(this.router);
    this.router.register(MessageType.REQUEST_TOKEN_USAGE, async () => this.postWindowTokenUsage());
    this.publishingHandler.registerRoutes(this.router);
    this.sourcesHandler.registerRoutes(this.router);
    this.uiHandler.registerRoutes(this.router);
    this.fileOperationsHandler.registerRoutes(this.router);
    this.accountBalanceHandler.registerRoutes(this.router);
    this.workshopHandler?.registerRoutes(this.router);
    this.lightboxHandler.registerRoutes(this.router);
    this.lightboxReadingHandler.registerRoutes(this.router);
    this.lightboxPassageHandler.registerRoutes(this.router);
    this.lightboxBoardsHandler.registerRoutes(this.router);
    this.router.register(MessageType.WORKSHOP_DISMISS_ERROR, async () => {
      this.resultCache.error = undefined;
    });

    this.flushCachedResults();
  }

  async handleMessage(message: WebviewToExtensionMessage): Promise<void> {
    try {
      // Route message to registered handler
      await this.router.route(message);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[MessageHandler] ✗ Error routing ${message.type} from ${message.source}: ${details}`
      );
      this.sendError(
        'unknown',
        'Error processing request',
        details
      );
    }
  }

  /**
   * The Workshop tab became visible or hidden. Host-only, never a route: the
   * panel provider says so, and Selected Text's watch pushes the current
   * selection only to a visible tab (ADR 2026-11-14 D14).
   */
  setWorkshopSurfaceVisible(visible: boolean): void {
    this.workshopHandler?.setSurfaceVisible(visible);
  }

  /**
   * Board a Lightbox source the host already owns (PR #152 F-01): an editor
   * command that took `ticket` from the shared LightboxService when the
   * writer chose the source. Host-only, never a route, so no webview message
   * can name a ticket.
   */
  async seedLightboxSource(payload: LightboxSetSourcePayload, ticket: LightboxSourceTicket): Promise<void> {
    try {
      await this.lightboxHandler.seedSource(payload, ticket);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MessageHandler] ✗ Error seeding a Lightbox source: ${details}`);
      this.sendError('unknown', 'Error processing request', details);
    }
  }

  // Helper methods for centralized token tracking and status messages

  private sendStatus(message: string, tickerMessage?: string): void {
    const statusMessage: StatusMessage = {
      type: MessageType.STATUS,
      source: 'extension.handler',
      payload: {
        message,
        tickerMessage
      },
      timestamp: Date.now()
    };
    this.resultCache.status = { ...statusMessage };
    void this.postMessage(statusMessage);
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.handler',
      payload: {
        source,
        message,
        details
      },
      timestamp: Date.now()
    };
    this.resultCache.error = { ...errorMessage };
    this.resultCache.analysis = undefined;
    this.resultCache.dictionary = undefined;
    this.resultCache.context = undefined;
    void this.postMessage(errorMessage);
    this.outputChannel.appendLine(`[MessageHandler] ERROR [${source}]: ${message}${details ? ` - ${details}` : ''}`);
  }

  private postWindowTokenUsage(): void {
    const message: TokenUsageUpdateMessage = {
      type: MessageType.TOKEN_USAGE_UPDATE,
      source: 'extension.handler',
      payload: this.services.aiResourceManager.windowTokenUsage(),
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private sendSearchStatus(message: string, progress?: { current: number; total: number }): void {
    try {
      const status: StatusMessage = {
        type: MessageType.STATUS,
        source: 'extension.search',
        payload: { message, progress },
        timestamp: Date.now()
      };
      void this.postMessage(status);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MessageHandler] Failed to post search status: ${msg}`);
    }
  }

  private sendDictionaryStatus(message: string, progress?: { current: number; total: number }, tickerMessage?: string): void {
    try {
      const status: StatusMessage = {
        type: MessageType.STATUS,
        source: 'extension.dictionary',
        payload: { message, progress, tickerMessage },
        timestamp: Date.now()
      };
      void this.postMessage(status);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(`[MessageHandler] Failed to post dictionary status: ${msg}`);
    }
  }

  private async refreshServiceConfigurationAfterSecretChange(): Promise<void> {
    this.outputChannel.appendLine('[MessageHandler] API key changed, refreshing AI services');
    const clearTransientApiKeyWarning = await this.hasApiKeyForSecretRefresh();
    await this.refreshServiceConfiguration({ clearTransientApiKeyWarning });
  }

  private async hasApiKeyForSecretRefresh(): Promise<boolean> {
    try {
      return !!(await this.services.secretsService.getApiKey());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[MessageHandler] Failed to inspect API key before service refresh: ${message}`
      );
      return false;
    }
  }

  private async refreshServiceConfiguration(options: { clearTransientApiKeyWarning?: boolean } = {}): Promise<void> {
    const refreshSteps = [
      // Through the extension-lifetime owner, so one key change is one rebuild however many surfaces hear it (PR #171 F-01).
      { name: 'AI resource manager', refresh: () => this.services.aiResourceRefresh.refreshKey() },
      { name: 'assistant tool service', refresh: () => this.services.assistantToolService.refreshConfiguration() },
      { name: 'dictionary service', refresh: () => this.services.dictionaryService.refreshConfiguration() },
      { name: 'context assistant service', refresh: () => this.services.contextAssistantService.refreshConfiguration() }
    ] as const;

    this.outputChannel.appendLine('[MessageHandler] Service configuration refresh started');

    // Keep these sequential so a failed foundational refresh leaves a clear
    // skip list instead of four concurrent failures with ambiguous ownership.
    for (const [index, step] of refreshSteps.entries()) {
      try {
        await step.refresh();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.outputChannel.appendLine(
          `[MessageHandler] Service configuration refresh failed at ${step.name}: ${message}`
        );

        const skippedSteps = refreshSteps.slice(index + 1).map(({ name }) => name);
        if (skippedSteps.length > 0) {
          this.outputChannel.appendLine(
            `[MessageHandler] Service configuration refresh skipped: ${skippedSteps.join(', ')}`
          );
        }
        this.sendStatus(
          'AI service refresh partially failed. Some tools may need a reload.',
          `${step.name}: ${message}`
        );
        if (options.clearTransientApiKeyWarning) {
          this.postClearTransientApiKeyWarning();
        }
        return;
      }
    }

    this.outputChannel.appendLine(
      `[MessageHandler] Service configuration refresh completed: ${refreshSteps.map(({ name }) => name).join(', ')}`
    );

    if (options.clearTransientApiKeyWarning) {
      this.postClearTransientApiKeyWarning();
    }
  }

  private async refreshModelSelections(): Promise<void> {
    try {
      await this.services.aiResourceManager.refreshModelSelections();
      this.outputChannel.appendLine(
        '[MessageHandler] Model selections hot-swapped; retained conversations preserved'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[MessageHandler] Model hot-swap failed: ${message}`
      );
      this.sendStatus('Model change failed. The previous model remains active.', message);
    }
  }

  private postClearTransientApiKeyWarning(): void {
    void this.postMessage({
      type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
      source: 'extension.handler',
      payload: {},
      timestamp: Date.now()
    });
  }

  /**
   * React to a host configuration change. The shell owns the `vscode`
   * `onDidChangeConfiguration` registration and calls this with a vscode-free
   * `affects(section)` predicate (bound to `event.affectsConfiguration`), so all
   * the broadcast logic stays here without importing `vscode`.
   */
  handleConfigurationChange(affects: (section: string) => boolean): void {
    // Log all proseMinion config changes for debugging
    if (affects('proseMinion')) {
      this.outputChannel.appendLine('[ConfigWatcher] Config change detected');
    }

    const workshopBehaviorKey = `${WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.section}.` +
      WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.key;
    const workshopWriterProfileKey = `${WORKSHOP_WRITER_PROFILE_SETTING.section}.` +
      WORKSHOP_WRITER_PROFILE_SETTING.key;
    const workshopWebResearchKey = `${WORKSHOP_WEB_RESEARCH_SETTING.section}.` +
      WORKSHOP_WEB_RESEARCH_SETTING.key;
    const workshopProjectMemoryKey = `${WORKSHOP_PROJECT_MEMORY_SETTING.section}.` +
      WORKSHOP_PROJECT_MEMORY_SETTING.key;
    const workshopFileEditsKey = `${WORKSHOP_FILE_EDITS_SETTING.section}.${WORKSHOP_FILE_EDITS_SETTING.key}`;
    // Persona reactions (ADR 2026-11-07 Q8): the prompt's permission rides only while they are on.
    const workshopReactionsKey = `${WORKSHOP_PERSONA_REACTIONS_SETTING.section}.${WORKSHOP_PERSONA_REACTIONS_SETTING.key}`;
    // How readily personas suggest notes picks the proposals prompt, so a change rebuilds the persona prompts.
    const workshopMemorySuggestionsKey = `${WORKSHOP_MEMORY_SUGGESTIONS_SETTING.section}.${WORKSHOP_MEMORY_SUGGESTIONS_SETTING.key}`;
    // Each optional instruction set picks its files or its one line (ADR 2026-12-09 D8).
    const workshopOptionalInstructionsAffected = WORKSHOP_OPTIONAL_INSTRUCTIONS.some((entry) =>
      affects(`${WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_SECTION}.${workshopOptionalInstructionKey(entry.id)}`));
    if (affects(workshopBehaviorKey) || affects(workshopWriterProfileKey) || affects(workshopWebResearchKey)
      || affects(workshopProjectMemoryKey) || affects(workshopFileEditsKey) || affects(workshopReactionsKey)
      || affects(workshopMemorySuggestionsKey) || workshopOptionalInstructionsAffected) {
      void this.workshopHandler?.syncConversationSettingsFromSettings();
    }
    // The helper's memory drafts (ADR 2026-11-05 D5.7): the sheet hears the switch, and off asks for nothing.
    // The old key too: until the rename's copy lands, it can still decide (PR #399 review).
    if (affects(`${WORKSHOP_HELPER_DRAFTS_SETTING.section}.${WORKSHOP_HELPER_DRAFTS_SETTING.key}`)
      || affects(`${WORKSHOP_HELPER_DRAFTS_SETTING.section}.${WORKSHOP_HELPER_DRAFTS_LEGACY_KEY}`)) {
      void this.postMessage(workshopHelperDraftsSettingMessage(this.platform.settings));
    }
    // The start-of-conversation list size (ADR 2026-11-17 D9): the tab hears it; no prompt or frame is rebuilt.
    if (affects(`${WORKSHOP_MEMORY_LIST_SIZE_SETTING.section}.${WORKSHOP_MEMORY_LIST_SIZE_SETTING.key}`)) {
      void this.postMessage(workshopMemoryListSizeSettingMessage(this.platform.settings));
    }

    // Automatic report saving (ADR 2026-12-15 D4a): the sidebar says so while it is off.
    if (affects(`${SAVED_REPORTS_SETTING.section}.${SAVED_REPORTS_SETTING.key}`)) {
      this.savedReportsHandler?.savingChanged();
      this.workshopHandler?.reportSavingChanged();
    }

    if (affects(`proseMinion.${MODEL_RUN_PREFERENCES_KEY}`)) {
      this.workshopHandler?.refreshModelState();
      // A confirmed Lightbox model message makes the board reprice its visible press.
      if (this.uiActions.surface === 'lightbox') {
        void this.configurationHandler.sendModelData().catch(this.logBroadcastError('Lightbox model preferences'));
      }
    }

    // Only refresh service if model configs changed
    if (this.MODEL_KEYS.some(key => affects(key))) {
      this.outputChannel.appendLine('[ConfigWatcher] Model config changed, hot-swapping selection');
      void this.refreshModelSelections();
      if (affects('proseMinion.assistantModel')) this.workshopHandler?.refreshModelState();

      // Send MODEL_DATA if this change came from external source (VS Code Settings UI)
      // handleSetModelSelection will send it for webview changes (with echo prevention)
      const shouldBroadcast = this.shouldBroadcastModelSettings(affects);
      if (shouldBroadcast) {
        this.outputChannel.appendLine('[ConfigWatcher] Model settings changed externally, sending MODEL_DATA after delay');
        // Wait for VSCode's async config system to finish writing (same delay as handleSetModelSelection)
        void (async () => {
          await new Promise(resolve => setTimeout(resolve, 50));
          await this.configurationHandler.sendModelData();
        })().catch(this.logBroadcastError('delayed sendModelData'));
      } else {
        this.outputChannel.appendLine('[ConfigWatcher] Model settings changed from webview, skipping MODEL_DATA (echo prevention)');
      }
    }

    // Send MODEL_DATA for UI setting changes (not model changes)
    // AND only if not webview-originated (prevent echo-back)
    if (this.shouldBroadcastUISettings(affects)) {
      this.outputChannel.appendLine('[ConfigWatcher] UI settings changed, sending MODEL_DATA');
      void this.configurationHandler.sendModelData().catch(this.logBroadcastError('sendModelData'));
    }

    // Send SETTINGS_DATA when any settings change (from VS Code settings panel)
    // This ensures Settings Overlay reflects changes made outside the webview
    if (affects('proseMinion.readAloud')) { this.metricsHandler.readAloudSettingsChanged(); this.workshopHandler?.readAloudSettingsChanged(); }
    const shouldBroadcastGeneral = this.shouldBroadcastGeneralSettings(affects);
    const shouldBroadcastWordSearch = this.shouldBroadcastWordSearchSettings(affects);
    const shouldBroadcastWordFreq = this.shouldBroadcastWordFrequencySettings(affects);
    const shouldBroadcastContextPath = this.shouldBroadcastContextPathSettings(affects);
    const shouldBroadcastPublishing = this.shouldBroadcastPublishingSettings(affects);
    const shouldBroadcastTheme = this.shouldBroadcastThemeSettings(affects);

    if (shouldBroadcastGeneral || shouldBroadcastWordSearch || shouldBroadcastWordFreq ||
        shouldBroadcastContextPath || shouldBroadcastPublishing || shouldBroadcastTheme) {
      this.outputChannel.appendLine(
        `[ConfigWatcher] Broadcasting SETTINGS_DATA (general:${shouldBroadcastGeneral}, ` +
        `wordSearch:${shouldBroadcastWordSearch}, wordFreq:${shouldBroadcastWordFreq}, ` +
        `contextPath:${shouldBroadcastContextPath}, publishing:${shouldBroadcastPublishing}, ` +
        `theme:${shouldBroadcastTheme})`
      );
      void this.configurationHandler.handleRequestSettingsData({
        type: MessageType.REQUEST_SETTINGS_DATA,
        source: 'extension.config_watcher',
        payload: {},
        timestamp: Date.now()
      }).catch(this.logBroadcastError('handleRequestSettingsData'));
    } else if (affects('proseMinion')) {
      // Config change detected but not broadcast - log for debugging
      this.outputChannel.appendLine('[ConfigWatcher] Config change detected but not broadcasting (likely echo prevention)');
    }
  }

  /**
   * Returns a `.catch` handler that records a fire-and-forget config-broadcast
   * rejection to the Output channel — so a "settings changed but the webview
   * didn't update" is diagnosable instead of vanishing into a `void`.
   */
  private logBroadcastError(what: string): (err: unknown) => void {
    return (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.outputChannel.appendLine(`[ConfigWatcher] ${what} failed: ${msg}`);
    };
  }

  // Semantic helper methods for config change broadcasting
  private shouldBroadcastGeneralSettings(affects: (section: string) => boolean): boolean {
    return this.GENERAL_SETTINGS_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastWordSearchSettings(affects: (section: string) => boolean): boolean {
    return this.WORD_SEARCH_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastWordFrequencySettings(affects: (section: string) => boolean): boolean {
    return this.WORD_FREQUENCY_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastContextPathSettings(affects: (section: string) => boolean): boolean {
    return this.CONTEXT_PATH_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastModelSettings(affects: (section: string) => boolean): boolean {
    return this.MODEL_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastUISettings(affects: (section: string) => boolean): boolean {
    return this.UI_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastThemeSettings(affects: (section: string) => boolean): boolean {
    return this.THEME_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  private shouldBroadcastPublishingSettings(affects: (section: string) => boolean): boolean {
    return this.PUBLISHING_STANDARDS_KEYS.some(key =>
      affects(key) &&
      this.configurationHandler.shouldBroadcastConfigChange(key)
    );
  }

  // Expose flushing so the provider can replay cached results when the view becomes visible again
  flushCachedResults(): void {
    if (this.resultCache.status) {
      void this.postMessage(this.resultCache.status);
    }

    if (this.resultCache.analysis) {
      void this.postMessage(this.resultCache.analysis);
    }

    if (this.resultCache.metrics) {
      void this.postMessage(this.resultCache.metrics);
    }

    if (this.resultCache.search) {
      void this.postMessage(this.resultCache.search);
    }

    if (this.resultCache.categorySearch) {
      void this.postMessage(this.resultCache.categorySearch);
    }

    if (this.resultCache.context) {
      void this.postMessage(this.resultCache.context);
    }

    if (this.resultCache.dictionary) {
      void this.postMessage(this.resultCache.dictionary);
    }

    if (this.resultCache.error) {
      void this.postMessage(this.resultCache.error);
    }

    if (this.resultCache.tokenUsage) {
      void this.postMessage(this.resultCache.tokenUsage);
    }

    if (this.resultCache.workshopSession) {
      void this.postMessage(this.resultCache.workshopSession);
    }
  }

  private async postMessage(message: ExtensionToWebviewMessage): Promise<void> {
    // Spy on messages and update cache (orchestration concern, not domain concern)
    switch (message.type) {
      case MessageType.ANALYSIS_RESULT:
        this.resultCache.analysis = { ...message as AnalysisResultMessage };
        this.resultCache.error = undefined;
        break;
      case MessageType.DICTIONARY_RESULT:
        this.resultCache.dictionary = { ...message as DictionaryResultMessage };
        this.resultCache.error = undefined;
        break;
      case MessageType.CONTEXT_RESULT:
        this.resultCache.context = { ...message as ContextResultMessage };
        this.resultCache.error = undefined;
        break;
      case MessageType.METRICS_RESULT:
        this.resultCache.metrics = { ...message as MetricsResultMessage };
        break;
      case MessageType.SEARCH_RESULT:
        this.resultCache.search = { ...message as SearchResultMessage };
        break;
      case MessageType.CATEGORY_SEARCH_RESULT:
        this.resultCache.categorySearch = { ...message as CategorySearchResultMessage };
        break;
      case MessageType.STATUS:
        this.resultCache.status = { ...message as StatusMessage };
        break;
      case MessageType.TOKEN_USAGE_UPDATE:
        this.resultCache.tokenUsage = { ...message as TokenUsageUpdateMessage };
        break;
      case MessageType.WORKSHOP_SESSION_STATE:
        this.resultCache.workshopSession = { ...message as WorkshopSessionStateMessage };
        this.clearCachedWorkshopError();
        break;
      case MessageType.ERROR:
        const error = message as ErrorMessage;
        this.resultCache.error = { ...error };

        // Clear only the relevant domain cache based on envelope source
        // This ensures domain independence - dictionary error shouldn't clear analysis results
        if (error.source === 'extension.analysis') {
          this.resultCache.analysis = undefined;
        } else if (error.source === 'extension.dictionary') {
          this.resultCache.dictionary = undefined;
        } else if (error.source === 'extension.context') {
          this.resultCache.context = undefined;
        }
        // Metrics/Search don't cache results, so no clearing needed
        break;
    }

    // Log outgoing message
    this.outputChannel.appendLine(
      `[MessageHandler] → ${message.type} to webview (source: ${message.source})`
    );

    try {
      await this.transport(message);
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[MessageHandler] ✗ Failed to post ${message.type}: ${messageText}`
      );
    }
  }

  private clearCachedWorkshopError(): void {
    const source = this.resultCache.error?.payload.source;
    if (typeof source === 'string' && source.startsWith('workshop')) {
      this.resultCache.error = undefined;
    }
  }

  dispose(): void {
    // Release ONLY this instance's registrations on the shared services. Two
    // webviews (sidebar + Workshop panel) run MessageHandlers over the same
    // CoreServices bundle, so service-wide teardown here would blind the
    // surviving surface. Service lifecycle belongs to the composition root
    // (extension.ts); the config-change watcher is owned by the shell.
    try {
      this.disposeModelCapabilitiesListener?.();
      this.disposeCatalogListener?.();
      this.disposeTokenUsageListener();
      this.disposeProcessedUsageResetListener();
      this.disposeDictionaryStatusListener();
      this.dictionaryHandler.dispose();
      this.disposeSearchStatusListener();
      this.playback?.dispose();
      this.searchHandler.dispose();
      this.metricsHandler.dispose();
      this.uiHandler.dispose();
      this.analysisHandler.dispose();
      this.savedReportsHandler?.dispose();
      this.workshopHandler?.dispose();
      this.lightboxReadingHandler.dispose();
    } catch {
      // noop
    }
    // Drop the Lightbox outcome subscription so a closed panel's handler never
    // posts a board; the shared service keeps serving the replacement panel.
    try {
      this.lightboxHandler.dispose();
      this.lightboxBoardsHandler.dispose();
    } catch {
      // noop
    }
    // Drop the balance refresh listener so a disposed handler can't post after
    // teardown. The service's timer keeps running for other surfaces.
    try {
      this.disposeBalanceListener();
    } catch {
      // noop
    }
    // Drop the secret-change listener so a disposed handler can't trigger a
    // service refresh after teardown.
    try {
      this.disposeSecretListener();
    } catch {
      // noop
    }
  }
}
