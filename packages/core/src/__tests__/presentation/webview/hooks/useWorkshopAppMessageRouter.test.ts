import {
  buildWorkshopAppMessageRoutes,
  WorkshopAppMessageRouterDeps
} from '@hooks/useWorkshopAppMessageRouter';
import { buildFullTabChromeRoutes } from '@hooks/fulltab/useFullTabChrome';
import { MessageType, WorkshopWidgetActionResultMessage } from '@messages';

const makeDeps = (): WorkshopAppMessageRouterDeps => ({
  workshopRoom: {
    handleSessionState: jest.fn(),
    handleTurn: jest.fn(),
    handleComposerDraftRestored: jest.fn(),
    handleContextCatalog: jest.fn(),
    handleContextAttachmentContent: jest.fn(),
    handleContextSearchResults: jest.fn(),
    handleStreamStarted: jest.fn(),
    handleStreamChunk: jest.fn(),
    handleStreamComplete: jest.fn()
  } as never,
  sessionDraft: { handleDraftResult: jest.fn() } as never,
  workshopSessions: {
    handleSessionsData: jest.fn(),
    handleSessionActionResult: jest.fn(),
    handleSessionSaveStatus: jest.fn(),
    handleSessionContextScan: jest.fn(),
    handleSessionRecoveryNotice: jest.fn()
  } as never,
  highlightPrompts: { handleSessionState: jest.fn() },
  sentAttachments: { receive: jest.fn() },
  readIn: {
    handleReadInResourceContent: jest.fn()
  } as never,
  reactions: { handleSessionState: jest.fn(), noteLiveTurn: jest.fn() },
  bookmarks: {
    handleSessionState: jest.fn(),
    handleTurnPreview: jest.fn()
  } as never,
  bookmarkBrowser: {
    handleSessionState: jest.fn(),
    handleBookmarkPage: jest.fn(),
    handleLiveBookmarks: jest.fn(),
    handleSavedTurnPreview: jest.fn()
  },
  projectMemory: {
    handleWriteResult: jest.fn(),
    handleEditData: jest.fn(),
    handleEstimateResult: jest.fn(),
    handleTurnPreview: jest.fn(),
    handleMemoryDraftResult: jest.fn(),
    handleMemoryDraftsSetting: jest.fn()
  },
  memoryManager: {
    handleListing: jest.fn(),
    handleManagerResult: jest.fn(),
    noteWriteResult: jest.fn(),
    noteEditData: jest.fn(),
    noteSessionState: jest.fn()
  },
  pinnedContext: { handlePinnedContext: jest.fn() },
  widgetHost: {
    handleWidgetConfigData: jest.fn(),
    handleWidgetConfigRestored: jest.fn(),
    handleSessionState: jest.fn()
  } as never,
  gesturePlayground: {
    handleWidgetMenuResult: jest.fn(),
    handleWidgetGenerationProgress: jest.fn(),
    handleWidgetActionResult: jest.fn()
  } as never,
  lexicalGravity: {
    handleActionResult: jest.fn(),
    handleLensesData: jest.fn(),
    handlePreviewResult: jest.fn(),
    handleCandidates: jest.fn(),
    handleLensesSaved: jest.fn(),
    handleBuildSeed: jest.fn(),
    handleSeedClaimResult: jest.fn()
  } as never,
  lightboxTiles: {
    handleTileOffered: jest.fn(),
    handleSeedClaimResult: jest.fn(),
    handleTileStaged: jest.fn()
  } as never,
  selectedText: {
    handleSelectedTextOffered: jest.fn(),
    handleSeedClaimResult: jest.fn(),
    handleSelectedTextStaged: jest.fn(),
    handleSelectedTextCurrent: jest.fn()
  },
  creativeVariations: {
    handleGenerationProgress: jest.fn(),
    handleGenerationResult: jest.fn(),
    handleCommitResult: jest.fn()
  } as never,
  creativeVariationsAuthoring: {
    handleSubjectSelection: jest.fn()
  } as never,
  showVsTell: {
    handleGenerationProgress: jest.fn(),
    handleGenerationResult: jest.fn(),
    handleCommitResult: jest.fn()
  } as never,
  showVsTellAuthoring: {
    handleBeatSelection: jest.fn(),
    handlePassageSelection: jest.fn()
  } as never,
  standingDirectives: { handleActionResult: jest.fn() } as never,
  excerptVerify: { handleSelectionData: jest.fn() } as never,
  chrome: {
    modelsSettings: { handleModelData: jest.fn(), handleSettingsData: jest.fn() },
    tokenTracking: { handleTokenUsageUpdate: jest.fn() },
    accountBalance: { handleAccountBalanceData: jest.fn() },
    handleApiKeyStatus: jest.fn(),
    handleApiKeyConfigured: jest.fn(),
    themeSettings: { handleSettingsData: jest.fn() }
  },
  startupNotice: { handleStartupNoticeData: jest.fn() } as never,
  handleStatusMessage: jest.fn(),
  handleErrorMessage: jest.fn(),
  handleCopyResultSuccess: jest.fn(),
  handleSaveResultSuccess: jest.fn()
});

describe('buildWorkshopAppMessageRoutes', () => {
  it('binds widget config data to the generic host and action results to both features', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const configMessage = {
      type: MessageType.WORKSHOP_WIDGET_CONFIG_DATA,
      source: 'extension.workshop.widget',
      timestamp: 1,
      payload: { configId: 'wc-1', error: 'Unavailable.' }
    } as const;
    const actionMessage: WorkshopWidgetActionResultMessage = {
      type: MessageType.WORKSHOP_WIDGET_ACTION_RESULT,
      source: 'extension.workshop.lexical-gravity',
      timestamp: 2,
      payload: {
        action: 'remove-standing',
        requestToken: 'remove-1',
        widgetId: 'lexical-gravity',
        ok: true,
        removed: true
      }
    };

    routes[MessageType.WORKSHOP_WIDGET_CONFIG_DATA]!(configMessage as never);
    routes[MessageType.WORKSHOP_WIDGET_ACTION_RESULT]!(actionMessage);

    expect(deps.widgetHost.handleWidgetConfigData).toHaveBeenCalledWith(configMessage);
    expect(deps.gesturePlayground.handleWidgetActionResult).toHaveBeenCalledWith(actionMessage);
    expect(deps.creativeVariations.handleCommitResult).toHaveBeenCalledWith(actionMessage);
    expect(deps.showVsTell.handleCommitResult).toHaveBeenCalledWith(actionMessage);
    expect(deps.lexicalGravity.handleActionResult).toHaveBeenCalledWith(actionMessage);
    expect(deps.standingDirectives.handleActionResult).toHaveBeenCalledWith(actionMessage);
  });

  it('mirrors each session snapshot to the room, the bookmarks, the generic widget host and the memory manager', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const message = { type: MessageType.WORKSHOP_SESSION_STATE, payload: {} } as never;

    routes[MessageType.WORKSHOP_SESSION_STATE]!(message);

    expect(deps.workshopRoom.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.highlightPrompts.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.bookmarks.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.reactions.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.bookmarkBrowser.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.widgetHost.handleSessionState).toHaveBeenCalledWith(message);
    expect(deps.memoryManager.noteSessionState).toHaveBeenCalledWith(message);
  });

  it('gives a long room\'s earlier turns their page and each session snapshot, and takes neither without them (ADR 2026-11-17 D5)', () => {
    const earlierTurns = { handleEarlierTurns: jest.fn(), handleSessionState: jest.fn() };
    const routes = buildWorkshopAppMessageRoutes({ ...makeDeps(), earlierTurns });
    const page = { type: MessageType.WORKSHOP_EARLIER_TURNS, payload: {} } as never;
    const state = { type: MessageType.WORKSHOP_SESSION_STATE, payload: {} } as never;

    routes[MessageType.WORKSHOP_EARLIER_TURNS]!(page);
    routes[MessageType.WORKSHOP_SESSION_STATE]!(state);

    expect(earlierTurns.handleEarlierTurns).toHaveBeenCalledWith(page);
    expect(earlierTurns.handleSessionState).toHaveBeenCalledWith(state);
    expect(buildWorkshopAppMessageRoutes(makeDeps())[MessageType.WORKSHOP_EARLIER_TURNS]).toBeUndefined();
  });

  it('gives each session snapshot to the memory-suggestion level too, when the tab has it (Round Two item B)', () => {
    const memorySuggestions = { handleSessionState: jest.fn() };
    const message = { type: MessageType.WORKSHOP_SESSION_STATE, payload: { memorySuggestions: 'readily' } } as never;

    buildWorkshopAppMessageRoutes({ ...makeDeps(), memorySuggestions })[MessageType.WORKSHOP_SESSION_STATE]!(message);

    expect(memorySuggestions.handleSessionState).toHaveBeenCalledWith(message);
  });

  it('routes a turn preview to the bookmarks transport, and to the memory sheet a bookmark outside the window opened (Bookmark Recall Slice 3)', () => {
    const deps = makeDeps();
    const message = { type: MessageType.WORKSHOP_TURN_PREVIEW, payload: {} } as never;

    buildWorkshopAppMessageRoutes(deps)[MessageType.WORKSHOP_TURN_PREVIEW]!(message);

    expect(deps.bookmarks.handleTurnPreview).toHaveBeenCalledWith(message);
    expect(deps.projectMemory.handleTurnPreview).toHaveBeenCalledWith(message);
  });

  it('routes the helper\'s memory draft and its setting to the memory sheet (Helper Agent Slice 2)', () => {
    const deps = makeDeps();
    const message = { type: MessageType.WORKSHOP_MEMORY_DRAFT_RESULT, payload: {} } as never;

    buildWorkshopAppMessageRoutes(deps)[MessageType.WORKSHOP_MEMORY_DRAFT_RESULT]!(message);

    expect(deps.projectMemory.handleMemoryDraftResult).toHaveBeenCalledWith(message);
    const setting = { type: MessageType.WORKSHOP_HELPER_DRAFTS_SETTING, payload: { enabled: false } } as never;
    buildWorkshopAppMessageRoutes(deps)[MessageType.WORKSHOP_HELPER_DRAFTS_SETTING]!(setting);
    expect(deps.projectMemory.handleMemoryDraftsSetting).toHaveBeenCalledWith(setting);
  });

  it('tells the memory manager the list size changed, when the tab has that route (Round Two item C)', () => {
    const deps = makeDeps();
    expect(buildWorkshopAppMessageRoutes(deps)[MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING]).toBeUndefined();

    const noteListSizeSetting = jest.fn();
    const message = { type: MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING, payload: { size: 'larger' } } as never;
    buildWorkshopAppMessageRoutes({ ...deps, memoryManager: { ...deps.memoryManager, noteListSizeSetting } })[MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING]!(message);
    expect(noteListSizeSetting).toHaveBeenCalledWith(message);
  });

  it('routes the Bookmarks screen\'s three answers to its transport (Bookmark Recall Slice 2)', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const page = { type: MessageType.WORKSHOP_BOOKMARK_PAGE, payload: {} } as never;
    const live = { type: MessageType.WORKSHOP_LIVE_BOOKMARKS, payload: {} } as never;
    const preview = { type: MessageType.WORKSHOP_SAVED_TURN_PREVIEW, payload: {} } as never;

    routes[MessageType.WORKSHOP_BOOKMARK_PAGE]!(page);
    routes[MessageType.WORKSHOP_LIVE_BOOKMARKS]!(live);
    routes[MessageType.WORKSHOP_SAVED_TURN_PREVIEW]!(preview);

    expect(deps.bookmarkBrowser.handleBookmarkPage).toHaveBeenCalledWith(page);
    expect(deps.bookmarkBrowser.handleLiveBookmarks).toHaveBeenCalledWith(live);
    expect(deps.bookmarkBrowser.handleSavedTurnPreview).toHaveBeenCalledWith(preview);
  });

  it('routes Show vs. Tell progress and result to its transport and beat intake to its controller', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const progress = {
      type: MessageType.WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS,
      source: 'extension.workshop',
      timestamp: 1,
      payload: { widgetId: 'show-vs-tell', token: 't', workupId: 'w', phase: 'started' }
    } as const;
    const result = {
      type: MessageType.WORKSHOP_SHOW_VS_TELL_RESULT,
      source: 'extension.workshop',
      timestamp: 2,
      payload: { widgetId: 'show-vs-tell', token: 't', workupId: 'w', ok: false, error: 'x' }
    } as const;
    const selection = {
      type: MessageType.SELECTION_DATA,
      source: 'extension.ui',
      timestamp: 3,
      payload: { target: 'workshop_show_vs_tell_beat', content: 'A beat.' }
    } as const;

    routes[MessageType.WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS]!(progress as never);
    routes[MessageType.WORKSHOP_SHOW_VS_TELL_RESULT]!(result as never);
    routes[MessageType.SELECTION_DATA]!(selection as never);

    expect(deps.showVsTell.handleGenerationProgress).toHaveBeenCalledWith(progress);
    expect(deps.showVsTell.handleGenerationResult).toHaveBeenCalledWith(result);
    expect(deps.showVsTellAuthoring.handleBeatSelection).toHaveBeenCalledWith(selection);
    expect(deps.creativeVariationsAuthoring.handleSubjectSelection).not.toHaveBeenCalled();

    const passage = {
      ...selection,
      payload: { target: 'workshop_show_vs_tell_passage', content: 'A passage.' }
    } as const;
    routes[MessageType.SELECTION_DATA]!(passage as never);
    expect(deps.showVsTellAuthoring.handlePassageSelection).toHaveBeenCalledWith(passage);
    expect(deps.showVsTellAuthoring.handleBeatSelection).toHaveBeenCalledTimes(1);
  });

  it('routes consume-once checkpoint recovery notices to the session owner', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const message = {
      type: MessageType.WORKSHOP_SESSION_RECOVERY_NOTICE,
      source: 'extension.workshop',
      timestamp: 1,
      payload: {
        code: 'recovered-widget-lexical-gravity-v1',
        widgetId: 'lexical-gravity',
        configId: 'wc-1',
        message: 'Recovered.'
      }
    } as const;

    routes[MessageType.WORKSHOP_SESSION_RECOVERY_NOTICE]!(message as never);

    expect(deps.workshopSessions.handleSessionRecoveryNotice).toHaveBeenCalledWith(message);
  });

  it('routes rolled-back writer text to the room composer recovery handler', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const message = {
      type: MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED,
      source: 'extension.workshop',
      timestamp: 1,
      payload: { text: 'Try me again.' }
    } as const;

    routes[MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED]!(message as never);

    expect(deps.workshopRoom.handleComposerDraftRestored).toHaveBeenCalledWith(message);
  });

  it('routes a rewound widget message\'s released config to the widget host', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const message = {
      type: MessageType.WORKSHOP_WIDGET_CONFIG_RESTORED,
      source: 'extension.workshop',
      timestamp: 1,
      payload: { widgetConfigId: 'wc-2' }
    } as const;

    routes[MessageType.WORKSHOP_WIDGET_CONFIG_RESTORED]!(message as never);

    expect(deps.widgetHost.handleWidgetConfigRestored).toHaveBeenCalledWith(message);
  });

  it('routes successful key self-heal to the Workshop availability owner', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const message = {
      type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
      source: 'extension.handler',
      timestamp: 1,
      payload: {}
    } as const;

    routes[MessageType.CLEAR_TRANSIENT_API_KEY_WARNING]!(message as never);

    expect(deps.chrome.handleApiKeyConfigured).toHaveBeenCalledTimes(1);
  });

  it('serves every shared full-tab chrome route unshadowed by a Workshop route', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const chromeRoutes = buildFullTabChromeRoutes(deps.chrome);

    expect(Object.keys(chromeRoutes).length).toBeGreaterThan(0);
    for (const [type, handler] of Object.entries(chromeRoutes)) {
      // SETTINGS_DATA fans out to two owners (models and the palette, #80), so
      // its route is a fresh closure: prove it reaches both instead.
      if (type === MessageType.SETTINGS_DATA) continue;
      expect(routes[type as MessageType]).toBe(handler);
    }
    const settings = { type: MessageType.SETTINGS_DATA, payload: { settings: {} } };
    routes[MessageType.SETTINGS_DATA]!(settings as never);
    expect(deps.chrome.modelsSettings.handleSettingsData).toHaveBeenCalledWith(settings);
    expect(deps.chrome.themeSettings.handleSettingsData).toHaveBeenCalledWith(settings);
  });

  it('routes Creative generation and exact subject intake to their named owners', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const selection = {
      type: MessageType.SELECTION_DATA,
      source: 'extension.ui',
      timestamp: 1,
      payload: {
        target: 'workshop_creative_variations_subject',
        content: 'Selected passage.',
        sourceUri: 'file:///draft.md',
        relativePath: 'draft.md'
      }
    } as const;
    const progress = {
      type: MessageType.WORKSHOP_CREATIVE_VARIATIONS_GENERATION_PROGRESS,
      source: 'extension.workshop',
      timestamp: 2,
      payload: {
        widgetId: 'creative-variations',
        token: 'cv-1',
        workupId: 'cvw-1',
        phase: 'started',
        stage: 'requesting',
        outputCharacters: 0,
        estimatedOutputTokens: 0,
        outputTokenLimit: 45_000
      }
    } as const;

    routes[MessageType.SELECTION_DATA]!(selection as never);
    routes[MessageType.WORKSHOP_CREATIVE_VARIATIONS_GENERATION_PROGRESS]!(
      progress as never
    );

    expect(deps.creativeVariationsAuthoring.handleSubjectSelection)
      .toHaveBeenCalledWith(selection);
    expect(deps.excerptVerify.handleSelectionData).not.toHaveBeenCalled();
    expect(deps.creativeVariations.handleGenerationProgress).toHaveBeenCalledWith(progress);
  });

  it('routes each seed kind\'s claim result to its own receiver only (Lightbox Slice 4)', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const result = (kind: string) => ({
      type: MessageType.WORKSHOP_SEED_CLAIM_RESULT,
      source: 'extension.workshop',
      timestamp: 1,
      payload: { kind, deliveryId: `${kind}-1`, granted: true }
    });
    const lexical = deps.lexicalGravity.handleSeedClaimResult as jest.Mock;
    const tiles = deps.lightboxTiles.handleSeedClaimResult as jest.Mock;

    routes[MessageType.WORKSHOP_SEED_CLAIM_RESULT]!(result('lightbox-tile') as never);
    expect(tiles).toHaveBeenCalledTimes(1);
    expect(lexical).not.toHaveBeenCalled();
    routes[MessageType.WORKSHOP_SEED_CLAIM_RESULT]!(result('lexical-gravity-build') as never);
    expect(lexical).toHaveBeenCalledTimes(1);
    expect(tiles).toHaveBeenCalledTimes(1);
    // A kind nobody receives reaches nobody, including a prototype key.
    routes[MessageType.WORKSHOP_SEED_CLAIM_RESULT]!(result('toString') as never);
    routes[MessageType.WORKSHOP_SEED_CLAIM_RESULT]!(result('another-kind') as never);
    expect(lexical).toHaveBeenCalledTimes(1);
    expect(tiles).toHaveBeenCalledTimes(1);

    expect(routes[MessageType.WORKSHOP_LIGHTBOX_TILE_OFFERED]).toBe(deps.lightboxTiles.handleTileOffered);
    expect(routes[MessageType.WORKSHOP_LIGHTBOX_TILE_STAGED]).toBe(deps.lightboxTiles.handleTileStaged);

    // Selected Text's claim result reaches its own receiver only (ADR 2026-11-14 D12).
    const selection = deps.selectedText.handleSeedClaimResult as jest.Mock;
    routes[MessageType.WORKSHOP_SEED_CLAIM_RESULT]!(result('selected-text') as never);
    expect(selection).toHaveBeenCalledTimes(1);
    expect(lexical).toHaveBeenCalledTimes(1);
    expect(tiles).toHaveBeenCalledTimes(1);
    expect(routes[MessageType.WORKSHOP_SELECTED_TEXT_OFFERED]).toBe(deps.selectedText.handleSelectedTextOffered);
    expect(routes[MessageType.WORKSHOP_SELECTED_TEXT_STAGED]).toBe(deps.selectedText.handleSelectedTextStaged);
    expect(routes[MessageType.WORKSHOP_SELECTED_TEXT_CURRENT]).toBe(deps.selectedText.handleSelectedTextCurrent);
  });

  it('hands Slice 3\'s write answers and edit data to both memory hooks, and the manager its own answers (Slice 4b)', () => {
    const deps = makeDeps();
    const routes = buildWorkshopAppMessageRoutes(deps);
    const write = { type: MessageType.WORKSHOP_MEMORY_WRITE_RESULT, payload: { requestId: 'r', ok: true } } as never;
    const edit = { type: MessageType.WORKSHOP_MEMORY_EDIT_DATA, payload: { requestId: 'e', memoryId: 'mem-7f3c21' } } as never;
    routes[MessageType.WORKSHOP_MEMORY_WRITE_RESULT]?.(write);
    routes[MessageType.WORKSHOP_MEMORY_EDIT_DATA]?.(edit);
    expect(deps.projectMemory.handleWriteResult).toHaveBeenCalledWith(write);
    expect(deps.memoryManager.noteWriteResult).toHaveBeenCalledWith(write);
    expect(deps.projectMemory.handleEditData).toHaveBeenCalledWith(edit);
    expect(deps.memoryManager.noteEditData).toHaveBeenCalledWith(edit);
    expect(routes[MessageType.WORKSHOP_MEMORY_LISTING]).toBe(deps.memoryManager.handleListing);
    expect(routes[MessageType.WORKSHOP_MEMORY_MANAGER_RESULT]).toBe(deps.memoryManager.handleManagerResult);
    // Pinned Context Slice 3: the tab's list answers reach its hook.
    expect(routes[MessageType.WORKSHOP_PINNED_CONTEXT]).toBe(deps.pinnedContext.handlePinnedContext);
  });
});
