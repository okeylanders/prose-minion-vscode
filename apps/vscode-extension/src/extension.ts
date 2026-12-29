/**
 * Extension entry point
 * Follows Clean Architecture principles:
 * - Dependency injection for services
 * - Separation of concerns
 * - Clear boundaries between layers
 */

/**
 * SPRINT 05 REFACTOR: ProseAnalysisService facade removed
 * Services now injected directly into ProseToolsViewProvider
 */

import * as vscode from 'vscode';
import * as path from 'node:path';
import { ProseToolsViewProvider } from './application/providers/ProseToolsViewProvider';
import { WorkshopRoomPresence } from './application/WorkshopRoomPresence';
import { WorkshopRoomRegistry } from './application/WorkshopRoomRegistry';
import { shippedChangelogPath } from './application/shippedChangelog';
import { WorkshopPanelProvider, workspaceIdentity } from './application/providers/WorkshopPanelProvider';
import { openSavedWorkshopSession } from './application/providers/WorkshopSavedSessionOpening';
import { WorkshopRecentSessions } from './application/providers/WorkshopRecentSessions';
import { LightboxPanelProvider } from './application/providers/LightboxPanelProvider';
// Core services + the Platform port type — imported via the public barrel only
// (ADR 2026-06-16 monorepo boundary; enforced by eslint no-restricted-imports).
import {
  Platform,
  SecretStorageService,
  ResourceLoaderService,
  AIResourceManager,
  AIResourceRefresh,
  StandardsService,
  ToolOptionsProvider,
  ProseStatsService,
  CadenceService,
  ScansionReports,
  CadenceSnapshots,
  CadencePronunciationWriter,
  CadenceListenService,
  ProjectWorkshopMeasures,
  StyleFlagsService,
  WordFrequencyService,
  AssistantToolService,
  DictionaryService,
  DictionaryHistoryStore,
  SavedReportStore,
  SavedReports,
  ContextAssistantService,
  WordSearchService,
  CategorySearchService,
  TextSourceResolver,
  ContextResourceResolver,
  AccountBalanceService,
  OpenRouterAccountClient,
  WorkshopSessionService,
  WorkshopRoomDeliveryService,
  RunWorkshopToolSidePass,
  WorkshopAnalysisSidePass,
  WorkshopPersonaCapabilityFactory,
  WorkshopHelpReference,
  WorkshopHighlightService,
  WorkshopContextIntakeService,
  WorkshopConversationSettingsService,
  WorkshopWriterProfileService,
  WorkshopSessionTimeService,
  WorkshopSessionStore,
  WorkshopSessionIndexBackfill,
  WorkshopNamedSessionOwners,
  WorkshopOpenRoomTodos,
  WorkshopOpenTabs,
  WorkshopSavedScreenPager,
  WorkshopSessionFileWatch,
  WorkshopSessionPersistenceCoordinator,
  WorkshopTranscriptRecallService,
  WorkshopLiveRoomBookmarkReader,
  WorkshopLiveRoomReactionReader,
  WorkshopLiveRoomSearchReader,
  WorkshopSavedSessionTodoStore,
  ProjectMemoryStore,
  ProjectMemoryLibrary,
  WorkshopTranscriptExportService,
  WorkshopTranscriptExportStore,
  OpenRouterModels,
  GesturePlaygroundService,
  CreativeVariationsService,
  ShowVsTellService,
  LexicalGravityModelService,
  LexicalGravityLensRepository,
  RejectedModelResponseRecoveryStore,
  RejectedModelResponseRecoveryShellPresenter,
  WorkshopStandingDirectiveService,
  LightboxService,
  LightboxReadingRunner,
  LightboxContextShelf,
  LightboxWriterBaseline,
  LightboxBoardStore,
  LightboxBoardLibrary,
  ProofreadService,
  DraftEditUseCase,
  DraftEditApplier,
  FileEditStagingService,
  ProjectFileEditGateway,
  ProjectFileCreateService,
  workshopExcerptFileEditDocument,
  workshopHistoryExcerptFile,
  WorkshopHistoryDiffCache,
  CraftFlagsService,
  HelperAgentService,
  EditorSelectionSnapshots,
  HELPER_TASK_POLICIES,
  ProjectFolderScan,
  ContextPathProposalChecker,
  ContextPathSettingsWriter,
  ContextPathSuggestionService,
  CraftFlagsUseCase,
  liveCatalogPrices,
  draftEditPriceCurrent,
  liveCatalogFacts,
  PassageSearchService,
  PassageSearchModelOrganizer,
  ProjectScopeFiles,
  PROMPT_BUDGETS,
  ProjectPassageSearchEngine,
  PassageSearchReportExport,
  ProjectWorkshopCategorySearch,
  liveCatalogReasoning,
  LightboxSetSourcePayload,
  CoreServices,
  AssistantExcerptSourceFinder,
  WindowServices,
  WORKSHOP_CONVERSATION_BEHAVIOR_SETTING,
  WORKSHOP_HELPER_DRAFTS_SETTING,
  WORKSHOP_HELPER_DRAFTS_LEGACY_KEY,
  WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION,
  coerceWorkshopConversationBehavior,
  toInclusiveLineRange,
  WorkshopPinnedContextStore,
  WorkshopImageAssetStore,
  OpenRouterSpeechClient,
  ReadAloudAudioStore,
  ReadAloudChoices,
  ReadAloudPlayback,
  ReadAloudService,
  SpeechCatalog,
  WorkshopImageStagedFiles,
  WorkshopPinnedContextLibrary,
  WorkshopPinnedContextRoomSeed,
  workshopPinnedContextPlatformOf,
} from '@prose-minion/core';
// VS Code adapters (app-local; the composition root wires them into the ports)
import { VsCodeSettingsStore } from './platform/vscode/VsCodeSettingsStore';
import { VsCodeFileSystem } from './platform/vscode/VsCodeFileSystem';
import { VsCodeFileWatcher } from './platform/vscode/VsCodeFileWatcher';
import { VsCodeFolderStorage } from './platform/vscode/VsCodeFolderStorage';
import { VsCodeWorkspace } from './platform/vscode/VsCodeWorkspace';
import { VsCodeShellService } from './platform/vscode/VsCodeShellService';
import { VsCodeFileHistory } from './platform/vscode/VsCodeFileHistory';
import {
  ADD_SELECTION_TO_WORKSHOP_MESSAGE_COMMAND,
  addSelectionToWorkshopMessage
} from './application/commands/addSelectionToWorkshopMessage';
import { VsCodeEditorContext } from './platform/vscode/VsCodeEditorContext';
import { VsCodeDocumentEditor } from './platform/vscode/VsCodeDocumentEditor';
import { VsCodeFileEditAuthorityEpoch } from './platform/vscode/VsCodeFileEditAuthorityEpoch';
import { VsCodeProjectFileHost } from './platform/vscode/fileCreation/VsCodeProjectFileHost';
import { VsCodeWorkshopHighlightDocuments } from './platform/vscode/VsCodeWorkshopHighlightDocuments';
import { VsCodeWorkshopProblemsReader } from './platform/vscode/VsCodeWorkshopProblemsReader';
import { CRAFT_FLAGS, WORKSHOP_HIGHLIGHTS, VsCodeIssueAnnotator } from './platform/vscode/VsCodeIssueAnnotator';
import { OpenFileInLightboxHost, openFileInLightbox } from './application/commands/openFileInLightbox';
import { shutDownExtension, workshopPersistenceLog, type ExtensionShutdownParts } from './application/extensionShutdown';
import { PricedDraftEditRuns } from './application/commands/pricedDraftEditRuns';
import { VsCodeDraftEditBuffers } from './platform/vscode/VsCodeDraftEditBuffers';
import { runRenamedSettingMigration } from './application/settings/renamedSettingMigration';
import { VsCodeSettingLevels } from './platform/vscode/VsCodeSettingLevels';
import {
  PROOFREAD_CLEAR_COMMAND,
  PROOFREAD_DISMISS_COMMAND,
  PROOFREAD_FIX_ALL_COMMAND,
  PROOFREAD_FIX_COMMAND,
  PROOFREAD_FLAG_COMMAND,
  PROOFREAD_REPLACE_COMMAND,
  ProofreadCommandHost,
  ProofreadEditorSnapshot,
  clearProofreadFlags,
  dismissProofreadIssue,
  fixAllProofreadIssues,
  proofreadAndFix,
  proofreadAndFlag,
  replaceProofreadIssue
} from './application/commands/proofreadCommands';
import {
  CRAFT_FLAGS_CLEAR_COMMAND,
  CRAFT_FLAGS_COMMAND,
  CRAFT_FLAGS_DISMISS_COMMAND,
  clearCraftFlags,
  dismissCraftFlag,
  runCraftFlags,
  type CraftFlagsCommandHost
} from './application/commands/craftFlagsCommands';

let proseToolsViewProvider: ProseToolsViewProvider | undefined;
let workshopPanelProvider: WorkshopPanelProvider | undefined;
let lightboxPanelProvider: LightboxPanelProvider | undefined;
let workshopRoomsForShutdown: WorkshopRoomRegistry | undefined;
let lightboxBoardLibrary: LightboxBoardLibrary | undefined;
let savedReportsForShutdown: SavedReports | undefined;
let audioStoreForShutdown: ReadAloudAudioStore | undefined;
let workshopPinnedContextStoreForShutdown: WorkshopPinnedContextStore | undefined;
let sessionIndexBackfillForShutdown: WorkshopSessionIndexBackfill | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  // Create output channel for logging
  const outputChannel = vscode.window.createOutputChannel('Prose Minion');
  context.subscriptions.push(outputChannel);

  const extensionInfo = context.extension.packageJSON as { version: string };

  outputChannel.appendLine('=== Prose Minion Extension Activated ===');
  outputChannel.appendLine(`>>> Version ${extensionInfo.version} <<<`);
  outputChannel.appendLine(`Extension URI: ${context.extensionUri.fsPath}`);

  // vscode.window.showInformationMessage('Prose Minion extension activated!');

  // #3's N3 (ADR 2026-11-05 amendment D8): the helper-drafts switch moved to a
  // Workshop-wide key. Awaited before anything reads it, so a writer who turned
  // drafts off is never drafted for once under the new key's default.
  await runRenamedSettingMigration(
    'workshop.helperDrafts',
    new VsCodeSettingLevels(WORKSHOP_HELPER_DRAFTS_SETTING.section, WORKSHOP_HELPER_DRAFTS_LEGACY_KEY, WORKSHOP_HELPER_DRAFTS_SETTING.key),
    outputChannel
  ).catch((error: unknown) => {
    outputChannel.appendLine(`[Settings] workshop.helperDrafts migration failed (${error instanceof Error ? error.name : 'error'})`);
  });

  // Platform ports (ADR 2026-06-16). Assembled once at the composition root: the
  // VS Code adapters translate to the vscode-free port shapes; the structural
  // ports (log, secrets) are the native vscode objects passed directly.
  const editorContext = new VsCodeEditorContext();
  context.subscriptions.push(editorContext);
  // Draft Edit's flags (ADR 2026-10-21 D7): diagnostics whose code actions call back into the commands below.
  const issueAnnotator = new VsCodeIssueAnnotator({
    dismiss: PROOFREAD_DISMISS_COMMAND,
    clear: PROOFREAD_CLEAR_COMMAND,
    replace: PROOFREAD_REPLACE_COMMAND,
    fixAll: PROOFREAD_FIX_ALL_COMMAND
  });
  context.subscriptions.push(issueAnnotator);
  // Craft Flags' own flags (Slice 3c): a second collection and source, with Dismiss and Clear only.
  const craftAnnotator = new VsCodeIssueAnnotator({ dismiss: CRAFT_FLAGS_DISMISS_COMMAND, clear: CRAFT_FLAGS_CLEAR_COMMAND }, CRAFT_FLAGS);
  context.subscriptions.push(craftAnnotator);
  const workshopHighlightCommands = {
    dismiss: 'prose-minion.dismissWorkshopHighlight',
    clear: 'prose-minion.clearWorkshopHighlights'
  };
  const workshopAnnotator = new VsCodeIssueAnnotator(workshopHighlightCommands, WORKSHOP_HIGHLIGHTS);
  const workshopHighlights = new WorkshopHighlightService(new VsCodeWorkshopHighlightDocuments(), workshopAnnotator);
  context.subscriptions.push(workshopAnnotator);
  const workshopProblemsReader = new VsCodeWorkshopProblemsReader();
  // Draft Edit's runs follow their open document's edits, and end when it closes (PR #171 F-03, F-04);
  // a review held when its document closes is logged, since VS Code gives no way to end it (PR #172 F-02, F-06).
  const documentEditor = new VsCodeDocumentEditor(outputChannel);
  context.subscriptions.push(documentEditor);
  const platform: Platform = {
    log: outputChannel,
    secrets: context.secrets,
    settings: new VsCodeSettingsStore(),
    globalState: context.globalState,
    fileSystem: new VsCodeFileSystem(),
    // A Workshop tab follows its session file on disk (ADR 2026-12-09 D1).
    fileWatcher: new VsCodeFileWatcher(),
    workspace: new VsCodeWorkspace(context.extensionUri),
    shell: new VsCodeShellService(),
    editor: editorContext,
    documents: documentEditor,
    annotations: issueAnnotator,
    craftAnnotations: craftAnnotator,
    // Over the built-in Git extension's API; spawns no process (ADR 2026-11-19 D12).
    fileHistory: new VsCodeFileHistory()
  };

  // SPRINT 01: Initialize infrastructure layer (dependency injection)
  const secretsService = new SecretStorageService(platform.secrets);

  // SPRINT 01: Create resource services (foundation)
  const resourceLoader = new ResourceLoaderService(platform.workspace.extensionPath, platform.fileSystem, outputChannel);
  // Built before the AI resource manager: the Workshop composite tool catalog
  // (Sprint 12 Phase 6) resolves configured resources through this factory.
  const contextResourceResolver = new ContextResourceResolver(
    platform.settings,
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );
  const aiResourceManager = new AIResourceManager(resourceLoader, secretsService, platform.settings, contextResourceResolver, outputChannel);
  // Lifecycle starts once at the composition root. Services only bind to the
  // manager-owned generation; none may rebuild all model scopes on startup.
  // Fire-and-forget, but never unobserved: the manager resets on rejection
  // and the next use retries, so this log is the only trace of a bad start.
  aiResourceManager.ensureInitialized().catch(error => {
    outputChannel.appendLine(`[extension] Initial AI resource build failed: ${error instanceof Error ? error.message : String(error)}`);
  });
  // The manager's key and model subscriptions live as long as the extension,
  // not a webview: the Proofread command uses it with none open (PR #171 F-01).
  const aiResourceRefresh = new AIResourceRefresh(aiResourceManager, secretsService, platform.settings, outputChannel);
  context.subscriptions.push(
    aiResourceRefresh,
    vscode.workspace.onDidChangeConfiguration(event => aiResourceRefresh.handleConfigurationChange(section => event.affectsConfiguration(section)))
  );
  const standardsService = new StandardsService(platform.workspace.extensionPath, platform.fileSystem, platform.settings, outputChannel);
  const toolOptions = new ToolOptionsProvider(platform.settings);

  // SPRINT 02: Create measurement services
  const proseStatsService = new ProseStatsService();
  const styleFlagsService = new StyleFlagsService();
  const wordFrequencyService = new WordFrequencyService(toolOptions, outputChannel);

  // SPRINT 03: Create analysis services
  const assistantToolService = new AssistantToolService(
    aiResourceManager,
    resourceLoader,
    toolOptions,
    WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION,
    outputChannel
  );
  const cadencePronunciations = new CadencePronunciationWriter(platform.settings, platform.workspace);
  const cadence = new CadenceService(
    () => platform.fileSystem.readFile(path.join(context.extensionPath, 'resources', 'cadence', 'pronunciations.v2.tsv.gz')),
    () => cadencePronunciations.readRaw()
  );
  // The Scansion writing tool measures before it sends: one host side for the window and every room.
  assistantToolService.setScansionReports(new ScansionReports(cadence, outputChannel));
  const dictionaryService = new DictionaryService(
    aiResourceManager,
    resourceLoader,
    toolOptions,
    outputChannel
  );
  // One shared ledger for every webview's Dictionary tab (ADR 2026-10-14).
  const dictionaryHistoryStore = new DictionaryHistoryStore(
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );
  // All analysis producers in this window share the same report queue (ADR 2026-12-15).
  const savedReports = new SavedReports(
    new SavedReportStore(platform.fileSystem, platform.workspace, outputChannel),
    platform,
    (uri, maximumBytes) => documentEditor.peekBounded(uri, maximumBytes)
  );
  savedReportsForShutdown = savedReports;
  context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => {
    savedReports.workspaceChanged();
    dictionaryHistoryStore.workspaceChanged();
  }));
  const contextAssistantService = new ContextAssistantService(
    aiResourceManager,
    resourceLoader,
    toolOptions,
    platform.settings,
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );

  // SPRINT 04: Create search service
  const wordSearchService = new WordSearchService(
    toolOptions,
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );

  // Shared infrastructure that previously leaked into MessageHandler. Build it
  // once here so extension.ts remains the single composition root.
  const textSourceResolver = new TextSourceResolver(
    platform.fileSystem,
    platform.workspace,
    platform.settings,
    platform.editor,
    outputChannel
  );
  const categorySearchService = new CategorySearchService(
    aiResourceManager,
    wordSearchService,
    platform.fileSystem,
    platform.workspace.extensionPath,
    outputChannel
  );
  const accountBalanceService = new AccountBalanceService(
    new OpenRouterAccountClient(secretsService, outputChannel),
    outputChannel
  );
  // The balance service is shared by BOTH webview surfaces, so its lifecycle
  // belongs here, not to any single MessageHandler's dispose (which would
  // strip the surviving surface's refresh listeners).
  context.subscriptions.push({ dispose: () => accountBalanceService.dispose() });

  const workshopWriterProfileService = new WorkshopWriterProfileService(
    platform.settings,
    outputChannel
  );
  // The Read in reader names a card's file from its group's authoritative listing (ADR 2026-11-20 S50).
  const workshopContextIntakeService = new WorkshopContextIntakeService(
    contextResourceResolver,
    platform.fileSystem,
    platform.workspace,
    contextResourceResolver
  );
  const pinnedContextPlatform = workshopPinnedContextPlatformOf(process.platform);
  const workshopPinnedContextStore = new WorkshopPinnedContextStore(
    platform.fileSystem,
    platform.workspace,
    outputChannel,
    { platform: pinnedContextPlatform }
  );
  // Its writes (Slice 3) are owed until they settle; deactivation drains them.
  workshopPinnedContextStoreForShutdown = workshopPinnedContextStore;
  const sessionLog = workshopPersistenceLog(outputChannel);
  const sessionStore = new WorkshopSessionStore(
    platform.fileSystem,
    platform.workspace,
    sessionLog
  );
  // The window's one writer of missing, broken or stale session indexes (ADR 2026-10-05 amendment 2026-12-09).
  // It takes no lock and writes no session file; recall never reaches it.
  const sessionIndexBackfill = new WorkshopSessionIndexBackfill(sessionStore.indexBackfillPort(), sessionLog);
  sessionStore.attachIndexBackfill(sessionIndexBackfill);
  sessionIndexBackfillForShutdown = sessionIndexBackfill;
  // One watch per window on the sessions folder; each tab follows its own file through it (ADR 2026-12-09 D2).
  const workshopSessionFiles = new WorkshopSessionFileWatch(platform.fileWatcher, () => {
    const availability = sessionStore.availability();
    return availability.available ? availability.sessionsDirectory : undefined;
  }, outputChannel);
  workshopSessionFiles.start();
  context.subscriptions.push(workshopSessionFiles);
  const projectMemoryStore = new ProjectMemoryStore(
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );
  // The project's Lexical Gravity lenses: one repository, for the widget's
  // routes and for the personas' read-only `lens.*` calls (ADR 2026-11-17 D16).
  const lexicalGravityLensRepository = new LexicalGravityLensRepository(
    platform.fileSystem,
    platform.workspace,
    outputChannel
  );
  const workshopHelpReference = new WorkshopHelpReference(
    platform.fileSystem,
    path.join(platform.workspace.extensionPath, 'resources', 'help'),
    extensionInfo.version,
    outputChannel,
    // The shipped changelog, read where it ships, so personas can answer "what's new"
    // (ADR 2026-11-17, addendum 2026-12-10, C1). vsce packages it as `changelog.md`.
    shippedChangelogPath(platform.workspace.extensionPath)
  );
  // The project's context paths (ADR 2026-11-19 D18): one scan, one checker over the real resolver's
  // `matchPatterns`, one user-level writer, shared by the Settings helper, a persona's `locations.*`
  // calls and her proposal card. Only the writer's Apply writes.
  const contextPathSettings = new ContextPathSettingsWriter(platform.settings);
  const projectFolderScan = new ProjectFolderScan(platform.fileSystem, platform.workspace, outputChannel);
  const contextPathChecker = new ContextPathProposalChecker(contextResourceResolver, contextPathSettings);
  // Conversation Widgets (ADR 2026-07-22): Gesture Playground's one
  // quality-first model call, routed through the manager-owned `widget` scope.
  const rejectedModelResponseRecovery = new RejectedModelResponseRecoveryStore(
    platform.fileSystem,
    platform.workspace,
    path.join(context.globalStorageUri.fsPath, 'recovery'),
    outputChannel
  );
  const rejectedModelResponseRecoveryPresenter = new RejectedModelResponseRecoveryShellPresenter(
    platform.shell,
    outputChannel
  );
  const gesturePlaygroundService = new GesturePlaygroundService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );
  const creativeVariationsService = new CreativeVariationsService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );
  const showVsTellService = new ShowVsTellService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );
  const lexicalGravityModelService = new LexicalGravityModelService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );

  // Lightbox boards (ADR 2026-10-19 D5, D12): the counted board from the same
  // measurement services the Metrics tab uses, kept in memory per source.
  // The writer's own average (Slice 4B): their other configured chapters,
  // measured with the board's own detectors, bounded and cached; no model.
  const lightboxWriterBaseline = new LightboxWriterBaseline({
    catalog: workshopContextIntakeService,
    fileSystem: platform.fileSystem,
    outputChannel
  });
  const lightboxService = new LightboxService(
    proseStatsService,
    wordFrequencyService,
    styleFlagsService,
    standardsService,
    {},
    lightboxWriterBaseline
  );
  // Lightbox readings (Slice 2B, D6–D9): the assistant model scope, one
  // active run per board, unusable paid bodies quarantined for recovery.
  const lightboxReadingRunner = new LightboxReadingRunner(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );
  context.subscriptions.push({ dispose: () => lightboxReadingRunner.dispose() });
  const lightboxContextShelf = new LightboxContextShelf();
  // Saved boards (Slice 5A, ADR 2026-10-19 D12 addendum): prose-minion/boards
  // in the workspace's one folder, the reload pointer in its workspace state.
  const lightboxBoardStore = new LightboxBoardStore(
    platform.fileSystem,
    platform.workspace,
    outputChannel,
    { memory: context.workspaceState }
  );
  lightboxBoardLibrary = new LightboxBoardLibrary({
    service: lightboxService,
    store: lightboxBoardStore,
    runs: lightboxReadingRunner,
    textSourceResolver,
    workspace: platform.workspace,
    outputChannel
  });
  const boardLibrary = lightboxBoardLibrary;
  context.subscriptions.push({ dispose: () => boardLibrary.dispose() });

  // Draft Edit (ADR 2026-10-21): the Proofread pass on the manager-owned
  // `proofread` scope, the applier (the one door to the writer's document),
  // and the one run per document that places its flags or makes its fixes.
  // The command and Workshop start the same watched run. Only the
  // flag-only starter enters CoreServices (2026-12-15 addendum).
  const reasoningCatalog = liveCatalogReasoning(outputChannel);
  const proofreadService = new ProofreadService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    reasoningCatalog,
    rejectedModelResponseRecovery,
    rejectedModelResponseRecoveryPresenter,
    outputChannel
  );
  const draftEditApplier = new DraftEditApplier(platform.documents);
  const draftEdit = new DraftEditUseCase(
    proofreadService,
    platform.documents,
    platform.annotations,
    draftEditApplier,
    outputChannel
  );
  // Persona file edits (ADR 2026-11-05 D4, D7): staging and the one gateway, over the same applier,
  // the resolver's every-candidate read and the room's excerpt.
  const fileEditAuthorityEpoch = new VsCodeFileEditAuthorityEpoch();
  context.subscriptions.push(fileEditAuthorityEpoch);
  const projectFileCreateService = new ProjectFileCreateService({
    resolver: contextResourceResolver,
    settings: platform.settings,
    epoch: fileEditAuthorityEpoch,
    host: new VsCodeProjectFileHost(platform.fileSystem),
    memory: context.workspaceState
  });
  // Craft Flags (Slice 3c): one call per category on the manager-owned `craft` scope, priced from the live
  // catalog before a run; its run takes no applier, so it only ever flags.
  const craftFlags = new CraftFlagsUseCase(
    new CraftFlagsService(
      aiResourceManager,
      resourceLoader.getPromptLoader(),
      liveCatalogPrices(outputChannel),
      reasoningCatalog,
      rejectedModelResponseRecovery,
      rejectedModelResponseRecoveryPresenter,
      outputChannel
    ),
    platform.documents,
    platform.craftAnnotations,
    outputChannel
  );

  // Proofread (Draft Edit Slices 1 to 3): the target is captured at the
  // gesture, in one synchronous read of the editor (ADR 2026-10-21 D5).
  const readProofreadDocument = (document: vscode.TextDocument, selection?: vscode.Selection): ProofreadEditorSnapshot => ({
    uri: document.uri.toString(),
    version: document.version,
    text: document.getText(),
    languageId: document.languageId,
    label: document.isUntitled ? document.fileName : vscode.workspace.asRelativePath(document.uri, false),
    ...(!selection || selection.isEmpty ? {} : { selection: { start: document.offsetAt(selection.start), end: document.offsetAt(selection.end) } })
  });
  const proofreadCommandHost: ProofreadCommandHost = {
    activeEditor: () => {
      const editor = vscode.window.activeTextEditor;
      return editor ? readProofreadDocument(editor.document, editor.selection) : undefined;
    },
    document: (uri) => {
      const document = vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri);
      return document && !document.isClosed ? readProofreadDocument(document) : undefined;
    },
    fixReview: () =>
      vscode.workspace.getConfiguration('proseMinion').get<string>('proofread.fixReview') === 'apply' ? 'apply' : 'preview',
    spellingConvention: () => vscode.workspace.getConfiguration('proseMinion').get<string>('proofread.spellingConvention'),
    wordList: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('proofread.wordList'),
    proofreadReasoning: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('proofread.reasoning'),
    confirm: async (message, action) =>
      (await vscode.window.showWarningMessage(message, { modal: true }, action)) === action,
    withProgress: (title, task) => vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title, cancellable: true },
      (progress, token) => {
        const controller = new AbortController();
        token.onCancellationRequested(() => controller.abort());
        return task(controller.signal, (message) => progress.report({ message }));
      }
    ),
    showInformation: (message, ...actions) => vscode.window.showInformationMessage(message, ...actions),
    showWarning: (message, ...actions) => vscode.window.showWarningMessage(message, ...actions),
    executeCommand: (command) => void vscode.commands.executeCommand(command)
  };
  // Craft Flags (Slice 3c): Proofread's editor and window, and its own categories, read at the gesture.
  const craftFlagsCommandHost: CraftFlagsCommandHost = {
    ...proofreadCommandHost,
    craftFlagCategories: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('craftFlags.categories'),
    craftFlagsReasoning: () => vscode.workspace.getConfiguration('proseMinion').get<unknown>('craftFlags.reasoning')
  };

  const draftEditBuffers = new VsCodeDraftEditBuffers(readProofreadDocument);
  context.subscriptions.push(draftEditBuffers);
  const draftEditRunStarter = new PricedDraftEditRuns({
    ...proofreadCommandHost,
    ...craftFlagsCommandHost,
    canonicalUri: (uri) => vscode.Uri.parse(uri, true).toString(),
    openBuffer: (uri, beside) => draftEditBuffers.open(uri, beside),
    priceCurrent: (scope, quote) => draftEditPriceCurrent(aiResourceManager, platform.settings, scope, quote)
  }, draftEdit, craftFlags);

  // The helper agent (ADR 2026-11-05 D4): small model jobs on the manager-owned `helper` scope, each a policy.
  const helperAgentService = new HelperAgentService(
    aiResourceManager,
    resourceLoader.getPromptLoader(),
    HELPER_TASK_POLICIES,
    reasoningCatalog,
    outputChannel,
    // For a task whose price is shown before its press. The helper sends no tier of its own.
    model => liveCatalogFacts(outputChannel, async () => ({})).facts(model).then(({ pricing }) => pricing)
  );

  // The project's context paths from Settings (ADR 2026-11-19 D18): the scan, checker and writer built
  // above; the helper drafts, and only Apply writes.
  const contextPathSuggestions = new ContextPathSuggestionService(
    projectFolderScan,
    helperAgentService,
    contextPathChecker,
    contextPathSettings,
    outputChannel
  );

  // Passage Search (ADR 2026-11-20 D1): the one engine, on the manager-owned `passageSearch` scope. It reads
  // scopes through the resolver's authoritative listing and prices a plan from the live catalog; callers own consent.
  // The organizing pass (D12) is the service's port: one call over a result's checked instances, on the same scope.
  const passageSearchFacts = liveCatalogFacts(outputChannel, model => aiResourceManager.captureRunPreferences('passageSearch', model));
  const projectScopeFiles = new ProjectScopeFiles({
    limits: PROMPT_BUDGETS.passageSearch,
    listing: contextResourceResolver,
    fileSystem: platform.fileSystem,
    workspace: platform.workspace,
    editor: editorContext
  });
  const cadenceSnapshots = new CadenceSnapshots(editorContext, cadence);
  context.subscriptions.push(cadenceSnapshots);
  const cadenceListen = new CadenceListenService(
    cadenceSnapshots, aiResourceManager, resourceLoader.getPromptLoader(),
    liveCatalogFacts(outputChannel, model => aiResourceManager.captureRunPreferences('cadence', model))
  );
  // A voice model reads a passage (ADR 2026-12-29). The sound stays in the extension's own storage, never the project.
  const audioFolder = vscode.Uri.joinPath(context.storageUri ?? context.globalStorageUri, 'read-aloud');
  const audioStore = new ReadAloudAudioStore(new VsCodeFolderStorage(audioFolder), outputChannel);
  audioStoreForShutdown = audioStore;
  const readAloud = new ReadAloudService({
    catalog: new SpeechCatalog(outputChannel), client: new OpenRouterSpeechClient(),
    keys: secretsService, helper: helperAgentService, store: audioStore, log: outputChannel,
    charged: call => {
      // Sound has no tokens to count. Its charge joins the window's total, and the balance is read again.
      aiResourceManager.recordTokenUsage({ promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: call.billedCostUsd }, call);
      accountBalanceService.scheduleRefresh();
    }
  });
  const workshopMeasures = new ProjectWorkshopMeasures(
    projectScopeFiles, proseStatsService, styleFlagsService, wordFrequencyService, wordSearchService, standardsService, cadence
  );
  const passageSearchEngine = new ProjectPassageSearchEngine(
    projectScopeFiles,
    new PassageSearchService(
      aiResourceManager,
      resourceLoader.getPromptLoader(),
      passageSearchFacts,
      outputChannel,
      new PassageSearchModelOrganizer(aiResourceManager, resourceLoader.getPromptLoader(), passageSearchFacts, outputChannel)
    ),
    outputChannel
  );

  // Selected Text (ADR 2026-11-14 D11): the window's one snapshot cache, over the editor port.
  const editorSelectionSnapshots = new EditorSelectionSnapshots(editorContext, outputChannel);
  context.subscriptions.push(editorSelectionSnapshots);

  // The Workshop card's Open report (ADR 2026-11-20 D21): the shared export, so one module writes every Passage Search report.
  const workshopPassageSearchReports = new PassageSearchReportExport(
    { shell: platform.shell, fileSystem: platform.fileSystem, workspace: platform.workspace },
    outputChannel
  );
  // Session-derived callbacks capture exactly one room. The stores, provider, and
  // project resources above remain window-owned (ADR 2026-11-25 D1–D4).
  const windowServices: WindowServices = {
    assistantExcerptFinder: new AssistantExcerptSourceFinder(contextResourceResolver, platform.fileSystem, outputChannel),
    assistantToolService,
    hasWorkshopConversation: () => workshopRooms.hasWorkshopConversation(),
    dictionaryService,
    dictionaryHistoryStore,
    savedReports,
    contextAssistantService,
    proseStatsService,
    workshopMeasures,
    cadenceSnapshots,
    cadencePronunciations,
    cadenceListen,
    readAloud,
    readAloudPlayback: new ReadAloudPlayback(),
    readAloudChoices: new ReadAloudChoices(platform.settings, platform.globalState),
    styleFlagsService,
    wordFrequencyService,
    wordSearchService,
    standardsService,
    aiResourceManager,
    aiResourceRefresh,
    secretsService,
    textSourceResolver,
    categorySearchService,
    accountBalanceService,
    workshopContextIntakeService,
    lightboxService,
    lightboxReadingRunner,
    lightboxContextShelf,
    lightboxBoardLibrary: boardLibrary,
    lightboxBoardStore,
    contextPathSuggestions,
    passageSearchEngine,
    // Images attached to Workshop messages (ADR 2026-12-09 D5): one store, its folder the session store's.
    workshopImageAssets: new WorkshopImageAssetStore(platform.fileSystem, sessionStore, outputChannel),
    // Which of them a removed, never-sent pill may take (P10): one record for every room of the window.
    workshopImageStagedFiles: new WorkshopImageStagedFiles()
  };
  const namedOwners = new WorkshopNamedSessionOwners();
  // The To-dos screen reaches a session another tab has open through that tab's room (ADR 2026-12-04 D5).
  const workshopOpenRoomTodos = new WorkshopOpenRoomTodos();
  // A persona may read this window's other open tabs, from their rooms (ADR 2026-10-05, amendment 2026-12-29).
  const workshopOpenTabs = new WorkshopOpenTabs({ openTabs: () => workshopPanelProvider?.openTabs() ?? { tabs: [], notLoaded: 0 } });
  const createRoomServices = (roomId: string): CoreServices => {
    const assistantToolService = windowServices.assistantToolService.forWorkshopRoom();
    const workshopSessionStore = sessionStore.forRoom(roomId);
    const workshopSessionService = new WorkshopSessionService(
      Date.now,
      coerceWorkshopConversationBehavior(
        platform.settings.get<unknown>(
          WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.section,
          WORKSHOP_CONVERSATION_BEHAVIOR_SETTING.key
        )
      )
    );
    const workshopRoomDeliveryService = new WorkshopRoomDeliveryService(
      workshopSessionService
    );
    const workshopAnalysisSidePass = new WorkshopAnalysisSidePass(
      assistantToolService,
      workshopSessionService,
      outputChannel
    );
    const workshopConversationSettingsService = new WorkshopConversationSettingsService(
      workshopSessionService,
      assistantToolService,
      platform.settings,
      outputChannel,
      workshopWriterProfileService
    );
    assistantToolService.setWorkshopWriterProfileSync(id => workshopConversationSettingsService.syncWriterProfile(id));
    const workshopStandingDirectiveService = new WorkshopStandingDirectiveService(
      workshopSessionService,
      workshopConversationSettingsService
    );
    const workshopSessionTimeService = new WorkshopSessionTimeService();
    const workshopPinnedContextLibrary = new WorkshopPinnedContextLibrary(
      workshopPinnedContextStore,
      workshopContextIntakeService,
      platform.fileSystem,
      () => workshopSessionPersistenceCoordinator.recallScope(),
      outputChannel,
      { platform: pinnedContextPlatform }
    );
    const workshopPinnedContextRoomSeed = new WorkshopPinnedContextRoomSeed(
      workshopPinnedContextLibrary,
      outputChannel,
      pinnedContextPlatform
    );
    const workshopSessionPersistenceCoordinator: WorkshopSessionPersistenceCoordinator = new WorkshopSessionPersistenceCoordinator(
      workshopSessionService,
      assistantToolService,
      workshopConversationSettingsService,
      workshopSessionTimeService,
      workshopSessionStore,
      workshopPinnedContextRoomSeed,
      sessionLog,
      {
        roomId,
        namedOwners,
        ensureAssistantReady: () => aiResourceManager.ensureInitialized()
      }
    );
    // Session recall reads the writer's other saved sessions through the
    // store's read-only methods; the coordinator tells it which room is live
    // and whether the workspace still holds (ADR 2026-10-05 §2, §9). Three
    // consumers: the persona capability factory, project memory's provenance,
    // and, through its CoreServices field, the Bookmarks screen's read-only
    // routes (ADR 2026-11-05 D8); no handler constructs it. Its bookmarks
    // operation also reads the open room's bookmarks, through a
    // read-only port over the session's full ledger, in the room's own
    // timezone (ADR 2026-11-05 D1).
    const workshopTranscriptRecallService = new WorkshopTranscriptRecallService(
      workshopSessionStore,
      workshopSessionPersistenceCoordinator,
      outputChannel,
      {
        liveSearch: new WorkshopLiveRoomSearchReader(
          workshopSessionService, () => workshopSessionPersistenceCoordinator.openRoomIdentity().sessionId
        ),
        liveRoom: new WorkshopLiveRoomBookmarkReader(
          workshopSessionService,
          () => workshopSessionTimeService.exportState().timezone
        ),
        // `transcript.reactions` reads the open room's reactions the same way (ADR 2026-12-04 D11).
        liveReactions: new WorkshopLiveRoomReactionReader(
          workshopSessionService,
          () => workshopSessionTimeService.exportState().timezone
        ),
        openTabs: workshopOpenTabs.forRoom(roomId, {
          workshopSessionService, workshopSessionPersistenceCoordinator, workshopSessionTimeService
        })
      }
    );
    // A persona's to-do changes in saved sessions write through their own port,
    // never recall: the store's claimed compare-and-swap, on the coordinator's queue (ADR 2026-11-19 D6, D6a).
    const workshopSavedSessionTodos = new WorkshopSavedSessionTodoStore(workshopSessionStore, workshopSessionPersistenceCoordinator, outputChannel);
    // The To-dos screen's saved-session pages: the store's read-only paged walk (ADR 2026-12-04 D3).
    const workshopSavedScreens = {
      roomId,
      pager: new WorkshopSavedScreenPager(workshopSessionStore, workshopSessionPersistenceCoordinator, outputChannel),
      openRooms: workshopOpenRoomTodos
    };
    const projectMemoryLibrary = new ProjectMemoryLibrary(
      projectMemoryStore,
      workshopSessionPersistenceCoordinator,
      workshopTranscriptRecallService,
      platform.settings,
      outputChannel
    );
    assistantToolService.setWorkshopProjectMemoryGrammar(() => projectMemoryLibrary.teachesGrammar());
    // The file-edit trailer is taught only while `workshop.fileEdits` is `ask` (ADR 2026-11-05 D9).
    assistantToolService.setWorkshopFileEditsGrammar(() => workshopConversationSettingsService.fileEditsOpen());
    assistantToolService.setWorkshopReactionsGrammar(() => workshopConversationSettingsService.personaReactionsOpen());
    // Optional instruction sets (drawings, …) are taught only while on; off leaves one line each (ADR 2026-12-09 D8).
    assistantToolService.setWorkshopOptionalInstructions(() => workshopConversationSettingsService.optionalInstructions());
    // How readily personas suggest notes picks the proposals prompt (`workshop.memory.suggestions`), read at each build.
    assistantToolService.setWorkshopMemorySuggestionLevel(() => workshopConversationSettingsService.memorySuggestionLevel());
    // A file's git history for personas (ADR 2026-11-19 D11): the host's history port, the saved
    // file, and the room's excerpt file, authorized as Re-read from file authorizes it.
    const fileAuthority = new WorkshopContextIntakeService(
      contextResourceResolver.countsOnly(), platform.fileSystem, platform.workspace, contextResourceResolver
    );
    const workshopHistoryPorts = {
      history: platform.fileHistory,
      fileSystem: platform.fileSystem,
      excerpt: workshopHistoryExcerptFile(workshopSessionService, fileAuthority),
      // One cache for every turn: a continuation never aligns the paragraphs again (PR #286 F-03).
      diffs: new WorkshopHistoryDiffCache()
    };
    // Each participant turn uses the same session, library and reference readers.
    // A rejected call's checked correction (ADR 2026-12-04 D9): the helper, its switch and the shipped prompts.
    const workshopCapabilityRepair = {
      helper: helperAgentService,
      settings: platform.settings,
      readPrompt: (path: string) => resourceLoader.getPromptLoader().loadPrompts([path])
    };
    const workshopPersonaCapabilityFactory = new WorkshopPersonaCapabilityFactory(
      dictionaryService,
      workshopAnalysisSidePass,
      contextResourceResolver,
      workshopSessionService,
      outputChannel,
      workshopTranscriptRecallService,
      projectMemoryLibrary,
      lexicalGravityLensRepository,
      workshopHelpReference,
      workshopHistoryPorts,
      { scan: projectFolderScan, checker: contextPathChecker },
      { intake: fileAuthority, reader: workshopProblemsReader },
      windowServices.workshopMeasures,
      projectScopeFiles,
      workshopCapabilityRepair,
      windowServices.savedReports,
      windowServices.dictionaryHistoryStore
    );
    const workshopToolSidePass = new RunWorkshopToolSidePass(
      assistantToolService,
      workshopAnalysisSidePass,
      workshopSessionService,
      workshopRoomDeliveryService,
      workshopPersonaCapabilityFactory,
      outputChannel,
      workshopWriterProfileService,
      () => workshopConversationSettingsService.getWebResearch().enabled,
      windowServices.savedReports
    );
    // Transcript export reads the live room's full ledger and writes write-once
    // documents under prose-minion/exports.
    const workshopTranscriptExportService = new WorkshopTranscriptExportService(
      workshopSessionService,
      new WorkshopTranscriptExportStore(platform.fileSystem, platform.workspace),
      Date.now,
      // Model slices name models from the host's catalog (ADR 2026-11-03 D8).
      (modelId) => OpenRouterModels.getDisplayName(modelId),
      () => workshopWriterProfileService.effectiveSetting().preferredAddress
    );

    // The excerpt's authorization on the write path reads a counts-only catalog: no pattern or path in the log (PR #229 N-01).
    const fileEditExcerpt = workshopExcerptFileEditDocument(
      workshopSessionService,
      new WorkshopContextIntakeService(
        contextResourceResolver.countsOnly(),
        platform.fileSystem,
        platform.workspace,
        contextResourceResolver
      )
    );
    const fileEditStaging = new FileEditStagingService({
      candidates: contextResourceResolver,
      excerpt: fileEditExcerpt,
      workspace: platform.workspace,
      fileSystem: platform.fileSystem,
      documents: platform.documents,
      log: outputChannel
    });
    const projectFileEditGateway = new ProjectFileEditGateway({
      candidates: contextResourceResolver,
      excerpt: fileEditExcerpt,
      workspace: platform.workspace,
      fileSystem: platform.fileSystem,
      documents: platform.documents,
      applier: draftEditApplier,
      epoch: fileEditAuthorityEpoch,
      log: outputChannel
    });
    const coreServices: CoreServices = {
      ...windowServices,
      draftEditRunStarter,
      readAloudFiles: projectScopeFiles,
      reportBatch: { files: projectScopeFiles, reports: windowServices.savedReports, assistant: assistantToolService },
      assistantToolService,
      workshopSessionService,
      workshopHighlights: workshopHighlights.forRoom(),
      projectFileEditGateway,
      projectFileCreateService,
      fileEditStaging,
      workshopRoomDeliveryService,
      workshopPersonaCapabilityFactory,
      workshopToolSidePass,
      workshopConversationSettingsService,
      workshopWriterProfileService,
      workshopSessionTimeService,
      workshopSessionPersistenceCoordinator,
      workshopTranscriptExportService,
      gesturePlaygroundService,
      creativeVariationsService,
      showVsTellService,
      lexicalGravityModelService,
      lexicalGravityLensRepository,
      workshopStandingDirectiveService,
      projectMemory: projectMemoryLibrary,
      workshopPinnedContext: {
        library: workshopPinnedContextLibrary,
        takeFirstRoomReport: () => workshopPinnedContextRoomSeed.takeFirstRoomReport()
      },
      editorSelectionSnapshots,
      helperAgentService,
      workshopTranscriptRecallService,
      workshopSavedSessionTodos,
      workshopSavedScreens,
      workshopSessionFiles,
      contextPathProposals: { checker: contextPathChecker, settings: contextPathSettings },
      // A persona's passage-search card (ADR 2026-11-20 D20): the same engine, the resolver's authoritative
      // listing a request is settled against, and the shared report export the sidebar's Save uses.
      workshopPassageSearch: {
        engine: passageSearchEngine,
        listing: contextResourceResolver,
        reports: workshopPassageSearchReports,
        category: new ProjectWorkshopCategorySearch(projectScopeFiles, categorySearchService, workshopPassageSearchReports)
      }
    };
    return coreServices;
  };
  // Binding the slot here captures the folders at attachment, including for the first legacy panel.
  const workshopRooms = new WorkshopRoomRegistry(createRoomServices, sessionStore, new WorkshopRoomPresence(), outputChannel);
  workshopRoomsForShutdown = workshopRooms;

  // Migrate API key from settings to SecretStorage if needed
  void migrateApiKeyToSecrets(secretsService, outputChannel);

  const recentSessions = new WorkshopRecentSessions(sessionStore, async (id, currentWorkspace) => {
    if (!workshopPanelProvider) { return 'Workshop is unavailable.'; }
    return workshopPanelProvider.openRecentSession(id, currentWorkspace);
  });

  // Initialize application layer
  proseToolsViewProvider = new ProseToolsViewProvider(
    context.extensionUri,
    windowServices,
    outputChannel,
    platform,
    {
      surface: 'sidebar',
      recentWorkshopSessions: request => recentSessions.handle(request),
      unsavedWorkshopSessions: request => workshopPanelProvider?.unsavedSessions.handle(request)
        ?? Promise.resolve({ rows: [], error: 'Workshop is unavailable.' }),
      openWorkshop: () => workshopPanelProvider?.openOrReveal(),
      newWorkshopTab: () => workshopPanelProvider?.newWorkshopTab(),
      openLightbox: () => lightboxPanelProvider?.openOrReveal()
    },
    audioFolder
  );

  // Register webview provider
  console.log('Registering webview provider:', ProseToolsViewProvider.viewType);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      ProseToolsViewProvider.viewType,
      proseToolsViewProvider,
      {
        webviewOptions: {
          retainContextWhenHidden: true
        }
      }
    )
  );
  console.log('Webview provider registered successfully');

  // Workshop editor-tab surface (ADR 2026-07-03, Sprint 1: shell only).
  // The registry binds each panel to its room before installing the handler.
  workshopPanelProvider = new WorkshopPanelProvider(
    context.extensionUri,
    workshopRooms,
    outputChannel,
    platform,
    {
      revealWorkshopRoom: (roomId, turnId) => workshopPanelProvider?.showRoom(roomId, turnId) ?? false,
      // A removed session file's Close (ADR 2026-12-09 D7): the tab closes as its X closes it.
      closeWorkshopRoom: (roomId) => workshopPanelProvider?.closeRoom(roomId) ?? false,
      // A persona's saved-session link (ADR 2026-12-04 D13): the provider's reveal-or-open, then the landing.
      openSavedWorkshopSession: (sessionId, turnId, part) => workshopPanelProvider
        ? openSavedWorkshopSession(workshopPanelProvider, sessionId, turnId, workspaceIdentity, part)
        : Promise.resolve('failed'),
      openAssistantSettings: () => {
        void vscode.commands.executeCommand('prose-minion.openSettingsOverlay');
      }
    },
    audioFolder
  );
  context.subscriptions.push(
    workshopPanelProvider,
    ...WorkshopPanelProvider.viewTypes.map(viewType =>
      vscode.window.registerWebviewPanelSerializer(viewType, workshopPanelProvider!))
  );

  // Lightbox editor-tab surface (ADR 2026-10-19 D1): the same window-level
  // bundle again, and its own serializer so a reload restores the tab.
  lightboxPanelProvider = new LightboxPanelProvider(
    context.extensionUri,
    windowServices,
    outputChannel,
    platform,
    {
      surface: 'lightbox',
      workshopTray: workshopRooms.tray,
      captureWorkshopHandoff: () => workshopPanelProvider?.captureLightboxTarget(),
      openAssistantSettings: () => {
        void vscode.commands.executeCommand('prose-minion.openSettingsOverlay');
      },
      // A focus change after the tray rendered cannot redirect this click into another room.
      openWorkshop: trayToken => workshopPanelProvider?.openTray(trayToken)
    }
  );
  context.subscriptions.push(
    lightboxPanelProvider,
    vscode.window.registerWebviewPanelSerializer(
      LightboxPanelProvider.viewType,
      lightboxPanelProvider
    )
  );

  const focusToolsView = () => {
    void vscode.commands.executeCommand('prose-minion.toolsView.focus');
  };

  const getSelectionPayload = () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('No active text editor');
      return undefined;
    }

    const selection = editor.selection;
    const text = editor.document.getText(selection);

    if (!text) {
      vscode.window.showWarningMessage('No text selected');
      return undefined;
    }

    const uri = editor.document.uri;
    const relativePath = vscode.workspace.asRelativePath(uri, false);
    const lineRange = toInclusiveLineRange({
      startLine: selection.start.line,
      endLine: selection.end.line,
      endCharacter: selection.end.character
    });

    return { text, uri, relativePath, lineRange };
  };

  const sendSelection = (
    target: 'assistant' | 'dictionary',
    payload: NonNullable<ReturnType<typeof getSelectionPayload>>,
    autoRun?: boolean
  ) => {
    proseToolsViewProvider?.sendSelectionToWebview({
      text: payload.text,
      sourceUri: payload.uri.toString(),
      relativePath: payload.relativePath,
      ...payload.lineRange,
      target,
      autoRun
    });
    focusToolsView();
  };

  const handleAssistantSelection = () => {
    const payload = getSelectionPayload();
    if (!payload) {
      return;
    }
    sendSelection('assistant', payload);
  };

  // Workshop seeding (Sprint 3): same selection-payload path as the sidebar's
  // assistant command, but the destination is the Workshop panel's session —
  // seedExcerpt routes WORKSHOP_SET_EXCERPT through the panel's own
  // MessageHandler, so guards and provenance match a webview pin exactly.
  const handleWorkshopSelection = () => {
    const payload = getSelectionPayload();
    if (!payload) {
      return;
    }
    return workshopPanelProvider?.seedExcerpt({
      text: payload.text,
      source: {
        kind: 'editor-selection',
        sourceUri: payload.uri.toString(),
        relativePath: payload.relativePath,
        startLine: payload.lineRange.startLine,
        endLine: payload.lineRange.endLine
      }
    });
  };

  // Selected Text (ADR 2026-11-14 D12): the selection is captured at the gesture, through the editor port and
  // the snapshot service, and offered to the Workshop as a seed. The room's excerpt is never touched.
  const handleAddSelectionToWorkshopMessage = () => addSelectionToWorkshopMessage({
    hasEditor: () => editorContext.currentSelection() !== undefined,
    capture: () => editorSelectionSnapshots.capture(),
    stageSelectedText: (snapshotId) =>
      workshopPanelProvider?.stageSelectedText(snapshotId) ?? Promise.resolve({ opened: false, reason: 'unavailable' }),
    showWarning: (message) => { void vscode.window.showWarningMessage(message); },
    log: (line) => outputChannel.appendLine(line)
  });

  // Lightbox seeding. seedSource boards through the panel's own
  // MessageHandler, into the same handler code as the webview's own requests.
  // A whole file (a menu's URI, or the active editor's) goes through
  // openFileInLightbox, which refuses untitled, non-disk and non-text sources
  // before anything is sent, and takes the shared service's source request
  // before VS Code loads the document (PR #152 F-01).
  const openFileInLightboxHost: OpenFileInLightboxHost<vscode.Uri> = {
    toUri: (value) => (value instanceof vscode.Uri ? value : undefined),
    activeDocument: () => vscode.window.activeTextEditor?.document,
    openTextDocument: (uri) => vscode.workspace.openTextDocument(uri),
    asRelativePath: (uri) => vscode.workspace.asRelativePath(uri, false),
    beginSourceRequest: () => lightboxService.beginSourceRequest(),
    seedSource: (payload, ticket) => lightboxPanelProvider?.seedSource(payload, ticket) ?? false,
    showWarning: (message) => void vscode.window.showWarningMessage(message),
    showInformation: (message) => void vscode.window.showInformationMessage(message),
    log: (line) => outputChannel.appendLine(line)
  };
  const handleOpenFileInLightbox = (target?: unknown) => openFileInLightbox(target, openFileInLightboxHost);

  // The selection when there is one; with nothing selected, the active file.
  const handleLightboxSelection = () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('No active text editor');
      return;
    }
    const selection = editor.selection;
    const text = editor.document.getText(selection);
    if (!text) {
      void handleOpenFileInLightbox();
      return;
    }
    const uri = editor.document.uri;
    const lineRange = toInclusiveLineRange({
      startLine: selection.start.line,
      endLine: selection.end.line,
      endCharacter: selection.end.character
    });
    const payload: LightboxSetSourcePayload = {
      sourceUri: uri.toString(),
      relativePath: vscode.workspace.asRelativePath(uri, false),
      text,
      startLine: lineRange.startLine,
      endLine: lineRange.endLine
    };
    lightboxPanelProvider?.seedSource(payload);
  };

  const handleWordLookupSelection = () => {
    const payload = getSelectionPayload();
    if (!payload) {
      return;
    }
    vscode.window.showInformationMessage(`Running dictionary lookup for word/phrase "${payload.text}"...`);
    sendSelection('dictionary', payload, true);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('prose-minion.assistantSelection', handleAssistantSelection),
    vscode.commands.registerCommand('prose-minion.analyzeSelection', handleAssistantSelection),
    vscode.commands.registerCommand('prose-minion.wordLookupSelection', handleWordLookupSelection),
    vscode.commands.registerCommand('prose-minion.showOutputChannel', () => {
      outputChannel.appendLine('[Command] Showing Prose Minion output channel');
      outputChannel.show(true);
    }),
    vscode.commands.registerCommand('prose-minion.openSettingsOverlay', () => {
      focusToolsView();
      proseToolsViewProvider?.openSettings();
    }),
    vscode.commands.registerCommand('prose-minion.openWorkshop', () => workshopPanelProvider?.openOrReveal()),
    vscode.commands.registerCommand('prose-minion.newWorkshopTab', () => workshopPanelProvider?.newWorkshopTab()),
    vscode.commands.registerCommand('prose-minion.reopenWorkshopRoom', () => workshopPanelProvider?.reopenClosedRoom()),
    vscode.commands.registerCommand('prose-minion.workshopSelection', handleWorkshopSelection),
    vscode.commands.registerCommand(ADD_SELECTION_TO_WORKSHOP_MESSAGE_COMMAND, handleAddSelectionToWorkshopMessage),
    vscode.commands.registerCommand('prose-minion.openLightbox', () => {
      lightboxPanelProvider?.openOrReveal();
    }),
    vscode.commands.registerCommand('prose-minion.lightboxSelection', handleLightboxSelection),
    vscode.commands.registerCommand('prose-minion.openFileInLightbox', handleOpenFileInLightbox),
    vscode.commands.registerCommand(PROOFREAD_FLAG_COMMAND, () => proofreadAndFlag(proofreadCommandHost, draftEdit)),
    vscode.commands.registerCommand(PROOFREAD_FIX_COMMAND, () => proofreadAndFix(proofreadCommandHost, draftEdit)),
    vscode.commands.registerCommand(PROOFREAD_REPLACE_COMMAND, (uri?: unknown, issueId?: unknown) =>
      replaceProofreadIssue(proofreadCommandHost, draftEdit, uri, issueId)),
    vscode.commands.registerCommand(PROOFREAD_FIX_ALL_COMMAND, (uri?: unknown) =>
      fixAllProofreadIssues(proofreadCommandHost, draftEdit, uri)),
    vscode.commands.registerCommand(PROOFREAD_CLEAR_COMMAND, (uri?: unknown) => clearProofreadFlags(proofreadCommandHost, draftEdit, uri)),
    vscode.commands.registerCommand(PROOFREAD_DISMISS_COMMAND, (uri?: unknown, issueId?: unknown) => dismissProofreadIssue(draftEdit, uri, issueId)),
    vscode.commands.registerCommand(workshopHighlightCommands.clear, () => workshopHighlights.clearAll()),
    vscode.commands.registerCommand(workshopHighlightCommands.dismiss, (uri?: unknown, id?: unknown) => {
      if (typeof uri === 'string' && typeof id === 'string') { workshopHighlights.dismiss(uri, id); }
    }),
    vscode.commands.registerCommand(CRAFT_FLAGS_COMMAND, () => runCraftFlags(craftFlagsCommandHost, craftFlags)),
    vscode.commands.registerCommand(CRAFT_FLAGS_CLEAR_COMMAND, (uri?: unknown) => clearCraftFlags(craftFlagsCommandHost, craftFlags, uri)),
    vscode.commands.registerCommand(CRAFT_FLAGS_DISMISS_COMMAND, (uri?: unknown, issueId?: unknown) => dismissCraftFlag(craftFlags, uri, issueId))
  );
}

export async function deactivate(): Promise<void> {
  // Producers stop first, then what they owe is awaited (`shutDownExtension`; PR #183 F-03).
  const parts: ExtensionShutdownParts = {
    workshopPanel: workshopPanelProvider,
    lightboxPanel: lightboxPanelProvider,
    workshopSessions: workshopRoomsForShutdown,
    lightboxBoards: lightboxBoardLibrary,
    savedReports: savedReportsForShutdown,
    audio: audioStoreForShutdown,
    projectMemory: undefined, // Each room drains its pending memory writes together with its checkpoint.
    pinnedContext: workshopPinnedContextStoreForShutdown,
    sessionIndexBackfill: sessionIndexBackfillForShutdown
  };
  workshopPanelProvider = undefined;
  lightboxPanelProvider = undefined;
  workshopRoomsForShutdown = undefined;
  lightboxBoardLibrary = undefined;
  savedReportsForShutdown = undefined;
  audioStoreForShutdown = undefined;
  workshopPinnedContextStoreForShutdown = undefined;
  sessionIndexBackfillForShutdown = undefined;
  await shutDownExtension(parts);
  console.log('Prose Minion extension is now deactivated');
}

/**
 * Migrate API key from settings to SecretStorage
 * This is a one-time migration for users upgrading from the settings-based approach
 */
async function migrateApiKeyToSecrets(
  secretsService: SecretStorageService,
  outputChannel: vscode.OutputChannel
): Promise<void> {
  try {
    // Check if key already exists in SecretStorage
    const existingKey = await secretsService.getApiKey();
    if (existingKey) {
      outputChannel.appendLine('[Migration] API key already exists in SecretStorage, skipping migration');
      return;
    }

    // Check if old setting has a value
    const config = vscode.workspace.getConfiguration('proseMinion');
    const oldKey = config.get<string>('openRouterApiKey');

    if (oldKey && oldKey.trim().length > 0) {
      // Migrate to SecretStorage
      await secretsService.setApiKey(oldKey.trim());
      outputChannel.appendLine('[Migration] API key migrated to SecretStorage');

      // Clear old setting
      await config.update('openRouterApiKey', undefined, vscode.ConfigurationTarget.Global);
      outputChannel.appendLine('[Migration] Cleared old API key setting');

      // Show notification to user
      vscode.window.showInformationMessage(
        'Your API key has been migrated to secure storage for better security.'
      );
    } else {
      outputChannel.appendLine('[Migration] No API key found in settings, no migration needed');
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    outputChannel.appendLine(`[Migration] Error during API key migration: ${message}`);
    // Don't show error to user as migration is not critical
  }
}
