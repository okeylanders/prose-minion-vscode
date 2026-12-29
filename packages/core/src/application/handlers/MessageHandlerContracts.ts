import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopLightboxTray } from '@/application/services/workshop/WorkshopLightboxTray';
import type { LightboxWorkshopPorts } from '@handlers/domain/LightboxHandoffRoute';
import type { WorkshopLocationsProposalPorts } from '@handlers/domain/workshop/WorkshopLocationsProposalHandler';
import type { WorkshopPassageSearchPorts } from '@handlers/domain/workshop/WorkshopPassageSearchHandler';
import type { WorkshopSavedSessionTodos } from '@/application/services/workshop/todos/WorkshopSavedSessionTodos';
import type { ContextPathSuggestions } from '@/application/services/contextPaths/ContextPathSuggestionService';
import type { ProjectFileEditGateway } from '@/application/services/fileEdits/ProjectFileEditGateway';
import type { FileEditStaging } from '@/domain/models/FileEditStaging';
import type { HelperAgent } from '@services/helper/HelperTaskPolicies';
import type { PassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
import type {
  AnalysisResultMessage,
  CategorySearchResultMessage,
  ContextResultMessage,
  DictionaryResultMessage,
  ErrorMessage,
  ExtensionToWebviewMessage,
  LightboxWorkshopHandoff,
  LightboxWorkshopHandoffOutcome,
  MetricsResultMessage,
  SearchResultMessage,
  StatusMessage,
  TokenUsageUpdateMessage,
  RecentWorkshopSessionsRequest,
  RecentWorkshopSessionsResultPayload,
  UnsavedWorkshopSessionsRequest,
  UnsavedWorkshopSessionsResultPayload,
  WorkshopComposerDraftRestoredMessage,
  WorkshopSavedSessionTabOutcome,
  WorkshopWidgetConfigRestoredMessage,
  WorkshopSessionStateMessage
} from '@messages';
import type { ProjectMemoryLibrary } from '@/application/services/workshop/memory/ProjectMemoryLibrary';
import type { WorkshopPinnedContextServices } from '@/application/services/workshop/pinnedContext/WorkshopPinnedContextPorts';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AIResourceRefresh } from '@orchestration/AIResourceRefresh';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type {
  WorkshopRoomDeliveryService
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
import type { RunWorkshopToolSidePass } from '@/application/services/workshop/RunWorkshopToolSidePass';
import type { WorkshopPersonaCapabilityFactory } from '@/application/services/workshop/WorkshopPersonaCapability';
import type { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
import type { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import type { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import type { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { WorkshopTranscriptExportService } from '@/application/services/workshop/export/WorkshopTranscriptExportService';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type { EditorSelectionSnapshots } from '@/application/services/workshop/selection/EditorSelectionSnapshots';
import type { ContextAssistantService } from '@services/analysis/ContextAssistantService';
import type { DictionaryService } from '@services/dictionary/DictionaryService';
import type { WorkshopMeasurePort } from '@/application/services/workshop/measure/WorkshopMeasurePort';
import type { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import type { CadenceListenService } from '@services/cadenceListen/CadenceListenService';
import type { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import type { ProseStatsService } from '@services/measurement/ProseStatsService';
import type { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import type { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import type { StandardsService } from '@services/resources/StandardsService';
import type { CategorySearchService } from '@services/search/CategorySearchService';
import type { WordSearchService } from '@services/search/WordSearchService';
import type { AccountBalanceService } from '@/infrastructure/account';
import type { GesturePlaygroundService } from '@services/widgets/GesturePlaygroundService';
import type {
  CreativeVariationsService
} from '@services/widgets/creativeVariations/CreativeVariationsService';
import type { ShowVsTellService } from '@services/widgets/showVsTell/ShowVsTellService';
import type { LexicalGravityModelService } from '@services/widgets/LexicalGravityModelService';
import type { LexicalGravityLensRepository } from '@/infrastructure/storage/LexicalGravityLensRepository';
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import type { DictionaryHistoryStore } from '@/infrastructure/storage/DictionaryHistoryStore';
import type { WorkshopStandingDirectiveService } from '@/application/services/workshop/directives/WorkshopStandingDirectiveService';
import type { TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
import type { LightboxService } from '@/infrastructure/lightbox/LightboxService';
import type { LightboxReadingRunner } from '@/infrastructure/lightbox/LightboxReadingRunner';
import type { LightboxContextShelf } from '@/infrastructure/lightbox/LightboxContextShelf';
import type { LightboxBoardStore } from '@/infrastructure/storage/LightboxBoardStore';
import type { LightboxBoardLibrary } from '@/application/services/lightbox/LightboxBoardLibrary';
import type { PlatformDisposable } from '@/platform';
import type { WorkshopSavedScreenPorts } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPorts';
import type { WorkshopSessionFileWatch } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';

/**
 * Narrow application-facing secrets seam. The infrastructure implementation is
 * SecretStorageService, but handlers depend only on the operations they use.
 */
export interface SecretsPort {
  getApiKey(): Promise<string | undefined>;
  setApiKey(key: string): Promise<void>;
  deleteApiKey(): Promise<void>;
  /** Fires when the stored key changes (set/clear/migration). */
  onDidChange(listener: () => void): PlatformDisposable;
}

/** Raw host transport used to deliver a typed message to the webview. */
export type MessageTransport = (
  message: ExtensionToWebviewMessage
) => PromiseLike<unknown>;

export type WorkshopBranchDraftMessage = WorkshopComposerDraftRestoredMessage | WorkshopWidgetConfigRestoredMessage;

/** A fresh room slot and editor group bound to the Branch gesture. */
export interface WorkshopBranchDestination {
  /** The source tab’s visible room label when it differs from its session title. */
  readonly sourceTitle?: string;
  open(checkpoint: WorkshopPersistedSessionV2, drafts: readonly WorkshopBranchDraftMessage[]): Promise<void>;
}

/**
 * UI capabilities owned by the host shell and exposed to core message handlers.
 * Kept named so new cross-surface actions extend one contract instead of
 * growing anonymous callback bags at each boundary.
 */
export interface WorkshopUiActions {
  recentWorkshopSessions?: (request: RecentWorkshopSessionsRequest) =>
    Promise<Omit<RecentWorkshopSessionsResultPayload, 'requestId'>>;
  /** Present only for the sidebar's launcher and Settings page. */
  unsavedWorkshopSessions?: (request: UnsavedWorkshopSessionsRequest) =>
    Promise<Omit<UnsavedWorkshopSessionsResultPayload, 'requestId'>>;
  /** Only the Workshop panel attaches its mutation routes and projected settings. */
  surface?: 'sidebar' | 'lightbox' | 'workshop';
  /** The window's MRU Workshop tray, read-only from the Lightbox. */
  workshopTray?: WorkshopLightboxTray;
  /** Capture the destination synchronously, before the source cut enters its operation queue. */
  reserveWorkshopBranch?: () => WorkshopBranchDestination;
  /** Show a room's tab, at a message when one is named (its end, with a notice, when the room no longer holds it). */
  revealWorkshopRoom?: (roomId: string, turnId?: string) => boolean;
  /**
   * A persona's saved-session link (ADR 2026-12-04 D13; O3): show the tab
   * that holds the session, or open it in a new one, then land on its turn
   * there (on a split reply's part, when named). The Workshop panel's alone.
   * The saved-item screens and an in-tab Open of a room with work use it too (#74).
   */
  openSavedWorkshopSession?: (sessionId: string, turnId: string | undefined, part?: number) => Promise<WorkshopSavedSessionTabOutcome>;
  /** Close a room's tab by its slot id, as its X does (ADR 2026-12-09 D7 Close). The Workshop panel's alone. */
  closeWorkshopRoom?: (roomId: string) => boolean;
  openWorkshop?: (trayToken?: string) => void | Promise<void>;
  newWorkshopTab?: () => void;
  /** Opens or reveals the Lightbox tab (ADR 2026-10-19 D1); the sidebar's OPEN_LIGHTBOX calls it. */
  openLightbox?: () => void;
  /**
   * Carries a Lightbox handoff into the Workshop (ADR 2026-10-19 D11): the
   * composition root reveals the Workshop and routes it through the Workshop
   * panel's own MessageHandler. Settles with the Workshop's answer: opened by
   * a visible Workshop, or why not (PR #150 F-03).
   */
  captureWorkshopHandoff?: LightboxWorkshopPorts['captureWorkshopHandoff'];
  handOffToWorkshop?: (handoff: LightboxWorkshopHandoff) => Promise<LightboxWorkshopHandoffOutcome>;
  openAssistantSettings?: () => void;
  /** How this webview reaches kept audio (ADR 2026-12-29 D7). Only a surface with a player has it. */
  audio?: import('./domain/ReadAloudRoute').ReadAloudHost;
}

/** Per-MessageHandler replay cache. Never share this across webview lifetimes. */
export interface ResultCache {
  analysis?: AnalysisResultMessage;
  dictionary?: DictionaryResultMessage;
  context?: ContextResultMessage;
  metrics?: MetricsResultMessage;
  search?: SearchResultMessage;
  categorySearch?: CategorySearchResultMessage;
  status?: StatusMessage;
  error?: ErrorMessage;
  tokenUsage?: TokenUsageUpdateMessage;
  workshopSession?: WorkshopSessionStateMessage;
}

/**
 * Services constructed once by the app composition root and injected into the
 * application layer. This is intentionally a plain bundle, not a DI container.
 */
export interface CoreServices {
  /** The window's shared, flag-only command entry (ADR 2026-10-21, 2026-12-15). */
  draftEditRunStarter: import('@/application/services/DraftEditRunStarter').DraftEditRunStarter;
  reportBatch?: import('@/application/services/workshop/reportBatch/WorkshopReportBatch').ReportBatchPorts;
  /** Where a persona's read-aloud card finds a configured file (ADR 2026-12-29 D9). */
  readAloudFiles?: import('./domain/workshop/WorkshopReadAloudHandler').WorkshopReadAloudPorts['files'];
  assistantExcerptFinder?: Pick<import('@/infrastructure/context/AssistantExcerptSourceFinder').AssistantExcerptSourceFinder, 'find'>;
  /** This room's read-only Workshop diagnostic sets, when the host supports them. */
  workshopHighlights?: import('@/application/services/workshop/highlights/WorkshopHighlightEditor').WorkshopHighlightEditor;
  assistantToolService: AssistantToolService;
  dictionaryService: DictionaryService;
  /** Shared Dictionary-tab lookup history, persisted under prose-minion/history (ADR 2026-10-14). */
  dictionaryHistoryStore: DictionaryHistoryStore;
  savedReports: SavedReports;
  contextAssistantService: ContextAssistantService;
  /** Window-local probe used when a picker changes the Workshop scope's speed. */
  hasWorkshopConversation?: () => boolean;
  proseStatsService: ProseStatsService;
  workshopMeasures: WorkshopMeasurePort;
  cadenceSnapshots: CadenceSnapshots;
  cadencePronunciations: CadencePronunciationWriter;
  cadenceListen: CadenceListenService;
  /** A voice model reads a passage (ADR 2026-12-29). Built in `extension.ts`; no handler constructs it. */
  readAloud: import('@/application/services/readAloud/ReadAloudService').ReadAloudService;
  /** The writer's voice model and voices, one for the window. */
  readAloudChoices: import('@/application/services/readAloud/ReadAloudChoices').ReadAloudChoices;
  /** Which view is sounding, one for the window. */
  readAloudPlayback: import('@/application/services/readAloud/ReadAloudPlayback').ReadAloudPlayback;
  styleFlagsService: StyleFlagsService;
  wordFrequencyService: WordFrequencyService;
  wordSearchService: WordSearchService;
  standardsService: StandardsService;
  aiResourceManager: AIResourceManager;
  /**
   * The manager's extension-lifetime key and model subscriptions (PR #171
   * F-01): a key change rebuilds it once, however many surfaces ask.
   */
  aiResourceRefresh: AIResourceRefresh;
  secretsService: SecretsPort;
  textSourceResolver: TextSourceResolver;
  categorySearchService: CategorySearchService;
  accountBalanceService: AccountBalanceService;
  /**
   * Workshop session aggregate (ADR 2026-07-03). Composition-root-owned so the
   * thread outlives any single webview's MessageHandler — reopening the panel
   * or reloading its webview rehydrates from this one instance.
   */
  workshopSessionService: WorkshopSessionService;
  workshopRoomDeliveryService: WorkshopRoomDeliveryService;
  workshopPersonaCapabilityFactory: WorkshopPersonaCapabilityFactory;
  workshopToolSidePass: RunWorkshopToolSidePass;
  /** Configured-resource intake for Workshop's context selector flows (Sprint 12). */
  workshopContextIntakeService: WorkshopContextIntakeService;
  /** Serialized Behavior + Writer Profile live-prompt coordination across webview surfaces. */
  workshopConversationSettingsService: WorkshopConversationSettingsService;
  /** Global writer-authored profile, deliberately outside the session aggregate. */
  workshopWriterProfileService: WorkshopWriterProfileService;
  /** Session clock and successful-delivery notice ledger. */
  workshopSessionTimeService: WorkshopSessionTimeService;
  /** Ordered aggregate + conversation archive persistence boundary. */
  workshopSessionPersistenceCoordinator: WorkshopSessionPersistenceCoordinator;
  /** Full-ledger transcript export to prose-minion/exports (Markdown, JSON, HTML). */
  workshopTranscriptExportService: WorkshopTranscriptExportService;
  /** Gesture Playground pre-commit dictionary + menu generation (ADR 2026-07-22). */
  gesturePlaygroundService: GesturePlaygroundService;
  /** Creative Variations' complete-set generation and strict response boundary. */
  creativeVariationsService: CreativeVariationsService;
  /** Show vs. Tell's one-call workup generation and strict response boundary. */
  showVsTellService: ShowVsTellService;
  /** Lexical Gravity's two explicit model seams: preview and lens building. */
  lexicalGravityModelService: LexicalGravityModelService;
  /** Project-owned reusable lexical fields under prose-minion/lenses. */
  lexicalGravityLensRepository: LexicalGravityLensRepository;
  /** Serialized standing-frame replacement and session commit coordinator. */
  workshopStandingDirectiveService: WorkshopStandingDirectiveService;
  /** Lightbox boards: the counted board per source, kept in memory (ADR 2026-10-19 D5, D12). */
  lightboxService: LightboxService;
  /** Lightbox readings: one active run per board on the assistant engine (ADR 2026-10-19 D6, D7). */
  lightboxReadingRunner: LightboxReadingRunner;
  /** Lightbox context files: inform readings, never evidence (ADR 2026-10-19 D9). */
  lightboxContextShelf: LightboxContextShelf;
  /** Saved Lightbox boards on disk: one queue for the boards folder and the reload pointer (Slice 5A). */
  lightboxBoardStore: LightboxBoardStore;
  /** When boards are saved, opened and restored, over the service, the store and the runner (Slice 5A). */
  lightboxBoardLibrary: LightboxBoardLibrary;
  /**
   * Project memory (ADR 2026-11-04 D13): the one library, whose writes are
   * the writer's (Slice 3's `WorkshopProjectMemoryHandler`) and owed until
   * they settle.
   */
  projectMemory: ProjectMemoryLibrary;
  /**
   * Workshop pinned context (ADR 2026-11-04 D9): the one library over the
   * list's store, and the room seed's first-room report. Slice 3's handler
   * reads and changes the list through the library, behind its port; the
   * room seed reads it at room starts.
   */
  workshopPinnedContext: WorkshopPinnedContextServices;
  /**
   * Session recall (ADR 2026-10-05; ADR 2026-11-05 D8): the one service,
   * whose writer-facing reads serve the Bookmarks screen. Personas reach it
   * only through the capability factory; no handler constructs it.
   */
  workshopTranscriptRecallService: WorkshopTranscriptRecallService;
  /**
   * Selected Text (ADR 2026-11-14 D11): the window's snapshots of the
   * editor's selection, by host-minted id. Built in `extension.ts` over the
   * `EditorContext` port; no handler constructs it.
   */
  editorSelectionSnapshots: EditorSelectionSnapshots;
  /** A persona's saved-session to-do changes (ADR 2026-11-19 D6): the write port. No handler constructs it. */
  workshopSavedSessionTodos?: WorkshopSavedSessionTodos;
  /**
   * The window's image files beside the sessions (ADR 2026-12-09 D5): built
   * once in `extension.ts`, shared by every room. No handler constructs it;
   * without it, images are refused.
   */
  workshopImageAssets?: import('@/infrastructure/storage/WorkshopImageAssetStore').WorkshopImageAssetStore;
  /**
   * Which of those files a removed pill may take (ADR 2026-12-09 P10): one
   * per window, built in `extension.ts`, so every open room's holdings count.
   */
  workshopImageStagedFiles?: import('@/application/services/workshop/images/WorkshopImageStagedFiles').WorkshopImageStagedFiles;
  /** The To-dos screen (ADR 2026-12-04 D3, D5): the room's pager and the window's open rooms. No handler constructs them. */
  workshopSavedScreens?: WorkshopSavedScreenPorts;
  /** The window's watch on the sessions folder (ADR 2026-12-09 D2): one per window, shared by every room. No handler constructs it. */
  workshopSessionFiles?: WorkshopSessionFileWatch;
  /** A persona's context-paths card (ADR 2026-11-19 D27): C1's checker and settings writer. No handler constructs them. */
  contextPathProposals?: WorkshopLocationsProposalPorts;
  /** A persona's passage-search card (ADR 2026-11-20 D20): the engine, the listing and the report file. No handler constructs them. */
  workshopPassageSearch?: WorkshopPassageSearchPorts;
  /**
   * Persona file edits (ADR 2026-11-05 D7): the one gateway from a staged
   * proposal to a project file, through Draft Edit's applier. No handler
   * constructs it.
   */
  projectFileEditGateway: ProjectFileEditGateway;
  /** One per window. The room owns the writer's press and durable card checkpoint (File Edits D15). */
  projectFileCreateService: import('@/application/services/fileCreation/ProjectFileCreateService').ProjectFileCreation;
  /**
   * Persona file edits' staging (ADR 2026-11-05 D4): a frame's target staged
   * to an identity, class and baseline when a reply is read. Built in
   * `extension.ts` (`FileEditStagingService`).
   */
  fileEditStaging: FileEditStaging;
  /**
   * The helper agent (ADR 2026-11-05 D4): small model jobs on the `helper`
   * scope, each a policy. It proposes and never writes; no handler
   * constructs it.
   */
  helperAgentService: HelperAgent;
  /**
   * The project's context paths, set up from Settings (ADR 2026-11-19 D18):
   * the folder scan, the helper's draft, the one checker and the held
   * proposal's Apply. Built in `extension.ts`; no handler constructs it.
   */
  contextPathSuggestions: ContextPathSuggestions;
  /**
   * Passage Search (ADR 2026-11-20 D1): scopes to files, then the reads, on
   * the `passageSearch` scope. Callers own consent; no handler constructs
   * it.
   */
  passageSearchEngine: PassageSearchEngine;
}

/** Services the sidebar and Lightbox can use without attaching a Workshop room. */
export type WindowServices = Pick<CoreServices,
  | 'assistantExcerptFinder'
  | 'assistantToolService'
  | 'dictionaryService'
  | 'dictionaryHistoryStore'
  | 'savedReports'
  | 'contextAssistantService'
  | 'hasWorkshopConversation'
  | 'proseStatsService'
  | 'workshopMeasures'
  | 'cadenceSnapshots'
  | 'cadencePronunciations'
  | 'cadenceListen'
  | 'readAloud'
  | 'readAloudChoices'
  | 'readAloudPlayback'
  | 'styleFlagsService'
  | 'wordFrequencyService'
  | 'wordSearchService'
  | 'standardsService'
  | 'aiResourceManager'
  | 'aiResourceRefresh'
  | 'secretsService'
  | 'textSourceResolver'
  | 'categorySearchService'
  | 'accountBalanceService'
  | 'workshopContextIntakeService'
  | 'lightboxService'
  | 'lightboxReadingRunner'
  | 'lightboxContextShelf'
  | 'lightboxBoardLibrary'
  | 'lightboxBoardStore'
  | 'contextPathSuggestions'
  | 'passageSearchEngine'
  | 'workshopImageAssets'
  | 'workshopImageStagedFiles'
>;
