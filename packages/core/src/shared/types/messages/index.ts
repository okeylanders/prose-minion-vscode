/**
 * Messages barrel export
 * Re-exports all message types for backward compatibility
 */

// Base types
export * from './base';

// Cross-cutting concerns
export * from './error';
export * from './status';
export * from './tokenUsage';
export * from './citations';
export * from './inferenceContext';
export * from './contextBreakdown';
export * from './accountBalance';
export * from './warnings';

// Domain-specific messages
export * from './analysis';
export * from './savedReports';
export * from './dictionary';
export * from './dictionaryHistory';
export * from './context';
export * from './metrics';
export * from './cadence';
export * from './cadenceListen';
export * from './readAloud';
export * from './search';
export * from './passageSearch';
export * from './configuration';
export * from './modelRunPreferences';
import type { RequestModelRunPreferencesMessage, SetModelRunPreferencesMessage, ModelRunPreferencesMessage } from './modelRunPreferences';
export * from './contextPathSuggestions';
export * from './publishing';
export * from './sources';
export * from './ui';
export * from './results';
export * from './streaming';
export * from './configuredResources';
// Rejected-response recovery contracts, shared beyond the Workshop (widgets, the Lightbox, Proofread)
export * from './recovery';
export * from './workshop';
// The Lightbox domain, behind its own barrel (Slice 5A.1)
export * from './lightboxBarrel';

// Union types for message routing
import {
  AnalyzeDialogueMessage,
  AnalyzeProseMessage,
  AnalyzeWritingToolsMessage,
  CadenceScansionReportMessage,
  CadenceScansionStartedMessage,
  AnalysisResultMessage,
  AnalysisReportNotSavedMessage
} from './analysis';
import {
  LookupDictionaryMessage,
  DictionaryResultMessage,
  FastGenerateDictionaryMessage,
  FastGenerateDictionaryResultMessage,
  DictionaryGenerationProgressMessage
} from './dictionary';
import {
  RequestDictionaryHistoryMessage,
  DictionaryHistoryMessage,
  RequestDictionaryHistoryEntryMessage,
  DictionaryHistoryEntryMessage,
  DeleteDictionaryHistoryEntryMessage,
  ClearDictionaryHistoryMessage,
  SearchDictionaryHistoryMessage,
  DictionaryHistorySearchResultMessage
} from './dictionaryHistory';
import {
  GenerateContextMessage,
  ContextResultMessage
} from './context';
import {
  MeasureProseStatsMessage,
  MeasureStyleFlagsMessage,
  MeasureWordFrequencyMessage,
  MetricsResultMessage
} from './metrics';
import {
  RunWordSearchMessage,
  SearchResultMessage,
  CategorySearchRequestMessage,
  CategorySearchResultMessage
} from './search';
import {
  RequestModelDataMessage,
  SetModelSelectionMessage,
  ModelDataMessage,
  RequestSettingsDataMessage,
  UpdateSettingMessage,
  SettingsDataMessage,
  TokenUsageUpdateMessage,
  RequestTokenUsageMessage,
  ResetTokenUsageMessage,
  RequestApiKeyMessage,
  ApiKeyStatusMessage,
  UpdateApiKeyMessage,
  DeleteApiKeyMessage
} from './configuration';
import {
  ContextPathsSuggestMessage,
  ContextPathsSuggestionMessage,
  ContextPathsApplyMessage,
  ContextPathsAppliedMessage,
  ContextPathsStatusRequestMessage,
  ContextPathsStatusMessage
} from './contextPathSuggestions';
import {
  RequestPublishingStandardsDataMessage,
  PublishingStandardsDataMessage,
  SetPublishingPresetMessage,
  SetPublishingTrimMessage
} from './publishing';
import {
  RequestActiveFileMessage,
  ActiveFileMessage,
  RequestManuscriptGlobsMessage,
  ManuscriptGlobsMessage,
  RequestChapterGlobsMessage,
  ChapterGlobsMessage
} from './sources';
import {
  TabChangedMessage,
  OpenGuideFileMessage,
  OpenDocsFileMessage,
  OpenResourceMessage,
  AssistantExcerptFileRequestMessage, AssistantExcerptFileReplyMessage,
  CancelAssistantExcerptSearchMessage, FindAssistantExcerptSourceMessage, AssistantExcerptSourceResultMessage, AssistantExcerptSourceAdoptedMessage,
  RequestSelectionMessage,
  SelectionDataMessage,
  SelectionUpdatedMessage,
  OpenSettingsMessage,
  OpenSettingsToggleMessage,
  OpenWorkshopMessage,
  RecentWorkshopSessionsRequest,
  RecentWorkshopSessionsResultMessage,
  UnsavedWorkshopSessionsRequest,
  UnsavedWorkshopSessionsResultMessage,
  OpenLightboxMessage,
  OpenAssistantSettingsMessage,
  RequestStartupNoticeMessage,
  StartupNoticeDataMessage,
  DismissStartupNoticeMessage,
  WebviewErrorMessage
} from './ui';
import { ErrorMessage } from './error';
import { StatusMessage } from './status';
import { ClearTransientApiKeyWarningMessage } from './warnings';
import {
  RequestAccountBalanceMessage,
  AccountBalanceDataMessage
} from './accountBalance';
import {
  CopyResultMessage,
  CopyResultSuccessMessage,
  SaveResultMessage,
  SaveResultSuccessMessage
} from './results';
import {
  StreamStartedMessage,
  StreamChunkMessage,
  StreamCompleteMessage,
  CancelAnalysisRequestMessage,
  CancelDictionaryRequestMessage,
  CancelContextRequestMessage,
  CancelCategorySearchRequestMessage,
  CancelWorkshopRequestMessage
} from './streaming';
import {
  WorkshopRunToolMessage,
  WorkshopQuickActionMessage,
  WorkshopSendMessageMessage,
  WorkshopSendAcknowledgedMessage,
  WorkshopInviteGuestMessage,
  WorkshopDismissGuestMessage,
  WorkshopSelectPersonaMessage,
  WorkshopSetChatTargetMessage,
  WorkshopSetConversationSettingsMessage,
  WorkshopSetExcerptMessage,
  WorkshopAddContextTextMessage,
  WorkshopAddContextFileMessage,
  WorkshopRefreshContextFilesMessage,
  WorkshopRemoveAllContextAttachmentsMessage,
  WorkshopRemoveAllContextAttachmentsResultMessage,
  WorkshopRemoveContextAttachmentMessage,
  WorkshopUpdateContextTextMessage,
  WorkshopRequestContextAttachmentMessage,
  WorkshopContextAttachmentContentMessage,
  WorkshopOpenContextAttachmentFileMessage,
  WorkshopRequestMessageAttachmentMessage,
  WorkshopOpenMessageAttachmentMessage,
  WorkshopMessageAttachmentContentMessage,
  WorkshopRequestReadInResourceMessage,
  WorkshopReadInResourceContentMessage,
  WorkshopOpenReadInResourceMessage,
  WorkshopRequestContextCatalogMessage,
  WorkshopContextCatalogMessage,
  WorkshopSearchContextResourcesMessage,
  WorkshopContextSearchResultsMessage,
  WorkshopAddContextResourcesMessage,
  WorkshopAttachMessageResourcesMessage,
  WorkshopAttachMessageFileMessage,
  WorkshopRemoveMessageAttachmentMessage,
  WorkshopSetExcerptResourceMessage,
  WorkshopRunContextWizardMessage,
  WorkshopTodoActionMessage,
  WorkshopUndoTodoStatusMessage,
  WorkshopTodoStatusUndoResultMessage,
  WorkshopApplyLocationsProposalMessage,
  WorkshopLocationsProposalResultMessage,
  WorkshopHighlightMessage,
  WorkshopAnswerHighlightPromptMessage,
  WorkshopPassageSearchWebviewMessage,
  WorkshopPassageSearchExtensionMessage,
  WorkshopDraftEditWebviewMessage,
  WorkshopReportBatchWebviewMessage,
  WorkshopReadAloudWebviewMessage,
  WorkshopDraftEditExtensionMessage,
  WorkshopReportBatchExtensionMessage,
  WorkshopReadAloudExtensionMessage,
  WorkshopRecoverNamedSessionMessage,
  WorkshopNamedSessionRecoveryResultMessage,
  WorkshopSetTurnBookmarkMessage,
  WorkshopSetTurnReactionMessage,
  WorkshopHideTurnReactionMessage,
  WorkshopMemoryProposalActionMessage,
  WorkshopFileEditWebviewMessage,
  WorkshopFileEditExtensionMessage,
  WorkshopEditOfferWebviewMessage,
  WorkshopEditOfferExtensionMessage,
  WorkshopTrailerWarningWebviewMessage,
  WorkshopTrailerWarningExtensionMessage,
  WorkshopSavedSessionOpenWebviewMessage,
  WorkshopSavedSessionOpenExtensionMessage,
  WorkshopSessionFileSyncExtensionMessage,
  WorkshopSessionFileSyncWebviewMessage,
  WorkshopSaveTurnToMemoryMessage,
  WorkshopSaveSavedTurnToMemoryMessage,
  WorkshopMemoryCreateMessage,
  WorkshopMemoryUpdateMessage,
  WorkshopMemoryForgetMessage,
  WorkshopMemoryRequestEditMessage,
  WorkshopMemoryEstimateMessage,
  WorkshopMemoryWriteResultMessage,
  WorkshopMemoryEditDataMessage,
  WorkshopMemoryEstimateResultMessage,
  WorkshopMemoryDraftWebviewMessage,
  WorkshopMemoryDraftHostMessage,
  WorkshopSessionDraftWebviewMessage,
  WorkshopSessionDraftHostMessage,
  WorkshopMemoryListMessage,
  WorkshopMemoryListingMessage,
  WorkshopMemoryListSizeSettingMessage,
  WorkshopMemoryManagerActionMessage,
  WorkshopMemoryManagerResultMessage,
  WorkshopRequestPinnedContextMessage,
  WorkshopPinnedContextMessage,
  WorkshopPinContextResourcesMessage,
  WorkshopPinContextAttachmentsMessage,
  WorkshopPinContextPickFileMessage,
  WorkshopUnpinContextMessage,
  WorkshopMovePinnedContextMessage,
  WorkshopAttachPinnedContextMessage,
  WorkshopOpenPinnedContextFileMessage,
  WorkshopRenameBookmarkMessage,
  WorkshopRenameBookmarkResultMessage,
  WorkshopRequestTurnPreviewMessage,
  WorkshopTurnPreviewMessage,
  WorkshopFindInChatMessage,
  WorkshopFindInChatResultMessage,
  WorkshopRequestEarlierTurnsMessage,
  WorkshopEarlierTurnsMessage,
  WorkshopRequestBookmarkPageMessage,
  WorkshopCancelBookmarkPageMessage,
  WorkshopBookmarkPageMessage,
  WorkshopRequestLiveBookmarksMessage,
  WorkshopLiveBookmarksMessage,
  WorkshopRequestSavedTurnPreviewMessage,
  WorkshopSavedTurnPreviewMessage,
  WorkshopRequestTodoPageMessage,
  WorkshopCancelTodoPageMessage,
  WorkshopTodoPageMessage,
  WorkshopTodoScreenChangeMessage,
  WorkshopTodoScreenUndoMessage,
  WorkshopSavedScreenRevealAtMessage,
  WorkshopSavedScreenRevealResultMessage,
  WorkshopRequestReactionPageMessage,
  WorkshopCancelReactionPageMessage,
  WorkshopReactionPageMessage,
  WorkshopRequestLiveReactionsMessage,
  WorkshopLiveReactionsMessage,
  WorkshopReportBrowserRequestMessage,
  WorkshopReportBrowserReplyMessage,
  WorkshopTodoScreenResultMessage,
  WorkshopRevealTurnMessage,
  WorkshopPickExcerptFileMessage,
  WorkshopRereadExcerptMessage,
  WorkshopSetSessionScopeMessage,
  WorkshopRepinExcerptMessage,
  WorkshopResetSessionMessage,
  WorkshopRewindSessionMessage,
  WorkshopBranchSessionMessage,
  WorkshopRequestSessionMessage,
  WorkshopDismissErrorMessage,
  WorkshopSaveSessionMessage,
  WorkshopListSessionsMessage,
  WorkshopOpenSessionMessage,
  WorkshopSetModelPinMessage,
  WorkshopRenameSessionMessage,
  WorkshopSetSessionDescriptionMessage,
  WorkshopDuplicateSessionMessage,
  WorkshopRevealSessionMessage,
  WorkshopDeleteSessionMessage,
  WorkshopExportSessionMessage,
  WorkshopExportDiagramsRequestMessage,
  WorkshopExportDiagramsResultMessage,
  WorkshopTurnMessage,
  WorkshopComposerDraftRestoredMessage,
  WorkshopSessionStateMessage,
  WorkshopSessionsDataMessage,
  WorkshopSessionActionResultMessage,
  WorkshopSessionSaveStatusMessage,
  WorkshopSessionContextScanMessage,
  WorkshopSessionRecoveryNoticeMessage,
  WorkshopGesturePlaygroundGenerateMessage,
  CancelGesturePlaygroundGenerateRequestMessage,
  WorkshopGesturePlaygroundGenerationProgressMessage,
  WorkshopGesturePlaygroundMenuResultMessage,
  WorkshopCreativeVariationsGenerateMessage,
  CancelCreativeVariationsGenerateRequestMessage,
  WorkshopCreativeVariationsGenerationProgressMessage,
  WorkshopCreativeVariationsResultMessage,
  WorkshopShowVsTellGenerateMessage,
  CancelShowVsTellGenerateRequestMessage,
  WorkshopShowVsTellGenerationProgressMessage,
  WorkshopShowVsTellResultMessage,
  WorkshopRequestLexicalGravityLensesMessage,
  WorkshopLexicalGravityLensesDataMessage,
  WorkshopPreviewLexicalGravityMessage,
  WorkshopLexicalGravityPreviewResultMessage,
  WorkshopBuildLexicalGravityLensMessage,
  WorkshopLexicalGravityLensCandidatesMessage,
  WorkshopSaveLexicalGravityLensesMessage,
  WorkshopLexicalGravityLensesSavedMessage,
  WorkshopOpenLexicalGravityBuildMessage,
  WorkshopLexicalGravityBuildSeedMessage,
  WorkshopSeedClaimMessage,
  WorkshopSeedClaimResultMessage,
  WorkshopSeedAnswerMessage,
  WorkshopSeedReceiverMessage,
  WorkshopBranchEditOfferedMessage,
  WorkshopBranchEditSettledMessage,
  WorkshopStageLightboxTileMessage,
  WorkshopLightboxTileOfferedMessage,
  WorkshopAcceptLightboxTileMessage,
  WorkshopLightboxTileStagedMessage,
  WorkshopStageSelectedTextMessage,
  WorkshopStageMessageTextMessage,
  WorkshopMessageTextResultMessage,
  WorkshopPickImageMessage,
  WorkshopPrepareImageMessage,
  WorkshopStageImageMessage,
  WorkshopImageResultMessage,
  WorkshopRequestImageThumbnailsMessage,
  WorkshopImageThumbnailsMessage,
  WorkshopRequestImageMessage,
  WorkshopImageContentMessage,
  WorkshopOpenImageFileMessage,
  WorkshopImageFileOpenedMessage,
  WorkshopSelectedTextOfferedMessage,
  WorkshopAcceptSelectedTextMessage,
  WorkshopSelectedTextStagedMessage,
  WorkshopSelectedTextWatchMessage,
  WorkshopSelectedTextCurrentMessage,
  WorkshopRequestWidgetConfigMessage,
  WorkshopWidgetConfigDataMessage,
  WorkshopWidgetConfigRestoredMessage,
  WorkshopCommitWidgetMessage,
  WorkshopApplyStandingWidgetMessage,
  WorkshopRemoveStandingWidgetMessage,
  WorkshopWidgetActionResultMessage
} from './workshop';
import { LightboxExtensionToWebviewMessage, LightboxWebviewToExtensionMessage } from './lightboxBarrel';
import type { CadenceListenExtensionToWebviewMessage, CadenceListenWebviewToExtensionMessage } from './cadenceListen';
import type { ReadAloudExtensionToWebviewMessage, ReadAloudWebviewToExtensionMessage } from './readAloud';
import type { CadenceExtensionToWebviewMessage, CadenceWebviewToExtensionMessage } from './cadence';
import { PassageSearchExtensionToWebviewMessage, PassageSearchWebviewToExtensionMessage } from './passageSearch';

import type { SavedReportsRequestMessage, SavedReportsReplyMessage } from './savedReports';

export type WebviewToExtensionMessage =
  | SavedReportsRequestMessage
  | AnalyzeDialogueMessage
  | AnalyzeProseMessage
  | AnalyzeWritingToolsMessage
  | CadenceScansionReportMessage
  | LookupDictionaryMessage
  | CopyResultMessage
  | SaveResultMessage
  | UpdateSettingMessage
  | RequestSettingsDataMessage
  | AssistantExcerptFileRequestMessage
  | CancelAssistantExcerptSearchMessage
  | FindAssistantExcerptSourceMessage
  | AssistantExcerptSourceAdoptedMessage
  | RequestSelectionMessage
  | RequestStartupNoticeMessage
  | DismissStartupNoticeMessage
  | GenerateContextMessage
  | MeasureProseStatsMessage
  | MeasureStyleFlagsMessage
  | MeasureWordFrequencyMessage
  | RunWordSearchMessage
  | CategorySearchRequestMessage
  | TabChangedMessage
  | OpenGuideFileMessage
  | OpenDocsFileMessage
  | OpenResourceMessage
  | RequestModelRunPreferencesMessage
  | SetModelRunPreferencesMessage
  | RequestModelDataMessage
  | SetModelSelectionMessage
  | RequestPublishingStandardsDataMessage
  | SetPublishingPresetMessage
  | SetPublishingTrimMessage
  | RequestActiveFileMessage
  | RequestManuscriptGlobsMessage
  | RequestChapterGlobsMessage
  | RequestTokenUsageMessage
  | ResetTokenUsageMessage
  | RequestAccountBalanceMessage
  | RequestApiKeyMessage
  | ContextPathsSuggestMessage
  | ContextPathsApplyMessage
  | ContextPathsStatusRequestMessage
  | UpdateApiKeyMessage
  | DeleteApiKeyMessage
  | WebviewErrorMessage
  | OpenWorkshopMessage
  | RecentWorkshopSessionsRequest
  | UnsavedWorkshopSessionsRequest
  | OpenLightboxMessage
  | OpenAssistantSettingsMessage
  | FastGenerateDictionaryMessage
  | RequestDictionaryHistoryMessage
  | RequestDictionaryHistoryEntryMessage
  | DeleteDictionaryHistoryEntryMessage
  | ClearDictionaryHistoryMessage
  | SearchDictionaryHistoryMessage
  | CancelAnalysisRequestMessage
  | CancelDictionaryRequestMessage
  | CancelContextRequestMessage
  | CancelCategorySearchRequestMessage
  | CancelWorkshopRequestMessage
  | WorkshopRunToolMessage
  | WorkshopQuickActionMessage
  | WorkshopSendMessageMessage
  | WorkshopInviteGuestMessage
  | WorkshopDismissGuestMessage
  | WorkshopSelectPersonaMessage
  | WorkshopSetChatTargetMessage
  | WorkshopSetConversationSettingsMessage
  | WorkshopSetExcerptMessage
  | WorkshopAddContextTextMessage
  | WorkshopAddContextFileMessage
  | WorkshopRefreshContextFilesMessage
  | WorkshopRemoveAllContextAttachmentsMessage
  | WorkshopRemoveContextAttachmentMessage
  | WorkshopUpdateContextTextMessage
  | WorkshopRequestContextAttachmentMessage
  | WorkshopOpenContextAttachmentFileMessage
  | WorkshopRequestMessageAttachmentMessage
  | WorkshopOpenMessageAttachmentMessage
  | WorkshopRequestReadInResourceMessage
  | WorkshopOpenReadInResourceMessage
  | WorkshopRequestContextCatalogMessage
  | WorkshopContextCatalogMessage
  | WorkshopSearchContextResourcesMessage
  | WorkshopContextSearchResultsMessage
  | WorkshopAddContextResourcesMessage
  | WorkshopAttachMessageResourcesMessage
  | WorkshopAttachMessageFileMessage
  | WorkshopRemoveMessageAttachmentMessage
  | WorkshopSetExcerptResourceMessage
  | WorkshopRunContextWizardMessage
  | WorkshopTodoActionMessage
  | WorkshopUndoTodoStatusMessage
  | WorkshopApplyLocationsProposalMessage
  | WorkshopHighlightMessage
  | WorkshopAnswerHighlightPromptMessage
  | WorkshopPassageSearchWebviewMessage
  | WorkshopDraftEditWebviewMessage
  | WorkshopReportBatchWebviewMessage
  | WorkshopReadAloudWebviewMessage
  | WorkshopRecoverNamedSessionMessage
  | WorkshopSetTurnBookmarkMessage
  | WorkshopSetTurnReactionMessage
  | WorkshopHideTurnReactionMessage
  | WorkshopMemoryProposalActionMessage
  | WorkshopFileEditWebviewMessage
  | WorkshopEditOfferWebviewMessage
  | WorkshopTrailerWarningWebviewMessage
  | WorkshopSavedSessionOpenWebviewMessage
  | WorkshopSessionFileSyncWebviewMessage
  | WorkshopSaveTurnToMemoryMessage
  | WorkshopSaveSavedTurnToMemoryMessage
  | WorkshopMemoryCreateMessage
  | WorkshopMemoryUpdateMessage
  | WorkshopMemoryForgetMessage
  | WorkshopMemoryRequestEditMessage
  | WorkshopMemoryEstimateMessage
  | WorkshopMemoryDraftWebviewMessage
  | WorkshopSessionDraftWebviewMessage
  | WorkshopMemoryListMessage
  | WorkshopMemoryManagerActionMessage
  | WorkshopRequestPinnedContextMessage
  | WorkshopPinContextResourcesMessage
  | WorkshopPinContextAttachmentsMessage
  | WorkshopPinContextPickFileMessage
  | WorkshopUnpinContextMessage
  | WorkshopMovePinnedContextMessage
  | WorkshopAttachPinnedContextMessage
  | WorkshopOpenPinnedContextFileMessage
  | WorkshopRenameBookmarkMessage
  | WorkshopRequestTurnPreviewMessage
  | WorkshopFindInChatMessage
  | WorkshopRequestEarlierTurnsMessage
  | WorkshopRequestBookmarkPageMessage
  | WorkshopCancelBookmarkPageMessage
  | WorkshopRequestLiveBookmarksMessage
  | WorkshopRequestSavedTurnPreviewMessage
  | WorkshopRequestTodoPageMessage
  | WorkshopCancelTodoPageMessage
  | WorkshopTodoScreenChangeMessage
  | WorkshopTodoScreenUndoMessage
  | WorkshopSavedScreenRevealAtMessage
  | WorkshopRequestReactionPageMessage
  | WorkshopCancelReactionPageMessage
  | WorkshopRequestLiveReactionsMessage
  | WorkshopReportBrowserRequestMessage
  | WorkshopPickExcerptFileMessage
  | WorkshopRereadExcerptMessage
  | WorkshopSetSessionScopeMessage
  | WorkshopRepinExcerptMessage
  | WorkshopResetSessionMessage
  | WorkshopRewindSessionMessage
  | WorkshopBranchSessionMessage
  | WorkshopRequestSessionMessage
  | WorkshopDismissErrorMessage
  | WorkshopSaveSessionMessage
  | WorkshopListSessionsMessage
  | WorkshopOpenSessionMessage
  | WorkshopSetModelPinMessage
  | WorkshopRenameSessionMessage
  | WorkshopSetSessionDescriptionMessage
  | WorkshopDuplicateSessionMessage
  | WorkshopRevealSessionMessage
  | WorkshopDeleteSessionMessage
  | WorkshopExportSessionMessage
  | WorkshopExportDiagramsResultMessage
  | WorkshopGesturePlaygroundGenerateMessage
  | CancelGesturePlaygroundGenerateRequestMessage
  | WorkshopCreativeVariationsGenerateMessage
  | CancelCreativeVariationsGenerateRequestMessage
  | WorkshopShowVsTellGenerateMessage
  | CancelShowVsTellGenerateRequestMessage
  | WorkshopRequestLexicalGravityLensesMessage
  | WorkshopPreviewLexicalGravityMessage
  | WorkshopBuildLexicalGravityLensMessage
  | WorkshopSaveLexicalGravityLensesMessage
  | WorkshopOpenLexicalGravityBuildMessage
  | WorkshopSeedClaimMessage
  | WorkshopSeedAnswerMessage
  | WorkshopSeedReceiverMessage
  | WorkshopStageLightboxTileMessage
  | WorkshopAcceptLightboxTileMessage
  | WorkshopStageSelectedTextMessage
  | WorkshopStageMessageTextMessage
  | WorkshopPickImageMessage
  | WorkshopStageImageMessage
  | WorkshopRequestImageThumbnailsMessage
  | WorkshopRequestImageMessage
  | WorkshopOpenImageFileMessage
  | WorkshopAcceptSelectedTextMessage
  | WorkshopSelectedTextWatchMessage
  | WorkshopRequestWidgetConfigMessage
  | WorkshopCommitWidgetMessage
  | WorkshopApplyStandingWidgetMessage
  | WorkshopRemoveStandingWidgetMessage
  | LightboxWebviewToExtensionMessage
  | PassageSearchWebviewToExtensionMessage
  | CadenceWebviewToExtensionMessage
  | CadenceListenWebviewToExtensionMessage
  | ReadAloudWebviewToExtensionMessage;

export type ExtensionToWebviewMessage =
  | SavedReportsReplyMessage
  | WorkshopExportDiagramsRequestMessage
  | CadenceScansionStartedMessage
  | AnalysisResultMessage
  | AnalysisReportNotSavedMessage
  | MetricsResultMessage
  | SearchResultMessage
  | CategorySearchResultMessage
  | DictionaryResultMessage
  | ContextResultMessage
  | CopyResultSuccessMessage
  | SaveResultSuccessMessage
  | SettingsDataMessage
  | OpenSettingsMessage
  | ContextPathsSuggestionMessage
  | ContextPathsAppliedMessage
  | ContextPathsStatusMessage
  | OpenSettingsToggleMessage
  | AssistantExcerptFileReplyMessage
  | AssistantExcerptSourceResultMessage
  | SelectionDataMessage
  | RecentWorkshopSessionsResultMessage
  | UnsavedWorkshopSessionsResultMessage
  | StartupNoticeDataMessage
  | ErrorMessage
  | StatusMessage
  | SelectionUpdatedMessage
  | ModelRunPreferencesMessage
  | ModelDataMessage
  | ActiveFileMessage
  | ManuscriptGlobsMessage
  | ChapterGlobsMessage
  | PublishingStandardsDataMessage
  | TokenUsageUpdateMessage
  | AccountBalanceDataMessage
  | ApiKeyStatusMessage
  | ClearTransientApiKeyWarningMessage
  | FastGenerateDictionaryResultMessage
  | DictionaryGenerationProgressMessage
  | DictionaryHistoryMessage
  | DictionaryHistoryEntryMessage
  | DictionaryHistorySearchResultMessage
  | StreamStartedMessage
  | StreamChunkMessage
  | StreamCompleteMessage
  | WorkshopTurnMessage
  | WorkshopComposerDraftRestoredMessage
  | WorkshopSendAcknowledgedMessage
  | WorkshopSessionStateMessage
  | WorkshopSessionsDataMessage
  | WorkshopSessionActionResultMessage
  | WorkshopSessionSaveStatusMessage
  | WorkshopSessionContextScanMessage
  | WorkshopSessionRecoveryNoticeMessage
  | WorkshopContextCatalogMessage
  | WorkshopContextSearchResultsMessage
  | WorkshopRemoveAllContextAttachmentsResultMessage
  | WorkshopContextAttachmentContentMessage
  | WorkshopMessageAttachmentContentMessage
  | WorkshopReadInResourceContentMessage
  | WorkshopTurnPreviewMessage
  | WorkshopFindInChatResultMessage
  | WorkshopEarlierTurnsMessage
  | WorkshopBookmarkPageMessage
  | WorkshopLiveBookmarksMessage
  | WorkshopSavedTurnPreviewMessage
  | WorkshopTodoPageMessage
  | WorkshopTodoScreenResultMessage
  | WorkshopRevealTurnMessage
  | WorkshopSavedScreenRevealResultMessage
  | WorkshopReactionPageMessage
  | WorkshopLiveReactionsMessage
  | WorkshopReportBrowserReplyMessage
  | WorkshopRenameBookmarkResultMessage
  | WorkshopMemoryWriteResultMessage
  | WorkshopFileEditExtensionMessage
  | WorkshopEditOfferExtensionMessage
  | WorkshopTrailerWarningExtensionMessage
  | WorkshopSavedSessionOpenExtensionMessage
  | WorkshopSessionFileSyncExtensionMessage
  | WorkshopTodoStatusUndoResultMessage
  | WorkshopLocationsProposalResultMessage
  | WorkshopPassageSearchExtensionMessage
  | WorkshopDraftEditExtensionMessage
  | WorkshopReportBatchExtensionMessage
  | WorkshopReadAloudExtensionMessage
  | WorkshopNamedSessionRecoveryResultMessage
  | WorkshopMemoryEditDataMessage
  | WorkshopMemoryEstimateResultMessage
  | WorkshopMemoryDraftHostMessage
  | WorkshopSessionDraftHostMessage
  | WorkshopMemoryListingMessage
  | WorkshopMemoryListSizeSettingMessage
  | WorkshopMemoryManagerResultMessage
  | WorkshopPinnedContextMessage
  | WorkshopGesturePlaygroundGenerationProgressMessage
  | WorkshopGesturePlaygroundMenuResultMessage
  | WorkshopCreativeVariationsGenerationProgressMessage
  | WorkshopCreativeVariationsResultMessage
  | WorkshopShowVsTellGenerationProgressMessage
  | WorkshopShowVsTellResultMessage
  | WorkshopLexicalGravityLensesDataMessage
  | WorkshopLexicalGravityPreviewResultMessage
  | WorkshopLexicalGravityLensCandidatesMessage
  | WorkshopLexicalGravityLensesSavedMessage
  | WorkshopLexicalGravityBuildSeedMessage
  | WorkshopBranchEditOfferedMessage
  | WorkshopBranchEditSettledMessage
  | WorkshopSeedClaimResultMessage
  | WorkshopLightboxTileOfferedMessage
  | WorkshopLightboxTileStagedMessage
  | WorkshopSelectedTextOfferedMessage
  | WorkshopSelectedTextStagedMessage
  | WorkshopMessageTextResultMessage
  | WorkshopPrepareImageMessage
  | WorkshopImageResultMessage
  | WorkshopImageThumbnailsMessage
  | WorkshopImageContentMessage
  | WorkshopImageFileOpenedMessage
  | WorkshopSelectedTextCurrentMessage
  | WorkshopWidgetConfigDataMessage
  | WorkshopWidgetConfigRestoredMessage
  | WorkshopWidgetActionResultMessage
  | LightboxExtensionToWebviewMessage
  | PassageSearchExtensionToWebviewMessage
  | CadenceExtensionToWebviewMessage
  | CadenceListenExtensionToWebviewMessage
  | ReadAloudExtensionToWebviewMessage;
