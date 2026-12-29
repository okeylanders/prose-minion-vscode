/**
 * `@prose-minion/core` — public API surface (ADR 2026-06-16, monorepo split).
 *
 * This is the ONLY entry point app shells (`apps/vscode-extension`, future
 * `apps/desktop`) may import from. Core internals stay private behind their
 * `@`-aliases; an eslint `no-restricted-imports` rule in each app package bans
 * deep `@/`-reaches into core so the contract has teeth.
 *
 * Re-export rule: `export *` ONLY over a bounded, stable surface; everything
 * else is a NAMED re-export so the public API is visible at a glance. The two
 * `export *`s below qualify — the whole shared message/types contract and the
 * whole platform-port set, both bounded and stable. (They ship runtime values
 * too — `@shared/types` includes the `MessageType` enum + `createEnvelope`,
 * `@/platform` the port shapes — that's fine; just don't `export *` a grab-bag.)
 *
 * The webview never imports this barrel (webpack points its entry straight at
 * `presentation/webview/index.tsx`), so the barrel stays host-side only — it
 * does not pull React/DOM into the extension bundle.
 */

// --- Shared contract: message envelope, MessageType, payloads, context/sources types ---
export * from '@shared/types';

// --- Platform ports (the interfaces each app's adapters implement) + the Platform bundle ---
export * from '@/platform';

// --- Shared contract: Workshop startup notice (version + screenshot names) ---
export {
  WORKSHOP_NOTICE_SHOT_DIR,
  WORKSHOP_NOTICE_SHOTS,
  WORKSHOP_STARTUP_NOTICE_DISMISSED_KEY,
  WORKSHOP_STARTUP_NOTICE_VERSION
} from '@shared/constants/workshopNotices';
export type { WorkshopNoticeShot } from '@shared/constants/workshopNotices';

// --- Application: host message router ---
export { MessageHandler } from '@/application/handlers/MessageHandler';
export type {
  CoreServices,
  WindowServices,
  MessageTransport,
  ResultCache,
  SecretsPort,
  WorkshopBranchDestination,
  WorkshopBranchDraftMessage,
  WorkshopUiActions
} from '@/application/handlers/MessageHandlerContracts';

export { workshopLightboxTray, type WorkshopLightboxTray } from '@/application/services/workshop/WorkshopLightboxTray';

// --- Application: Workshop session aggregate (ADR 2026-07-03) ---
export {
  WorkshopSessionService,
  WorkshopSessionActiveRunPersistenceError
} from '@/application/services/workshop/WorkshopSessionService';
export type {
  WorkshopSessionHydrationResult
} from '@/application/services/workshop/WorkshopSessionRecords';
export {
  parseWorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
export type {
  WorkshopConversationLogicalKey,
  WorkshopRuntimeConversationBindings,
  WorkshopSessionStateV1,
  WorkshopStoredTodoItemV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
export {
  WorkshopSessionTimeService,
  parseWorkshopSessionTemporalStateV1,
  workshopGuestConversationKey
} from '@/application/services/workshop/WorkshopSessionTimeService';
export type {
  WorkshopPersonaConversationKey,
  WorkshopPreparedTimeNotice,
  WorkshopSessionTemporalStateV1,
  WorkshopSessionTimeRuntimeState,
  WorkshopTimeNoticeReason
} from '@/application/services/workshop/WorkshopSessionTimeService';
export { isWorkshopBranchTitle } from '@/application/services/workshop/WorkshopSessionTitles';
export { PRIMARY_WORKSHOP_ROOM_ID, isWorkshopRoomId } from '@/application/services/workshop/WorkshopRoomSlot';
export { WorkshopNamedSessionOwners, WorkshopSessionOwnedError } from '@/application/services/workshop/WorkshopNamedSessionOwners';
export {
  WorkshopSessionPersistenceCoordinator
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
export type {
  WorkshopRoomCloseDestination,
  WorkshopSessionHydrateResult,
  WorkshopSessionListData
} from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
export {
  WORKSHOP_NO_ROOM_SEED
} from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
export type {
  WorkshopRoomSeed
} from '@/application/services/workshop/pinnedContext/WorkshopRoomSeed';
export {
  parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
export type {
  WorkshopPersistedSessionV1,
  WorkshopPersistedSessionV2,
  WorkshopPersistedSummaryV1
} from '@/application/services/workshop/WorkshopPersistedSession';
export { RunWorkshopToolSidePass } from '@/application/services/workshop/RunWorkshopToolSidePass';
export {
  WorkshopRoomDeliveryService
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
export { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
export { WorkshopPersonaCapabilityFactory } from '@/application/services/workshop/WorkshopPersonaCapability';
export { WorkshopContextIntakeService } from '@/application/services/workshop/WorkshopContextIntakeService';
export { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
export {
  WorkshopTranscriptExportService
} from '@/application/services/workshop/export/WorkshopTranscriptExportService';
export {
  WorkshopTranscriptRecallService
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
export { WorkshopOpenTabs, type WorkshopOpenTab } from '@/application/services/workshop/openTabs/WorkshopOpenTabs';
export { WorkshopLiveRoomSearchReader } from '@/application/services/workshop/WorkshopLiveRoomSearchReader';
export { WorkshopLiveRoomBookmarkReader } from '@/application/services/workshop/WorkshopLiveRoomBookmarkReader';
export { WorkshopLiveRoomReactionReader } from '@/application/services/workshop/WorkshopLiveRoomReactionReader';
export { WorkshopSavedSessionTodoStore } from '@/application/services/workshop/todos/WorkshopSavedSessionTodoStore';
export { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
export { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
export { WorkshopSessionFileWatch } from '@/application/services/workshop/sessionSync/WorkshopSessionFileWatch';
export { ProjectMemoryLibrary } from '@/application/services/workshop/memory/ProjectMemoryLibrary';
export { ProjectMemoryStore } from '@/infrastructure/storage/ProjectMemoryStore';
export { WorkshopPinnedContextStore } from '@/infrastructure/storage/WorkshopPinnedContextStore';
export { WorkshopImageAssetStore } from '@/infrastructure/storage/WorkshopImageAssetStore';
export { WorkshopImageStagedFiles } from '@/application/services/workshop/images/WorkshopImageStagedFiles';
export { WorkshopPinnedContextLibrary } from '@/application/services/workshop/pinnedContext/WorkshopPinnedContextLibrary';
export { WorkshopPinnedContextRoomSeed } from '@/application/services/workshop/pinnedContext/WorkshopPinnedContextRoomSeed';
export { workshopPinnedContextPlatformOf } from '@shared/types/workshopPinnedContext';
export {
  RejectedModelResponseRecoveryStore,
  RejectedModelResponseRecoveryShellPresenter,
  persistRejectedModelResponse,
  recoveryLocationNotice
} from '@/infrastructure/storage/RejectedModelResponseRecoveryStore';
export type {
  RejectedModelResponseRecovery,
  RejectedModelResponseRecoveryPresenter,
  RejectedModelResponseRecoveryReceipt
} from '@/infrastructure/storage/RejectedModelResponseRecoveryStore';
export type { RecoverableToolName } from '@messages';
export { WorkshopStandingDirectiveService } from '@/application/services/workshop/directives/WorkshopStandingDirectiveService';
export { LexicalGravityModelService } from '@services/widgets/LexicalGravityModelService';
export { WorkshopHelpReference } from '@/application/services/workshop/help/WorkshopHelpReference';
export { LexicalGravityLensRepository } from '@/infrastructure/storage/LexicalGravityLensRepository';
export { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
export { SavedReports } from '@/application/services/savedReports/SavedReports';
export { DictionaryHistoryStore } from '@/infrastructure/storage/DictionaryHistoryStore';
export { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
// Selected Text: the editor's selection by snapshot id (ADR 2026-11-14 D11)
export { EditorSelectionSnapshots } from '@/application/services/workshop/selection/EditorSelectionSnapshots';
export type { EditorSelectionSnapshot } from '@/application/services/workshop/selection/WorkshopSelectedTextAttachment';
// Seed delivery: a handoff opens only on the panel's grant (PR #150 F-03)
export {
  WORKSHOP_SEED_TIMEOUT_MS,
  WorkshopSeedDelivery
} from '@/application/services/workshop/WorkshopSeedDelivery';
export type {
  WorkshopSeedDeliveryOptions,
  WorkshopSeedDeliveryPorts
} from '@/application/services/workshop/WorkshopSeedDelivery';
export { GesturePlaygroundService } from '@services/widgets/GesturePlaygroundService';
export { CreativeVariationsService } from '@services/widgets/creativeVariations/CreativeVariationsService';
export { ShowVsTellService } from '@services/widgets/showVsTell/ShowVsTellService';
export {
  buildGestureDirective
} from '@/application/services/workshop/widgets/gesturePlayground/GesturePlaygroundDirective';
export {
  WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION,
  inspectWorkshopWidgetRecommendation
} from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';
export {
  stripWorkshopWidgetRecommendationControl
} from '@/utils/workshopWidgetRecommendationProtocol';
export {
  WORKSHOP_WIDGET_CATALOG,
  workshopWidgetDescriptor,
  workshopWidgetLabel,
  isWorkshopWidgetId,
  isLiveWorkshopWidgetId,
  workshopWidgetArtifactKind,
  workshopWidgetIdFromArtifactKind
} from '@shared/constants/workshopWidgets';
export type {
  WorkshopWidgetDescriptor,
  WorkshopWidgetGroupDescriptor,
  WorkshopWidgetRail,
  WorkshopWidgetGroupName
} from '@shared/constants/workshopWidgets';

// --- Infrastructure: Workshop workspace-session store ---
export {
  WorkshopSessionStore,
  WorkshopSessionStoreUnavailableError,
  WorkshopSessionFileReadError,
  WorkshopSessionNewerVersionError,
  WorkshopNamedSessionNotFoundError,
  WorkshopNamedSessionIdentityConflictError
} from '@/infrastructure/storage/WorkshopSessionStore';
export { WorkshopSessionIndexBackfill } from '@/infrastructure/storage/WorkshopSessionIndexBackfill';
export type {
  WorkshopSessionStoreAvailability,
  WorkshopSessionStoreUnavailableReason,
  WorkshopUnsavedRoomRow,
  WorkshopStoredSessionSummary
} from '@/infrastructure/storage/WorkshopSessionStore';

// --- Infrastructure: Workshop transcript exports ---
export { WorkshopTranscriptExportStore } from '@/infrastructure/storage/WorkshopTranscriptExportStore';

// --- Infrastructure: secrets ---
export { SecretStorageService } from '@/infrastructure/secrets/SecretStorageService';

// --- Infrastructure: AI resource orchestration ---
export { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
export { AIResourceManager } from '@orchestration/AIResourceManager';
export { OpenRouterModels } from '@providers/OpenRouterModels';
export { AIResourceRefresh } from '@orchestration/AIResourceRefresh';

// --- Infrastructure: services (measurement / analysis / dictionary / search / resources / shared) ---
export { CadenceListenService } from '@services/cadenceListen/CadenceListenService';
export { ReadAloudService } from '@/application/services/readAloud/ReadAloudService';
export { ReadAloudPlayback } from '@/application/services/readAloud/ReadAloudPlayback';
export { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
export { SpeechCatalog } from '@/infrastructure/api/speech/SpeechCatalog';
export { OpenRouterSpeechClient } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
export { ReadAloudAudioStore } from '@/infrastructure/storage/ReadAloudAudioStore';
export { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
export { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
export { CadenceService } from '@services/measurement/CadenceService';
export { ScansionReports } from '@services/analysis/scansion/ScansionReports';
export { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
export { ProseStatsService } from '@services/measurement/ProseStatsService';
export { StyleFlagsService } from '@services/measurement/StyleFlagsService';
export { WordFrequencyService } from '@services/measurement/WordFrequencyService';
export { AssistantToolService } from '@services/analysis/AssistantToolService';
export { ContextAssistantService } from '@services/analysis/ContextAssistantService';
export { DictionaryService } from '@services/dictionary/DictionaryService';
export { WordSearchService } from '@services/search/WordSearchService';
export { CategorySearchService } from '@services/search/CategorySearchService';
export type {
  CategorySearchSource, CategorySearchPlanInput, CategorySearchPlan, CategorySearchPlanResult,
  CategorySearchRunControl, CategorySearchCallCounts, CategorySearchRunResult
} from '@services/search/CategorySearchService';
export { StandardsService } from '@services/resources/StandardsService';
export { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
export { TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
export { AssistantExcerptSourceFinder } from '@/infrastructure/context/AssistantExcerptSourceFinder';
export { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
export { LightboxService, type LightboxSourceTicket } from '@/infrastructure/lightbox/LightboxService';
export { LightboxReadingRunner } from '@/infrastructure/lightbox/LightboxReadingRunner';
export { LightboxContextShelf } from '@/infrastructure/lightbox/LightboxContextShelf';
export { LightboxWriterBaseline } from '@/infrastructure/lightbox/LightboxWriterBaseline';
export { LightboxBoardStore, type LightboxBoardMemory } from '@/infrastructure/storage/LightboxBoardStore';
export { LightboxBoardLibrary } from '@/application/services/lightbox/LightboxBoardLibrary';
export {
  AccountBalanceService,
  OpenRouterAccountClient
} from '@/infrastructure/account';

// --- Draft Edit (ADR 2026-10-21): the Proofread and Craft Flags passes, their runs, and the adapter's helpers ---
export type {
  DraftEditRunApproval, DraftEditRunEstimate, DraftEditRunRefusal, DraftEditRunRequest, DraftEditRunResult, DraftEditRunStarter
} from '@/application/services/DraftEditRunStarter';
export { ProofreadService } from '@services/proofread/ProofreadService';
export { liveCatalogPrices, draftEditPriceCurrent, type DraftEditModelEstimate } from '@services/draftEdit/DraftEditPricing';
export { CraftFlagsService } from '@services/craftFlags/CraftFlagsService';
export { HelperAgentService } from '@services/helper/HelperAgentService';
// Passage Search (ADR 2026-11-20 D1): the engine callers hold, built once at the composition root.
export { PassageSearchService } from '@services/search/passage/PassageSearchService';
export { PassageSearchModelOrganizer } from '@services/search/passage/PassageSearchModelOrganizer';
export { liveCatalogFacts } from '@services/search/passage/PassageSearchPrices';
export { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
export { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
export { ProjectPassageSearchEngine, type PassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
export { ProjectWorkshopCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
export { PassageSearchReportExport } from '@handlers/domain/PassageSearchReportExport';
export { HELPER_TASK_POLICIES } from '@services/helper/HelperTaskPolicies';
export { ProjectFolderScan } from '@/application/services/contextPaths/ProjectFolderScan';
export { ContextPathProposalChecker } from '@/application/services/contextPaths/ContextPathProposalChecker';
export { ContextPathSettingsWriter } from '@/application/services/contextPaths/ContextPathSettingsWriter';
export { ContextPathSuggestionService } from '@/application/services/contextPaths/ContextPathSuggestionService';
export { liveCatalogReasoning } from '@orchestration/ReasoningCatalog';
export {
  CraftFlagsUseCase,
  type CraftFlagsApproval,
  type CraftFlagsBegin,
  type CraftFlagsGesture,
  type CraftFlagsRunPlan
} from '@/application/services/draftEdit/CraftFlagsUseCase';
export { describeCraftFlagsOutcome, describeCraftFlagsPlan } from '@/application/services/draftEdit/craftFlagsSummary';
export { CRAFT_FLAG_CATEGORIES, craftFlagCategoriesOf, type CraftFlagCategory, type CraftFlagsOutcome, type CraftFlagsPass } from '@/domain/models/CraftFlag';
export {
  DraftEditUseCase,
  type DraftEditBegin,
  type DraftEditGesture,
  type DraftEditQuickFixOutcome,
  type DraftEditQuickFixRequest,
  type DraftEditRunHooks,
  type DraftEditRunPlan
} from '@/application/services/draftEdit/DraftEditUseCase';
export { DraftEditApplier } from '@/application/services/draftEdit/DraftEditApplier';
export { ProjectFileCreateService } from '@/application/services/fileCreation/ProjectFileCreateService';
export type {
  ProjectDirectoryChain, ProjectFileAuthority, ProjectFileFault, ProjectFileHost, ProjectFileInspection,
  ProjectFilePublication, ProjectFileReceipt, ProjectFileRefusal, ProjectFileRemoval, StagedProjectFile
} from '@/application/services/fileCreation/ProjectFileCreate';
export { ProjectFileEditGateway } from '@/application/services/fileEdits/ProjectFileEditGateway';
export type { FileEditApplyOutcome, FileEditApplyState, FileEditOperationOutcome } from '@/application/services/fileEdits/ProjectFileEditGateway';
export { FileEditStagingService } from '@/application/services/fileEdits/FileEditStagingService';
export * from '@/domain/models/FileEdit';
export * from '@/domain/models/FileEditStaging';
export { workshopExcerptFileEditDocument } from '@/application/services/workshop/WorkshopExcerptFileEditDocument';
export { workshopHistoryExcerptFile } from '@/application/services/workshop/history/WorkshopHistoryFiles';
export { WORKSHOP_HISTORY_GIT_READY_MS } from '@/application/services/workshop/history/WorkshopHistoryCapability';
export { WorkshopHighlightService, type WorkshopHighlightDocuments } from '@/application/services/workshop/highlights/WorkshopHighlightService';
export {
  WORKSHOP_PROBLEMS_BOUNDS,
  workshopProblemTextPrefix,
  type WorkshopProblemRow,
  type WorkshopProblemsPage,
  type WorkshopProblemsReader,
  type WorkshopProblemsPorts
} from '@/application/services/workshop/problems/WorkshopProblemsPort';
export { WorkshopHistoryDiffCache } from '@/application/services/workshop/history/WorkshopHistoryDiffCache';
export { describeDraftEditOutcome, describeQuickFixOutcome, type DraftEditSummary } from '@/application/services/draftEdit/draftEditSummary';
export {
  DRAFT_EDIT_LANGUAGE_IDS,
  DRAFT_EDIT_PASS_POLICIES,
  PROOFREAD_SPELLING_CONVENTIONS,
  isProofreadSpellingConvention,
  type DraftEditFixReport,
  type DraftEditOutcome,
  type DraftEditPass,
  type DraftEditReview,
  type DraftEditTarget,
  type ProofreadPass,
  type ProofreadSettings,
  type ProofreadSpellingConvention
} from '@/domain/models/DraftEdit';
export { proofreadWordList } from '@/utils/proofread/proofreadWordList';
export { CRAFT_FLAGS_REASONING_LEVELS, REASONING_LEVELS, craftFlagsReasoningLevelOf, reasoningLevelOf, type ReasoningLevel } from '@/domain/models/ReasoningLevel';
export { shiftRanges, type TextChange } from '@/utils/draftEdit/shiftRanges';
