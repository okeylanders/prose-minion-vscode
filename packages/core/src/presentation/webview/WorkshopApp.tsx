/**
 * WorkshopApp — the Workshop editor-tab React root (ADR 2026-07-03;
 * Sprint 2 session spine, Sprint 3 multi-turn).
 *
 * Session spine: the left rail's Material tab pins an excerpt (host-side, via
 * WORKSHOP_SET_EXCERPT), the tools modal fires WORKSHOP_RUN_TOOL, and the
 * thread streams the run under `domain: 'workshop'` before the completed
 * turn pair lands via WORKSHOP_TURN. All session truth lives in
 * WorkshopSessionService on the host — this component renders snapshots, so
 * a webview reload rehydrates the thread (useWorkshop's mount request).
 *
 * Sprint 3: the composer is LIVE — free-text follow-ups continue the
 * session's retained conversation (WORKSHOP_SEND_MESSAGE), the send button
 * becomes a stop affordance while a run streams (CANCEL_WORKSHOP_REQUEST),
 * and the rail gains "Pin from file…". Quick-action chips stay Sprint 4.
 *
 * Each region (rail / thread / composer) is wrapped in an ErrorBoundary the
 * way App.tsx wraps its tabs — dynamic session data can throw mid-render now
 * (PR #66 review, Sam).
 */

import * as React from 'react';
import { workshopComposerGhostSource } from '@utils/workshop/workshopComposerGhost';
import { Icon, IconName } from './components/shared/Icon';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { TabErrorFallback } from './components/shared/TabErrorFallback';
import { WorkshopStreamingReply } from '@components/workshop/WorkshopStreamingReply';
import { modelOptionLabel } from '@utils/modelOptionLabel';
import { ContextSourceEntry, MessageType } from '@shared/types';
import {
  CopyResultSuccessMessage,
  ErrorMessage,
  SaveResultSuccessMessage,
  StatusMessage,
  WorkshopToolId,
  WorkshopPersonaId,
  WorkshopBookmarkSummary,
  WorkshopSearchedRow,
  WorkshopTurn,
  WorkshopWidgetId,
  isWorkshopWriterProfileActive,
  workshopExcerptSourcePath,
  workshopExcerptTitle,
  type WorkshopSavedScreenRevealResultPayload
} from '@messages';
import { FullTabShell } from '@components/fulltab/FullTabShell';
import { ThemeToggle } from '@components/shared/ThemeToggle';
import { WorkshopModelPin, WorkshopModelPinUnavailable } from '@components/workshop/WorkshopModelPin';
import { ProviderPausedBanner } from '@components/fulltab/ProviderPausedBanner';
import { WorkshopRail, WorkshopRailProps, workshopRailTabId } from './components/workshop/WorkshopRail';
import { WorkshopRailStrip } from './components/workshop/WorkshopRailStrip';
import { partitionContextSources } from '@utils/workshop/contextSources';
import { useWorkshopSentAttachments } from '@hooks/domain/workshop/useWorkshopSentAttachments';
import { useWorkshopReadIn } from '@hooks/domain/workshop/useWorkshopReadIn';
import { useWorkshopSearched } from '@hooks/domain/workshop/useWorkshopSearched';
import { useWorkshopBookmarks } from '@hooks/domain/workshop/useWorkshopBookmarks';
import { useWorkshopReactions } from '@hooks/domain/workshop/useWorkshopReactions';
import { NO_TURN_REACTIONS, type WorkshopReactionControls } from '@components/workshop/reactions/WorkshopTurnReactions';
import type { WorkshopTurnImageControls } from '@components/workshop/WorkshopTurnImages';
import { useWorkshopProjectMemory } from '@hooks/domain/workshop/useWorkshopProjectMemory';
import { useWorkshopMemoryManager } from '@hooks/domain/workshop/useWorkshopMemoryManager';
import { useWorkshopFileEdits } from '@hooks/domain/workshop/useWorkshopFileEdits';
import { useWorkshopTodoReceiptControls } from '@components/workshop/todos/useWorkshopTodoReceiptControls';
import { useWorkshopTrailerWarning } from '@hooks/domain/workshop/useWorkshopTrailerWarning';
import { useWorkshopLocationsProposalControls } from '@components/workshop/locations/useWorkshopLocationsProposalControls';
import { useWorkshopHighlightPrompt } from '@hooks/domain/workshop/useWorkshopHighlightPrompt';
import { WorkshopHighlightPromptModal } from './components/workshop/WorkshopHighlightPromptModal';
import { useWorkshopHighlightAction } from '@hooks/domain/workshop/useWorkshopHighlightAction';
import { useWorkshopPassageSearchControls } from '@components/workshop/passageSearch/useWorkshopPassageSearchControls';
import { useWorkshopPrimaryRollingRecovery } from '@hooks/domain/workshop/useWorkshopPrimaryRollingRecovery';
import { useWorkshopNamedSessionRecovery } from '@hooks/domain/workshop/useWorkshopNamedSessionRecovery';
import { WorkshopNamedSessionRecoveryMount } from '@components/workshop/WorkshopNamedSessionRecoveryMount';
import { useWorkshopFileEditControls } from '@components/workshop/fileEdits/useWorkshopFileEditControls';
import { useWorkshopEditOffers } from '@hooks/domain/workshop/useWorkshopEditOffers';
import { WorkshopChatFindBar } from '@components/workshop/WorkshopChatFindBar';
import { useWorkshopFind } from '@hooks/domain/workshop/useWorkshopFind';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { workshopSessionExcerptName, workshopSessionName } from '@shared/utils/workshopSessionName';
import { useWorkshopRoomSearchView } from '@hooks/domain/workshop/useWorkshopRoomSearchView';
import { useWorkshopSavedSessionOpen } from '@hooks/domain/workshop/useWorkshopSavedSessionOpen';
import { useWorkshopSessionFileSync } from '@hooks/domain/workshop/useWorkshopSessionFileSync';
import { WORKSHOP_SESSION_FILE_RELOADED_LINE, workshopSessionFileChoiceDoneLine } from '@utils/workshop/workshopSessionFileSync';
import { WorkshopSessionFileBanner } from '@components/workshop/WorkshopSessionFileBanner';
import { WORKSHOP_SAVED_SESSION_TURN_GONE_TOAST, workshopSavedSessionOpenNote } from '@utils/workshop/workshopSavedSessionOpenView';
import { isWorkshopSessionMarkerTurn, workshopOpenReplacesRoom, workshopRoomWork } from '@utils/workshop/workshopRoomWork';
import { useWorkshopEarlierTurns } from '@hooks/domain/workshop/useWorkshopEarlierTurns';
import type { WorkshopEditOfferControls } from '@components/workshop/editOffers/WorkshopEditOfferChip';
import { useWorkshopPinnedContext } from '@hooks/domain/workshop/useWorkshopPinnedContext';
import { useWorkshopPinnedPills } from '@hooks/domain/workshop/controllers/useWorkshopPinnedPills';
import { workshopPinnedContextPanelProps } from '@components/workshop/settings/WorkshopPinnedContextSettingsPanel';
import { workshopMemoryTabInputOf } from '@hooks/domain/workshop/memory/workshopMemoryListingInputs';
import { useWorkshopMemorySuggestions } from '@hooks/domain/workshop/memory/useWorkshopMemorySuggestions';
import { useWorkshopOptionalInstructions } from '@hooks/domain/workshop/useWorkshopOptionalInstructions';
import { useWorkshopExportDiagrams } from '@hooks/domain/workshop/useWorkshopExportDiagrams';
import type { WorkshopTurnMemoryControls } from '@components/workshop/memory/WorkshopTurnMemory';
import { workshopAutoSavedMemories } from '@hooks/domain/workshop/memory/workshopMemoryAutoReceipts';
import { WorkshopMemorySheet } from '@components/workshop/memory/WorkshopMemorySheet';
import { WorkshopMemoryManagerMount } from '@components/workshop/memory/WorkshopMemoryManagerMount';
import { WorkshopBookmarkBrowserMount } from '@components/workshop/bookmarks/WorkshopBookmarkBrowserMount';
import { useWorkshopBookmarkBrowser } from '@hooks/domain/workshop/useWorkshopBookmarkBrowser';
import { WorkshopTodoBrowserMount } from '@components/workshop/todos/WorkshopTodoBrowserMount';
import { useWorkshopTodoBrowser } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import { useWorkshopReactionBrowser } from '@hooks/domain/workshop/useWorkshopReactionBrowser';
import { useWorkshopSavedScreenReveal, type WorkshopSavedScreenRevealTarget } from '@hooks/domain/workshop/useWorkshopSavedScreenReveal';
import { useWorkshopSavedScreen } from '@hooks/domain/workshop/controllers/useWorkshopSavedScreen';
import { WorkshopSavedScreenTabs } from '@components/workshop/savedScreens/WorkshopSavedScreenTabs';
import { WorkshopReactionBrowserMount } from '@components/workshop/reactions/WorkshopReactionBrowserMount';
import { useWorkshopImages } from '@hooks/domain/workshop/useWorkshopImages';
import { useWorkshopImageViewer } from '@hooks/domain/workshop/useWorkshopImageViewer';
import { WorkshopImageViewer } from '@components/workshop/WorkshopImageViewer';
import { useWorkshopPastedText } from '@hooks/domain/workshop/useWorkshopPastedText';
import { WorkshopPastedTextSheet } from './components/workshop/WorkshopPastedTextSheet';
import { WorkshopComposer } from './components/workshop/WorkshopComposer';
import { WorkshopParticipantRail } from './components/workshop/WorkshopParticipantRail';
import { ContextBudget } from './components/shared/ContextBudget';
import { WorkshopThread } from './components/workshop/WorkshopThread';
import { useWorkshopTurnJump } from '@hooks/domain/workshop/controllers/useWorkshopTurnJump';
import { WorkshopToolsModal } from './components/workshop/WorkshopToolsModal';
import { WorkshopWidgetsModal } from './components/workshop/WorkshopWidgetsModal';
import {
  WorkshopGesturePlaygroundModal
} from '@components/workshop/widgets/gesturePlayground/WorkshopGesturePlaygroundModal';
import {
  WorkshopLexicalGravityModal
} from '@components/workshop/widgets/lexicalGravity/WorkshopLexicalGravityModal';
import {
  WorkshopCreativeVariationsModal
} from '@components/workshop/widgets/creativeVariations/WorkshopCreativeVariationsModal';
import {
  WorkshopShowVsTellModal
} from '@components/workshop/widgets/showVsTell/WorkshopShowVsTellModal';
import { WorkshopStandingDirectiveRail } from './components/workshop/WorkshopStandingDirectiveRail';
import {
  stripWorkshopWidgetRecommendationControl
} from '@/utils/workshopWidgetRecommendationProtocol';
import { stripWorkshopReplyTrailersForStreaming } from '@/utils/workshopReplyControls';
import { parseWorkshopReplyParts, workshopReplyParts } from '@/utils/workshopReplyParts';
import { WorkshopNoticeModal } from './components/workshop/WorkshopNoticeModal';
import { useStartupNotice } from './hooks/domain/useStartupNotice';
import { WorkshopChooseHostModal } from './components/workshop/WorkshopChooseHostModal';
import { WorkshopInviteGuestModal } from './components/workshop/WorkshopInviteGuestModal';
import { WorkshopPersonaSchematicModal } from './components/workshop/schematic/WorkshopPersonaSchematicModal';
import { WorkshopContextSelectorModal } from './components/workshop/WorkshopContextSelectorModal';
import { WorkshopConversationBehaviorModal } from './components/workshop/WorkshopConversationBehaviorModal';
import { WorkshopSessionBrowserModal } from './components/workshop/WorkshopSessionBrowserModal';
import { WorkshopConfirmDialog } from './components/workshop/WorkshopConfirmDialog';
import { workshopSessionConfirmCopy } from './components/workshop/workshopSessionConfirmCopy';
import { workshopRewindUnavailableReason } from '@shared/constants/workshopRewind';
import {
  WorkshopSaveSessionManifest,
  WorkshopSaveSessionModal
} from './components/workshop/WorkshopSaveSessionModal';
import { WorkshopSessionsMenu } from './components/workshop/WorkshopSessionsMenu';
import { WorkshopExportSessionModal } from './components/workshop/WorkshopExportSessionModal';
import { WorkshopPathChooser } from './components/workshop/WorkshopPathChooser';
import { WorkshopScopeStrip } from './components/workshop/WorkshopScopeStrip';
import {
  WorkshopOpenChatStart
} from './components/workshop/WorkshopOpenChatStart';
import {
  WorkshopTextSheet
} from './components/workshop/WorkshopTextSheet';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WorkshopToast, WorkshopToastState } from './components/workshop/WorkshopToast';
import { WORKSHOP_TOOL_ICONS } from './components/workshop/workshopToolIcons';
import { WORKSHOP_PERSONA_FOCUS_ICONS } from './components/workshop/workshopPersonaIcons';
import {
  WORKSHOP_TOOL_CATALOG,
  WorkshopToolDescriptor,
  workshopToolLabel
} from '@shared/constants/workshopTools';
import {
  DEFAULT_WORKSHOP_PERSONA_ID,
  WORKSHOP_GUEST_CAPACITY,
  getWorkshopPersona
} from '@shared/constants/workshopPersonas';
import {
  GESTURE_DICTIONARY_RESULT_TOOL_NAME,
  resultToolNameForWorkshopTool,
  WORKSHOP_PERSONA_RESULT_TOOL_NAME
} from '@shared/constants/resultToolNames';
import { buildWorkshopToolAskPrefill } from '@utils/workshopToolAskPrefill';
import { buildWorkshopWidgetAskPrefill } from '@utils/workshopWidgetAskPrefill';
import { useVSCodeApi } from './hooks/useVSCodeApi';
import { usePersistedState, usePersistence } from './hooks/usePersistence';
import {
  useWorkshopRailTabs,
  WorkshopRailTab,
  WorkshopRailTabsPersistence
} from './hooks/domain/workshop/controllers/useWorkshopRailTabs';
import {
  useWorkshopMemoryExplainer,
  type WorkshopMemoryExplainerPersistence
} from '@hooks/domain/workshop/controllers/useWorkshopMemoryExplainer';
import { useWorkshopAppMessageRouter } from '@hooks/useWorkshopAppMessageRouter';
import { useWorkshopRoom } from '@hooks/domain/workshop/useWorkshopRoom';
import { useWorkshopSessions } from '@hooks/domain/workshop/useWorkshopSessions';
import { useWorkshopSessionDraft } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import { useWorkshopSessionDraftProps } from '@hooks/domain/workshop/useWorkshopSessionDraftProps';
import { workshopTurnsHoldExchange } from '@utils/workshop/workshopSessionDraftSheet';
import { useWorkshopWidgetHost } from '@hooks/domain/workshop/useWorkshopWidgetHost';
import {
  useGesturePlayground
} from '@hooks/domain/workshop/widgets/useGesturePlayground';
import { useLexicalGravity } from '@hooks/domain/workshop/widgets/useLexicalGravity';
import { useWorkshopBranchEdit } from '@hooks/domain/workshop/useWorkshopBranchEdit';
import { useWorkshopSeedReceiver } from '@hooks/domain/workshop/useWorkshopSeedReceiver';
import { useWorkshopLightboxTiles } from '@hooks/domain/workshop/useWorkshopLightboxTiles';
import { useWorkshopSelectedText } from '@hooks/domain/workshop/useWorkshopSelectedText';
import {
  useCreativeVariations
} from '@hooks/domain/workshop/widgets/creativeVariations/useCreativeVariations';
import {
  useCreativeVariationsAuthoring
} from '@hooks/domain/workshop/controllers/creativeVariations/useCreativeVariationsAuthoring';
import { useShowVsTell } from '@hooks/domain/workshop/widgets/showVsTell/useShowVsTell';
import {
  useShowVsTellAuthoring
} from '@hooks/domain/workshop/controllers/showVsTell/useShowVsTellAuthoring';
import {
  useWorkshopStandingDirectives
} from '@hooks/domain/workshop/useWorkshopStandingDirectives';
import {
  useWorkshopWidgetOpening
} from '@hooks/domain/workshop/controllers/useWorkshopWidgetOpening';
import {
  useWorkshopSessionSurfaces
} from '@hooks/domain/workshop/controllers/useWorkshopSessionSurfaces';
import {
  useWorkshopContextSheet
} from '@hooks/domain/workshop/controllers/useWorkshopContextSheet';
import { useWorkshopExcerptVerify } from './hooks/domain/useWorkshopExcerptVerify';
import { useWorkshopThreadAutoscroll } from './hooks/useWorkshopThreadAutoscroll';
import { useFullTabChrome } from '@hooks/fulltab/useFullTabChrome';
import {
  FullTabRailCollapsePersistence,
  useFullTabRailCollapse
} from '@hooks/fulltab/useFullTabRailCollapse';
import {
  CREATIVE_VARIATIONS_HIGH_OVERLAP_SCORE
} from '@/application/services/workshop/widgets/creativeVariations/CreativeVariationsDistinctness';
// CSS import order is rendered behavior under style-loader. Feature files own
// their rules; this composition point owns the preserved cascade order.
import './styles/workshop/tokens.css';
import './styles/workshop/shell.css';
import './styles/workshop/context.css';
import './styles/workshop/contextBreakdown.css';
import './styles/workshop/session.css';
import './styles/workshop/todoBrowser.css';
import './styles/workshop/savedScreens.css';
import './styles/workshop/memory.css';
import './styles/workshop/fileEdits.css';
import './styles/workshop/todoReceipt.css';
import './styles/workshop/pinnedContext.css';
import './styles/workshop/reactions.css';
import './styles/workshop/editOffers.css';
import './styles/workshop/trailerWarning.css';
import './styles/workshop/drawings.css';
import './styles/workshop/imageAttachments.css';
import './components/workshop/widgets/gesturePlayground/gesturePlayground.css';
import './components/workshop/widgets/lexicalGravity/lexicalGravity.css';
import './components/workshop/widgets/creativeVariations/creativeVariations.css';
import './components/workshop/widgets/showVsTell/showVsTell.css';
import './components/workshop/standingDirectiveRail.css';
import './components/workshop/schematic/schematic.css';

interface WorkshopTool extends WorkshopToolDescriptor {
  icon: IconName;
}

/**
 * Catalog + icons; retained export shape from Sprint 1. Ids/labels/grouping
 * come from the shared catalog (`@shared/constants/workshopTools`) so the
 * palette and the handler's turn labels can never drift; icons stay
 * presentation-side (`./components/workshop/workshopToolIcons`).
 */
export const WORKSHOP_TOOLS: readonly WorkshopTool[] = WORKSHOP_TOOL_CATALOG.map(
  (tool) => ({ ...tool, icon: WORKSHOP_TOOL_ICONS[tool.id] })
);

/**
 * The empty thread's quick starts, per the approved Direction B welcome
 * (pm-direction-b.js). Every tool stays reachable from the composer's tool
 * button; the rail no longer lists tools (ADR 2026-11-03 D1).
 */
const EMPTY_STATE_TOOL_IDS: readonly WorkshopToolId[] = [
  'dialogue',
  'gestures',
  'choreography',
  'cliche',
];

const EMPTY_STATE_TOOLS: readonly WorkshopTool[] = EMPTY_STATE_TOOL_IDS.flatMap((id) => {
  const tool = WORKSHOP_TOOLS.find((entry) => entry.id === id);
  return tool ? [tool] : [];
});

export const WorkshopApp: React.FC = () => {
  const vscode = useVSCodeApi();

  // Domain hooks — same rails the sidebar rides (epic thesis: reuse, not
  // reinvention). Balance/models/tokens arrive through this webview's own
  // MessageHandler, owned by the shared full-tab chrome (Lightbox Slice 1).
  // Bind this mount's session request and all claims to the same receiver, in either IPC order.
  const { receiver: seedReceiver } = useWorkshopSeedReceiver();
  const workshop = useWorkshopRoom(seedReceiver);
  const activePersona = getWorkshopPersona(workshop.selectedPersonaId)
    ?? getWorkshopPersona(DEFAULT_WORKSHOP_PERSONA_ID)!;
  const guestTargetPersonaId = workshop.chatTarget.kind === 'personaGuest'
    ? workshop.chatTarget.personaId
    : undefined;
  const chatTargetLabel = workshop.chatTarget.kind === 'tool'
    ? workshopToolLabel(workshop.chatTarget.toolId)
    : workshop.chatTarget.kind === 'personaGuest'
      ? workshop.personaGuests.find((guest) => guest.personaId === guestTargetPersonaId)?.personaLabel
        ?? guestTargetPersonaId
        ?? 'Guest'
      : activePersona.label;
  const chatTargetIdentity = workshop.chatTarget.kind === 'tool'
    ? `tool:${workshop.chatTarget.toolId}`
    : workshop.chatTarget.kind === 'personaGuest'
      ? guestTargetPersonaId ?? 'guest:unknown'
      : activePersona.id;
  // What the chat target read on its own (ADR 2026-11-03 D2): one partition,
  // shared with the context gauge's popover.
  const contextSources = workshop.contextBudget?.sources;
  const readInSources = React.useMemo(
    () => partitionContextSources(contextSources ?? []).readIn,
    [contextSources]
  );
  const readIn = useWorkshopReadIn();
  // The searches personas ran (ADR 2026-11-03 D11): the host's rows, whole.
  const searched = useWorkshopSearched();
  const searchedTurnIds = React.useMemo(() => searched.rows.map((row) => row.turnId), [searched.rows]);
  const highlightPrompts = useWorkshopHighlightPrompt();
  const pastedText = useWorkshopPastedText();
  // Images on the next message (ADR 2026-12-09): the stage, its answers and thumbnails; nothing persisted.
  const images = useWorkshopImages();
  // The image viewer (ADR 2026-12-09 D11): a staged or sent image, fitted to the sheet; nothing persisted.
  const imageViewer = useWorkshopImageViewer();
  const sentAttachments = useWorkshopSentAttachments(workshop.sessionReady ? workshop.roomRevision : undefined);
  const bookmarks = useWorkshopBookmarks({ onBeforeChange: workshop.clearError });
  const reactions = useWorkshopReactions({ onBeforeChange: workshop.clearError });
  // The Bookmarks screen (Bookmark Recall Slice 2, ADR 2026-11-05 D8).
  const bookmarkBrowser = useWorkshopBookmarkBrowser();
  // The To-dos screen (ADR 2026-12-04); a turn another tab's screen asks this tab to show lands through the
  // thread's jump, defined below, so the route reaches it through a ref.
  const todoBrowser = useWorkshopTodoBrowser();
  // The Reactions tab, and the one screen's three tabs (ADR 2026-12-04 D9, D10).
  const reactionBrowser = useWorkshopReactionBrowser();
  const savedScreen = useWorkshopSavedScreen({ bookmarks: bookmarkBrowser, todos: todoBrowser, reactions: reactionBrowser });
  // Open at message, and an in-tab Open of a room with work (#74): another tab or a new one, never this room.
  // What it came to is told through the thread's jump and the toast, defined below, so it reaches them by a ref.
  const savedScreenSettledRef = React.useRef<(target: WorkshopSavedScreenRevealTarget, result: WorkshopSavedScreenRevealResultPayload) => void>();
  const savedScreenReveal = useWorkshopSavedScreenReveal({
    roomRevision: workshop.sessionReady ? workshop.roomRevision : undefined,
    onSettled: (target, result) => savedScreenSettledRef.current?.(target, result)
  });
  const savedScreenTabs = savedScreen.active ? (
    <WorkshopSavedScreenTabs
      active={savedScreen.active}
      focusActive={savedScreen.fromTabRow}
      onSelect={(tab) => savedScreen.openTab(tab, true)}
    />
  ) : null;
  const revealTurnRef = React.useRef<(turnId: string, part?: number) => void>();
  const revealTurn = React.useCallback((turnId: string, part?: number) => revealTurnRef.current?.(turnId, part), []);
  // The room's generation (first load, New, Open, Rewind, Branch): the rail's
  // badges and the memory receipts' feedback both start over with a new one.
  const roomKey = workshop.sessionReady ? `room:${workshop.roomRevision}` : 'pending';
  const projectMemory = useWorkshopProjectMemory({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}) });
  const fileEdits = useWorkshopFileEdits({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}) });
  const editOffers = useWorkshopEditOffers({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}) });
  // A dropped trailer's warning (ADR 2026-12-04 D2): Dismiss by request id; the session keeps the dismissal.
  const trailerWarning = useWorkshopTrailerWarning({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}) });
  const trailerWarningControls = React.useMemo(() => ({
    dismiss: trailerWarning.dismiss, dismissing: trailerWarning.dismissing,
    retry: trailerWarning.retry, retrying: trailerWarning.retrying, feedback: trailerWarning.feedback
  }), [trailerWarning.dismiss, trailerWarning.dismissing, trailerWarning.retry, trailerWarning.retrying, trailerWarning.feedback]);
  // A trailer-only retry that landed moves focus to its cards in the source bubble, once (ADR 2026-12-04 D6).
  React.useEffect(() => {
    const target = trailerWarning.landedFocus;
    if (!target) {
      return;
    }
    const cards = [...document.querySelectorAll<HTMLElement>('[data-pm-retry-answer]')]
      .find((candidate) => candidate.getAttribute('data-pm-retry-answer') === target.turnId);
    cards?.focus();
  }, [trailerWarning.landedFocus]);
  // A long room's earlier turns (ADR 2026-11-17 D5): `threadTurns` is what the thread draws.
  const earlierTurns = useWorkshopEarlierTurns({ windowTurns: workshop.turns, hiddenTurns: workshop.hiddenTurns });
  const pendingSearchMove = React.useRef<{ source: 'find' | 'room-search'; turnId: string; automatic: boolean }>();
  const { cancelJump } = earlierTurns;
  const cancelEarlierJump = React.useCallback(() => {
    pendingSearchMove.current = undefined;
    cancelJump();
  }, [cancelJump]);
  const cancelAutoPage = React.useCallback(() => {
    if (pendingSearchMove.current?.automatic) { cancelEarlierJump(); }
  }, [cancelEarlierJump]);
  const roomSearch = useWorkshopRoomSearchView(cancelAutoPage);
  const { noteMovement, canJump, takeLanding } = roomSearch;
  const cancelFindMove = React.useCallback(() => {
    if (pendingSearchMove.current?.source === 'find') { cancelEarlierJump(); }
  }, [cancelEarlierJump]);
  const find = useWorkshopFind(workshop.sessionReady ? workshop.roomRevision : undefined, cancelFindMove);
  const memoryManager = useWorkshopMemoryManager();
  const memorySuggestions = useWorkshopMemorySuggestions();
  const optionalInstructions = useWorkshopOptionalInstructions();
  const exportDiagrams = useWorkshopExportDiagrams();
  const pinnedContext = useWorkshopPinnedContext({ attachments: workshop.contextAttachments, running: workshop.isRunning || workshop.wizardRunning });
  const pinnedPills = useWorkshopPinnedPills({ ...(pinnedContext.answer ? { answer: pinnedContext.answer } : {}), attachments: workshop.contextAttachments, room: workshop.roomRevision, pinnableIds: pinnedContext.view.pinAttached.ids, pending: pinnedContext.pending, pinAttachments: pinnedContext.pinAttachments });
  // Whether the Memory tab's explainer shows is this viewer's choice too.
  const persistedMemoryExplainer = usePersistedState<Partial<WorkshopMemoryExplainerPersistence>>();
  const memoryExplainer = useWorkshopMemoryExplainer({
    initialOpen: persistedMemoryExplainer?.workshopMemoryExplainerOpen
  });
  // The rail's tab is this viewer's preference (webview state, never the
  // session file); the controller re-baselines its badges on each new room,
  // and Material's on each new chat target.
  const persistedRailTab = usePersistedState<Partial<WorkshopRailTabsPersistence>>();
  // Whether the rail is collapsed to its strip is the viewer's too.
  const railCollapse = useFullTabRailCollapse({
    initialCollapsed: usePersistedState<Partial<FullTabRailCollapsePersistence>>()?.fullTabRailCollapsed
  });
  const railTabs = useWorkshopRailTabs({
    railHidden: railCollapse.collapsed,
    todos: workshop.todos,
    roomKey,
    readIn: readInSources,
    readInKey: chatTargetIdentity,
    searchedTurnIds,
    bookmarks: bookmarks.bookmarks,
    initialTab: persistedRailTab?.workshopRailTab
  });
  const workshopSessions = useWorkshopSessions(workshop.replacementPort);
  const sessionDraft = useWorkshopSessionDraft();
  const widgetHost = useWorkshopWidgetHost();
  const gesturePlayground = useGesturePlayground();
  const lexicalGravity = useLexicalGravity({ seedReceiver });
  const lightboxTiles = useWorkshopLightboxTiles({ seedReceiver });
  const selectedText = useWorkshopSelectedText({
    seedReceiver, roomRevision: workshop.roomRevision, pendingMessageAttachments: workshop.pendingMessageAttachments
  });
  const creativeVariations = useCreativeVariations();
  const showVsTell = useShowVsTell();
  const excerptVerify = useWorkshopExcerptVerify();
  const chrome = useFullTabChrome({ source: 'webview.workshop' });
  const { modelsSettings, tokenTracking } = chrome;
  const startupNotice = useStartupNotice('webview.workshop');
  const [toolsModalOpen, setToolsModalOpen] = React.useState(false);
  const [widgetsModalOpen, setWidgetsModalOpen] = React.useState(false);
  const [settingsEntry, setSettingsEntry] = React.useState<'default' | 'memory'>();
  const behaviorModalOpen = settingsEntry !== undefined;
  const [personaModalOpen, setPersonaModalOpen] = React.useState(false);
  const [schematicPersonaId, setSchematicPersonaId] = React.useState<WorkshopPersonaId | null>(null);
  const [contextSelectorOpen, setContextSelectorOpen] = React.useState(false);
  const [contextSelectorMode, setContextSelectorMode] = React.useState<'attach' | 'excerpt' | 'message'>('attach');
  const [personaModalMode, setPersonaModalMode] = React.useState<'host' | 'guest'>('host');
  const [toast, setToast] = React.useState<WorkshopToastState | null>(null);

  const showToast = React.useCallback((next: WorkshopToastState) => {
    setToast(next);
  }, []);
  const standingDirectives = useWorkshopStandingDirectives(showToast);
  const clearCreativeVariationsTransientState = React.useCallback(() => {
    creativeVariations.cancelGeneration();
    creativeVariations.resetCommitState();
  }, [creativeVariations.cancelGeneration, creativeVariations.resetCommitState]);
  const clearShowVsTellTransientState = React.useCallback(() => {
    showVsTell.cancelGeneration();
    showVsTell.resetCommitState();
  }, [showVsTell.cancelGeneration, showVsTell.resetCommitState]);
  const handleWidgetOpeningError = React.useCallback(
    (message: string) => showToast({ message, icon: 'x', tone: 'error' }),
    [showToast]
  );
  const branchEdit = useWorkshopBranchEdit(seedReceiver, workshop.roomRevision, handleWidgetOpeningError);
  const widgetOpening = useWorkshopWidgetOpening({
    branch: branchEdit.widget,
    host: widgetHost,
    lexicalGravityBuild: lexicalGravity,
    standingDirectives: workshop.standingDirectives,
    onError: handleWidgetOpeningError,
    onCloseGesturePlayground: gesturePlayground.consumeWidgetActionResult,
    onCloseLexicalGravity: lexicalGravity.clearTransientResults,
    onCloseCreativeVariations: clearCreativeVariationsTransientState,
    onCloseShowVsTell: clearShowVsTellTransientState
  });
  const creativeVariationsAuthoring = useCreativeVariationsAuthoring({
    opening: widgetOpening.creativeVariationsOpening,
    activeExcerpt: workshop.excerpt,
    contextAttachments: workshop.contextAttachments,
    widgetModelId:
      modelsSettings.modelSelections.widget ?? modelsSettings.settings.widgetModel,
    generationProgress: creativeVariations.generationProgress,
    generationResult: creativeVariations.generationResult,
    requestSubjectSelection: creativeVariations.requestSubjectSelection,
    generate: creativeVariations.generate,
    cancelGeneration: creativeVariations.cancelGeneration,
    roomRunActive: workshop.isRunning,
    toolTargetActive: workshop.chatTarget.kind === 'tool',
    branchPending: branchEdit.pending,
    commitPending: creativeVariations.commitPending,
    commitOutcome: creativeVariations.commitResult,
    commit: (draft, clonedFromConfigId) => {
      creativeVariations.commit({
        widgetId: 'creative-variations',
        draft,
        clonedFromConfigId
      });
    },
    clearCommitResult: creativeVariations.clearCommitResult,
    resetCommitState: creativeVariations.resetCommitState,
    onCommitAccepted: widgetOpening.closeCreativeVariations
  });
  const effectiveWidgetModelId =
    modelsSettings.modelSelections.widget ?? modelsSettings.settings.widgetModel;
  const showVsTellAuthoring = useShowVsTellAuthoring({
    opening: widgetOpening.showVsTellOpening,
    activeExcerpt: workshop.excerpt,
    contextAttachments: workshop.contextAttachments,
    // The host's own revisions: a replaced room, an edited or refreshed
    // attachment body, or a new excerpt version each change this key. Display
    // labels, word counts, and ids are not revisions.
    roomKey: [
      workshop.roomRevision,
      workshop.contextRevision,
      workshop.excerpt?.version ?? 'none'
    ].join(':'),
    widgetModelId: effectiveWidgetModelId,
    generationProgress: showVsTell.generationProgress,
    generationResult: showVsTell.generationResult,
    requestBeatSelection: showVsTell.requestBeatSelection,
    requestPassageSelection: showVsTell.requestPassageSelection,
    generate: showVsTell.generate,
    cancelGeneration: showVsTell.cancelGeneration,
    roomRunActive: workshop.isRunning,
    toolTargetActive: workshop.chatTarget.kind === 'tool',
    branchPending: branchEdit.pending,
    commitPending: showVsTell.commitPending,
    commitOutcome: showVsTell.commitResult,
    commit: (draft, clonedFromConfigId) => {
      showVsTell.commit({ widgetId: 'show-vs-tell', draft, clonedFromConfigId });
    },
    clearCommitResult: showVsTell.clearCommitResult,
    resetCommitState: showVsTell.resetCommitState,
    onCommitAccepted: widgetOpening.closeShowVsTell
  });

  React.useEffect(() => {
    if (!toast) {
      return undefined;
    }
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  React.useEffect(() => {
    const recoveryNotice = workshopSessions.recoveryNotices[0];
    if (!recoveryNotice || toast) {
      return;
    }
    setToast({ message: recoveryNotice.message, icon: 'refresh' });
    workshopSessions.consumeRecoveryNotice();
  }, [toast, workshopSessions.consumeRecoveryNotice, workshopSessions.recoveryNotices]);

  const handleStatusMessage = React.useCallback(
    (message: StatusMessage) => {
      workshop.handleStatusMessage(message);
    },
    [workshop.handleStatusMessage]
  );

  const handleErrorMessage = React.useCallback(
    (message: ErrorMessage) => {
      const source = message.payload?.source;
      if (source === 'workshop.widget_recommendation') {
        showToast({
          message: message.payload.details
            ? `${message.payload.message} ${message.payload.details}`
            : message.payload.message,
          icon: 'x',
          tone: 'error'
        });
        return;
      }
      workshop.handleErrorMessage(message);
      if (typeof source === 'string' && source.startsWith('file_ops')) {
        showToast({ message: message.payload.message, icon: 'x', tone: 'error' });
      }
    },
    [showToast, workshop.handleErrorMessage]
  );

  const handleSaveResultSuccess = React.useCallback(
    (message: SaveResultSuccessMessage) => {
      showToast({ message: `Saved to ${message.payload.filePath}`, icon: 'save' });
    },
    [showToast]
  );

  const handleCopyResultSuccess = React.useCallback(
    (_message: CopyResultSuccessMessage) => {
      showToast({ message: 'Copied to clipboard', icon: 'copy' });
    },
    [showToast]
  );

  useWorkshopAppMessageRouter({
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
    roomSearch,
    find,
    workshopRoom: workshop,
    workshopSessions,
    branchEdit, widgetHost,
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
  });

  const panelState = usePersistedState<{ workshopRoomId?: string }>();
  usePersistence({
    workshopRoomId: panelState?.workshopRoomId,
    ...workshop.persistedState,
    ...pinnedContext.persistedState,
    ...workshopSessions.persistedState,
    ...widgetHost.persistedState,
    ...gesturePlayground.persistedState,
    ...lexicalGravity.persistedState,
    ...creativeVariations.persistedState,
    ...creativeVariationsAuthoring.persistedState,
    ...showVsTell.persistedState,
    ...showVsTellAuthoring.persistedState,
    ...standingDirectives.persistedState,
    ...excerptVerify.persistedState,
    ...selectedText.persistedState,
    ...todoBrowser.persistedState,
    ...reactionBrowser.persistedState,
    ...chrome.persistedState,
    ...railTabs.persistedState,
    ...railCollapse.persistedState,
    ...memoryExplainer.persistedState,
  });

  // Initial data requests: the session is requested inside useWorkshopRoom,
  // model data and API-key status inside useFullTabChrome.

  // Startup notice check — the host answers from per-machine storage, so the
  // box shows once per notice version unless "Don't show again" was recorded.
  React.useEffect(() => {
    startupNotice.requestStartupNotice();
  }, [startupNotice.requestStartupNotice]);

  // Error boundary plumbing — same reporting path as App.tsx
  const handleBoundaryError = React.useCallback(
    (error: Error, errorInfo: React.ErrorInfo) => {
      vscode.postMessage({
        type: MessageType.WEBVIEW_ERROR,
        source: 'webview.error_boundary',
        payload: {
          message: error.message,
          details: errorInfo.componentStack || undefined,
        },
        timestamp: Date.now(),
      });
    },
    [vscode]
  );
  const modelPinRef = React.useRef<HTMLButtonElement>(null);
  const threadErrorRef = React.useRef<ErrorBoundary>(null);
  const composerErrorRef = React.useRef<ErrorBoundary>(null);

  // Thread autoscroll: follow NEW turns and streaming paint. Session-only
  // mutations (for example adding several tasks from an older report) replace
  // the snapshot's turns array without changing its newest turn; keying on the
  // array would yank the writer back to the bottom after every bubble action.
  const threadRef = React.useRef<HTMLDivElement>(null);
  const latestTurnId = workshop.turns.at(-1)?.id;
  const personaStream = workshop.streamingPersonaReply !== undefined;
  const visibleStreamingReply = React.useMemo(() => {
    // A memory proposal never shows while it streams (PR #200 F-02).
    const content = stripWorkshopWidgetRecommendationControl(stripWorkshopReplyTrailersForStreaming(workshop.streamingContent));
    return personaStream ? parseWorkshopReplyParts(content, true) : { content };
  }, [personaStream, workshop.streamingContent]);
  const visibleStreamingParts = React.useMemo(
    () => workshopReplyParts(visibleStreamingReply.content, visibleStreamingReply.replyPartStarts),
    [visibleStreamingReply]
  );
  useWorkshopThreadAutoscroll({
    threadRef,
    latestTurnId,
    holdScroll: roomSearch.holdScroll,
    streamingContent: visibleStreamingReply.content,
    isRunning: workshop.isRunning,
    errorMessage: workshop.errorMessage
  });

  // Startup hydration precedes context scanning. Keep that wait visible even
  // when the writer dismisses the startup notice before the first room arrives.
  const awaitingInitialSession = !workshop.sessionReady && !workshop.errorMessage;
  const sessionLoading = awaitingInitialSession || workshopSessions.scanningContextFiles ||
    workshopSessions.sessionActionPending === 'open';
  const roomMutationLocked =
    sessionLoading || workshop.isRunning || workshop.wizardRunning ||
    workshopSessions.sessionActionPending !== undefined;
  const [removeAllConfirmation, setRemoveAllConfirmation] = React.useState<{ room: number; context: number }>();
  const canRemoveAll = workshop.freshContext && workshop.contextAttachments.length > 0;
  const removeAllDisabledReason = workshop.removingAllContext ? 'Waiting for the room to remove its context files.'
    : workshop.submissionPending || workshop.isRunning ? 'Wait for the reply to finish.'
    : workshop.wizardRunning ? 'Wait for the context wizard to finish.'
    : roomMutationLocked ? 'Wait for the session to be ready.'
    : undefined;
  const confirmRemoveAll = canRemoveAll && !removeAllDisabledReason &&
    removeAllConfirmation?.room === workshop.roomRevision && removeAllConfirmation.context === workshop.contextRevision;
  React.useEffect(() => {
    if (removeAllConfirmation && !confirmRemoveAll) {
      setRemoveAllConfirmation(undefined);
    }
  }, [confirmRemoveAll, removeAllConfirmation]);
  const modelPinDisabledReason = workshop.isRunning || workshop.wizardRunning || workshop.submissionPending
    ? 'Wait for the reply to finish.'
    : roomMutationLocked || !workshop.sessionReady || !workshop.effectiveModel
      ? 'Wait for the session to be ready.'
      : undefined;
  const cacheEstimate = workshop.contextBudget?.cacheEstimate;
  // The host checks tool clocks against the tool's own scope.
  const effectiveCacheEstimate = workshop.chatTarget.kind === 'tool' || (
    cacheEstimate?.cacheRequestModelId === workshop.effectiveModel?.modelId
    && (cacheEstimate?.cacheRequestServiceTier ?? 'standard') === (workshop.effectiveModel?.serviceTier ?? 'standard')
  )
    ? cacheEstimate : undefined;
  const unpinUnavailableModel = () => {
    workshop.setModelPinned(false, 'unavailable');
    modelPinRef.current?.focus();
  };
  // Sprint 13A §9: the empty thread's quick starts run against the excerpt,
  // so they need one. The composer's tool button never does: without an
  // excerpt it asks the host to run the tool. A busy room disables both.
  const hasExcerpt = !!workshop.excerpt;
  const toolsEnabled = hasExcerpt && !roomMutationLocked && workshop.sessionReady;
  const composerToolsEnabled = !roomMutationLocked && workshop.sessionReady;
  // Project memory in the thread (ADR 2026-11-04 D6, D7); the host's snapshot is the truth.
  const autoSavedMemories = React.useMemo(() => workshopAutoSavedMemories(earlierTurns.threadTurns), [earlierTurns.threadTurns]);
  const memoryControls = React.useMemo<WorkshopTurnMemoryControls>(() => ({
    disabled: roomMutationLocked,
    autoSaved: autoSavedMemories,
    busyCards: projectMemory.busyCards,
    cardErrors: projectMemory.cardErrors,
    busyReceipts: projectMemory.busyReceipts,
    receiptErrors: projectMemory.receiptErrors,
    onSaveCard: projectMemory.saveCard,
    onEditCard: projectMemory.editCard,
    onDismissCard: projectMemory.dismissCard,
    onReopenCard: projectMemory.reopenCard,
    onSaveTurn: projectMemory.saveTurn,
    onEditMemory: projectMemory.editMemory,
    onForget: projectMemory.forget,
    onRestore: projectMemory.restore,
    onOpenManager: memoryManager.openManager
  }), [
    roomMutationLocked, autoSavedMemories, projectMemory.busyCards, projectMemory.cardErrors,
    projectMemory.busyReceipts, projectMemory.receiptErrors, projectMemory.saveCard,
    projectMemory.editCard, projectMemory.dismissCard, projectMemory.reopenCard, projectMemory.saveTurn,
    projectMemory.editMemory, projectMemory.forget, projectMemory.restore, memoryManager.openManager
  ]);

  const fileEditControls = useWorkshopFileEditControls({ fileEdits, locked: roomMutationLocked, running: workshop.isRunning });
  const todoReceiptControls = useWorkshopTodoReceiptControls({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}), locked: roomMutationLocked });
  const locationsProposalControls = useWorkshopLocationsProposalControls({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}), locked: roomMutationLocked });
  const onHighlightAction = useWorkshopHighlightAction(workshop.sessionReady ? workshop.roomRevision : undefined);
  const passageSearchControls = useWorkshopPassageSearchControls({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}), locked: roomMutationLocked });
  // A new object each render would re-render every memoized bubble on each streamed token (PR #449 P2-2).
  const turnImageControls = React.useMemo<WorkshopTurnImageControls>(() => ({
    thumbnails: images.thumbnails,
    ensureThumbnails: images.ensureThumbnails,
    openViewer: imageViewer.open
  }), [images.thumbnails, images.ensureThumbnails, imageViewer.open]);
  const reactionControls = React.useMemo<WorkshopReactionControls>(() => ({
    reactionsOf: (turnId) => reactions.reactionsByTurn.get(turnId) ?? NO_TURN_REACTIONS,
    disabled: roomMutationLocked,
    onSet: reactions.setTurnReaction,
    onHide: reactions.hideTurnReaction
  }), [reactions.reactionsByTurn, reactions.setTurnReaction, reactions.hideTurnReaction, roomMutationLocked]);

  // Recomputing a full word split per streamed token was O(excerpt) work on
  // the token clock (PR #67 review #11) — the excerpt only changes on re-pin.
  const excerptText = workshop.excerpt?.text;
  const excerptWordCount = React.useMemo(() => {
    const trimmed = excerptText?.trim() ?? '';
    return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
  }, [excerptText]);
  const livePersonaGuestIds = React.useMemo(
    () => workshop.personaGuests
      .filter((guest) => guest.liveness === 'live')
      .map((guest) => guest.personaId),
    [workshop.personaGuests]
  );

  // Live run bubble: visible from run start until the assistant turn lands.
  const showLiveTurn = workshop.isRunning || workshop.isStreaming || workshop.streamingContent.length > 0;
  // Invite appears once context is ready and the room has an open guest seat.
  const canInviteGuest = workshop.canMessage
    && !roomMutationLocked
    && workshop.personaGuests.filter((guest) => guest.liveness === 'live').length
      < WORKSHOP_GUEST_CAPACITY;
  const sessionMutationsDisabled = roomMutationLocked || !workshop.persistenceAvailable;
  const { hasReplaceableSessionState, hasWorkingSet, holdsWork: roomHoldsWork } = workshopRoomWork({
    hasHostConversation: workshop.hasHostConversation,
    turnCount: workshop.turns.length + workshop.hiddenTurns,
    sessionMarkerCount: workshop.turns.filter(isWorkshopSessionMarkerTurn).length,
    todoCount: workshop.todos.length,
    liveGuestCount: workshop.personaGuests.filter((guest) => guest.liveness === 'live').length,
    hasExcerpt: !!workshop.excerpt,
    hasShelvedExcerpt: !!workshop.shelvedExcerpt,
    contextAttachmentCount: workshop.contextAttachments.length
  });
  // Export reads the whole host ledger; turns outside the window count too.
  const hasExportableTurns =
    workshop.hiddenTurns > 0 || workshop.turns.some((turn) => turn.kind !== 'divider');
  // #74 U2: an Open replaces this room only when there is nothing to lose (an empty room, or a named
  // session with nothing unsaved); otherwise the session opens in another tab and this room stays.
  const roomReplaceable = !branchEdit.pending && workshopOpenReplacesRoom({ holdsWork: roomHoldsWork }, {
    ...(workshopSessions.activeNamedSessionSummary ? { namedSessionId: workshopSessions.activeNamedSessionSummary.sessionId } : {}),
    ...(workshopSessions.sessionSaveStatus ? { saveStatus: workshopSessions.sessionSaveStatus } : {})
  });
  const openSessionElsewhere = React.useCallback(
    (session: { sessionId: string; title: string }) => savedScreenReveal.revealAt({ sessionId: session.sessionId, title: session.title }),
    [savedScreenReveal.revealAt]
  );
  const handleSessionResult = React.useCallback((result: NonNullable<typeof workshopSessions.sessionActionResult>) => {
    showToast({ message: result.message, icon: result.ok ? (result.action === 'save' ? 'save' : 'check') : 'x', ...(result.ok ? {} : { tone: 'error' }) });
  }, [showToast]);
  const rollingRecovery = useWorkshopPrimaryRollingRecovery(
    workshopSessions.sessionSaveStatus?.rollingRecovery,
    ({ ok, message }) => {
      showToast({ message, icon: ok ? 'save' : 'x', ...(ok ? {} : { tone: 'error' as const }) });
    }
  );
  const sessionRecovery = useWorkshopNamedSessionRecovery({ sessionActionResult: workshopSessions.sessionActionResult, onSettled: workshopSessions.requestSessions });
  const sessionSurfaces = useWorkshopSessionSurfaces({
    sessionReady: workshop.sessionReady,
    persistenceAvailable: workshop.persistenceAvailable,
    sessionMutationsDisabled,
    hasReplaceableSessionState,
    hasWorkingSet,
    roomReplaceable,
    ...(workshopSessions.activeNamedSessionSummary ? { activeNamedSessionId: workshopSessions.activeNamedSessionSummary.sessionId } : {}),
    roomRevision: workshop.roomRevision,
    sessionSearchQuery: workshopSessions.sessionSearchQuery,
    sessionActionResult: workshopSessions.sessionActionResult,
    requestSessions: workshopSessions.requestSessions,
    setSessionSearchQuery: workshopSessions.setSessionSearchQuery,
    resetSession: workshopSessions.resetSession,
    openSession: workshopSessions.openSession,
    openSessionElsewhere,
    rewindTo: workshopSessions.rewindTo,
    branchFrom: workshopSessions.branchFrom,
    consumeSessionActionResult: workshopSessions.consumeSessionActionResult,
    onResult: handleSessionResult
  });
  const {
    sessionsMenuOpen,
    saveSessionModalOpen,
    exportSessionModalOpen,
    sessionBrowserOpen,
    sessionConfirm,
    setSessionsMenuVisibility,
    openSaveSessionModal,
    closeSaveSessionModal,
    openExportSessionModal,
    closeExportSessionModal,
    openSessionBrowser,
    closeSessionBrowser,
    startNewSession,
    startFullReset,
    startEmptyReset,
    openStoredSession,
    cancelSessionConfirm
  } = sessionSurfaces;

  const openToolsModal = React.useCallback(() => setToolsModalOpen(true), []);
  const openWidgetsModal = React.useCallback(() => setWidgetsModalOpen(true), []);
  const closeWidgetsModal = React.useCallback(() => setWidgetsModalOpen(false), []);
  // Conversation Widgets (ADR 2026-07-22): three doors into the same
  // pre-commit surface — the browser (fresh), a persona recommend chip
  // (seeded), and a committed turn's chip (clone-and-recommit).
  const launchWidget = React.useCallback((widgetId: WorkshopWidgetId) => {
    setWidgetsModalOpen(false);
    widgetOpening.launchWidget(widgetId);
  }, [widgetOpening.launchWidget]);
  const closeStartupNotice = React.useCallback(
    () => startupNotice.dismissStartupNotice(false),
    [startupNotice.dismissStartupNotice]
  );
  const { requestListing: requestMemoryListing, setSettingsVisible: setMemorySettingsVisible } = memoryManager;
  const openBehaviorModal = React.useCallback((entry: 'default' | 'memory') => {
    setSettingsEntry(entry);
    setMemorySettingsVisible(true);
    requestMemoryListing();
  }, [requestMemoryListing, setMemorySettingsVisible]);
  // Settings' Manage memories… and the sessions menu's Memory… open the manager unfocused.
  const openMemoryManager = React.useCallback(() => memoryManager.openManager(), [memoryManager.openManager]);
  const closeBehaviorModal = React.useCallback(() => {
    setSettingsEntry(undefined);
    setMemorySettingsVisible(false);
  }, [setMemorySettingsVisible]);
  const openContextSelector = React.useCallback((mode: 'attach' | 'excerpt' | 'message' = 'attach') => {
    workshop.requestContextCatalog();
    setContextSelectorMode(mode);
    setContextSelectorOpen(true);
  }, [workshop.requestContextCatalog]);

  const openExcerptSelector = React.useCallback(
    () => openContextSelector('excerpt'),
    [openContextSelector]
  );
  const openAttachSelector = React.useCallback(
    () => openContextSelector('attach'),
    [openContextSelector]
  );
  const openMessageAttachSelector = React.useCallback(
    () => openContextSelector('message'),
    [openContextSelector]
  );

  const openContext = openAttachSelector;

  // A hand-pasted passage on the shelf exists NOWHERE else — no file on disk,
  // and the shelf is one slot with no history. Pinning over it is
  // unrecoverable, so it confirms first, the same care the full reset gets.
  // A file-backed passage is still on disk, so that path stays frictionless.
  const shelvedExcerptTitle = workshop.shelvedExcerpt
    ? workshopExcerptTitle(workshop.shelvedExcerpt.source)
    : undefined;
  const shelvedPassageIsUnrecoverable = workshop.shelvedExcerpt?.source.kind === 'manual';
  const contextSheet = useWorkshopContextSheet({
    hasHostConversation: workshop.hasHostConversation,
    excerpt: workshop.excerpt,
    attachmentContent: workshop.attachmentContent,
    verifiedExcerpt: excerptVerify.verified,
    shelvedPassageIsUnrecoverable,
    clearAttachmentContent: workshop.clearAttachmentContent,
    requestContextAttachment: workshop.requestContextAttachment,
    openContextAttachmentFile: workshop.openContextAttachmentFile,
    pinExcerpt: workshop.pinExcerpt,
    addContextText: workshop.addContextText,
    updateContextText: workshop.updateContextText,
    openExcerptSelector,
    requestShelfReplacement: sessionSurfaces.requestShelfReplacement,
    sentAttachments,
    readInContent: readIn.readInContent,
    requestReadInResource: readIn.requestReadInResource,
    openReadInResource: readIn.openReadInResource,
    clearReadInContent: readIn.clearReadInContent,
    readInScopeKey: `${roomKey}\u0000${chatTargetIdentity}`,
    turnPreview: bookmarks.turnPreview,
    requestTurnPreview: bookmarks.requestTurnPreview,
    clearTurnPreview: bookmarks.clearTurnPreview,
    savedTurnPreview: bookmarkBrowser.savedTurnPreview,
    requestSavedTurnPreview: bookmarkBrowser.requestSavedTurnPreview,
    clearSavedTurnPreview: bookmarkBrowser.clearSavedTurnPreview
  });
  const {
    textSheet,
    sheetBody,
    sheetKey,
    verifiedDisplay: verifiedExcerpt,
    openPasteSheet,
    openAddTextSheet,
    openAttachmentSheet,
    openReadInSheet,
    openTurnPreviewSheet,
    openSavedTurnPreviewSheet,
    openGivenTurnPreviewSheet,
    addExcerptByPaste,
    addExcerptFromProject,
    applyTextSheet,
    openAttachmentInEditor,
    chooseExcerptFromSheet,
    closeTextSheet
  } = contextSheet;

  const openReadInChatTargetSheet = React.useCallback(
    (entry: ContextSourceEntry) => openReadInSheet(entry, chatTargetLabel),
    [chatTargetLabel, openReadInSheet]
  );

  const acceptSessionConfirm = React.useCallback(() => {
    const resumption = sessionSurfaces.acceptSessionConfirm();
    if (resumption?.resume === 'paste') {
      openPasteSheet();
    } else if (resumption?.resume === 'choose') {
      openExcerptSelector();
    }
  }, [
    sessionSurfaces.acceptSessionConfirm,
    openPasteSheet,
    openExcerptSelector
  ]);

  // ── Scope transitions (§2/§4) ─────────────────────────────────────────────
  const startOpenConversation = React.useCallback(
    () => workshop.setSessionScope('open'),
    [workshop.setSessionScope]
  );
  const continueWithExcerpt = workshop.continueWithExcerpt;

  // Open-chat starters and rolled-back transient sends use the room hook's
  // one-shot seed; the composer remains the owner of the editable draft.
  const seedComposerDraft = workshop.seedComposerDraft;
  const askHostToConfigureWidget = React.useCallback((widgetId: WorkshopWidgetId) => {
    setWidgetsModalOpen(false);
    workshop.setChatTarget({ kind: 'host' });
    seedComposerDraft(buildWorkshopWidgetAskPrefill(widgetId, activePersona.label));
  }, [activePersona.label, seedComposerDraft, workshop.setChatTarget]);

  const closeToolsModal = React.useCallback(() => setToolsModalOpen(false), []);
  const selectTool = React.useCallback(
    (toolId: WorkshopToolId) => {
      setToolsModalOpen(false);
      if (hasExcerpt) {
        workshop.runTool(toolId);
        return;
      }
      seedComposerDraft(
        buildWorkshopToolAskPrefill(
          toolId,
          activePersona.label,
          workshop.selectedPersonaId,
          workshop.turns
        )
      );
    },
    [
      activePersona.label,
      hasExcerpt,
      seedComposerDraft,
      workshop.selectedPersonaId,
      workshop.runTool,
      workshop.turns
    ]
  );
  const openPersonaModal = React.useCallback(() => {
    setPersonaModalMode('host');
    setPersonaModalOpen(true);
  }, []);
  const openGuestModal = React.useCallback(() => {
    setPersonaModalMode('guest');
    setPersonaModalOpen(true);
  }, []);
  const closePersonaModal = React.useCallback(() => setPersonaModalOpen(false), []);
  const openSchematic = React.useCallback((personaId: WorkshopPersonaId) => {
    setSchematicPersonaId(personaId);
    setPersonaModalOpen(false);
  }, []);
  const backToPersonas = React.useCallback(() => {
    setSchematicPersonaId(null);
    setPersonaModalOpen(true);
  }, []);
  const selectPersona = React.useCallback(
    (personaId: typeof workshop.selectedPersonaId) => {
      setPersonaModalOpen(false);
      workshop.selectPersona(personaId);
    },
    [workshop.selectPersona]
  );
  const inviteGuest = React.useCallback(
    (personaId: WorkshopPersonaId, openingMessage: string) => {
      setPersonaModalOpen(false);
      workshop.inviteGuest(personaId, openingMessage);
    },
    [workshop.inviteGuest]
  );
  const copyTurn = React.useCallback(
    (content: string, turn: WorkshopTurn) => {
      vscode.postMessage({
        type: MessageType.COPY_RESULT,
        source: 'webview.workshop',
        payload: {
          toolName: turn.toolId
            ? resultToolNameForWorkshopTool(turn.toolId)
            : WORKSHOP_PERSONA_RESULT_TOOL_NAME,
          content
        },
        timestamp: Date.now(),
      });
    },
    [vscode]
  );

  // Rewind and Branch (ADR 2026-09-30 §4, §6, §7): the host verdict decides
  // each bubble; the room's own busy states pause every bubble at once, with
  // one reason. Only the in-place rewind needs persistence (D7).
  const roomPausedReason = showLiveTurn || workshop.isRunning || workshop.wizardRunning
    ? workshopRewindUnavailableReason('busy')
    : roomMutationLocked
      ? 'Wait for the current session change to finish'
      : undefined;
  const rewindPausedReason = roomPausedReason ?? (workshop.persistenceAvailable
    ? undefined
    : workshop.persistenceUnavailableReason === 'multi-root'
      ? 'Rewind needs a single-root workspace'
      : 'Rewind needs an open workspace folder');
  // The latest reply is already where the room stands: rewinding there would
  // change nothing, so it offers no Rewind. Branch keeps it: a branch from the
  // head is a new session that continues from here.
  const threadRewindability = React.useMemo(() => {
    const latest = workshop.turns.at(-1);
    if (!latest || latest.role !== 'assistant' || !(latest.id in workshop.turnRewindability)) {
      return workshop.turnRewindability;
    }
    const { [latest.id]: _latest, ...earlier } = workshop.turnRewindability;
    return earlier;
  }, [workshop.turns, workshop.turnRewindability]);
  const requestRewind = React.useCallback((turn: WorkshopTurn) => {
    const index = earlierTurns.threadTurns.findIndex((candidate) => candidate.id === turn.id);
    if (index < 0) {
      return;
    }
    // The thread is always the ledger's newest turns, so every removed turn
    // is on screen: everything after a reply, and a writer message itself.
    const removedCount = earlierTurns.threadTurns.length - index - (turn.role === 'user' ? 0 : 1);
    sessionSurfaces.requestRewind(
      turn.id,
      removedCount,
      turn.role === 'user' ? (turn.widgetCommit ? 'widget' : 'composer') : undefined
    );
  }, [sessionSurfaces.requestRewind, earlierTurns.threadTurns]);
  const requestBranch = React.useCallback(
    (turn: WorkshopTurn) => sessionSurfaces.requestBranch(turn.id),
    [sessionSurfaces.requestBranch]
  );

  const saveTurn = React.useCallback(
    (content: string, turn: WorkshopTurn) => {
      const participantLabel = turn.personaLabel ?? turn.toolLabel ?? 'Workshop';
      vscode.postMessage({
        type: MessageType.SAVE_RESULT,
        source: 'webview.workshop',
        payload: {
          toolName: turn.toolId
            ? resultToolNameForWorkshopTool(turn.toolId)
            : WORKSHOP_PERSONA_RESULT_TOOL_NAME,
          content,
          metadata: {
            excerpt: workshop.excerpt?.text,
            context: `${participantLabel} · ${turn.artifact.replace(/_/g, ' ')}`,
            relativePath: workshop.excerpt ? workshopExcerptSourcePath(workshop.excerpt.source) : undefined,
            sourceFileUri: undefined,
            timestamp: Date.now()
          }
        },
        timestamp: Date.now(),
      });
    },
    [vscode, workshop.excerpt]
  );

  const copyGestureDictionary = React.useCallback((content: string) => {
    vscode.postMessage({
      type: MessageType.COPY_RESULT,
      source: 'webview.workshop.gesture-playground',
      payload: { toolName: GESTURE_DICTIONARY_RESULT_TOOL_NAME, content },
      timestamp: Date.now()
    });
  }, [vscode]);

  const copyCreativeVariation = React.useCallback((content: string) => {
    vscode.postMessage({
      type: MessageType.COPY_RESULT,
      source: 'webview.workshop.creative-variations',
      payload: { toolName: 'creative_variations', content },
      timestamp: Date.now()
    });
  }, [vscode]);

  const saveGestureDictionary = React.useCallback((content: string) => {
    vscode.postMessage({
      type: MessageType.SAVE_RESULT,
      source: 'webview.workshop.gesture-playground',
      payload: {
        toolName: GESTURE_DICTIONARY_RESULT_TOOL_NAME,
        content,
        metadata: {
          excerpt: workshop.excerpt?.text,
          context: 'Gesture Playground · Gesture Dictionary',
          relativePath: workshop.excerpt
            ? workshopExcerptSourcePath(workshop.excerpt.source)
            : undefined,
          sourceFileUri: undefined,
          timestamp: Date.now()
        }
      },
      timestamp: Date.now()
    });
  }, [vscode, workshop.excerpt]);

  // To-do "show source", Read in's card rows, the reader's "Show where it
  // was read" and bookmarks share one scroll-and-focus path (Wayfinding D3,
  // D4); a turn outside the window opens in the read-only preview (D6).
  const readInCardTurnId = textSheet?.mode.kind === 'read-in' ? textSheet.mode.turnId : undefined;
  const { jumpToTurn: scrollToTurn, jumpAfterClosing: scrollAfterClosing } = useWorkshopTurnJump({
    closeOverlay: closeTextSheet,
    onOutsideWindow: openTurnPreviewSheet
  });
  // Every way the writer moves to a turn supersedes a bookmark's earlier-turns
  // jump still loading (PR #281 P2): its late page must not take focus back,
  // nor its refusal open a reader. The pages already shown stay. Only the
  // jump's own outcome scrolls through `scrollToTurn` directly.
  const { loadThrough: loadEarlierThrough, threadTurns } = earlierTurns;
  const jumpToTurn = React.useCallback((turnId: string, label?: string, source?: 'find' | 'room-search', automatic = false): boolean => {
    if (!automatic) { noteMovement(); }
    cancelEarlierJump();
    if (source && !threadTurns.some(turn => turn.id === turnId)) {
      pendingSearchMove.current = { source, turnId, automatic };
      loadEarlierThrough({ turnId, label, source });
      return false;
    }
    return scrollToTurn(turnId, label, source !== 'find');
  }, [noteMovement, cancelEarlierJump, scrollToTurn, loadEarlierThrough, threadTurns]);
  const jumpRoomRef = React.useCallback((ref: string, automatic = false) => {
    const target = parseWorkshopCurrentTurnRef(ref);
    if (target && canJump(ref)) { jumpToTurn(target.turnId, undefined, 'room-search', automatic); }
  }, [canJump, jumpToTurn]);
  const roomSearchNavigation = React.useMemo(() => ({ canJump, jump: jumpRoomRef }), [canJump, jumpRoomRef]);
  // A clean tab loaded its session file from disk (ADR 2026-12-09 D4): one quiet line, the composer untouched,
  // and the turn it showed before, when the new room holds it, through the wrapped jump.
  const reloadLanding = React.useRef<string>();
  const [reloadCount, setReloadCount] = React.useState(0);
  const sessionFileSync = useWorkshopSessionFileSync({
    onReloaded: (turnId) => {
      showToast({ message: WORKSHOP_SESSION_FILE_RELOADED_LINE, icon: 'refresh' });
      reloadLanding.current = turnId;
      setReloadCount((count) => count + 1);
    },
    onChoiceDone: (choice, recoveryTitle) => {
      const line = workshopSessionFileChoiceDoneLine(choice, recoveryTitle);
      if (line) { showToast({ message: line, icon: 'save' }); }
    }
  });
  // D5, D7: the banner belongs to the room it was raised for; another room on screen hides it.
  const sessionFileBanner = workshop.sessionReady && sessionFileSync.banner?.roomRevision === workshop.roomRevision
    ? sessionFileSync.banner : undefined;
  React.useEffect(() => {
    // The reload's session state came first, so these turns are the new room's: one try, then nothing.
    const turnId = reloadLanding.current;
    reloadLanding.current = undefined;
    if (turnId !== undefined && workshop.turns.some((turn) => turn.id === turnId)) {
      jumpToTurn(turnId, undefined, undefined, true);
    }
  }, [reloadCount, workshop.turns, jumpToTurn]);
  React.useEffect(() => {
    const ref = takeLanding();
    if (ref) { jumpRoomRef(ref, true); }
  }, [workshop.turns, takeLanding, jumpRoomRef]);
  const landedFind = React.useRef<typeof find.current>();
  React.useEffect(() => {
    if (find.current && landedFind.current !== find.current) {
      jumpToTurn(find.current.turnId, undefined, 'find');
    }
    landedFind.current = find.current;
  }, [find.current, jumpToTurn]);
  const jumpAfterClosing = React.useCallback((turnId: string) => {
    noteMovement();
    cancelEarlierJump();
    scrollAfterClosing(turnId);
  }, [noteMovement, cancelEarlierJump, scrollAfterClosing]);
  // A reply's edit offers (ADR 2026-11-10 U1–U5): the chips ask through the hook; an answered chip and the
  // lines' links move focus on the thread's one scroll-and-focus path.
  const editOfferControls = React.useMemo<WorkshopEditOfferControls>(() => ({
    running: workshop.isRunning,
    locked: roomMutationLocked,
    askingOffers: editOffers.askingOffers,
    offerFeedback: editOffers.offerFeedback,
    onAsk: editOffers.ask,
    onGoToTurn: jumpToTurn
  }), [workshop.isRunning, roomMutationLocked, editOffers.askingOffers, editOffers.offerFeedback, editOffers.ask, jumpToTurn]);
  // A saved-item screen's message (ADR 2026-12-04 D6, D10): in the thread, landing on a split reply's part,
  // or, outside it, through the Earlier Turns jump (which lands on the turn).
  const jumpToTodoSource = React.useCallback((turnId: string, label?: string, part?: number): boolean => {
    noteMovement();
    cancelEarlierJump();
    if (threadTurns.some(turn => turn.id === turnId)) {
      return scrollToTurn(turnId, label, true, part);
    }
    pendingSearchMove.current = undefined;
    loadEarlierThrough({ turnId, ...(label !== undefined ? { label } : {}) });
    return false;
  }, [threadTurns, scrollToTurn, noteMovement, cancelEarlierJump, loadEarlierThrough]);
  revealTurnRef.current = (turnId: string, part?: number) => { jumpToTodoSource(turnId, undefined, part); };
  // A persona's saved-session link (ADR 2026-12-04 D13): the chip's press and answer, and this tab's landing.
  const savedSessionOpen = useWorkshopSavedSessionOpen({ roomKey, ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}) });
  const savedSessionTitles = React.useMemo(
    () => new Map(workshopSessions.savedSessionSummaries.map((summary) => [summary.sessionId, summary.title])),
    [workshopSessions.savedSessionSummaries]
  );
  const savedSessionControls = React.useMemo(() => ({
    titleOf: (sessionId: string) => savedSessionTitles.get(sessionId),
    opening: savedSessionOpen.opening, results: savedSessionOpen.results, open: savedSessionOpen.open
  }), [savedSessionTitles, savedSessionOpen.opening, savedSessionOpen.results, savedSessionOpen.open]);
  // A link to this tab's own session moves the thread to its message, through the same jump (`this-room`).
  const scrolledForPress = React.useRef(new Set<string>());
  React.useEffect(() => {
    for (const [turnId, result] of savedSessionOpen.results) {
      if (result.outcome !== 'this-room' || scrolledForPress.current.has(result.requestId)) { continue; }
      scrolledForPress.current.add(result.requestId);
      const target = threadTurns.find((turn) => turn.id === turnId)?.goToSavedSession?.turnId;
      if (target) { jumpToTodoSource(target); }
    }
  }, [savedSessionOpen.results, threadTurns, jumpToTodoSource]);
  // This tab is the destination: a turn walks the Earlier Turns jump and takes focus; a gone one opens at the end.
  const { readyLanding, consumeLanding } = savedSessionOpen;
  React.useEffect(() => {
    if (!readyLanding) { return; }
    consumeLanding();
    if (readyLanding.kind === 'turn') {
      jumpToTodoSource(readyLanding.turnId, undefined, readyLanding.part);
      return;
    }
    const last = threadTurns[threadTurns.length - 1];
    if (last) { scrollToTurn(last.id, undefined, false); }
    showToast({ message: WORKSHOP_SAVED_SESSION_TURN_GONE_TOAST, icon: 'alert' });
  }, [readyLanding, consumeLanding, jumpToTodoSource, scrollToTurn, threadTurns, showToast]);
  // An open from this tab (#74): this room's own session moves the thread; anything else is said in a toast.
  savedScreenSettledRef.current = (target, result) => {
    if (result.outcome === 'this-room' && target.turnId !== undefined) {
      jumpToTodoSource(target.turnId, target.label, target.part);
      return;
    }
    const note = workshopSavedSessionOpenNote(result, target.title, target.turnId !== undefined);
    showToast({ message: note.text, icon: note.warn ? 'x' : 'check', ...(note.warn ? { tone: 'error' as const } : {}) });
  };
  // A bookmark outside the window loads the earlier turns back to it, then
  // scrolls there (ADR 2026-11-17 D6, amended 2026-11-18). The host's
  // `inWindow` decides; the thread is never searched to re-derive it. A jump
  // the host refuses (gone, or past `jumpPages`) opens the reader instead.
  const { jumpOutcome: earlierJumpOutcome } = earlierTurns;
  const showInThreadThroughEarlier = React.useCallback(
    (turnId: string, label?: string, labels?: 'bookmark' | 'search') => {
      noteMovement();
      pendingSearchMove.current = undefined;
      loadEarlierThrough({ turnId, ...(label !== undefined ? { label } : {}), ...(labels ? { labels } : {}) });
    },
    [loadEarlierThrough, noteMovement]
  );
  // A bookmark and a Searched row (ADR 2026-11-03 D11) open the same way.
  const openHostTurn = React.useCallback(
    (turnId: string, label: string, inWindow: boolean, labels?: 'bookmark' | 'search') => {
      if (inWindow) {
        jumpToTurn(turnId, label);
        return;
      }
      if (earlierTurns.jumpingTo === turnId) {
        return;
      }
      showInThreadThroughEarlier(turnId, label, labels);
    },
    [earlierTurns.jumpingTo, jumpToTurn, showInThreadThroughEarlier]
  );
  const openBookmark = React.useCallback(
    (bookmark: WorkshopBookmarkSummary) => openHostTurn(bookmark.turnId, bookmark.label, bookmark.inWindow),
    [openHostTurn]
  );
  const openSearchedRow = React.useCallback(
    (row: WorkshopSearchedRow) => openHostTurn(row.turnId, row.ask, row.inWindow, 'search'),
    [openHostTurn]
  );
  const handledJumpSerial = React.useRef(0);
  const showEarlierJumpWhenSettled = React.useCallback(() => {
    if (!earlierJumpOutcome || handledJumpSerial.current === earlierJumpOutcome.serial) {
      return;
    }
    handledJumpSerial.current = earlierJumpOutcome.serial;
    if (earlierJumpOutcome.source) {
      const pending = pendingSearchMove.current;
      if (pending?.source !== earlierJumpOutcome.source || pending.turnId !== earlierJumpOutcome.turnId) { return; }
      pendingSearchMove.current = undefined;
    }
    if (earlierJumpOutcome.kind === 'landed') {
      // The pages are drawn by now: the one jump path scrolls and focuses.
      scrollToTurn(earlierJumpOutcome.turnId, earlierJumpOutcome.label, earlierJumpOutcome.source !== 'find');
    } else {
      openTurnPreviewSheet(earlierJumpOutcome.turnId, earlierJumpOutcome.label);
    }
  }, [earlierJumpOutcome, scrollToTurn, openTurnPreviewSheet]);
  React.useEffect(showEarlierJumpWhenSettled, [showEarlierJumpWhenSettled]);

  const activeNamedSession = workshopSessions.activeNamedSessionSummary;
  const activeSessionSaveStatus = workshopSessions.sessionSaveStatus?.status ?? 'saved';
  // #3's N1 and N2: `alice-ch3.md - Jill - Nov 4, 2026`, the room's own start day.
  const suggestedSessionTitle = activeNamedSession?.title ?? workshopSessionName({
    excerptName: workshopSessionExcerptName(workshop.scope, workshop.excerpt?.source),
    middle: activePersona.label,
    startedAt: workshop.roomStart?.startedAt ?? Date.now(),
    timeZone: workshop.roomStart?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  });
  // The helper drafts a name and topics as Save or Export opens on an unnamed room with an exchange (ADR 2026-12-04 D7).
  const draftsOnOpen = !activeNamedSession && projectMemory.helperDraftsEnabled !== false && workshopTurnsHoldExchange(workshop.turns);
  const sessionDraftProps = useWorkshopSessionDraftProps(sessionDraft, {
    ...(workshop.sessionReady ? { roomRevision: workshop.roomRevision } : {}),
    askOnOpen: {
      save: draftsOnOpen && workshop.persistenceAvailable,
      export: draftsOnOpen && workshop.persistenceUnavailableReason !== 'no-workspace'
    }
  });
  const saveSessionManifest: WorkshopSaveSessionManifest = {
    excerptVersion: workshop.excerpt?.version,
    excerptWordCount,
    turnCount: workshop.turns.length + workshop.hiddenTurns,
    hostLabel: activePersona.label,
    guestCount: workshop.personaGuests.filter((guest) => guest.liveness === 'live').length,
    contextAttachmentCount: workshop.contextAttachments.length,
    todoCount: workshop.todos.length,
    behavior: workshop.conversationBehavior
  };

  // §10: the header meta reports SCOPE, so an open conversation never reads
  // as a passage session that forgot its passage.
  const headerSubtitle = (
    <>
      <Icon
        name={workshop.scope === 'open' && !workshop.excerpt ? 'dialogue' : 'doc'}
        size={12}
      />{' '}
      {workshop.excerpt
        ? `${workshopExcerptSourcePath(workshop.excerpt.source) ?? 'Pinned excerpt'} · v${workshop.excerpt.version} · ${excerptWordCount} words`
        : workshop.scope === 'open'
          ? 'Open conversation · No excerpt yet'
          : 'No excerpt pinned yet'}
    </>
  );

  // Window-wide usage and balance are in the composer footer.
  const headerActions = (
    <>
      <button
        className="pm-ws-persona-trigger"
        type="button"
        disabled={!workshop.sessionReady || workshop.isPersonaSelectionLocked}
        onClick={openPersonaModal}
        title={
          workshop.isPersonaSelectionLocked
            ? workshop.hasHostConversation
              ? 'Start a new session to choose a different writing partner'
              : 'Wait for the current run to finish before choosing a writing partner'
            : 'Choose a writing partner'
        }
      >
        <Icon name="person" size={15} />
        <span className="pm-ws-persona-trigger-badge" aria-hidden="true">
          <Icon name={WORKSHOP_PERSONA_FOCUS_ICONS[activePersona.id]} size={10} />
        </span>
        {activePersona.label}
      </button>
      <WorkshopSessionsMenu
        open={sessionsMenuOpen}
        activeSessionTitle={activeNamedSession?.title}
        saveStatus={activeSessionSaveStatus}
        sessions={workshopSessions.savedSessionSummaries}
        disabled={
          !workshop.sessionReady ||
          sessionMutationsDisabled ||
          !workshop.persistenceAvailable
        }
        newSessionDisabled={!workshop.sessionReady || sessionMutationsDisabled}
        onOpenChange={setSessionsMenuVisibility}
        onNewSession={startNewSession}
        onFullResetSession={startFullReset}
        onEmptyResetSession={startEmptyReset}
        pinnedFileCount={pinnedContext.pinnedFileCount}
        hasWorkingSet={hasWorkingSet}
        onSaveSession={openSaveSessionModal}
        exportDisabled={!workshop.sessionReady || sessionLoading || !hasExportableTurns}
        onExportSession={openExportSessionModal}
        onBrowseSessions={openSessionBrowser}
        onBrowseBookmarks={() => savedScreen.openTab('bookmarks')}
        onBrowseTodos={() => savedScreen.openTab('todos')}
        onBrowseReactions={() => savedScreen.openTab('reactions')}
        onBrowseMemory={openMemoryManager}
        onOpenSession={openStoredSession}
      />
      <WorkshopModelPin
        models={modelsSettings}
        model={workshop.effectiveModel}
        roomRevision={workshop.roomRevision}
        disabledReason={modelPinDisabledReason}
        announcement={workshop.modelPinAnnouncement}
        pinRef={modelPinRef}
        onSetPinned={workshop.setModelPinned}
      />
      <ThemeToggle
        following={chrome.themeSettings.following}
        onChange={chrome.themeSettings.setFollowing}
      />
    </>
  );

  // The reader and every text sheet are modal: while one is open, the
  // whole frame behind it is inert (PR #186 N-03), so the browser keeps the
  // keyboard and pointer in the sheet. The banner wrapper is always there,
  // laid out with `display: contents`, so opening a sheet never remounts a
  // banner.
  const behindTextSheet = textSheet || pastedText.sheet || imageViewer.viewer ? { inert: '' } : {};
  const banners = (
    <div className="pm-ws-banners" {...behindTextSheet}>
      {sessionFileBanner && (
        <WorkshopSessionFileBanner
          banner={sessionFileBanner}
          {...(sessionFileSync.pendingChoice ? { pendingChoice: sessionFileSync.pendingChoice } : {})}
          {...(sessionFileSync.choiceError ? { choiceError: sessionFileSync.choiceError } : {})}
          onChoose={sessionFileSync.choose}
        />
      )}
      <WorkshopModelPinUnavailable
        model={workshop.effectiveModel}
        disabledReason={modelPinDisabledReason}
        onUnpin={unpinUnavailableModel}
      />
      {chrome.providerPaused && (
        <ProviderPausedBanner
          availabilityNote="Your Workshop sessions and local context remain available."
          onAddApiKey={chrome.openAssistantSettings}
        />
      )}

      {workshop.degradedConversationKeys.length > 0 && (
        <div className="pm-ws-degraded-memory" role="status">
          <Icon name="refresh" size={14} />
          <span>
            Some restored persona memory could not be continued. The room and transcript are
            intact; those personas will begin fresh on their next turn.
            {workshop.degradedConversations.length > 0 && (
              <ul>
                {workshop.degradedConversations.map(({ key, reason }) => (
                  <li key={key}><code>{key}</code>: {reason}</li>
                ))}
              </ul>
            )}
          </span>
        </div>
      )}
      {workshop.currentCheckpointProtected && (
        <div className="pm-ws-degraded-memory" role="alert">
          <Icon name="save" size={14} />
          <span>
            Automatic recovery is paused because this tab’s checkpoint could not be restored.{' '}
            Your room remains open in memory. Save a named copy before replacing it.
            {workshop.currentCheckpointError
              ? ` ${workshop.currentCheckpointError}`
              : ' Check the Prose Minion output for details.'}
          </span>
        </div>
      )}
      {workshopSessions.sessionSaveStatus?.status === 'error' && (
        <div className="pm-ws-degraded-memory" role="alert">
          <Icon name="save" size={14} />
          <span>
            {!workshopSessions.sessionSaveStatus.rollingRecovery && 'Automatic session recovery failed. Your room remains open in memory. '}
            {workshopSessions.sessionSaveStatus.error || 'Check the Prose Minion output for details.'}
          </span>
          {workshopSessions.sessionSaveStatus.rollingRecovery && (
            <button className="pm-ws-session-primary" type="button" disabled={rollingRecovery.pending} onClick={rollingRecovery.ask}>
              {rollingRecovery.pending ? 'Recovering…' : 'Recover…'}
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Typed so the collapsed strip reads the same props the open rail has.
  const railContent: React.ReactElement<WorkshopRailProps> = (
    <WorkshopRail
      tabs={railTabs}
      roomKey={roomKey}
      excerpt={{
        excerpt: workshop.excerpt,
        shelvedExcerpt: workshop.shelvedExcerpt,
        scope: workshop.scope,
        hostLabel: activePersona.label,
        isRunning: roomMutationLocked,
        roomHasMemory: workshop.roomHasMemory,
        onOpenPasteSheet: openPasteSheet,
        onChooseFile: openExcerptSelector,
        onRereadFile: workshop.rereadExcerpt,
        onContinueWithExcerpt: continueWithExcerpt,
        onRepinExcerpt: workshop.repinExcerpt,
        onSetAside: startOpenConversation,
        onStartOpenConversation: startOpenConversation
      }}
      context={{
        attachments: workshop.contextAttachments,
        pendingDelivery: workshop.contextPending,
        isRunning: roomMutationLocked,
        onAddText: openAddTextSheet,
        onAddFile: openAttachSelector,
        onRefreshFiles: workshop.refreshContextFiles,
        onOpenAttachment: openAttachmentSheet,
        onRemove: workshop.removeContextAttachment,
        onAskRemoveAll: canRemoveAll ? () => setRemoveAllConfirmation({
          room: workshop.roomRevision, context: workshop.contextRevision
        }) : undefined,
        removeAllDisabledReason,
        removeAllNotice: workshop.removeAllContextNotice,
        wizardRunning: workshop.wizardRunning,
        onRunWizard: workshop.runContextWizard,
        onCancelWizard: workshop.cancelContextWizard,
        pinned: { pills: pinnedPills.pills, onPin: pinnedPills.pin }
      }}
      readIn={{
        entries: readInSources,
        participantIdentity: chatTargetIdentity,
        participantLabel: chatTargetLabel,
        onOpenReader: openReadInChatTargetSheet,
        onJump: jumpToTurn
      }}
      searched={{
        rows: searched.rows,
        omitted: searched.omitted,
        onOpen: openSearchedRow,
        ...(earlierTurns.jumpingTo !== undefined ? { loadingTurnId: earlierTurns.jumpingTo } : {}),
        onCancelLoad: cancelEarlierJump
      }}
      todos={{
        todos: workshop.todos,
        onAction: workshop.todoAction,
        onShowSource: jumpToTurn
      }}
      bookmarks={{
        bookmarks: bookmarks.bookmarks,
        disabled: roomMutationLocked,
        onOpen: openBookmark,
        ...(earlierTurns.jumpingTo !== undefined ? { loadingTurnId: earlierTurns.jumpingTo } : {}),
        onCancelLoad: cancelEarlierJump,
        onRename: bookmarks.renameBookmark,
        renameOutcome: bookmarks.renameOutcome,
        onRemove: (turnId) => bookmarks.setTurnBookmark(turnId, false),
        onBrowseAll: () => savedScreen.openTab('bookmarks'),
        // Remember this (Bookmark Recall D9): the host's `inWindow` decides whether the snapshot's turn is the source.
        onRemember: workshop.sessionReady ? (bookmark) => projectMemory.rememberRoomBookmark({
          turnId: bookmark.turnId,
          roomRevision: workshop.roomRevision,
          ...(bookmark.inWindow ? { turn: workshop.turns.find((turn) => turn.id === bookmark.turnId) } : {})
        }) : undefined
      }}
    />
  );

  const mainContent = (
    <>
      {sessionLoading && (
        <div className="pm-ws-session-loading" role="status" aria-live="polite">
          <div className="pm-ws-session-loading-card">
            <span className="pm-ws-wizard-spin" aria-hidden="true" />
            <strong>Loading…</strong>
            <p>{workshopSessions.scanningContextFiles
              ? 'Scanning context files for updates…'
              : 'Opening your Workshop session…'}</p>
          </div>
        </div>
      )}
      <div
        className="pm-ws-session-content"
        aria-busy={sessionLoading}
        {...{ inert: sessionLoading ? '' : undefined }}
      >
      <ErrorBoundary
        ref={threadErrorRef}
        fallback={
          <TabErrorFallback
            tabName="Workshop thread"
            onRetry={() => threadErrorRef.current?.reset()}
          />
        }
        onError={handleBoundaryError}
      >
        <div className="pm-ws-thread" ref={threadRef} {...roomSearch.threadMovement}>
          {find.open && <WorkshopChatFindBar
            inputRef={find.inputRef} query={find.query} countLabel={find.countLabel} canNavigate={find.canNavigate}
            onQueryChange={find.changeQuery} onPrevious={find.previous} onNext={find.next} onClose={find.close}
          />}
          {/* §1: the center view keys off SCOPE. Unchosen → the path
              chooser; open → the honest open-chat block (with the scope
              strip above it, which stays visible once an excerpt lands);
              excerpt → the pre-existing ready state plus the reversal. */}
          {workshop.sessionReady && workshop.scope === null && !showLiveTurn && (
            <WorkshopPathChooser
              hostLabel={activePersona.label}
              hostSpecialty={activePersona.specialty}
              carriedExcerpt={workshop.excerpt ?? workshop.shelvedExcerpt ?? undefined}
              carriedExcerptWordCount={excerptWordCount}
              hasWorkingSet={hasWorkingSet}
              contextAttachmentCount={workshop.contextAttachments.length}
              disabled={roomMutationLocked || !workshop.sessionReady}
              onContinueWithExcerpt={continueWithExcerpt}
              onPasteExcerpt={addExcerptByPaste}
              onChooseFromProject={addExcerptFromProject}
              onStartOpenConversation={startOpenConversation}
              onResetWorkingSet={startFullReset}
            />
          )}

          {workshop.scope === 'open' && (
            <WorkshopScopeStrip
              scope={workshop.scope}
              hostLabel={activePersona.label}
              roomHasMemory={workshop.roomHasMemory}
              shelvedExcerptTitle={shelvedExcerptTitle}
              shelvedExcerptVersion={workshop.shelvedExcerpt?.version}
              disabled={roomMutationLocked}
              onAddExcerpt={addExcerptByPaste}
              onRepinExcerpt={workshop.repinExcerpt}
            />
          )}

          {workshop.scope === 'open' && workshop.turns.length === 0 && !showLiveTurn && (
            <WorkshopOpenChatStart
              hostLabel={activePersona.label}
              disabled={!workshop.canMessage}
              onStarter={seedComposerDraft}
            />
          )}

          {workshop.scope === 'excerpt' && workshop.turns.length === 0 && !showLiveTurn && (
            <div className="pm-ws-thread-empty">
              <Icon name="sparkle" size={22} />
              <p className="pm-ws-thread-empty-title">Ready when you are.</p>
              <p className="pm-ws-thread-empty-sub">
                Ask {activePersona.label} about the excerpt, or run a tool below. The
                excerpt stays pinned while the conversation grows here.
              </p>
              <div className="pm-ws-empty-actions">
                {EMPTY_STATE_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    className="pm-ws-qa"
                    type="button"
                    disabled={!toolsEnabled}
                    onClick={() => workshop.runTool(tool.id)}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>
              {/* §4: the passage → open reversal, offered where the writer
                  first realises they'd rather just talk. */}
              <div className="pm-ws-changed-mind">
                Changed your mind?{' '}
                <button type="button" disabled={roomMutationLocked} onClick={startOpenConversation}>
                  <Icon name="dialogue" size={13} /> Just chatting / brainstorming
                </button>
              </div>
            </div>
          )}

          <WorkshopThread
            roomSearchNavigation={roomSearchNavigation}
            savedSessionOpen={savedSessionControls}
            findRootRef={threadRef}
            findMatches={find.open ? { query: find.query, hits: find.hits, current: find.current } : undefined}
            hiddenTurns={workshop.hiddenTurns}
            earlier={earlierTurns.thread}
            turns={earlierTurns.threadTurns}
            writerName={workshop.writerProfile.preferredAddress}
            toolSidecars={workshop.toolSidecars}
            todos={workshop.todos}
            currentExcerptVersion={workshop.excerpt?.version ?? 0}
            quickActionsDisabled={!workshop.canMessage}
            onQuickAction={workshop.quickAction}
            onTalkDirectly={(toolId) => workshop.setChatTarget({ kind: 'tool', toolId })}
            onAddTodo={(sourceTurnId, findingKey) => workshop.todoAction({
              action: 'add',
              sourceTurnId,
              findingKey
            })}
            onCopy={copyTurn}
            onSave={saveTurn}
            onOpenWidgetConfig={widgetOpening.openWidgetConfig}
            widgetConfigSummaries={widgetHost.widgetConfigSummaries}
            onOpenWidgetRecommendation={widgetOpening.openWidgetRecommendation}
            turnRewindability={threadRewindability}
            rewindPausedReason={rewindPausedReason}
            onRewind={requestRewind}
            turnBranchability={workshop.turnRewindability}
            branchPausedReason={roomPausedReason}
            onBranch={requestBranch}
            bookmarkedTurnIds={bookmarks.bookmarkedTurnIds}
            bookmarkDisabled={roomMutationLocked}
            onToggleBookmark={bookmarks.setTurnBookmark}
            memory={memoryControls}
            fileEdits={fileEditControls}
            todoReceipt={todoReceiptControls}
            locationsProposal={locationsProposalControls}
            onOpenSentAttachment={contextSheet.openSentAttachmentSheet}
            turnImages={turnImageControls}
            onHighlightAction={onHighlightAction}
            passageSearch={passageSearchControls}
            reactions={reactionControls}
            editOffers={editOfferControls}
            trailerWarning={trailerWarningControls}
            streamingProse={visibleStreamingReply.content.trim().length > 0}
            modelOptions={modelsSettings.modelOptions}
            modelsBeforeWindow={workshop.modelsBeforeWindow}
          />

          {/* A Try again draws nothing until prose streams (ADR 2026-12-04 D6): a trailer-only answer streams none. */}
          {showLiveTurn && !(trailerWarning.retrying.size > 0 && visibleStreamingReply.content.trim().length === 0) && (
            workshop.streamingChunkCount === 0 ? (
              /* Warm-up placeholder: the SAME pulsing live line as the
                 gutter ticker (pm-ws-ticker-live), parked where the turn
                 will land — not the shared big loader. It disappears at
                 the first token; the gutter ticker stays, as usual. */
              <div className="pm-ws-turn pm-ws-turn-assistant pm-ws-turn-live pm-ws-turn-waiting">
                <span className="pm-ws-ticker-live">
                  <Icon name="bolt" size={12} />
                  {workshop.statusMessage || 'Warming up the minion…'}
                </span>
              </div>
            ) : (
              <WorkshopStreamingReply
                parts={visibleStreamingParts}
                speaker={workshop.streamingPersonaReply?.label}
                modelLabel={workshop.streamingPersonaReply?.modelId
                  ? modelOptionLabel(modelsSettings.modelOptions, workshop.streamingPersonaReply.modelId) : undefined}
                isStreaming={workshop.isStreaming}
                isBuffering={workshop.isBuffering}
                chunkCount={workshop.streamingChunkCount}
                elapsedMs={workshop.streamingElapsedMs}
                initialLatencyMs={workshop.streamingInitialLatencyMs}
                chunksPerSecond={workshop.streamingChunksPerSecond}
              />
            )
          )}

          {workshop.errorMessage && (
            <div className="pm-ws-error" role="alert">
              <span>{workshop.errorMessage}</span>
              <button type="button" onClick={workshop.clearError} aria-label="Dismiss error">
                <Icon name="x" size={13} />
              </button>
            </div>
          )}

        </div>
      </ErrorBoundary>

      <ErrorBoundary
        ref={composerErrorRef}
        fallback={
          <TabErrorFallback
            tabName="Workshop composer"
            onRetry={() => composerErrorRef.current?.reset()}
          />
        }
        onError={handleBoundaryError}
      >
        {/* Composer band (composer-messaging v2): ticker centered above the
            divider (thread-side — it narrates the run), the divider on the
            ticker's bottom edge, then the rail below it grouped with the
            composer it routes into; the keyboard hint sits centered under
            the text entry. The ticker slot is ALWAYS mounted with a
            reserved height so messages coming and going never jitter the
            band (or move the divider), and the live region exists before
            its first announcement. */}
        {/* A persona's new reaction, said once (ADR 2026-11-07 D8). */}
        <div className="pm-ws-visually-hidden" role="status" aria-live="polite" data-pm-reaction-announcer="">
          <span key={reactions.announcementSerial}>{reactions.announcement}</span>
        </div>
        {/* A trailer-only Try again that landed, said once (ADR 2026-12-04 D6). */}
        <div className="pm-ws-visually-hidden" role="status" aria-live="polite" data-pm-trailer-retry-announcer="">
          <span key={trailerWarning.announcementSerial}>{trailerWarning.announcement}</span>
        </div>
        {/* What a pressed edit offer came to, said once (ADR 2026-11-10 U6). */}
        <div className="pm-ws-visually-hidden" role="status" aria-live="polite" data-pm-edit-offer-announcer="">
          <span key={editOffers.announcementSerial}>{editOffers.announcement}</span>
        </div>
        <div className="pm-ws-status-ticker" role="status" aria-live="polite">
          {(workshop.tickerMessage || workshop.statusMessage) && (
            <span className="pm-ws-ticker-live">
              <Icon name="bolt" size={12} />
              {workshop.tickerMessage || workshop.statusMessage}
            </span>
          )}
        </div>
        <WorkshopParticipantRail
          personaId={activePersona.id}
          personaLabel={activePersona.label}
          toolSidecars={workshop.toolSidecars}
          personaGuests={workshop.personaGuests}
          chatTarget={workshop.chatTarget}
          onSetChatTarget={workshop.setChatTarget}
          disabled={showLiveTurn || roomMutationLocked}
          showInviteGuest={canInviteGuest}
          onInviteGuest={openGuestModal}
          onDismissGuest={workshop.dismissGuest}
        />
        {/* Scope copy belongs to the header and scope strip. This gauge
            names the participant whose retained context it measures. */}
        <ContextBudget
          participantIdentity={chatTargetIdentity}
          participantLabel={chatTargetLabel}
          showsContextSuffix={!(workshop.scope === 'open' && !hasExcerpt)}
          snapshot={workshop.contextBudget?.snapshot}
          modelOptions={modelsSettings.modelOptions}
          cumulativeProcessedTokens={tokenTracking.usage.totalTokens}
          sources={workshop.contextBudget?.sources} breakdown={workshop.contextBudget?.breakdown}
          requesterLabel={activePersona.label}
        />
        <WorkshopStandingDirectiveRail
          directives={workshop.standingDirectives}
          disabled={showLiveTurn || roomMutationLocked}
          removingWidgetIds={standingDirectives.removingWidgetIds}
          formatSummary={standingDirectives.formatSummary}
          onEdit={widgetOpening.openWidgetConfig}
          onRemove={standingDirectives.remove}
        />
        <WorkshopComposer
          windowStats={{
            usage: tokenTracking.usage,
            lastRequestCostUsd: tokenTracking.lastRequestCostUsd,
            openrouter: chrome.accountBalance.openrouter
          }}
          branch={branchEdit.composer}
          canMessage={workshop.canMessage && !roomMutationLocked && !branchEdit.pending}
          scope={workshop.scope}
          hasExcerpt={hasExcerpt}
          roomHasMemory={workshop.roomHasMemory}
          draftSeed={workshop.composerDraftSeed}
          onAddExcerpt={addExcerptByPaste}
          hasConversation={workshop.chatTarget.kind === 'host' ? workshop.hasHostConversation : true}
          recipientLabel={chatTargetLabel}
          cacheEstimate={effectiveCacheEstimate}
          isRunning={workshop.isRunning}
          sessionReady={workshop.sessionReady}
          conversationBehavior={workshop.conversationBehavior}
          writerProfileShared={isWorkshopWriterProfileActive(workshop.writerProfile)}
          messageAttachments={workshop.pendingMessageAttachments}
          pastedText={pastedText.composer}
          images={{
            ...images,
            model: workshop.effectiveModel && { label: workshop.effectiveModel.label, seesImages: workshop.effectiveModel.seesImages },
            // "Choose a model…" (C14) presses the header's own model trigger, which opens the browser.
            onChooseModel: () => document.querySelector<HTMLButtonElement>('.pm-ws-model-pin-group .model-selector-trigger')?.click(),
            onView: (id) => {
              const staged = workshop.pendingMessageAttachments.flatMap((attachment) =>
                attachment.image ? [{ ref: { attachmentId: attachment.id }, image: attachment.image }] : []);
              imageViewer.open(staged, staged.findIndex((entry) => 'attachmentId' in entry.ref && entry.ref.attachmentId === id), 'staged');
            }
          }}
          selectedText={{
            includeSelectedText: selectedText.includeSelectedText,
            onIncludeSelectedTextChange: selectedText.setIncludeSelectedText,
            livePill: selectedText.livePill
          }}
          mentions={{
            catalog: workshop.contextCatalog,
            onRequestCatalog: workshop.requestContextCatalog,
            onAttach: workshop.attachMessageResources
          }}
          ghostSource={workshopComposerGhostSource(workshop.turns, workshop.chatTarget)}
          submissionPending={workshop.submissionPending}
          onSend={(text) => workshop.sendMessage(text, selectedText.sendSelection,
            !text || workshop.pendingMessageAttachments.some((item) => item.pastedText) ? workshop.roomRevision : undefined,
            roomSearch.noteSubmission)}
          onCancel={workshop.cancelRun}
          onOpenContext={openContext}
          onAttachToMessage={openMessageAttachSelector}
          onRemoveMessageAttachment={workshop.removeMessageAttachment}
          onOpenConversationSettings={() => openBehaviorModal('default')}
          onOpenTools={openToolsModal}
          onOpenWidgets={openWidgetsModal}
        />
      </ErrorBoundary>
      </div>
    </>
  );

  // A strip icon reopens the rail on its tab, and focus follows to that tab.
  const openRailTab = (tab: WorkshopRailTab): void => {
    railTabs.selectTab(tab);
    railCollapse.expand(workshopRailTabId(tab));
  };

  return (
    <FullTabShell
      brand={{
        eyebrow: 'Prose Minion · Assistant',
        title: 'Workshop',
        subtitle: headerSubtitle
      }}
      headerActions={headerActions}
      banners={banners}
      rail={{ label: 'Session rail', boundaryName: 'Workshop rail', content: railContent }}
      railCollapse={{
        collapsed: railCollapse.collapsed,
        overlay: railCollapse.overlay,
        onToggle: railCollapse.onToggle,
        strip: <WorkshopRailStrip rail={railContent.props} onOpenTab={openRailTab} />
      }}
      main={{ label: 'Session thread', content: mainContent }}
      onBoundaryError={handleBoundaryError}
      inertBehindOverlay={textSheet !== null || pastedText.sheet !== null || imageViewer.viewer !== undefined}
    >
      {/* Before the text sheet, so a bookmark's preview stacks above the screen. */}
      <WorkshopBookmarkBrowserMount
        tabs={savedScreenTabs}
        browser={bookmarkBrowser}
        openDisabled={!workshop.sessionReady || sessionMutationsDisabled || !workshop.persistenceAvailable}
        openStoredSession={openStoredSession}
        openAtBookmark={savedScreenReveal.revealAt}
        openSavedTurnPreviewSheet={openSavedTurnPreviewSheet}
        openGivenTurnPreviewSheet={openGivenTurnPreviewSheet}
        loadEarlierThrough={showInThreadThroughEarlier}
        cancelEarlierJump={cancelEarlierJump}
        rememberRoomBookmark={projectMemory.rememberRoomBookmark}
        rememberSavedBookmark={projectMemory.rememberSavedBookmark}
      />
      <WorkshopTodoBrowserMount
        browser={todoBrowser}
        tabs={savedScreenTabs}
        openDisabled={!workshop.sessionReady || sessionMutationsDisabled || !workshop.persistenceAvailable}
        openStoredSession={openStoredSession}
        openAtMessage={savedScreenReveal.revealAt}
        openTurnPreviewSheet={openTurnPreviewSheet}
        openSavedTurnPreviewSheet={openSavedTurnPreviewSheet}
        loadEarlierThrough={showInThreadThroughEarlier}
        cancelEarlierJump={cancelEarlierJump}
      />
      <WorkshopReactionBrowserMount
        browser={reactionBrowser}
        tabs={savedScreenTabs}
        openDisabled={!workshop.sessionReady || sessionMutationsDisabled || !workshop.persistenceAvailable}
        openStoredSession={openStoredSession}
        openAtMessage={savedScreenReveal.revealAt}
        openGivenTurnPreviewSheet={openGivenTurnPreviewSheet}
        loadEarlierThrough={showInThreadThroughEarlier}
        cancelEarlierJump={cancelEarlierJump}
      />
      {/* The ONE Edit/Preview sheet for excerpt paste, Add text, editing a
          text note, editing a wizard-generated brief, and reading a project file
          (Sprint 13A §5–§7). */}
      {textSheet && (
        <WorkshopTextSheet
          key={sheetKey}
          open
          mode={textSheet.mode}
          value={sheetBody?.value}
          loading={sheetBody?.loading}
          error={sheetBody?.error}
          truncated={sheetBody?.truncated}
          canOpenInEditor={sheetBody?.canOpenInEditor ?? false}
          lineRange={sheetBody?.lineRange}
          changedSinceRead={sheetBody?.changedSinceRead}
          onShowWhereRead={readInCardTurnId ? () => jumpAfterClosing(readInCardTurnId) : undefined}
          turnPreview={sheetBody?.turnPreview}
          applyDisabled={roomMutationLocked}
          onApply={applyTextSheet}
          onPasteText={
            textSheet.mode.kind === 'excerpt' ? excerptVerify.requestVerify : undefined
          }
          verified={verifiedExcerpt}
          onOpenInEditor={openAttachmentInEditor}
          onChooseFromProject={
            textSheet.mode.kind === 'excerpt' ? chooseExcerptFromSheet : undefined
          }
          onClose={closeTextSheet}
        />
      )}
      <WorkshopPastedTextSheet pasted={pastedText} locked={roomMutationLocked} />
      <WorkshopImageViewer viewer={imageViewer} />
      <WorkshopToolsModal
        open={toolsModalOpen}
        activeToolId={workshop.selectedToolId}
        disabled={!composerToolsEnabled}
        requestViaPersona={!hasExcerpt}
        personaLabel={activePersona.label}
        unavailableMessage={undefined}
        onClose={closeToolsModal}
        onSelect={selectTool}
      />
      <WorkshopWidgetsModal
        open={widgetsModalOpen}
        onClose={closeWidgetsModal}
        onLaunchWidget={launchWidget}
        onAskAgentToConfigure={askHostToConfigureWidget}
      />
      {widgetOpening.creativeVariationsOpening && (
        <WorkshopCreativeVariationsModal
          open
          banner={
            widgetOpening.creativeVariationsOpening.kind === 'clone'
              ? {
                  kind: 'clone',
                  from: widgetOpening.creativeVariationsOpening.config.committedTurnId === undefined
                    ? 'rewound-message'
                    : 'committed-turn'
                }
              : widgetOpening.creativeVariationsOpening.kind === 'seed'
                ? {
                    kind: 'seed',
                    personaLabel: widgetOpening.creativeVariationsOpening.personaLabel
                  }
                : { kind: 'none' }
          }
          draft={creativeVariationsAuthoring.draft}
          generation={creativeVariationsAuthoring.generation}
          invalidationNotice={creativeVariationsAuthoring.invalidationNotice}
          commitPending={creativeVariations.commitPending}
          commitError={creativeVariationsAuthoring.commitError}
          commitBlockers={creativeVariationsAuthoring.commitBlockers}
          artifactUsage={creativeVariationsAuthoring.artifactUsage}
          highOverlapThreshold={CREATIVE_VARIATIONS_HIGH_OVERLAP_SCORE}
          availableSources={creativeVariationsAuthoring.availableSources}
          onUseSelection={creativeVariationsAuthoring.requestSubjectSelection}
          onSubjectTextChange={creativeVariationsAuthoring.changeSubjectText}
          onSurroundingContextChange={creativeVariationsAuthoring.changeSurroundingContext}
          onToggleSourceReference={creativeVariationsAuthoring.toggleSourceReference}
          onMustSurviveChange={creativeVariationsAuthoring.changeMustSurvive}
          onMustNotChangeChange={creativeVariationsAuthoring.changeMustNotChange}
          onAimChange={creativeVariationsAuthoring.changeAim}
          onDistanceChange={creativeVariationsAuthoring.changeDistance}
          onRequestedCountChange={creativeVariationsAuthoring.changeRequestedCount}
          onGenerate={creativeVariationsAuthoring.generateWorkup}
          onCancelGenerate={creativeVariationsAuthoring.cancelGenerate}
          onToggleCardSelection={creativeVariationsAuthoring.toggleCardSelection}
          onCarryModeChange={creativeVariationsAuthoring.changeCarryMode}
          onNoteChange={creativeVariationsAuthoring.changeNote}
          onCopyVariation={copyCreativeVariation}
          onCommit={creativeVariationsAuthoring.commitDraft}
          widgetModelOptions={modelsSettings.modelOptions}
          selectedWidgetModel={
            modelsSettings.modelSelections.widget ?? modelsSettings.settings.widgetModel
          }
          onWidgetModelChange={(modelId) =>
            modelsSettings.setModelSelection('widget', modelId)}
          onOpenWidgetModelBrowser={() => modelsSettings.requestModelData(true)}
          onClose={widgetOpening.closeCreativeVariations}
        />
      )}
      {widgetOpening.showVsTellOpening && (
        <WorkshopShowVsTellModal
          open
          banner={
            widgetOpening.showVsTellOpening.kind === 'clone'
              ? {
                  kind: 'clone',
                  from: widgetOpening.showVsTellOpening.config.committedTurnId === undefined
                    ? 'rewound-message'
                    : 'committed-turn'
                }
              : widgetOpening.showVsTellOpening.kind === 'seed'
                ? {
                    kind: 'seed',
                    personaLabel: widgetOpening.showVsTellOpening.personaLabel
                  }
                : { kind: 'none' }
          }
          draft={showVsTellAuthoring.draft}
          generation={showVsTellAuthoring.generation}
          invalidationNotice={showVsTellAuthoring.invalidationNotice}
          intakeNotice={showVsTellAuthoring.intakeNotice}
          passageNotice={showVsTellAuthoring.passageNotice}
          generateBlockers={showVsTellAuthoring.generateBlockers}
          commitBlockers={showVsTellAuthoring.commitBlockers}
          commitPending={showVsTell.commitPending}
          commitError={showVsTellAuthoring.commitError}
          artifactUsage={showVsTellAuthoring.artifactUsage}
          availableSources={showVsTellAuthoring.availableSources}
          canUsePassageFromExcerpt={showVsTellAuthoring.canUsePassageFromExcerpt}
          onUseSelection={showVsTellAuthoring.requestBeatSelection}
          onBeatTextChange={showVsTellAuthoring.changeBeatText}
          onPassageTextChange={showVsTellAuthoring.changePassageText}
          onUsePassageFromExcerpt={showVsTellAuthoring.usePassageFromExcerpt}
          onUsePassageFromSelection={showVsTellAuthoring.requestPassageSelection}
          onToggleSourceReference={showVsTellAuthoring.toggleSourceReference}
          onPovModeChange={showVsTellAuthoring.changePovMode}
          onPovFocalCharacterChange={showVsTellAuthoring.changePovFocalCharacter}
          onMustSurviveChange={showVsTellAuthoring.changeMustSurvive}
          onMustNotChangeChange={showVsTellAuthoring.changeMustNotChange}
          onToggleChannel={showVsTellAuthoring.toggleChannel}
          onLengthBudgetChange={showVsTellAuthoring.changeLengthBudget}
          onPositionChange={showVsTellAuthoring.changePosition}
          onGenerate={showVsTellAuthoring.generateWorkup}
          onCancelGenerate={showVsTellAuthoring.cancelGenerate}
          onToggleKeep={showVsTellAuthoring.toggleKeep}
          onCarryModeChange={showVsTellAuthoring.changeCarryMode}
          onNoteChange={showVsTellAuthoring.changeNote}
          onCommit={showVsTellAuthoring.commitDraft}
          widgetModelOptions={modelsSettings.modelOptions}
          selectedWidgetModel={effectiveWidgetModelId}
          onWidgetModelChange={(modelId) =>
            modelsSettings.setModelSelection('widget', modelId)}
          onOpenWidgetModelBrowser={() => modelsSettings.requestModelData(true)}
          onClose={widgetOpening.closeShowVsTell}
        />
      )}
      {/* Gesture Playground (ADR 2026-07-22): the Draft remains mounted until
          the host acknowledges that its writer turn and artifact are room
          truth. The participant response continues after the sheet closes. */}
      {widgetOpening.gesturePlaygroundOpening && (
        <WorkshopGesturePlaygroundModal
          open
          opening={widgetOpening.gesturePlaygroundOpening}
          writeDictionaryFirst={gesturePlayground.writeDictionaryFirst}
          onWriteDictionaryFirstChange={gesturePlayground.setWriteDictionaryFirst}
          menuResult={gesturePlayground.widgetMenuResult}
          generationProgress={gesturePlayground.widgetGenerationProgress}
          actionResult={gesturePlayground.widgetActionResult}
          activeExcerpt={workshop.excerpt}
          contextAttachments={workshop.contextAttachments}
          onGenerate={gesturePlayground.generateWidgetMenu}
          onCancelGenerate={gesturePlayground.cancelWidgetGenerate}
          onCommit={(draft, clonedFromConfigId) =>
            gesturePlayground.commitWidget({ widgetId: 'gesture-playground', draft, clonedFromConfigId })}
          onConsumeActionResult={gesturePlayground.consumeWidgetActionResult}
          onCopyDictionary={copyGestureDictionary}
          onSaveDictionary={saveGestureDictionary}
          widgetModelOptions={modelsSettings.modelOptions}
          selectedWidgetModel={
            modelsSettings.modelSelections.widget ?? modelsSettings.settings.widgetModel
          }
          onWidgetModelChange={(modelId) =>
            modelsSettings.setModelSelection('widget', modelId)}
          onOpenWidgetModelBrowser={() => modelsSettings.requestModelData(true)}
          roomRunActive={workshop.isRunning || branchEdit.pending}
          onClose={widgetOpening.closeGesturePlayground}
        />
      )}
      {widgetOpening.lexicalGravityOpening && (
        <WorkshopLexicalGravityModal
          open
          opening={widgetOpening.lexicalGravityOpening}
          lenses={lexicalGravity.lenses}
          incompatibleResources={lexicalGravity.incompatibleResources}
          storagePath={lexicalGravity.storagePath}
          catalogError={lexicalGravity.catalogError}
          previewResult={lexicalGravity.previewResult}
          lensCandidates={lexicalGravity.lensCandidates}
          lensesSaved={lexicalGravity.lensesSaved}
          actionResult={lexicalGravity.actionResult}
          onRequestLenses={lexicalGravity.requestLenses}
          onPreview={lexicalGravity.preview}
          onBuildLens={lexicalGravity.buildLens}
          onSaveLenses={lexicalGravity.saveLenses}
          onApply={lexicalGravity.apply}
          onClearTransientResults={lexicalGravity.clearTransientResults}
          onConsumeActionResult={lexicalGravity.consumeActionResult}
          widgetModelOptions={modelsSettings.modelOptions}
          selectedWidgetModel={
            modelsSettings.modelSelections.widget ?? modelsSettings.settings.widgetModel
          }
          onWidgetModelChange={(modelId) =>
            modelsSettings.setModelSelection('widget', modelId)}
          onOpenWidgetModelBrowser={() => modelsSettings.requestModelData(true)}
          onClose={widgetOpening.closeLexicalGravity}
        />
      )}
      {startupNotice.noticeResolved && !startupNotice.noticeOpen && highlightPrompts.prompt
        && highlightPrompts.prompt.roomRevision === workshop.roomRevision && (
        <WorkshopHighlightPromptModal
          key={highlightPrompts.prompt.promptId}
          prompt={highlightPrompts.prompt}
          onAnswer={highlightPrompts.answer}
        />
      )}
      <WorkshopNoticeModal
        open={startupNotice.noticeOpen}
        onClose={closeStartupNotice}
        onDismiss={startupNotice.dismissStartupNotice}
      />
      {/* Conversation behavior (ADR 2026-07-20 §11): behavior is the COMMITTED
          object from the session snapshot — the modal drafts locally and waits
          for the host round-trip, so no optimistic state lives here either. */}
      <WorkshopConversationBehaviorModal
        open={behaviorModalOpen}
        initialTab={settingsEntry === 'memory' ? settingsEntry : undefined}
        behavior={workshop.conversationBehavior}
        writerProfile={workshop.writerProfile}
        webResearch={workshop.webResearch}
        projectMemoryMode={workshop.projectMemoryMode}
        fileEditsMode={workshop.fileEditsMode}
        memory={workshopMemoryTabInputOf(memoryManager.listing)}
        memorySuggestions={memorySuggestions.level}
        onSelectMemorySuggestions={memorySuggestions.setLevel}
        optionalInstructions={optionalInstructions.states}
        onSelectOptionalInstruction={optionalInstructions.setEnabled}
        helperDrafts={projectMemory.helperDraftsEnabled}
        onSelectHelperDrafts={projectMemory.setHelperDrafts}
        onSelectMemoryListSize={memoryManager.setListSize}
        memoryFolder={memoryManager.folder}
        pinnedContext={workshopPinnedContextPanelProps(pinnedContext, workshop)}
        memoryExplainerOpen={memoryExplainer.explainerOpen}
        onToggleMemoryExplainer={memoryExplainer.toggleExplainer}
        isRunning={roomMutationLocked}
        errorMessage={workshop.errorMessage}
        onApply={workshop.setConversationSettings}
        onOpenMemoryManager={openMemoryManager}
        onOpenMemoryFolder={memoryManager.openFolder}
        onClose={closeBehaviorModal}
      />
      <WorkshopMemoryManagerMount
        manager={memoryManager}
        mode={workshop.projectMemoryMode}
        onEdit={projectMemory.editMemory}
        onNewMemory={projectMemory.newMemory}
        onOpenSettings={() => {
          if (!behaviorModalOpen) {
            openBehaviorModal('memory');
          }
          memoryManager.closeManager();
        }}
      />
        <WorkshopContextSelectorModal
          open={contextSelectorOpen}
          mode={contextSelectorMode}
          catalog={workshop.contextCatalog}
          attachments={workshop.contextAttachments}
          pendingMessageAttachments={workshop.pendingMessageAttachments}
          searchResults={workshop.contextSearch}
          remainingWords={Math.max(
            0,
            PROMPT_BUDGETS.contextAttachments.words -
              workshop.contextAttachments.reduce((total, attachment) => total + attachment.words, 0)
          )}
          onSearch={workshop.searchContextResources}
          onClearSearch={workshop.clearContextSearch}
          onConfirm={contextSelectorMode === 'message'
            ? workshop.attachMessageResources
            : workshop.addContextResources}
          onPickExcerpt={workshop.setExcerptResource}
          onExplore={contextSelectorMode === 'excerpt'
            ? workshop.pinFromFile
            : contextSelectorMode === 'message'
              ? workshop.attachMessageFile
              : workshop.addContextFile}
          onClose={() => setContextSelectorOpen(false)}
        />
      <WorkshopChooseHostModal
        open={personaModalOpen && personaModalMode === 'host'}
        activePersonaId={workshop.selectedPersonaId}
        disabled={roomMutationLocked || workshop.isPersonaSelectionLocked}
        onClose={closePersonaModal}
        onChooseHost={selectPersona}
        onMoreInfo={openSchematic}
      />
      <WorkshopInviteGuestModal
        open={personaModalOpen && personaModalMode === 'guest'}
        hostPersonaId={workshop.selectedPersonaId}
        livePersonaGuestIds={livePersonaGuestIds}
        disabled={roomMutationLocked}
        onClose={closePersonaModal}
        onInvite={inviteGuest}
        onMoreInfo={openSchematic}
      />
      <WorkshopPersonaSchematicModal personaId={schematicPersonaId} onBack={backToPersonas} />
      <WorkshopMemorySheet
        sheet={projectMemory.sheet}
        onChange={projectMemory.updateDraft}
        onDropReplaced={projectMemory.dropReplaced}
        onSubmit={projectMemory.submitSheet}
        onClose={projectMemory.closeSheet}
      />
      <WorkshopSaveSessionModal
        open={saveSessionModalOpen}
        available={workshop.persistenceAvailable}
        unavailableReason={workshop.persistenceUnavailableReason}
        suggestedTitle={suggestedSessionTitle}
        activeNamedSession={activeNamedSession}
        manifest={saveSessionManifest}
        saving={workshopSessions.sessionActionPending === 'save'}
        description={workshop.roomDescription}
        roomTurns={workshop.turns.length + workshop.hiddenTurns}
        {...sessionDraftProps.save}
        onClose={closeSaveSessionModal}
        onSave={workshopSessions.saveSession}
      />
      <WorkshopExportSessionModal
        open={exportSessionModalOpen}
        available={workshop.persistenceUnavailableReason !== 'no-workspace'}
        suggestedTitle={suggestedSessionTitle}
        exporting={workshopSessions.sessionActionPending === 'export'}
        {...sessionDraftProps.export}
        onClose={closeExportSessionModal}
        onExport={workshopSessions.exportSession}
      />
      <WorkshopSessionBrowserModal
        open={sessionBrowserOpen && !sessionLoading}
        available={workshopSessions.sessionsAvailable}
        unavailableReason={
          workshopSessions.sessionsUnavailableReason ?? workshop.persistenceUnavailableReason
        }
        current={workshopSessions.currentSessionSummary}
        activeSessionId={activeNamedSession?.sessionId}
        sessions={workshopSessions.savedSessionSummaries}
        truncated={workshopSessions.sessionsTruncated}
        searchTruncated={workshopSessions.sessionsSearchTruncated}
        pending={workshopSessions.sessionsPending}
        error={workshopSessions.sessionsError}
        query={workshopSessions.sessionSearchQuery}
        mutationsDisabled={sessionMutationsDisabled}
        actionPending={workshopSessions.sessionActionPending}
        onClose={closeSessionBrowser}
        onQueryChange={workshopSessions.setSessionSearchQuery}
        onRefresh={() => workshopSessions.requestSessions()}
        onNewSession={startNewSession}
        onOpen={openStoredSession}
        onRename={workshopSessions.renameSession}
        onDescribe={workshopSessions.describeSession}
        summaryDraft={sessionDraftProps.browser}
        onDuplicate={workshopSessions.duplicateSession}
        onReveal={workshopSessions.revealSession}
        onDelete={workshopSessions.deleteSession}
        onRecover={sessionRecovery.ask}
      />
      <WorkshopNamedSessionRecoveryMount recovery={sessionRecovery} />
      <WorkshopConfirmDialog
        open={!!rollingRecovery.confirming}
        title={rollingRecovery.confirming?.copyOnly ? 'Keep a recovery copy?' : 'Resume automatic saves?'}
        body={rollingRecovery.confirming?.copyOnly
          ? 'Close other windows on this workspace first. Workshop can keep a copy of the previous checkpoint. It cannot verify who owns the stalled save, so the original will stay blocked.'
          : 'Close other windows on this workspace first. Workshop will verify your changes in Sessions and keep a copy of any previous checkpoint before clearing the stalled save and retrying autosave.'}
        confirmLabel={rollingRecovery.confirming?.copyOnly ? 'Keep a copy' : 'Recover and retry'}
        onConfirm={rollingRecovery.confirm}
        onCancel={rollingRecovery.cancel}
      />
      <WorkshopConfirmDialog
        open={confirmRemoveAll}
        title={`Remove all ${workshop.contextAttachments.length} file${workshop.contextAttachments.length === 1 ? '' : 's'} from this room?`}
        body="Your pinned list isn't changed."
        confirmLabel="Remove all"
        onConfirm={() => {
          if (confirmRemoveAll) {
            workshop.removeAllContextAttachments();
          }
          setRemoveAllConfirmation(undefined);
        }}
        onCancel={() => setRemoveAllConfirmation(undefined)}
      />
      <WorkshopConfirmDialog
        open={sessionConfirm !== null}
        {...workshopSessionConfirmCopy(sessionConfirm, { shelvedExcerptTitle, pinnedFileCount: pinnedContext.pinnedFileCount })}
        alternative={sessionConfirm?.kind === 'rewind' ? {
          label: 'Branch in new tab instead',
          onClick: () => sessionSurfaces.requestBranch(sessionConfirm.turnId)
        } : undefined}
        onConfirm={acceptSessionConfirm}
        onCancel={cancelSessionConfirm}
      />
      <WorkshopToast toast={toast} />
    </FullTabShell>
  );
};
