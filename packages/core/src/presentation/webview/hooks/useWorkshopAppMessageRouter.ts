/**
 * Testable extension-to-webview route composition for WorkshopApp.
 *
 * The frame's generic routes (models, tokens, balance, API-key status) come
 * from the shared full-tab chrome fragment; this table adds only the
 * Workshop's own messages on top of it.
 */

import type { useWorkshopBranchEdit } from '@hooks/domain/workshop/useWorkshopBranchEdit';
import type { UseWorkshopSessionDraftReturn } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import { MessageType } from '@messages';
import type {
  WorkshopRevealTurnMessage,
  CopyResultSuccessMessage,
  ErrorMessage,
  SaveResultSuccessMessage,
  StatusMessage
} from '@messages';
import type { useWorkshopRoomSearchView } from '@hooks/domain/workshop/useWorkshopRoomSearchView';
import type { UseStartupNoticeReturn } from '@hooks/domain/useStartupNotice';
import {
  buildFullTabChromeRoutes,
  FullTabChromeRouteDeps
} from '@hooks/fulltab/useFullTabChrome';
import type { useWorkshopHighlightPrompt } from '@hooks/domain/workshop/useWorkshopHighlightPrompt';
import type { useWorkshopPastedText } from '@hooks/domain/workshop/useWorkshopPastedText';
import type { UseWorkshopImagesReturn } from '@hooks/domain/workshop/useWorkshopImages';
import type { UseWorkshopImageViewerReturn } from '@hooks/domain/workshop/useWorkshopImageViewer';
import type { UseWorkshopRoomReturn } from '@hooks/domain/workshop/useWorkshopRoom';
import type { UseWorkshopSessionsReturn } from '@hooks/domain/workshop/useWorkshopSessions';
import type { useWorkshopSentAttachments } from '@hooks/domain/workshop/useWorkshopSentAttachments';
import type { UseWorkshopReadInReturn } from '@hooks/domain/workshop/useWorkshopReadIn';
import type { UseWorkshopBookmarksReturn } from '@hooks/domain/workshop/useWorkshopBookmarks';
import type { UseWorkshopReactionsReturn } from '@hooks/domain/workshop/useWorkshopReactions';
import type { UseWorkshopBookmarkBrowserReturn } from '@hooks/domain/workshop/useWorkshopBookmarkBrowser';
import type { UseWorkshopTodoBrowserReturn } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import type { UseWorkshopReactionBrowserReturn } from '@hooks/domain/workshop/useWorkshopReactionBrowser';
import type { UseWorkshopReportBrowserReturn } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import type { UseWorkshopSavedScreenRevealReturn } from '@hooks/domain/workshop/useWorkshopSavedScreenReveal';
import type {
  UseWorkshopExcerptVerifyReturn
} from '@hooks/domain/useWorkshopExcerptVerify';
import type {
  UseWorkshopWidgetHostReturn
} from '@hooks/domain/workshop/useWorkshopWidgetHost';
import type {
  UseGesturePlaygroundReturn
} from '@hooks/domain/workshop/widgets/useGesturePlayground';
import type {
  UseLexicalGravityReturn
} from '@hooks/domain/workshop/widgets/useLexicalGravity';
import type {
  UseCreativeVariationsReturn
} from '@hooks/domain/workshop/widgets/creativeVariations/useCreativeVariations';
import type {
  UseCreativeVariationsAuthoringReturn
} from '@hooks/domain/workshop/controllers/creativeVariations/useCreativeVariationsAuthoring';
import type {
  UseShowVsTellReturn
} from '@hooks/domain/workshop/widgets/showVsTell/useShowVsTell';
import type {
  UseShowVsTellAuthoringReturn
} from '@hooks/domain/workshop/controllers/showVsTell/useShowVsTellAuthoring';
import type {
  UseWorkshopStandingDirectivesReturn
} from '@hooks/domain/workshop/useWorkshopStandingDirectives';
import {
  dispatchWorkshopWidgetActionResult
} from '@hooks/domain/workshop/dispatchWorkshopWidgetActionResult';
import {
  dispatchWorkshopSelectionData
} from '@hooks/domain/workshop/dispatchWorkshopSelectionData';
import {
  dispatchWorkshopSeedClaimResult
} from '@hooks/domain/workshop/dispatchWorkshopSeedClaimResult';
import type {
  UseWorkshopLightboxTilesReturn
} from '@hooks/domain/workshop/useWorkshopLightboxTiles';
import type {
  UseWorkshopSelectedTextReturn
} from '@hooks/domain/workshop/useWorkshopSelectedText';
import { MessageHandlerMap, useMessageRouter } from '@hooks/useMessageRouter';
import type { UseWorkshopProjectMemoryReturn } from '@hooks/domain/workshop/useWorkshopProjectMemory';
import type { UseWorkshopMemoryManagerReturn } from '@hooks/domain/workshop/useWorkshopMemoryManager';
import type { UseWorkshopMemorySuggestionsReturn } from '@hooks/domain/workshop/memory/useWorkshopMemorySuggestions';
import type { UseWorkshopOptionalInstructionsReturn } from '@hooks/domain/workshop/useWorkshopOptionalInstructions';
import type { UseWorkshopExportDiagramsReturn } from '@hooks/domain/workshop/useWorkshopExportDiagrams';
import type { UseWorkshopPinnedContextReturn } from '@hooks/domain/workshop/useWorkshopPinnedContext';
import type { UseWorkshopFileEditsReturn } from '@hooks/domain/workshop/useWorkshopFileEdits';
import type { UseWorkshopEditOffersReturn } from '@hooks/domain/workshop/useWorkshopEditOffers';
import type { useWorkshopFind } from '@hooks/domain/workshop/useWorkshopFind';
import type { UseWorkshopEarlierTurnsReturn } from '@hooks/domain/workshop/useWorkshopEarlierTurns';
import type { UseWorkshopSearchedReturn } from '@hooks/domain/workshop/useWorkshopSearched';

export interface WorkshopAppMessageRouterDeps {
  workshopRoom: UseWorkshopRoomReturn;
  workshopSessions: UseWorkshopSessionsReturn;
  sessionDraft: UseWorkshopSessionDraftReturn;
  /** The Read in reader's file content (Wayfinding Slice 2). */
  sentAttachments: Pick<ReturnType<typeof useWorkshopSentAttachments>, 'receive'>;
  readIn: UseWorkshopReadInReturn;
  highlightPrompts: Pick<ReturnType<typeof useWorkshopHighlightPrompt>, 'handleSessionState'>;
  pastedText?: Pick<ReturnType<typeof useWorkshopPastedText>, 'handleResult' | 'handleSessionState'>;
  /** Images on the next message (ADR 2026-12-09 D3, D10): the picker's bytes, the stage's answer, thumbnails, a refused send. */
  images?: Pick<UseWorkshopImagesReturn,
    'handleSessionState' | 'handlePrepare' | 'handleResult' | 'handleThumbnails' | 'handleSendAcknowledged'>;
  /** The image viewer (ADR 2026-12-09 D11): its image, Open in editor tab's answer, and a new room. */
  imageViewer?: Pick<UseWorkshopImageViewerReturn, 'handleContent' | 'handleFileOpened' | 'handleSessionState'>;
  /** Bookmarks and the turn preview (Wayfinding Slice 5). */
  bookmarks: UseWorkshopBookmarksReturn;
  /** Message reactions (ADR 2026-11-07 D8): the snapshot's summaries. */
  reactions: Pick<UseWorkshopReactionsReturn, 'handleSessionState' | 'noteLiveTurn'>;
  /** The Bookmarks screen's answers (Bookmark Recall Slice 2). */
  bookmarkBrowser: Pick<
    UseWorkshopBookmarkBrowserReturn,
    'handleSessionState' | 'handleBookmarkPage' | 'handleLiveBookmarks' | 'handleSavedTurnPreview'
  >;
  /** The To-dos screen's answers, and a turn another tab's screen asked this tab to show (ADR 2026-12-04 D3–D6); absent reads as none. */
  todoBrowser?: Pick<UseWorkshopTodoBrowserReturn, 'handleSessionState' | 'handleTodoPage' | 'handleTodoScreenResult'>;
  revealTurn?: (turnId: string, part?: number) => void;
  /** The Reactions tab's answers (ADR 2026-12-04 D10); absent reads as none. */
  reactionBrowser?: Pick<UseWorkshopReactionBrowserReturn, 'handleSessionState' | 'handleReactionPage' | 'handleLiveReactions'>;
  /** The Reports tab's answers and pushes (ADR 2026-12-15 addendum R2); absent reads as none. */
  reportBrowser?: Pick<UseWorkshopReportBrowserReturn, 'handleReply'>;
  /** Whether another tab showed a saved session's message for the saved-item screen (D6); absent reads as none. */
  savedScreenReveal?: Pick<UseWorkshopSavedScreenRevealReturn, 'handleRevealResult'>;
  /** Project memory's write answers and the sheet's reads (Project Memory Slice 3). */
  projectMemory: Pick<UseWorkshopProjectMemoryReturn, 'handleWriteResult' | 'handleEditData' | 'handleEstimateResult' | 'handleTurnPreview' | 'handleMemoryDraftResult' | 'handleMemoryDraftsSetting'>;
  /** The Memory tab's listing and the manager's answers (Project Memory Slice 4b). */
  memoryManager: Pick<UseWorkshopMemoryManagerReturn, 'handleListing' | 'handleManagerResult' | 'noteWriteResult' | 'noteEditData' | 'noteSessionState'>
    & Partial<Pick<UseWorkshopMemoryManagerReturn, 'noteListSizeSetting'>>;
  /** How readily personas suggest notes, heard with each session state (Round Two item B); absent reads as none. */
  memorySuggestions?: Pick<UseWorkshopMemorySuggestionsReturn, 'handleSessionState'>;
  /** The optional instruction sets, heard with each session state (ADR 2026-12-09 D8); absent reads as none. */
  optionalInstructions?: Pick<UseWorkshopOptionalInstructionsReturn, 'handleSessionState'>;
  /** The HTML export's diagrams, rendered here on the host's request (ADR 2026-12-09 D7); absent reads as none. */
  exportDiagrams?: Pick<UseWorkshopExportDiagramsReturn, 'handleRequest'>;
  /** The Pinned context tab's list (Pinned Context Slice 3). */
  pinnedContext: Pick<UseWorkshopPinnedContextReturn, 'handlePinnedContext'>;
  /** A suggested file edit's answers (Persona File Edits Slice 4b); absent reads as none. */
  fileEdits?: Pick<UseWorkshopFileEditsReturn, 'handleResult' | 'handlePreviewResult'>;
  /** A pressed edit offer's answer (Reply Edit Actions Slice 3); absent reads as none. */
  editOffers?: Pick<UseWorkshopEditOffersReturn, 'handleResult' | 'noteSessionState'>;
  /** A long room's earlier turns (ADR 2026-11-17 D5); absent reads as none. */
  roomSearch?: Pick<ReturnType<typeof useWorkshopRoomSearchView>, 'handleSessionState' | 'handleTurn' | 'handleAcknowledged' | 'handleStreamStarted' | 'handleStreamComplete'>;
  find?: Pick<ReturnType<typeof useWorkshopFind>, 'handleResult' | 'handleRoomRevision'>;
  earlierTurns?: Pick<UseWorkshopEarlierTurnsReturn, 'handleEarlierTurns' | 'handleSessionState'>;
  /** The Searched well's rows (ADR 2026-11-03 D11); absent reads as none. */
  searched?: Pick<UseWorkshopSearchedReturn, 'handleSessionState'>;
  branchEdit?: ReturnType<typeof useWorkshopBranchEdit>;
  widgetHost: UseWorkshopWidgetHostReturn;
  gesturePlayground: UseGesturePlaygroundReturn;
  lexicalGravity: UseLexicalGravityReturn;
  /** Lightbox tiles handed over (Lightbox Slice 4). */
  lightboxTiles: UseWorkshopLightboxTilesReturn;
  /** The editor's selection, by seed or by toggle (ADR 2026-11-14 D17). */
  selectedText: Pick<
    UseWorkshopSelectedTextReturn,
    'handleSeedClaimResult' | 'handleSelectedTextOffered' | 'handleSelectedTextStaged' | 'handleSelectedTextCurrent'
  >;
  creativeVariations: UseCreativeVariationsReturn;
  creativeVariationsAuthoring: UseCreativeVariationsAuthoringReturn;
  showVsTell: UseShowVsTellReturn;
  showVsTellAuthoring: UseShowVsTellAuthoringReturn;
  standingDirectives: UseWorkshopStandingDirectivesReturn;
  excerptVerify: UseWorkshopExcerptVerifyReturn;
  /** The shared full-tab frame's state; its routes are merged in, not redeclared. */
  chrome: FullTabChromeRouteDeps;
  startupNotice: UseStartupNoticeReturn;
  handleStatusMessage: (message: StatusMessage) => void;
  handleErrorMessage: (message: ErrorMessage) => void;
  handleCopyResultSuccess: (message: CopyResultSuccessMessage) => void;
  handleSaveResultSuccess: (message: SaveResultSuccessMessage) => void;
}

export function buildWorkshopAppMessageRoutes(
  deps: WorkshopAppMessageRouterDeps
): MessageHandlerMap {
  const {
    workshopRoom,
    workshopSessions,
    sessionDraft,
    highlightPrompts,
    pastedText,
    images,
    imageViewer,
    sentAttachments,
    readIn,
    bookmarks,
    reactions,
    bookmarkBrowser,
    todoBrowser,
    revealTurn,
    reactionBrowser,
    reportBrowser,
    savedScreenReveal,
    projectMemory,
    memoryManager,
    memorySuggestions,
    optionalInstructions,
    exportDiagrams,
    pinnedContext,
    fileEdits,
    editOffers,
    earlierTurns,
    searched,
    find,
    roomSearch,
    widgetHost,
    gesturePlayground,
    lexicalGravity,
    lightboxTiles,
    selectedText,
    creativeVariations,
    creativeVariationsAuthoring,
    showVsTell,
    showVsTellAuthoring,
    standingDirectives,
    excerptVerify,
    chrome,
    startupNotice,
    handleStatusMessage,
    handleErrorMessage,
    handleCopyResultSuccess,
    handleSaveResultSuccess
  } = deps;

  return {
    ...buildFullTabChromeRoutes(chrome),
    [MessageType.WORKSHOP_SESSION_STATE]: (message) => {
      highlightPrompts.handleSessionState(message);
      pastedText?.handleSessionState(message);
      images?.handleSessionState(message);
      imageViewer?.handleSessionState(message);
      roomSearch?.handleSessionState(message);
      workshopRoom.handleSessionState(message);
      bookmarks.handleSessionState(message);
      reactions.handleSessionState(message);
      bookmarkBrowser.handleSessionState(message);
      todoBrowser?.handleSessionState(message);
      reactionBrowser?.handleSessionState(message);
      widgetHost.handleSessionState(message);
      memoryManager.noteSessionState(message);
      memorySuggestions?.handleSessionState(message);
      optionalInstructions?.handleSessionState(message);
      editOffers?.noteSessionState();
      find?.handleRoomRevision(message.payload.session.roomRevision);
      earlierTurns?.handleSessionState(message);
      searched?.handleSessionState(message);
    },
    ...(exportDiagrams ? { [MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST]: exportDiagrams.handleRequest } : {}),
    [MessageType.WORKSHOP_TURN]: (message) => {
      roomSearch?.handleTurn(message);
      workshopRoom.handleTurn(message);
      reactions.noteLiveTurn(message);
    },
    [MessageType.WORKSHOP_SEND_ACKNOWLEDGED]: message => {
      roomSearch?.handleAcknowledged(message);
      // The image line takes only the answer to the send still pending, by its submission id (PR #449 P3-6).
      if (workshopRoom.handleSendAcknowledged(message)) {
        images?.handleSendAcknowledged(message);
      }
    },
    [MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED]:
      workshopRoom.handleComposerDraftRestored,
    [MessageType.WORKSHOP_SESSIONS_DATA]: workshopSessions.handleSessionsData,
    [MessageType.WORKSHOP_SESSION_ACTION_RESULT]: workshopSessions.handleSessionActionResult,
    [MessageType.WORKSHOP_SESSION_DRAFT_RESULT]: sessionDraft.handleDraftResult,
    [MessageType.WORKSHOP_SESSION_CONTEXT_SCAN]: workshopSessions.handleSessionContextScan,
    [MessageType.WORKSHOP_SESSION_SAVE_STATUS]: workshopSessions.handleSessionSaveStatus,
    [MessageType.WORKSHOP_SESSION_RECOVERY_NOTICE]:
      workshopSessions.handleSessionRecoveryNotice,
    [MessageType.SELECTION_DATA]: (message) => {
      dispatchWorkshopSelectionData(message, {
        handleExcerptVerification: excerptVerify.handleSelectionData,
        handleCreativeVariationsSubject:
          creativeVariationsAuthoring.handleSubjectSelection,
        handleShowVsTellBeat: showVsTellAuthoring.handleBeatSelection,
        handleShowVsTellPassage: showVsTellAuthoring.handlePassageSelection
      });
    },
    [MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT]: workshopRoom.handleRemoveAllContextResult,
    [MessageType.WORKSHOP_CONTEXT_CATALOG]: workshopRoom.handleContextCatalog,
    [MessageType.WORKSHOP_CONTEXT_ATTACHMENT_CONTENT]: workshopRoom.handleContextAttachmentContent,
    [MessageType.WORKSHOP_MESSAGE_TEXT_RESULT]: (message) => pastedText?.handleResult(message),
    [MessageType.WORKSHOP_PREPARE_IMAGE]: (message) => images?.handlePrepare(message),
    [MessageType.WORKSHOP_IMAGE_RESULT]: (message) => images?.handleResult(message),
    [MessageType.WORKSHOP_IMAGE_THUMBNAILS]: (message) => images?.handleThumbnails(message),
    [MessageType.WORKSHOP_IMAGE_CONTENT]: (message) => imageViewer?.handleContent(message),
    [MessageType.WORKSHOP_IMAGE_FILE_OPENED]: (message) => imageViewer?.handleFileOpened(message),
    [MessageType.WORKSHOP_MESSAGE_ATTACHMENT_CONTENT]: sentAttachments.receive,
    [MessageType.WORKSHOP_READ_IN_RESOURCE_CONTENT]: readIn.handleReadInResourceContent,
    // The reader's preview, and a memory sheet prefilled from a bookmark outside the window; each takes only its own requests.
    [MessageType.WORKSHOP_TURN_PREVIEW]: (message) => {
      bookmarks.handleTurnPreview(message);
      projectMemory.handleTurnPreview(message);
    },
    [MessageType.WORKSHOP_RENAME_BOOKMARK_RESULT]: bookmarks.handleRenameResult,
    [MessageType.WORKSHOP_BOOKMARK_PAGE]: bookmarkBrowser.handleBookmarkPage,
    [MessageType.WORKSHOP_LIVE_BOOKMARKS]: bookmarkBrowser.handleLiveBookmarks,
    [MessageType.WORKSHOP_SAVED_TURN_PREVIEW]: bookmarkBrowser.handleSavedTurnPreview,
    ...(todoBrowser ? {
      [MessageType.WORKSHOP_TODO_PAGE]: todoBrowser.handleTodoPage,
      [MessageType.WORKSHOP_TODO_SCREEN_RESULT]: todoBrowser.handleTodoScreenResult
    } : {}),
    ...(reactionBrowser ? {
      [MessageType.WORKSHOP_REACTION_PAGE]: reactionBrowser.handleReactionPage,
      [MessageType.WORKSHOP_LIVE_REACTIONS]: reactionBrowser.handleLiveReactions
    } : {}),
    ...(reportBrowser ? { [MessageType.WORKSHOP_REPORT_BROWSER_REPLY]: reportBrowser.handleReply } : {}),
    ...(savedScreenReveal ? { [MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_RESULT]: savedScreenReveal.handleRevealResult } : {}),
    ...(revealTurn ? { [MessageType.WORKSHOP_REVEAL_TURN]: (message: WorkshopRevealTurnMessage) => revealTurn(message.payload.turnId, message.payload.part) } : {}),
    // Slice 3's answers reach both hooks; each takes only its own requests.
    [MessageType.WORKSHOP_MEMORY_WRITE_RESULT]: (message) => {
      projectMemory.handleWriteResult(message);
      memoryManager.noteWriteResult(message);
    },
    [MessageType.WORKSHOP_MEMORY_EDIT_DATA]: (message) => {
      projectMemory.handleEditData(message);
      memoryManager.noteEditData(message);
    },
    [MessageType.WORKSHOP_MEMORY_LISTING]: memoryManager.handleListing,
    [MessageType.WORKSHOP_MEMORY_MANAGER_RESULT]: memoryManager.handleManagerResult,
    [MessageType.WORKSHOP_PINNED_CONTEXT]: pinnedContext.handlePinnedContext,
    ...(fileEdits ? {
      [MessageType.WORKSHOP_FILE_EDIT_RESULT]: fileEdits.handleResult,
      [MessageType.WORKSHOP_FILE_EDIT_PREVIEW_RESULT]: fileEdits.handlePreviewResult
    } : {}),
    ...(editOffers ? { [MessageType.WORKSHOP_EDIT_OFFER_RESULT]: editOffers.handleResult } : {}),
    ...(find ? { [MessageType.WORKSHOP_FIND_IN_CHAT_RESULT]: find.handleResult } : {}),
    ...(earlierTurns ? { [MessageType.WORKSHOP_EARLIER_TURNS]: earlierTurns.handleEarlierTurns } : {}),
    [MessageType.WORKSHOP_MEMORY_ESTIMATE_RESULT]: projectMemory.handleEstimateResult,
    [MessageType.WORKSHOP_MEMORY_DRAFT_RESULT]: projectMemory.handleMemoryDraftResult,
    [MessageType.WORKSHOP_HELPER_DRAFTS_SETTING]: projectMemory.handleMemoryDraftsSetting,
    ...(memoryManager.noteListSizeSetting ? { [MessageType.WORKSHOP_MEMORY_LIST_SIZE_SETTING]: memoryManager.noteListSizeSetting } : {}),
    [MessageType.WORKSHOP_CONTEXT_SEARCH_RESULTS]: workshopRoom.handleContextSearchResults,
    [MessageType.WORKSHOP_GESTURE_PLAYGROUND_MENU_RESULT]:
      gesturePlayground.handleWidgetMenuResult,
    [MessageType.WORKSHOP_WIDGET_CONFIG_DATA]: widgetHost.handleWidgetConfigData,
    [MessageType.WORKSHOP_WIDGET_CONFIG_RESTORED]: widgetHost.handleWidgetConfigRestored,
    [MessageType.WORKSHOP_GESTURE_PLAYGROUND_GENERATION_PROGRESS]:
      gesturePlayground.handleWidgetGenerationProgress,
    [MessageType.WORKSHOP_CREATIVE_VARIATIONS_GENERATION_PROGRESS]:
      creativeVariations.handleGenerationProgress,
    [MessageType.WORKSHOP_CREATIVE_VARIATIONS_RESULT]:
      creativeVariations.handleGenerationResult,
    [MessageType.WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS]:
      showVsTell.handleGenerationProgress,
    [MessageType.WORKSHOP_SHOW_VS_TELL_RESULT]: showVsTell.handleGenerationResult,
    [MessageType.WORKSHOP_WIDGET_ACTION_RESULT]: (message) => {
      dispatchWorkshopWidgetActionResult(message, {
        handleGestureActionResult: gesturePlayground.handleWidgetActionResult,
        handleCreativeVariationsActionResult: creativeVariations.handleCommitResult,
        handleShowVsTellActionResult: showVsTell.handleCommitResult,
        handleLexicalActionResult: lexicalGravity.handleActionResult,
        handleStandingDirectiveActionResult: standingDirectives.handleActionResult
      });
    },
    [MessageType.WORKSHOP_LEXICAL_GRAVITY_LENSES_DATA]: lexicalGravity.handleLensesData,
    [MessageType.WORKSHOP_LEXICAL_GRAVITY_PREVIEW_RESULT]: lexicalGravity.handlePreviewResult,
    [MessageType.WORKSHOP_LEXICAL_GRAVITY_LENS_CANDIDATES]: lexicalGravity.handleCandidates,
    [MessageType.WORKSHOP_LEXICAL_GRAVITY_LENSES_SAVED]: lexicalGravity.handleLensesSaved,
    [MessageType.WORKSHOP_LEXICAL_GRAVITY_BUILD_SEED]: lexicalGravity.handleBuildSeed,
    // Seed delivery's claim results, each to its own kind's receiver (PR #150 F-03; Lightbox Slice 4).
    [MessageType.WORKSHOP_BRANCH_EDIT_OFFERED]: message => deps.branchEdit?.handleOffered(message),
    [MessageType.WORKSHOP_BRANCH_EDIT_SETTLED]: message => deps.branchEdit?.handleSettled(message),
    [MessageType.WORKSHOP_SEED_CLAIM_RESULT]: (message) => {
      dispatchWorkshopSeedClaimResult(message, {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- seed kinds are kebab-case protocol literals.
        'lexical-gravity-build': lexicalGravity.handleSeedClaimResult,
        // eslint-disable-next-line @typescript-eslint/naming-convention -- seed kinds are kebab-case protocol literals.
        'lightbox-tile': lightboxTiles.handleSeedClaimResult,
        // eslint-disable-next-line @typescript-eslint/naming-convention -- seed kinds are kebab-case protocol literals.
        'selected-text': selectedText.handleSeedClaimResult,
        // eslint-disable-next-line @typescript-eslint/naming-convention -- seed kind on the wire.
        'branch-edit': message => deps.branchEdit?.handleSeedClaimResult(message)
      });
    },
    [MessageType.WORKSHOP_LIGHTBOX_TILE_OFFERED]: lightboxTiles.handleTileOffered,
    [MessageType.WORKSHOP_LIGHTBOX_TILE_STAGED]: lightboxTiles.handleTileStaged,
    [MessageType.WORKSHOP_SELECTED_TEXT_OFFERED]: selectedText.handleSelectedTextOffered,
    [MessageType.WORKSHOP_SELECTED_TEXT_STAGED]: selectedText.handleSelectedTextStaged,
    [MessageType.WORKSHOP_SELECTED_TEXT_CURRENT]: selectedText.handleSelectedTextCurrent,
    [MessageType.STREAM_STARTED]: message => {
      roomSearch?.handleStreamStarted(message);
      workshopRoom.handleStreamStarted(message);
    },
    [MessageType.STREAM_CHUNK]: workshopRoom.handleStreamChunk,
    [MessageType.STREAM_COMPLETE]: message => {
      roomSearch?.handleStreamComplete(message);
      workshopRoom.handleStreamComplete(message);
    },
    [MessageType.STATUS]: handleStatusMessage,
    [MessageType.ERROR]: handleErrorMessage,
    [MessageType.STARTUP_NOTICE_DATA]: startupNotice.handleStartupNoticeData,
    [MessageType.COPY_RESULT_SUCCESS]: handleCopyResultSuccess,
    [MessageType.SAVE_RESULT_SUCCESS]: handleSaveResultSuccess
  };
}

export function useWorkshopAppMessageRouter(deps: WorkshopAppMessageRouterDeps): void {
  useMessageRouter(buildWorkshopAppMessageRoutes(deps));
}
