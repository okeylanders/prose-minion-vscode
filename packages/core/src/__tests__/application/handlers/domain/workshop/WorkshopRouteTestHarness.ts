import type { FileEditStaging } from '@/domain/models/FileEditStaging';
import { WorkshopRoomHandler } from '@handlers/domain/workshop/WorkshopRoomHandler';
import { emptyPinnedContextServices } from './workshopPinnedContextTestServices';
import { unusedBookmarkBrowser, unusedMemoryDrafts, unusedSelectedText } from '@/__tests__/application/handlers/domain/workshop/workshopBookmarkBrowserTestPort';
import type { FileEditApplyPort } from '@/domain/models/FileEdit';
import { fakeFileEditApply, fakeFileEditStaging } from '@/__tests__/application/services/workshop/fileEdits/fileEditFixtures';
import type { WorkshopBookmarkBrowserPort } from '@handlers/domain/workshop/WorkshopBookmarkBrowserHandler';
import type { WorkshopHelperPorts } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopSelectedTextSnapshotsPort } from '@handlers/domain/workshop/WorkshopSelectedTextHandler';
import { libraryHost } from '@/__tests__/application/services/workshop/memory/projectMemoryLibraryHost';
import type {
  WorkshopWidgetRuntime
} from '@handlers/domain/workshop/WorkshopRouteContracts';
import { MessageRouter } from '@handlers/MessageRouter';
import { RunWorkshopToolSidePass } from '@/application/services/workshop/RunWorkshopToolSidePass';
import { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
import { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import {
  WorkshopPersonaCapabilityFactory
} from '@/application/services/workshop/WorkshopPersonaCapability';
import {
  WorkshopRoomDeliveryService
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
import {
  WorkshopSessionPersistenceCoordinator
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopOpenRoomInstance } from '@/application/services/workshop/WorkshopOpenRoomInstance';
import { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import {
  WorkshopTranscriptExportService
} from '@/application/services/workshop/export/WorkshopTranscriptExportService';
import type { FileSystem, LogSink, SettingsStore, ShellService, Workspace } from '@/platform';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import { ContextBudgetSnapshot, MessageType } from '@messages';
import {
  createFakeFileSystem,
  createFakeSettings,
  createFakeShellService,
  createFakeWorkspace
} from '../../../../mocks/platform';
import { groupFilesOver } from '@/__tests__/mocks/configuredGroupFiles';

export const analysisResult = (content: string, extra: Record<string, unknown> = {}) => ({
  toolName: 'workshop-test',
  content,
  timestamp: new Date(0),
  usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
  ...extra
});

export const message = (type: MessageType, payload: unknown) => ({
  type,
  source: 'webview.workshop' as const,
  payload,
  timestamp: 1
});

const widgetRuntime = (
  gesturePlayground: WorkshopWidgetRuntime['gesturePlayground'],
  creativeVariationsGenerate: jest.Mock,
  showVsTellGenerate: jest.Mock
): WorkshopWidgetRuntime => ({
  gesturePlayground,
  creativeVariations: {
    generate: creativeVariationsGenerate
  },
  showVsTell: {
    generate: showVsTellGenerate
  },
  standingDirectives: {
    apply: jest.fn(),
    remove: jest.fn()
  },
  lexicalGravity: {
    model: {
      buildLenses: jest.fn(),
      preview: jest.fn()
    },
    repository: {
      availability: jest.fn(() => ({
        rootPath: '/workspace',
        lensesDirectory: '/workspace/prose-minion/lenses',
        displayPath: 'prose-minion/lenses'
      })),
      list: jest.fn(),
      findForQuery: jest.fn(),
      assertIncompatibleResource: jest.fn(),
      replaceIncompatibleForQuery: jest.fn(),
      saveManyForQuery: jest.fn()
    }
  }
});

export interface WorkshopRouteTestHarness {
  session: WorkshopSessionService;
  postMessage: jest.Mock;
  reserveWorkshopBranch: jest.Mock;
  openWorkshopBranch: jest.Mock;
  log: LogSink;
  service: jest.Mocked<AssistantToolService>;
  contextAssistant: { generateContext: jest.Mock; };
  shell: ShellService;
  fileSystem: FileSystem;
  workspace: Workspace;
  settings: SettingsStore;
  handler: WorkshopRoomHandler;
  router: MessageRouter;
  roomDelivery: WorkshopRoomDeliveryService;
  writerProfileService: WorkshopWriterProfileService;
  capabilityFactory: WorkshopPersonaCapabilityFactory;
  contextBudgets: Map<string, ContextBudgetSnapshot>;
  contextSources: Map<string, import('@messages').ContextSourceEntry[]>;
  resourceFiles: Array<{
    group: string;
    path: string;
    label: string;
    sizeBytes: number;
    absolutePath: string;
    content: string;
  }>;
  resourceProviderFactory: { createProvider: jest.Mock; };
  groupFiles: ReturnType<typeof groupFilesOver>;
  persistence: jest.Mocked<WorkshopSessionPersistenceCoordinator>;
  /** The open-room instance behind the mock coordinator: `resetSession` replaces it; a test may tell a Rewind or a replacement itself. */
  roomInstance: WorkshopOpenRoomInstance;
  /** The transcript export's disk seam; projection and rendering are real. */
  transcriptFiles: {
    writeNew: jest.Mock<
      Promise<{ absolutePath: string; relativePath: string }>,
      [string, string, string]
    >;
  };
  disposeStatusListener: jest.Mock;
  disposeSessionSaveStatusListener: jest.Mock;
  setTimeNow: (value: Date) => void;
  posted: (type: MessageType) => any[];
  storeContext: (key: string, promptTokens: number, completionTokens?: number) => void;
  pin: () => Promise<void>;
  runProse: () => Promise<void>;
  creativeVariationsGenerate: jest.Mock;
  showVsTellGenerate: jest.Mock;
  /** The project-memory library the memory routes write through, on its own folder. */
  memory: ReturnType<typeof libraryHost>;
}

export interface WorkshopRouteTestHarnessOptions {
  /** The window's saved reports, for a writer's own Tools run (ADR 2026-12-15 D4b); absent by default, so none is saved. */
  toolReports?: Pick<import('@/application/services/savedReports/SavedReports').SavedReports, 'workshop' | 'completed'>;
  workshopHighlights?: import('@/application/services/workshop/highlights/WorkshopHighlightEditor').WorkshopHighlightEditor;
  /** The Bookmarks screen's recall port over the harness's session; by default every read throws. */
  bookmarkBrowser?: (session: WorkshopSessionService) => WorkshopBookmarkBrowserPort;
  /** The helper's memory drafts (Helper Agent Slice 2); by default drafting is off and the helper is never reached. */
  memoryDrafts?: WorkshopHelperPorts;
  /** The session's clock (turn and bookmark times); 1 by default. */
  sessionNow?: () => number;
  /** The aggregate the routes run over, when a test shares it with a real coordinator; a fresh one by default. */
  session?: WorkshopSessionService;
  readSettingModel?: () => string;
  readModelPreferences?: (id: string) => import('@messages').ModelRunPreferences;
  prepareModel?: (id: string) => Promise<void> | undefined;
  /** Persona file edits' staging port (ADR 2026-11-05 D4); absent by default, as before Slice 4 binds it. */
  creation?: import('@/application/services/fileCreation/ProjectFileCreateService').ProjectFileCreation;
  fileEditStaging?: FileEditStaging;
  fileEditApply?: FileEditApplyPort;
  /** Selected Text's snapshots (ADR 2026-11-14 D11); by default nothing is ever selected. */
  selectedText?: WorkshopSelectedTextSnapshotsPort;
  /** A persona's passage search (ADR 2026-11-20 D20); absent by default, so a card's routes answer `unavailable`. */
  draftEditRunStarter?: import('@/application/services/DraftEditRunStarter').DraftEditRunStarter;
  reportBatch?: import('@/application/services/workshop/reportBatch/WorkshopReportBatch').ReportBatchPorts;
  readAloud?: import('@handlers/domain/workshop/WorkshopReadAloudHandler').WorkshopReadAloudPorts;
  passageSearch?: import('@handlers/domain/workshop/WorkshopPassageSearchHandler').WorkshopPassageSearchPorts;
  /** A persona's and the To-dos screen's saved-session writes (ADR 2026-11-19 D6); absent by default. */
  savedSessionTodos?: import('@/application/services/workshop/todos/WorkshopSavedSessionTodos').WorkshopSavedSessionTodos;
  /** The To-dos screen's pager and the window's open rooms (ADR 2026-12-04 D3, D5); absent by default. */
  savedScreens?: import('@/application/services/workshop/savedScreens/WorkshopSavedScreenPorts').WorkshopSavedScreenPorts;
  /** Brings a room's Workshop tab forward (ADR 2026-12-04 D6); absent by default, so no tab can be revealed. */
  revealWorkshopRoom?: (roomId: string) => boolean;
  /** The panel's saved-session tab port (ADR 2026-12-04 D13; #74); absent by default, so nothing opens elsewhere. */
  openSavedWorkshopSession?: import('@handlers/MessageHandlerContracts').WorkshopUiActions['openSavedWorkshopSession'];
  /** The window's watch on the sessions folder (ADR 2026-12-09 D2); absent by default, so a run never checks its file. */
  sessionFiles?: { register(room: import('@/application/services/workshop/sessionSync/WorkshopSessionFileWatch').WorkshopSessionFileWatchRoom): () => void };
  /** The window's image files (ADR 2026-12-09 D5); absent by default, so every staged image reads as missing. */
  imageAssets?: Partial<import('@handlers/domain/workshop/WorkshopImageAttachmentHandler').WorkshopImageAssets>;
  imageStagedFiles?: import('@/application/services/workshop/images/WorkshopImageStagedFiles').WorkshopImageStagedFiles;
  /** Members of a real coordinator to use in place of the mock's, when a test shares the aggregate with one. */
  persistence?: Partial<Pick<WorkshopSessionPersistenceCoordinator, 'openRoomInstance' | 'onRoomReplaced' | 'isSessionOperationPending'>>;
}

export const createWorkshopRouteTestHarness = (options: WorkshopRouteTestHarnessOptions = {}): WorkshopRouteTestHarness => {
  let timeNow = new Date('2026-07-23T14:00:00.000Z');
  const session = options.session ?? new WorkshopSessionService(options.sessionNow ?? (() => 1));
  const contextBudgets = new Map<string, ContextBudgetSnapshot>();
  const contextSources = new Map<string, import('@messages').ContextSourceEntry[]>();
  // Committed history grows by one exchange per completed run; the completion
  // boundary reads it exactly once per commit (ADR 2026-09-30 §3).
  const retainedHistory = new Map<string, number>();
  const postMessage = jest.fn().mockResolvedValue(undefined);
  const openWorkshopBranch = jest.fn().mockResolvedValue(undefined);
  const reserveWorkshopBranch = jest.fn(() => ({ open: openWorkshopBranch }));
  const log = { appendLine: jest.fn() } as unknown as LogSink;
  const disposeStatusListener = jest.fn();
  const disposeSessionSaveStatusListener = jest.fn();
  const service = {
    analyzeDialogue: jest.fn().mockResolvedValue(
      analysisResult('tool report', { conversationId: 'tool-conv' })
    ),
    analyzeProse: jest.fn().mockResolvedValue(
      analysisResult('tool report', { conversationId: 'tool-conv' })
    ),
    analyzeWritingTools: jest.fn().mockResolvedValue(
      analysisResult('tool report', { conversationId: 'tool-conv' })
    ),
    startWorkshopPersonaConversation: jest.fn().mockResolvedValue(
      analysisResult('Jill synthesis', { conversationId: 'host-conv' })
    ),
    startWorkshopGuestConversation: jest.fn().mockResolvedValue(
      analysisResult('Margot guest read', { conversationId: 'guest-conv' })
    ),
    continueConversation: jest.fn().mockImplementation(async (conversationId: string) =>
      analysisResult('continued reply', { conversationId })
    ),
    replaceWorkshopConversationSettings: jest.fn().mockResolvedValue(undefined),
    discardConversation: jest.fn((conversationId: string) => {
      contextBudgets.delete(conversationId);
      retainedHistory.delete(conversationId);
    }),
    readWorkshopRetainedHistory: jest.fn((conversationId: string) => {
      const messageCount = (retainedHistory.get(conversationId) ?? 0) + 2;
      retainedHistory.set(conversationId, messageCount);
      return { messageCount, contextSourceCount: 0 };
    }),
    getConversationCacheEstimate: jest.fn(),
    getConversationContextBudget: jest.fn((conversationId: string | undefined) =>
      conversationId ? contextBudgets.get(conversationId) : undefined
    ),
    measureWorkshopConversation: jest.fn(() => undefined),
    measureWorkshopReplyWindow: jest.fn(() => undefined),
    getConversationContextSources: jest.fn((conversationId: string | undefined) =>
      conversationId ? contextSources.get(conversationId) ?? [] : []
    ),
    findConversationContextSourceRead: jest.fn(() => undefined),
    addStatusListener: jest.fn(() => disposeStatusListener)
  } as unknown as jest.Mocked<AssistantToolService>;
  const contextAssistant = {
    generateContext: jest.fn().mockResolvedValue({
      toolName: 'context_assistant',
      content: 'Wizard brief body.',
      timestamp: new Date(0),
      requestedResources: ['Characters/raven.md']
    })
  };
  const creativeVariationsGenerate = jest.fn();
  const showVsTellGenerate = jest.fn();
  const shell = createFakeShellService({
    revealFileInOS: jest.fn().mockResolvedValue(undefined),
    openFileInEditor: jest.fn().mockResolvedValue(undefined)
  });
  const fileSystem = createFakeFileSystem();
  const workspace = createFakeWorkspace();
  const settings = {
    ...createFakeSettings(),
    update: jest.fn().mockResolvedValue(undefined)
  };
  // A real project-memory library on its own memory file system (Slice 3):
  // completion reads its reply context, and the memory routes write through it.
  const memory = libraryHost();
  const capabilityFactory = {
    create: jest.fn(() => ({ catalog: 'workshopPersona' })),
    replyMemoryContext: jest.fn((reply: string) => memory.library.replyMemoryContext(reply))
  } as unknown as WorkshopPersonaCapabilityFactory;
  const resourceFiles = [
    {
      group: 'characters',
      path: 'Characters/raven.md',
      label: 'raven',
      sizeBytes: 120,
      absolutePath: '/ws/Characters/raven.md',
      content: 'Raven is seventeen and keeps the marked token.'
    },
    {
      group: 'themes',
      path: 'Themes/echoes.md',
      label: 'echoes',
      sizeBytes: 80,
      absolutePath: '/ws/Themes/echoes.md',
      content: 'Echo: sacred breaks into terror.'
    }
  ];
  const groupFiles = groupFilesOver(() => resourceFiles);
  const resourceProviderFactory = {
    createProvider: jest.fn(async () => ({
      listResources: () => resourceFiles.map(({ content: _content, ...summary }) => summary),
      loadResources: async (paths: string[]) =>
        resourceFiles.filter((file) => paths.includes(file.path))
    }))
  };
  const analysisSidePass = new WorkshopAnalysisSidePass(service, session, log);
  const writerProfileService = new WorkshopWriterProfileService(settings, log);
  const roomInstance = new WorkshopOpenRoomInstance((line) => log.appendLine(line));
  const persistence = {
    recallScope: jest.fn().mockReturnValue({ available: true, liveSessionId: 'live-room-0001' }),
    availability: jest.fn().mockReturnValue({
      available: true,
      rootPath: '/workspace',
      sessionsDirectory: '/workspace/prose-minion/sessions',
      currentPath: '/workspace/prose-minion/sessions/current.json'
    }),
    getDegradedConversationKeys: jest.fn().mockReturnValue([]),
    getDegradedConversations: jest.fn().mockReturnValue([]),
    consumeRecoveryNotices: jest.fn().mockReturnValue([]),
    isCurrentCheckpointProtected: jest.fn().mockReturnValue(false),
    getCurrentCheckpointError: jest.fn().mockReturnValue(undefined),
    isSessionOperationPending: jest.fn().mockReturnValue(false),
    addSessionSaveStatusListener: jest.fn().mockReturnValue(
      disposeSessionSaveStatusListener
    ),
    waitForSessionOperations: jest.fn().mockResolvedValue(undefined),
    // The followed session file (ADR 2026-12-09): unchanged unless a test says otherwise.
    followedSessionFileName: jest.fn().mockReturnValue('current.json'),
    roomSlotId: jest.fn().mockReturnValue('legacy'),
    syncFollowedSessionFile: jest.fn().mockResolvedValue('unchanged'),
    sessionFileBanner: jest.fn().mockReturnValue(undefined),
    resolveSessionFileBanner: jest.fn().mockResolvedValue('stale'),
    addSessionFileSuspectListener: jest.fn().mockReturnValue(() => undefined),
    addReloadHold: jest.fn().mockReturnValue(() => undefined),
    sessionFileWaiting: jest.fn().mockReturnValue(false),
    refreshNamedSession: jest.fn(async (afterLoad?: (changed: boolean) => Promise<void>) => { await afterLoad?.(false); return false; }),
    runContextRefresh: jest.fn(async (refresh: () => Promise<void>) => { await refresh(); }),
    beginInteraction: jest.fn(),
    markDirty: jest.fn(),
    flush: jest.fn().mockResolvedValue(undefined),
    initialize: jest.fn().mockResolvedValue({
      restored: false,
      degradedConversationKeys: []
    }),
    resetSession: jest.fn(async () => {
      session.reset().forEach((conversationId) => service.discardConversation(conversationId));
      roomInstance.replaced();
      return { attachmentLabels: [] };
    }),
    takeHighlightRestoreOpening: jest.fn(() => undefined),
    otherNamedSessionOwner: jest.fn(() => undefined),
    openRoomInstance: jest.fn(() => roomInstance.current()),
    onRoomReplaced: jest.fn((listener: Parameters<WorkshopOpenRoomInstance['subscribe']>[0]) => roomInstance.subscribe(listener)),
    rewindTo: jest.fn(),
    openRoomIdentity: jest.fn().mockReturnValue({ sessionId: 'current', title: 'Current Room' }),
    roomDescription: jest.fn(() => undefined),
    branchFrom: jest.fn(),
    saveNamed: jest.fn().mockResolvedValue({ sessionId: 'saved-1', title: 'Saved Room' }),
    list: jest.fn().mockResolvedValue({
      availability: { available: true },
      current: {
        sessionId: 'current',
        title: 'Current Room',
        fileName: 'current.json',
        kind: 'current',
        startedAt: 1,
        updatedAt: 2,
        timezone: 'America/Chicago',
        hostPersonaId: 'jill',
        participantPersonaIds: [],
        turnCount: 0,
        excerptWordCount: 0
      },
      sessions: [],
      truncated: false,
      searchTruncated: false
    }),
    openNamed: jest.fn(async (_id: string, afterLoad?: () => Promise<void>) => {
      await afterLoad?.();
      return { restored: true, degradedConversationKeys: [] };
    }),
    renameNamed: jest.fn().mockResolvedValue({ sessionId: 'saved-1', title: 'Renamed Room' }),
    describeNamed: jest.fn().mockResolvedValue({ sessionId: 'saved-1', title: 'Renamed Room', description: { topics: { text: 'The watch.', by: 'writer', turnCount: 2, writtenAt: '2026-11-05T08:00:00.000Z' } } }),
    duplicateNamed: jest.fn().mockResolvedValue({ sessionId: 'saved-2', title: 'Copied Room' }),
    resolveRevealPath: jest.fn().mockResolvedValue(
      '/workspace/prose-minion/sessions/saved-1.json'
    ),
    deleteNamed: jest.fn().mockResolvedValue(undefined),
    checkpointDraftEditRun: jest.fn().mockResolvedValue({ ok: true }),
    checkpointFileEdit: jest.fn().mockResolvedValue({ ok: true }),
    checkpointProjectFile: jest.fn().mockResolvedValue({ ok: true }),
    ...options.persistence
  } as unknown as jest.Mocked<WorkshopSessionPersistenceCoordinator>;
  const roomDelivery = new WorkshopRoomDeliveryService(session);
  // Real projection + renderers over the live session; only the disk is fake.
  const transcriptFiles = {
    writeNew: jest.fn(async (stem: string, extension: string, _content: string) => ({
      absolutePath: `/workspace/prose-minion/exports/${stem}.${extension}`,
      relativePath: `prose-minion/exports/${stem}.${extension}`
    }))
  };
  const transcriptExport = new WorkshopTranscriptExportService(
    session,
    transcriptFiles,
    () => Date.UTC(2026, 9, 5, 14, 30),
    undefined,
    () => writerProfileService.effectiveSetting().preferredAddress
  );
  const handler = new WorkshopRoomHandler(
    service,
    contextAssistant as never,
    session,
    roomDelivery,
    new RunWorkshopToolSidePass(
      service,
      analysisSidePass,
      session,
      roomDelivery,
      capabilityFactory,
      log,
      writerProfileService,
      () => false,
      options.toolReports
    ),
    capabilityFactory,
    postMessage,
    shell,
    new WorkshopContextIntakeService(
      resourceProviderFactory as never,
      fileSystem,
      workspace,
      groupFiles
    ),
    new WorkshopConversationSettingsService(
      session,
      service,
      settings,
      log,
      writerProfileService
    ),
    new WorkshopSessionTimeService({
      now: () => new Date(timeNow),
      timezone: 'America/Chicago'
    }),
    persistence,
    transcriptExport,
    widgetRuntime(
      { generateMenu: jest.fn(), generateMore: jest.fn() },
      creativeVariationsGenerate,
      showVsTellGenerate
    ),
    log,
    memory.library,
    emptyPinnedContextServices(),
    options.bookmarkBrowser?.(session) ?? unusedBookmarkBrowser(),
    options.fileEditStaging ?? fakeFileEditStaging(),
    options.fileEditApply ?? fakeFileEditApply(),
    options.memoryDrafts ?? unusedMemoryDrafts(),
    options.selectedText ?? unusedSelectedText(),
    options.savedSessionTodos,
    options.savedScreens,
    undefined,
    options.passageSearch,
    options.revealWorkshopRoom,
    reserveWorkshopBranch,
    options.workshopHighlights,
    options.readSettingModel,
    options.readModelPreferences,
    options.prepareModel,
    options.openSavedWorkshopSession,
    options.sessionFiles,
    undefined,
    options.imageAssets && {
      assets: options.imageAssets as import('@handlers/domain/workshop/WorkshopImageAttachmentHandler').WorkshopImageAssets,
      stagedFiles: options.imageStagedFiles
    },
    options.draftEditRunStarter,
    options.reportBatch,
    options.creation,
    undefined,
    options.readAloud
  );
  const router = new MessageRouter();
  handler.registerRoutes(router);

  const posted = (type: MessageType) => postMessage.mock.calls
    .map(([entry]) => entry)
    .filter((entry) => entry.type === type);

  const storeContext = (key: string, promptTokens: number, completionTokens = 2) => {
    contextBudgets.set(key, {
      modelId: 'model/a',
      contextTokens: promptTokens + completionTokens,
      promptTokens,
      completionTokens,
      peakPromptTokensThisTurn: promptTokens,
      requestedMaxOutputTokens: 10_000,
      callsThisTurn: 1,
      turnProcessedTokens: promptTokens + completionTokens,
      contextCompression: 'unknown',
      measuredAt: promptTokens
    });
  };

  const pin = async () => router.route(message(MessageType.WORKSHOP_SET_EXCERPT, {
    text: 'A pinned excerpt.',
    source: { kind: 'file', sourceUri: 'file:///chapter-one.md', relativePath: 'chapter-one.md' }
  }) as any);

  const runProse = async () => router.route(
    message(MessageType.WORKSHOP_RUN_TOOL, { toolId: 'prose' }) as any
  );

  return {
    session,
    postMessage,
    reserveWorkshopBranch,
    openWorkshopBranch,
    log,
    service,
    contextAssistant,
    shell,
    fileSystem,
    workspace,
    settings,
    handler,
    router,
    roomDelivery,
    writerProfileService,
    capabilityFactory,
    contextBudgets,
    contextSources,
    resourceFiles,
    resourceProviderFactory,
    groupFiles,
    persistence,
    roomInstance,
    transcriptFiles,
    disposeStatusListener,
    disposeSessionSaveStatusListener,
    setTimeNow: (value: Date) => {
      timeNow = value;
    },
    posted,
    storeContext,
    pin,
    runProse,
    creativeVariationsGenerate,
    showVsTellGenerate,
    memory
  };
};
