import type { InferenceCallEvidence } from '@messages';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { MessageHandler } from '@/application/handlers/MessageHandler';
import { ConfigurationHandler } from '@/application/handlers/domain/ConfigurationHandler';
import { CoreServices } from '@/application/handlers/MessageHandlerContracts';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import {
  WorkshopRoomDeliveryService
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import { RunWorkshopToolSidePass } from '@/application/services/workshop/RunWorkshopToolSidePass';
import { WorkshopPersonaCapabilityFactory } from '@/application/services/workshop/WorkshopPersonaCapability';
import { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import {
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  ExtensionToWebviewMessage,
  MessageType,
  TokenUsageTotals,
  WebviewToExtensionMessage
} from '@messages';
import {
  LogSink,
  NO_FILE_WATCHER,
  Platform,
  SecretStore
} from '@/platform';
import {
  createFakeDocumentEditor,
  createFakeEditorContext,
  createFakeFileSystem,
  createFakeIssueAnnotator,
  createFakeGlobalState,
  createFakeSettings,
  createFakeShellService,
  createFakeWorkspace
} from '../../mocks/platform';
import { UNLISTED_GROUP_FILES } from '@/__tests__/mocks/configuredGroupFiles';

type TokenUsageCallback = (usage: TokenUsageTotals | undefined) => void;
const flushQueuedWork = (): Promise<void> =>
  new Promise(resolve => setImmediate(resolve));

interface TestAssembly {
  services: CoreServices;
  platform: Platform;
  log: LogSink;
  scheduleRefresh: jest.Mock;
  getBalances: jest.Mock;
  accountAddRefreshListener: jest.Mock;
  disposeBalanceListener: jest.Mock;
  disposeSecretListener: jest.Mock;
  secretOnDidChange: jest.Mock;
  accountDispose: jest.Mock;
  categoryAddStatusListener: jest.Mock;
  disposeCategoryStatusListener: jest.Mock;
  disposeDictionaryStatusListener: jest.Mock;
  dictionaryHistoryOnDidChange: jest.Mock;
  disposeDictionaryHistoryListener: jest.Mock;
  lightboxAddOutcomeListener: jest.Mock;
  disposeLightboxOutcomeListener: jest.Mock;
  /** Fan a token-usage event out to every LIVE registration (real Set). */
  emitTokenUsage: (usage: TokenUsageTotals, call?: InferenceCallEvidence) => void;
  tokenUsageListenerCount: () => number;
}

function createTestAssembly(): TestAssembly {
  // A REAL listener set (not a single captured slot): the fakes must be able
  // to distinguish handler A's registration from handler B's, or the
  // dispose-blinds-the-survivor regression is structurally untestable
  // (PR #67 review #2, Cal).
  const usageManager = new AIResourceManager({} as never, {} as never, {} as never, {} as never);
  let tokenUsageListenerCount = 0;

  const log: LogSink = {
    appendLine: jest.fn(),
    show: jest.fn(),
    clear: jest.fn()
  };
  const secretStore: SecretStore = {
    get: jest.fn().mockResolvedValue(undefined),
    store: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    onDidChange: jest.fn(() => ({ dispose: jest.fn() }))
  };
  const platform: Platform = {
    log,
    secrets: secretStore,
    settings: createFakeSettings(),
    globalState: createFakeGlobalState(),
    fileSystem: createFakeFileSystem(),
    fileWatcher: NO_FILE_WATCHER,
    workspace: createFakeWorkspace(),
    shell: createFakeShellService(),
    editor: createFakeEditorContext(),
    documents: createFakeDocumentEditor(),
    annotations: createFakeIssueAnnotator(),
    craftAnnotations: createFakeIssueAnnotator(),
    fileHistory: {
      log: async () => ({ kind: 'unavailable', reason: 'no-git' }),
      show: async () => ({ kind: 'unavailable', reason: 'no-git' }),
      size: async () => ({ kind: 'unavailable', reason: 'no-git' })
    }
  };

  const scheduleRefresh = jest.fn();
  const getBalances = jest.fn().mockResolvedValue({
    openrouter: { status: 'no_key', creditsStatus: 'no_key' },
    fetchedAt: 123
  });
  const disposeBalanceListener = jest.fn();
  const accountAddRefreshListener = jest.fn(() => disposeBalanceListener);
  const disposeSecretListener = jest.fn();
  const secretOnDidChange = jest.fn(() => ({ dispose: disposeSecretListener }));
  const accountDispose = jest.fn();
  const categoryAddStatusListener = jest.fn(() => disposeCategoryStatusListener);
  const disposeCategoryStatusListener = jest.fn();
  const disposeDictionaryStatusListener = jest.fn();
  const disposeDictionaryHistoryListener = jest.fn();
  const dictionaryHistoryOnDidChange = jest.fn(() => disposeDictionaryHistoryListener);
  const disposeLightboxOutcomeListener = jest.fn();
  const lightboxAddOutcomeListener = jest.fn(() => disposeLightboxOutcomeListener);
  const assistantToolService = {
    // Registered twice per handler: AnalysisHandler + WorkshopRoomHandler.
    addStatusListener: jest.fn(() => jest.fn()),
    getConversationCacheEstimate: jest.fn(),
    getConversationContextBudget: jest.fn(),
    getConversationContextSources: jest.fn().mockReturnValue([]),
    measureWorkshopConversation: jest.fn(),
    refreshConfiguration: jest.fn().mockResolvedValue(undefined)
  } as unknown as AssistantToolService;
  const workshopSessionService = new WorkshopSessionService();

  const services = {
    assistantToolService,
    dictionaryService: {
      addStatusListener: jest.fn(() => disposeDictionaryStatusListener),
      refreshConfiguration: jest.fn().mockResolvedValue(undefined)
    },
    dictionaryHistoryStore: {
      onDidChange: dictionaryHistoryOnDidChange
    },
    contextAssistantService: {
      refreshConfiguration: jest.fn().mockResolvedValue(undefined)
    },
    proseStatsService: {},
    styleFlagsService: {},
    wordFrequencyService: {},
    wordSearchService: {},
    standardsService: {
      getGenres: jest.fn().mockResolvedValue([])
    },
    aiResourceManager: {
      windowTokenUsage: () => usageManager.windowTokenUsage(),
      addTokenUsageListener: jest.fn((callback: TokenUsageCallback) => {
        const unsubscribe = usageManager.addTokenUsageListener(callback);
        tokenUsageListenerCount++;
        return () => {
          unsubscribe();
          tokenUsageListenerCount--;
        };
      }),
      addTokenUsageResetListener: (listener: () => void) => usageManager.addTokenUsageResetListener(listener),
      resetTokenUsage: () => usageManager.resetTokenUsage(),
      refreshModelSelections: jest.fn().mockResolvedValue(undefined),
      refreshConfiguration: jest.fn().mockResolvedValue(undefined)
    },
    aiResourceRefresh: {
      refreshKey: jest.fn().mockResolvedValue(undefined)
    },
    secretsService: {
      getApiKey: jest.fn().mockResolvedValue(undefined),
      setApiKey: jest.fn().mockResolvedValue(undefined),
      deleteApiKey: jest.fn().mockResolvedValue(undefined),
      onDidChange: secretOnDidChange
    },
    textSourceResolver: {},
    categorySearchService: {
      addStatusListener: categoryAddStatusListener
    },
    accountBalanceService: {
      getBalances,
      scheduleRefresh,
      addRefreshListener: accountAddRefreshListener,
      dispose: accountDispose
    },
    // Real aggregate on purpose: it is pure/dependency-free, and using it makes
    // the reload-safety test below exercise true session behavior.
    workshopSessionService,
    workshopRoomDeliveryService: new WorkshopRoomDeliveryService(workshopSessionService),
    workshopPersonaCapabilityFactory: {
      create: jest.fn(() => ({ catalog: 'workshopPersona' }))
    } as unknown as WorkshopPersonaCapabilityFactory,
    workshopToolSidePass: { run: jest.fn() } as unknown as RunWorkshopToolSidePass,
    workshopContextIntakeService: new WorkshopContextIntakeService(
      {
        createProvider: jest.fn().mockResolvedValue({
          listResources: () => [],
          loadResources: async () => []
        })
      } as never,
      platform.fileSystem,
      platform.workspace,
      UNLISTED_GROUP_FILES
    ),
    workshopConversationSettingsService: {
      applyFromWebview: jest.fn().mockResolvedValue({ changed: false, deferred: false }),
      syncFromSettings: jest.fn().mockResolvedValue({ changed: false, deferred: false }),
      flushDeferredSettingsSync: jest.fn().mockResolvedValue({ changed: false, deferred: false }),
      getWriterProfile: jest.fn().mockReturnValue(DEFAULT_WORKSHOP_WRITER_PROFILE),
      getWebResearch: jest.fn().mockReturnValue({ enabled: false }),
      getProjectMemoryMode: jest.fn().mockReturnValue('off'),
      memorySuggestionLevel: jest.fn().mockReturnValue('sparingly'),
      optionalInstructions: jest.fn().mockReturnValue({ drawings: true }),
      getFileEditsMode: jest.fn().mockReturnValue('ask'),
      nextPromptOpen: jest.fn().mockReturnValue(true)
    },
    workshopSessionTimeService: new WorkshopSessionTimeService({
      now: () => new Date('2026-07-23T14:00:00.000Z'),
      timezone: 'America/Chicago'
    }),
    workshopSessionPersistenceCoordinator: {
      availability: jest.fn().mockReturnValue({
        available: true,
        rootPath: '/workspace',
        sessionsDirectory: '/workspace/prose-minion/sessions',
        currentPath: '/workspace/prose-minion/sessions/current.json'
      }),
      getDegradedConversationKeys: jest.fn().mockReturnValue([]),
      getDegradedConversations: jest.fn().mockReturnValue([]),
      isCurrentCheckpointProtected: jest.fn().mockReturnValue(false),
      getCurrentCheckpointError: jest.fn().mockReturnValue(undefined),
      isSessionOperationPending: jest.fn().mockReturnValue(false),
      openRoomIdentity: jest.fn(() => ({ sessionId: 'assembly-room', title: 'Assembly room' })),
      roomDescription: jest.fn(() => undefined),
      openRoomInstance: jest.fn(() => 1),
      onRoomReplaced: jest.fn(() => () => undefined),
      addSessionSaveStatusListener: jest.fn().mockReturnValue(() => undefined),
      waitForSessionOperations: jest.fn().mockResolvedValue(undefined),
    refreshNamedSession: jest.fn(async (afterLoad?: (changed: boolean) => Promise<void>) => { await afterLoad?.(false); return false; }),
      markDirty: jest.fn(),
      flush: jest.fn().mockResolvedValue(undefined),
      initialize: jest.fn().mockResolvedValue({
        restored: false,
        degradedConversationKeys: []
      }),
      resetSession: jest.fn().mockResolvedValue(undefined)
    },
    workshopTranscriptExportService: { export: jest.fn() },
    lightboxService: {
      currentBoard: jest.fn().mockReturnValue(undefined),
      currentRereadTarget: jest.fn().mockReturnValue(undefined),
      buildBoard: jest.fn(),
      beginSourceRequest: jest.fn(() => ({ sequence: 1 })),
      refuseSource: jest.fn(),
      addOutcomeListener: lightboxAddOutcomeListener,
      currentOutcome: jest.fn().mockReturnValue({ board: null, refusal: null }),
      dismissRefusal: jest.fn()
    }
  } as unknown as CoreServices;

  return {
    services,
    platform,
    log,
    scheduleRefresh,
    getBalances,
    accountAddRefreshListener,
    disposeBalanceListener,
    accountDispose,
    disposeSecretListener,
    secretOnDidChange,
    categoryAddStatusListener,
    disposeCategoryStatusListener,
    disposeDictionaryStatusListener,
    dictionaryHistoryOnDidChange,
    disposeDictionaryHistoryListener,
    lightboxAddOutcomeListener,
    disposeLightboxOutcomeListener,
    emitTokenUsage: usageManager.recordTokenUsage,
    tokenUsageListenerCount: () => tokenUsageListenerCount
  };
}

function createHandler(
  assembly: TestAssembly,
  postMessage: jest.Mock
): MessageHandler {
  return new MessageHandler(
    assembly.services,
    postMessage as (message: ExtensionToWebviewMessage) => PromiseLike<unknown>,
    assembly.platform,
    assembly.log
  );
}

describe('MessageHandler assembly', () => {
  it('constructs entirely from injected services and routes account requests', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    await handler.handleMessage({
      type: MessageType.REQUEST_ACCOUNT_BALANCE,
      source: 'webview.test',
      payload: { forceRefresh: true },
      timestamp: Date.now()
    });

    expect(assembly.getBalances).toHaveBeenCalledWith(true);
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.ACCOUNT_BALANCE_DATA,
        source: 'extension.account'
      })
    );
    expect(assembly.categoryAddStatusListener).toHaveBeenCalledWith(expect.any(Function));
  });

  it('routes Lightbox messages (13th domain) to the shared board service', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    await handler.handleMessage({
      type: MessageType.LIGHTBOX_REQUEST_BOARD,
      source: 'webview.lightbox',
      payload: {},
      timestamp: Date.now()
    });

    expect(assembly.services.lightboxService.currentOutcome).toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.LIGHTBOX_BOARD,
      source: 'extension.lightbox',
      payload: { board: null, refusal: null }
    }));
  });

  it('subscribes a handler to Lightbox outcomes only once its webview asks, and releases it on dispose', async () => {
    const assembly = createTestAssembly();
    const sidebar = createHandler(assembly, jest.fn().mockResolvedValue(undefined));
    const lightbox = createHandler(assembly, jest.fn().mockResolvedValue(undefined));
    expect(assembly.lightboxAddOutcomeListener).not.toHaveBeenCalled();

    const request = {
      type: MessageType.LIGHTBOX_REQUEST_BOARD,
      source: 'webview.lightbox',
      payload: {},
      timestamp: Date.now()
    } as const;
    await lightbox.handleMessage(request);
    await lightbox.handleMessage(request);
    expect(assembly.lightboxAddOutcomeListener).toHaveBeenCalledTimes(1);

    sidebar.dispose();
    expect(assembly.disposeLightboxOutcomeListener).not.toHaveBeenCalled();
    lightbox.dispose();
    expect(assembly.disposeLightboxOutcomeListener).toHaveBeenCalledTimes(1);
  });

  it('boards a host-seeded Lightbox source under the ticket the host took, minting none (PR #152 F-01)', async () => {
    const assembly = createTestAssembly();
    const handler = createHandler(assembly, jest.fn().mockResolvedValue(undefined));
    const { lightboxService } = assembly.services;
    (lightboxService.buildBoard as jest.Mock).mockResolvedValueOnce({ kind: 'superseded' });
    const ticket = { sequence: 7 };

    await handler.seedLightboxSource({ text: 'A synthetic line by the gate.', relativePath: 'Drafts/gate.md' }, ticket);

    expect(lightboxService.beginSourceRequest).not.toHaveBeenCalled();
    expect(lightboxService.buildBoard).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'selection', displayPath: 'Drafts/gate.md' }),
      ticket
    );
    expect(assembly.lightboxAddOutcomeListener).toHaveBeenCalledTimes(1);
  });

  it('routes workshop messages (12th domain) and rehydrates a new handler from the shared session aggregate', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    await handler.handleMessage({
      type: MessageType.WORKSHOP_SET_EXCERPT,
      source: 'webview.workshop',
      payload: { text: 'A line of prose worth keeping.' },
      timestamp: Date.now()
    });

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.WORKSHOP_SESSION_STATE,
        source: 'extension.workshop',
        payload: expect.objectContaining({
          session: expect.objectContaining({
            liveSessionId: 'assembly-room',
            excerpt: expect.objectContaining({ text: 'A line of prose worth keeping.' })
          })
        })
      })
    );

    // Panel closed and reopened: a SECOND handler over the SAME bundle serves
    // the same session back — the ADR's reload-safety criterion.
    const secondPost = jest.fn().mockResolvedValue(undefined);
    const second = createHandler(assembly, secondPost);
    secondPost.mockClear();

    await second.handleMessage({
      type: MessageType.WORKSHOP_REQUEST_SESSION,
      source: 'webview.workshop',
      payload: {},
      timestamp: Date.now()
    });

    expect(secondPost).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.WORKSHOP_SESSION_STATE,
        payload: expect.objectContaining({
          session: expect.objectContaining({
            liveSessionId: 'assembly-room',
            excerpt: expect.objectContaining({ text: 'A line of prose worth keeping.' })
          })
        })
      })
    );
  });

  it('does not arm a balance refresh for activation/reset token updates', () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    createHandler(assembly, postMessage);

    expect(assembly.scheduleRefresh).not.toHaveBeenCalled();

    assembly.emitTokenUsage({
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costUsd: 0
    });
    expect(assembly.scheduleRefresh).not.toHaveBeenCalled();

    assembly.emitTokenUsage({
      promptTokens: 3,
      completionTokens: 2,
      totalTokens: 5,
      costUsd: 0.001
    });
    expect(assembly.scheduleRefresh).toHaveBeenCalledTimes(1);
  });

  it('token usage fans out to BOTH live surfaces, and disposing one never blinds the survivor', () => {
    const assembly = createTestAssembly();
    const sidebarPost = jest.fn().mockResolvedValue(undefined);
    const workshopPost = jest.fn().mockResolvedValue(undefined);
    createHandler(assembly, sidebarPost); // the sidebar's handler
    const workshop = createHandler(assembly, workshopPost); // the panel's handler
    sidebarPost.mockClear();
    workshopPost.mockClear();

    const tokenUpdates = (post: jest.Mock) =>
      post.mock.calls.map((c) => c[0]).filter((m) => m.type === MessageType.TOKEN_USAGE_UPDATE);

    // One real request's usage reaches BOTH webviews — the load-bearing
    // multicast behavior itself (PR #67 review #2).
    assembly.emitTokenUsage({ promptTokens: 3, completionTokens: 2, totalTokens: 5, costUsd: 0.001 });
    expect(tokenUpdates(sidebarPost)).toHaveLength(1);
    expect(tokenUpdates(workshopPost)).toHaveLength(1);
    expect(assembly.tokenUsageListenerCount()).toBe(2);

    // Closing the Workshop panel releases ONLY its registration…
    workshop.dispose();
    expect(assembly.tokenUsageListenerCount()).toBe(1);
    sidebarPost.mockClear();
    workshopPost.mockClear();

    // …so the sidebar keeps receiving after the panel is gone.
    assembly.emitTokenUsage({ promptTokens: 1, completionTokens: 1, totalTokens: 2, costUsd: 0.0002 });
    expect(tokenUpdates(workshopPost)).toHaveLength(0);
    expect(tokenUpdates(sidebarPost)).toHaveLength(1);
  });

  it('counts completed requests once for the window and replays them to late views', async () => {
    const assembly = createTestAssembly();
    const first = jest.fn();
    const second = jest.fn();
    const late = jest.fn();
    createHandler(assembly, first);
    createHandler(assembly, second);
    const usageA = { promptTokens: 20, completionTokens: 5, totalTokens: 25, costUsd: 0.25 };
    const usageB = { promptTokens: 7, completionTokens: 3, totalTokens: 10, costUsd: 0.50 };

    // B completes before A. A new tab opens after both completions.
    assembly.emitTokenUsage(usageB);
    assembly.emitTokenUsage(usageA);
    const lateHandler = createHandler(assembly, late);
    late.mockClear(); // The initial eager post preceded the webview listener.
    await lateHandler.handleMessage({
      type: MessageType.REQUEST_TOKEN_USAGE,
      source: 'webview.hooks.useTokenTracking',
      payload: {},
      timestamp: Date.now()
    });
    const expectLatest = (post: jest.Mock, total: number, cost: number, last?: number) => {
      const usage = post.mock.calls.map(([message]) => message)
        .filter(message => message.type === MessageType.TOKEN_USAGE_UPDATE).pop();
      expect(usage.payload.totals).toMatchObject({ totalTokens: total, costUsd: cost });
      expect(usage.payload.lastRequestCost?.totalUsd).toBe(last);
    };
    for (const post of [first, second, late]) {
      expectLatest(post, 35, 0.75, 0.25);
    }
    assembly.emitTokenUsage({ promptTokens: 1, completionTokens: 1, totalTokens: 2 });
    for (const post of [first, second, late]) {
      expectLatest(post, 37, 0.75);
    }
    assembly.services.aiResourceManager.resetTokenUsage();
    for (const post of [first, second, late]) {
      expectLatest(post, 0, 0);
    }
  });

  it('names the writer\'s key for a BYOK last request, never $0.00 (#88)', async () => {
    const assembly = createTestAssembly();
    const post = jest.fn();
    createHandler(assembly, post);
    assembly.emitTokenUsage({ promptTokens: 14, completionTokens: 2, totalTokens: 16, costUsd: 0 }, {
      purpose: 'reply', requestedModelId: 'openai/gpt-4.1-mini', billedCostUsd: 0, byok: true,
      upstreamCostUsd: 0.0000088, servedProvider: 'OpenAI'
    });
    const usage = post.mock.calls.map(([message]) => message)
      .filter(message => message.type === MessageType.TOKEN_USAGE_UPDATE).pop();
    expect(usage.payload.lastRequestCost).toMatchObject({ text: '< $0.0001, billed to your OpenAI key', byok: true });
  });

  it('keeps replay caches isolated between handler instances', async () => {
    const assembly = createTestAssembly();
    const firstPost = jest.fn().mockResolvedValue(undefined);
    const first = createHandler(assembly, firstPost);
    firstPost.mockClear();

    await first.handleMessage({
      type: 'not_registered'
    } as unknown as WebviewToExtensionMessage);
    expect(firstPost).toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );

    const secondPost = jest.fn().mockResolvedValue(undefined);
    const second = createHandler(assembly, secondPost);
    secondPost.mockClear();
    second.flushCachedResults();

    expect(secondPost).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );
  });

  it('does not replay a Workshop error after the webview dismisses it', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    await handler.handleMessage({
      type: MessageType.WORKSHOP_RUN_TOOL,
      source: 'webview.workshop',
      payload: { toolId: 'prose' },
      timestamp: Date.now()
    });
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );

    await handler.handleMessage({
      type: MessageType.WORKSHOP_DISMISS_ERROR,
      source: 'webview.workshop',
      payload: {},
      timestamp: Date.now()
    });
    postMessage.mockClear();

    handler.flushCachedResults();

    expect(postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );
  });

  it('does not replay a Workshop error after newer Workshop state succeeds', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    await handler.handleMessage({
      type: MessageType.WORKSHOP_RUN_TOOL,
      source: 'webview.workshop',
      payload: { toolId: 'prose' },
      timestamp: Date.now()
    });
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );

    await handler.handleMessage({
      type: MessageType.WORKSHOP_SET_EXCERPT,
      source: 'webview.workshop',
      payload: { text: 'A corrected line.' },
      timestamp: Date.now()
    });
    postMessage.mockClear();

    handler.flushCachedResults();

    expect(postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR })
    );
  });

  it('detaches lifecycle callbacks and re-subscribes shared services for the next handler', () => {
    const assembly = createTestAssembly();
    const first = createHandler(
      assembly,
      jest.fn().mockResolvedValue(undefined)
    );

    first.dispose();

    // Dispose releases ONLY this instance's registrations…
    expect(assembly.disposeBalanceListener).toHaveBeenCalledTimes(1);
    expect(assembly.disposeSecretListener).toHaveBeenCalledTimes(1);
    expect(assembly.disposeDictionaryStatusListener).toHaveBeenCalledTimes(1);
    expect(assembly.disposeDictionaryHistoryListener).toHaveBeenCalledTimes(1);
    expect(assembly.disposeCategoryStatusListener).toHaveBeenCalledTimes(1);
    expect(assembly.tokenUsageListenerCount()).toBe(0);
    // …and NEVER tears down the shared service: the other webview surface
    // (sidebar ↔ Workshop panel) still depends on it (PR #66 review, Tim).
    expect(assembly.accountDispose).not.toHaveBeenCalled();

    createHandler(
      assembly,
      jest.fn().mockResolvedValue(undefined)
    );

    expect(assembly.accountAddRefreshListener).toHaveBeenCalledTimes(2);
    expect(assembly.secretOnDidChange).toHaveBeenCalledTimes(2);
    expect(assembly.categoryAddStatusListener).toHaveBeenCalledTimes(2);
    expect(assembly.dictionaryHistoryOnDidChange).toHaveBeenCalledTimes(2);
    expect(assembly.tokenUsageListenerCount()).toBe(1);
  });

  it('refreshes AI services when the stored API key changes (self-heal)', async () => {
    const assembly = createTestAssembly();
    createHandler(assembly, jest.fn().mockResolvedValue(undefined));

    // Fire the secret-change listener the handler registered.
    const onSecretChange = assembly.secretOnDidChange.mock.calls[0][0] as () => void;
    onSecretChange();
    // The handler intentionally fire-and-forgets the refresh; let that queued
    // work settle before asserting the services were refreshed.
    await flushQueuedWork();

    // The manager is rebuilt through the extension-lifetime owner, never directly (PR #171 F-01).
    expect(assembly.services.aiResourceRefresh.refreshKey).toHaveBeenCalledTimes(1);
    expect(assembly.services.aiResourceManager.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.services.assistantToolService.refreshConfiguration).toHaveBeenCalledTimes(1);
    expect(assembly.services.dictionaryService.refreshConfiguration).toHaveBeenCalledTimes(1);
    expect(assembly.services.contextAssistantService.refreshConfiguration).toHaveBeenCalledTimes(1);
    expect(assembly.log.appendLine).toHaveBeenCalledWith(
      '[MessageHandler] Service configuration refresh completed: AI resource manager, assistant tool service, dictionary service, context assistant service'
    );
  });

  it.each([
    'proseMinion.assistantModel',
    'proseMinion.dictionaryModel',
    'proseMinion.contextModel',
    'proseMinion.categoryModel',
    'proseMinion.widgetModel',
    // Lightbox Slice 4L: the Lightbox's own model, watched like the other five.
    'proseMinion.lightboxModel',
    // Draft Edit Slice 1: Proofread's own model (ADR 2026-10-21 D6).
    'proseMinion.proofreadModel',
    'proseMinion.cadenceModel'
  ])('hot-swaps %s without rebuilding services or retained conversations', async (modelKey) => {
    const assembly = createTestAssembly();
    const handler = createHandler(assembly, jest.fn().mockResolvedValue(undefined));
    let modelKeyChecks = 0;

    handler.handleConfigurationChange(section =>
      section === modelKey && ++modelKeyChecks === 1
    );
    await flushQueuedWork();

    expect(assembly.services.aiResourceManager.refreshModelSelections).toHaveBeenCalledTimes(1);
    expect(assembly.services.aiResourceManager.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.services.assistantToolService.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.services.dictionaryService.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.services.contextAssistantService.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.log.appendLine).toHaveBeenCalledWith(
      '[MessageHandler] Model selections hot-swapped; retained conversations preserved'
    );
  });

  it.each(['lightboxModel', 'cadenceModel'])('broadcasts external %s changes and suppresses the originating webview echo', async key => {
    const assembly = createTestAssembly();
    const handler = createHandler(assembly, jest.fn().mockResolvedValue(undefined));
    const sendModelData = jest.spyOn(ConfigurationHandler.prototype, 'sendModelData').mockResolvedValue(undefined);
    const affectsKey = (section: string) => section === `proseMinion.${key}`;

    // A Settings UI edit: no webview wrote it, so this webview hears the new model.
    handler.handleConfigurationChange(affectsKey);
    await new Promise(resolve => setTimeout(resolve, 80));
    expect(sendModelData).toHaveBeenCalledTimes(1);

    // This webview's own pick: its handler answers it, so the watcher stays quiet.
    jest.spyOn(ConfigurationHandler.prototype, 'shouldBroadcastConfigChange').mockReturnValue(false);
    handler.handleConfigurationChange(affectsKey);
    await new Promise(resolve => setTimeout(resolve, 80));
    expect(sendModelData).toHaveBeenCalledTimes(1);
    expect(assembly.services.aiResourceManager.refreshModelSelections).toHaveBeenCalledTimes(2);
    jest.restoreAllMocks();
  });

  it.each([
    'proseMinion.workshop.conversationBehavior',
    'proseMinion.workshop.writerProfile',
    'proseMinion.workshop.webResearch',
    // How readily personas suggest notes (Round Two item B): the proposals prompt is the level's.
    'proseMinion.workshop.memory.suggestions'
  ])('pulls external Workshop setting %s into the live room', async (changedKey) => {
    const assembly = createTestAssembly();
    const handler = createHandler(assembly, jest.fn().mockResolvedValue(undefined));

    handler.handleConfigurationChange(
      section => section === changedKey
    );
    await flushQueuedWork();

    expect(
      assembly.services.workshopConversationSettingsService.syncFromSettings
    ).toHaveBeenCalledTimes(1);
  });

  it('projects each live room’s own pin after catalog refresh and external settings changes', async () => {
    const first = createTestAssembly();
    const second = createTestAssembly();
    const settings = { assistantModel: 'test/setting' };
    first.platform.settings.get = createFakeSettings(settings).get;
    second.platform.settings.get = first.platform.settings.get;
    first.services.workshopSessionService.setPinnedModel({ modelId: 'test/pin' });
    const postFirst = jest.fn().mockResolvedValue(undefined);
    const postSecond = jest.fn().mockResolvedValue(undefined);
    const tabA = createHandler(first, postFirst);
    const tabB = createHandler(second, postSecond);
    const previousFetch = global.fetch;
    const latest = (post: jest.Mock) => post.mock.calls.map(([message]) => message)
      .filter(message => message.type === MessageType.WORKSHOP_SESSION_STATE).pop()?.payload.effectiveModel;
    try {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ id: 'test/setting' }] }) });
      OpenRouterModels.clearCache();
      await OpenRouterModels.fetchModels();
      expect(latest(postFirst)).toMatchObject({ modelId: 'test/pin', pinned: true, available: false });
      expect(latest(postSecond)).toMatchObject({ modelId: 'test/setting', pinned: false, available: true });

      settings.assistantModel = 'test/new-setting';
      for (const tab of [tabA, tabB]) {
        tab.handleConfigurationChange(section => section === 'proseMinion.assistantModel');
      }
      expect(latest(postFirst)).toMatchObject({ modelId: 'test/pin', settingModelId: 'test/new-setting' });
      expect(latest(postSecond)).toMatchObject({ modelId: 'test/new-setting' });

      tabA.dispose();
      postFirst.mockClear();
      OpenRouterModels.clearCache();
      expect(latest(postFirst)).toBeUndefined();
      expect(latest(postSecond).available).toBeUndefined();
      // Let the config watcher's scheduled model-data broadcast settle under the fake catalog.
      await new Promise(resolve => setTimeout(resolve, 75));
    } finally {
      tabB.dispose();
      global.fetch = previousFetch;
      OpenRouterModels.clearCache();
    }
  });

  it('tells the webview the memory list size changed, and rebuilds no prompt for it (ADR 2026-11-17 D9)', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    handler.handleConfigurationChange(section => section === 'proseMinion.workshop.memory.listSize');
    await flushQueuedWork();

    expect(postMessage.mock.calls.map(([message]) => message.type)).toContain(MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING);
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING,
      // The stub settings hold no size, which reads as Standard.
      payload: { size: 'standard' }
    }));
    // The frame is built once per conversation: a size change touches no open conversation's prompts.
    expect(assembly.services.workshopConversationSettingsService.syncFromSettings).not.toHaveBeenCalled();
  });

  it('tells the sidebar when automatic report saving is turned off (ADR 2026-12-15 D4a)', async () => {
    const assembly = createTestAssembly();
    Object.assign(assembly.services, { savedReports: { onChanged: () => () => undefined, savesAutomatically: false } });
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = new MessageHandler(
      assembly.services, postMessage as (message: ExtensionToWebviewMessage) => PromiseLike<unknown>,
      assembly.platform, assembly.log, { surface: 'sidebar' }
    );
    const replies = () => postMessage.mock.calls.map(([message]) => message)
      .filter(message => message.type === MessageType.SAVED_REPORTS_REPLY).map(message => message.payload);

    handler.handleConfigurationChange(section => section === 'proseMinion.temperature');
    expect(replies()).toEqual([]);
    handler.handleConfigurationChange(section => section === 'proseMinion.reports.saveAutomatically');
    expect(replies()).toEqual([{ kind: 'saving', savesAutomatically: false }]);
    await flushQueuedWork();
  });

  it('pushes SETTINGS_DATA with the palette when proseMinion.ui.theme changes, so an open tab switches live (#80)', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    postMessage.mockClear();

    handler.handleConfigurationChange(section => section === 'proseMinion' || section === 'proseMinion.ui.theme');
    await flushQueuedWork();

    const settingsData = postMessage.mock.calls
      .map(([message]) => message)
      .find((message) => message.type === MessageType.SETTINGS_DATA);
    // The stub settings hold no theme, which reads as the default.
    expect(settingsData?.payload.settings['ui.theme']).toBe('follow-vscode');
    expect(settingsData?.payload.settings).not.toHaveProperty('ui.sidebarTheme');
  });

  it('pushes nothing back to the surface whose own toggle changed the palette (echo prevention, #80)', async () => {
    const assembly = createTestAssembly();
    const postMessage = jest.fn().mockResolvedValue(undefined);
    const handler = createHandler(assembly, postMessage);
    await handler.handleMessage({
      type: MessageType.UPDATE_SETTING,
      source: 'webview.workshop',
      payload: { key: 'ui.theme', value: 'warm-dark' },
      timestamp: 1
    });
    postMessage.mockClear();

    handler.handleConfigurationChange(section => section === 'proseMinion' || section === 'proseMinion.ui.theme');
    await flushQueuedWork();

    expect(postMessage.mock.calls.map(([message]) => message.type)).not.toContain(MessageType.SETTINGS_DATA);
  });

  it('posts a transient API-key warning clear after successful key-backed self-heal', async () => {
    const assembly = createTestAssembly();
    (assembly.services.secretsService.getApiKey as jest.Mock).mockResolvedValue('configured-key');
    const postMessage = jest.fn().mockResolvedValue(undefined);
    createHandler(assembly, postMessage);
    postMessage.mockClear();

    const onSecretChange = assembly.secretOnDidChange.mock.calls[0][0] as () => void;
    onSecretChange();
    await flushQueuedWork();

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
        source: 'extension.handler',
        payload: {}
      })
    );
    expect(assembly.services.secretsService.getApiKey).toHaveBeenCalledTimes(1);
  });

  it('logs the named refresh step and skipped services when API key self-heal fails', async () => {
    const assembly = createTestAssembly();
    (assembly.services.assistantToolService.refreshConfiguration as jest.Mock).mockRejectedValueOnce(
      new Error('assistant refresh failed')
    );
    createHandler(assembly, jest.fn().mockResolvedValue(undefined));

    const onSecretChange = assembly.secretOnDidChange.mock.calls[0][0] as () => void;
    onSecretChange();
    await flushQueuedWork();

    expect(assembly.services.aiResourceRefresh.refreshKey).toHaveBeenCalledTimes(1);
    expect(assembly.services.assistantToolService.refreshConfiguration).toHaveBeenCalledTimes(1);
    expect(assembly.services.dictionaryService.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.services.contextAssistantService.refreshConfiguration).not.toHaveBeenCalled();
    expect(assembly.log.appendLine).toHaveBeenCalledWith(
      '[MessageHandler] Service configuration refresh failed at assistant tool service: assistant refresh failed'
    );
    expect(assembly.log.appendLine).toHaveBeenCalledWith(
      '[MessageHandler] Service configuration refresh skipped: dictionary service, context assistant service'
    );
  });

  it('posts a partial-refresh status and clears stale API-key warnings when a key-backed self-heal partially fails', async () => {
    const assembly = createTestAssembly();
    (assembly.services.secretsService.getApiKey as jest.Mock).mockResolvedValue('configured-key');
    (assembly.services.assistantToolService.refreshConfiguration as jest.Mock).mockRejectedValueOnce(
      new Error('assistant refresh failed')
    );
    const postMessage = jest.fn().mockResolvedValue(undefined);
    createHandler(assembly, postMessage);
    postMessage.mockClear();

    const onSecretChange = assembly.secretOnDidChange.mock.calls[0][0] as () => void;
    onSecretChange();
    await flushQueuedWork();

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.STATUS,
        source: 'extension.handler',
        payload: {
          message: 'AI service refresh partially failed. Some tools may need a reload.',
          tickerMessage: 'assistant tool service: assistant refresh failed'
        }
      })
    );
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.CLEAR_TRANSIENT_API_KEY_WARNING,
        source: 'extension.handler',
        payload: {}
      })
    );
    expect(assembly.services.secretsService.getApiKey).toHaveBeenCalledTimes(1);
  });
});
