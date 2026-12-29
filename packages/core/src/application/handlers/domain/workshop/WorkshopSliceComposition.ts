/**
 * Workshop-internal composition seam.
 *
 * extension.ts remains the application composition root, while MessageHandler
 * assembles the domain ingress owners. This Workshop-internal seam assembles
 * route slices around the room/run owner, owns the shared session-operation
 * mutation gate, and fans out slice plus room teardown in the preserved
 * lifecycle order. It owns no room execution state and constructs no transport
 * envelopes; room-owned steps enter as named host effects.
 */

import { resolveWorkshopReplySavedGoTo } from '@/application/services/workshop/WorkshopReplyGoTo';
import { MessageRouter } from '@handlers/MessageRouter';
import { WorkshopContextHandler } from '@handlers/domain/workshop/WorkshopContextHandler';
import { WorkshopExcerptScopeHandler } from '@handlers/domain/workshop/WorkshopExcerptScopeHandler';
import { WorkshopSessionMessageHandler } from '@handlers/domain/workshop/WorkshopSessionMessageHandler';
import { WorkshopSessionExportHandler } from '@handlers/domain/workshop/WorkshopSessionExportHandler';
import { WorkshopStandingDirectiveHandler } from '@handlers/domain/workshop/WorkshopStandingDirectiveHandler';
import { WorkshopTodoHandler } from '@handlers/domain/workshop/WorkshopTodoHandler';
import { WorkshopLocationsProposalHandler } from '@handlers/domain/workshop/WorkshopLocationsProposalHandler';
import { WorkshopHighlightProposal } from './WorkshopHighlightProposal';
import { WorkshopHighlightRestore } from './WorkshopHighlightRestore';
import { WorkshopHighlightHandler } from '@handlers/domain/workshop/WorkshopHighlightHandler';
import { WorkshopDraftEditHandler } from '@handlers/domain/workshop/WorkshopDraftEditHandler';
import { WorkshopReportBatchHandler } from '@handlers/domain/workshop/WorkshopReportBatchHandler';
import { WorkshopReadAloudHandler } from '@handlers/domain/workshop/WorkshopReadAloudHandler';
import { WorkshopPaidRunSlot } from '@handlers/domain/workshop/WorkshopPaidRunSlot';
import { WorkshopPassageSearchHandler } from '@handlers/domain/workshop/WorkshopPassageSearchHandler';
import { resolveWorkshopReplyCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopReplyCategorySearch';
import { resolveWorkshopReplyDraftEdit } from '@/application/services/workshop/draftEdit/WorkshopReplyDraftEdit';
import { resolveWorkshopReplyReportBatch } from '@/application/services/workshop/reportBatch/WorkshopReplyReportBatch';
import { resolveWorkshopReplyReadAloud } from '@/application/services/workshop/readAloud/WorkshopReplyReadAloud';
import { resolveWorkshopReplyPassageSearch } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import { WorkshopBookmarkHandler } from '@handlers/domain/workshop/WorkshopBookmarkHandler';
import { WorkshopFindInChatHandler } from '@handlers/domain/workshop/WorkshopFindInChatHandler';
import { WorkshopSavedSessionOpenHandler } from '@handlers/domain/workshop/WorkshopSavedSessionOpenHandler';
import { WorkshopImageAttachmentHandler } from '@handlers/domain/workshop/WorkshopImageAttachmentHandler';
import { WorkshopEarlierTurnsHandler } from '@handlers/domain/workshop/WorkshopEarlierTurnsHandler';
import { WorkshopReactionHandler } from '@handlers/domain/workshop/WorkshopReactionHandler';
import { WorkshopTrailerWarningHandler } from '@handlers/domain/workshop/WorkshopTrailerWarningHandler';
import { WorkshopSessionFileSyncHandler } from '@handlers/domain/workshop/WorkshopSessionFileSyncHandler';
import { WorkshopTrailerRetryHandler } from '@handlers/domain/workshop/WorkshopTrailerRetryHandler';
import { WorkshopTrailerRetryAidService } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerRetryAid';
import { WorkshopTrailerFrameHelperService } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerFrameHelperService';
import { WorkshopBookmarkBrowserHandler } from '@handlers/domain/workshop/WorkshopBookmarkBrowserHandler';
import { WorkshopTodoBrowserHandler } from '@handlers/domain/workshop/WorkshopTodoBrowserHandler';
import { WorkshopReactionBrowserHandler } from '@handlers/domain/workshop/WorkshopReactionBrowserHandler';
import { WorkshopReportBrowserHandler } from '@handlers/domain/workshop/WorkshopReportBrowserHandler';
import { WorkshopProjectMemoryHandler } from '@handlers/domain/workshop/WorkshopProjectMemoryHandler';
import { WorkshopProjectMemoryManagerHandler } from '@handlers/domain/workshop/WorkshopProjectMemoryManagerHandler';
import { WorkshopSavedTurnMemoryHandler } from '@handlers/domain/workshop/WorkshopSavedTurnMemoryHandler';
import { WorkshopMemoryDraftHandler } from '@handlers/domain/workshop/WorkshopMemoryDraftHandler';
import { WorkshopSessionDraftHandler, workshopSessionDraftFactsOfState } from '@handlers/domain/workshop/WorkshopSessionDraftHandler';
import { WorkshopLightboxTileHandler } from '@handlers/domain/workshop/WorkshopLightboxTileHandler';
import { WorkshopSelectedTextHandler } from '@handlers/domain/workshop/WorkshopSelectedTextHandler';
import { WorkshopPinnedContextHandler } from '@handlers/domain/workshop/WorkshopPinnedContextHandler';
import { WorkshopFileEditHandler } from '@handlers/domain/workshop/WorkshopFileEditHandler';
import { WorkshopEditOfferHandler } from '@handlers/domain/workshop/WorkshopEditOfferHandler';
import { WorkshopWidgetHostHandler } from '@handlers/domain/workshop/widgets/WorkshopWidgetHostHandler';
import {
  WorkshopGesturePlaygroundHandler
} from '@handlers/domain/workshop/widgets/gesturePlayground/WorkshopGesturePlaygroundHandler';
import {
  WorkshopCreativeVariationsHandler
} from '@handlers/domain/workshop/widgets/creativeVariations/WorkshopCreativeVariationsHandler';
import {
  WorkshopShowVsTellHandler
} from '@handlers/domain/workshop/widgets/showVsTell/WorkshopShowVsTellHandler';
import {
  WorkshopLexicalGravityHandler
} from '@handlers/domain/workshop/widgets/lexicalGravity/WorkshopLexicalGravityHandler';
import {
  WorkshopOneShotWidgetCommitCoordinator
} from '@/application/services/workshop/widgets/WorkshopOneShotWidgetCommitCoordinator';
import type {
  WorkshopOneShotWidgetId
} from '@/application/services/workshop/widgets/WorkshopOneShotWidgetCommitOperations';
import {
  WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY
} from '@/application/services/workshop/widgets/WorkshopWidgetAvailabilityPolicy';
import {
  createCreativeVariationsWorkupIdFactory
} from '@/application/services/workshop/widgets/creativeVariations/CreativeVariationsWorkupId';
import {
  createShowVsTellWorkupIdFactory
} from '@/application/services/workshop/widgets/showVsTell/ShowVsTellWorkupId';
import type {
  WorkshopMutationRouteOwner,
  WorkshopMutationRouteRegistrar,
  WorkshopRoomRouteRegistration,
  WorkshopSliceCompositionDependencies,
  WorkshopSliceHostEffects
} from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopSessionAction, WorkshopTurn } from '@messages';
import { MessageType } from '@messages';

export class WorkshopSliceComposition {
  private readonly highlightProposal: WorkshopHighlightProposal;
  private readonly highlightHandler: WorkshopHighlightHandler;
  private readonly sessionMessageHandler: WorkshopSessionMessageHandler;
  private readonly sessionExportHandler: WorkshopSessionExportHandler;
  private readonly gesturePlaygroundHandler: WorkshopGesturePlaygroundHandler;
  private readonly creativeVariationsHandler: WorkshopCreativeVariationsHandler;
  private readonly showVsTellHandler: WorkshopShowVsTellHandler;
  private readonly widgetHostHandler: WorkshopWidgetHostHandler;
  private readonly standingDirectiveHandler: WorkshopStandingDirectiveHandler;
  private readonly lexicalGravityHandler: WorkshopLexicalGravityHandler;
  private readonly todoHandler: WorkshopTodoHandler;
  private readonly locationsProposalHandler: WorkshopLocationsProposalHandler;
  private readonly draftEdit: WorkshopDraftEditHandler;
  private readonly reportBatch: WorkshopReportBatchHandler;
  private readonly readAloud: WorkshopReadAloudHandler;
  private readonly paidRuns: WorkshopPaidRunSlot;
  private readonly passageSearchHandler: WorkshopPassageSearchHandler;
  private readonly bookmarkHandler: WorkshopBookmarkHandler;
  private readonly findInChatHandler: WorkshopFindInChatHandler;
  private readonly savedSessionOpenHandler: WorkshopSavedSessionOpenHandler;
  private readonly imageAttachmentHandler?: WorkshopImageAttachmentHandler;
  private readonly earlierTurnsHandler: WorkshopEarlierTurnsHandler;
  private readonly reactionHandler: WorkshopReactionHandler;
  private readonly trailerWarningHandler: WorkshopTrailerWarningHandler;
  private readonly sessionFileSyncHandler: WorkshopSessionFileSyncHandler;
  private readonly trailerRetryHandler: WorkshopTrailerRetryHandler;
  private readonly bookmarkBrowserHandler: WorkshopBookmarkBrowserHandler;
  private readonly todoBrowserHandler: WorkshopTodoBrowserHandler;
  private readonly reactionBrowserHandler: WorkshopReactionBrowserHandler;
  private readonly reportBrowserHandler: WorkshopReportBrowserHandler;
  private readonly projectMemoryHandler: WorkshopProjectMemoryHandler;
  private readonly projectMemoryManagerHandler: WorkshopProjectMemoryManagerHandler;
  private readonly savedTurnMemoryHandler: WorkshopSavedTurnMemoryHandler;
  private readonly memoryDraftHandler: WorkshopMemoryDraftHandler;
  private readonly sessionDraftHandler: WorkshopSessionDraftHandler;
  private readonly lightboxTileHandler: WorkshopLightboxTileHandler;
  private readonly selectedTextHandler: WorkshopSelectedTextHandler;
  private readonly pinnedContextHandler: WorkshopPinnedContextHandler;
  private readonly fileEditHandler: WorkshopFileEditHandler;
  private readonly editOfferHandler: WorkshopEditOfferHandler;
  private readonly contextHandler: WorkshopContextHandler;
  private readonly excerptScopeHandler: WorkshopExcerptScopeHandler;

  constructor(
    private readonly dependencies: WorkshopSliceCompositionDependencies,
    private readonly host: WorkshopSliceHostEffects
  ) {
    const {
      contextAssistantService,
      session,
      postMessage,
      shell,
      contextIntakeService,
      sessionPersistence,
      transcriptExport,
      widgetRuntime,
      projectMemory,
      pinnedContext,
      bookmarkBrowser,
      fileEditApply,
      memoryDrafts,
      selectedText,
      savedSessionTodos,
      savedScreens,
      locationsProposals,
      passageSearch,
      outputChannel
    } = dependencies;
    const markDirty = (reason: string): void => sessionPersistence.markDirty(reason);

    this.highlightProposal = new WorkshopHighlightProposal(host.postSessionState);
    const restore = new WorkshopHighlightRestore(session, sessionPersistence, contextIntakeService, host.postSessionState);
    this.highlightHandler = new WorkshopHighlightHandler(
      session, sessionPersistence, contextIntakeService, dependencies.workshopHighlights, host.sendStatus,
      { proposal: this.highlightProposal, restore }
    );
    this.contextHandler = new WorkshopContextHandler(
      contextAssistantService,
      session,
      shell,
      contextIntakeService,
      postMessage,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        postTurn: host.postTurn,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopContextHandler'),
        sendStatus: host.sendStatus,
        findReadInRecord: host.findReadInRecord,
        runRoomOperation: work => sessionPersistence.runContextRefresh(work),
        afterRunSettled: () => this.afterRoomRunSettled(),
        messageAttachmentRemoved: (removed) => { void this.imageAttachmentHandler?.releaseRemoved(removed); }
      }
    );
    // Images on a message (ADR 2026-12-09 D3, D10): the picker, the stage and thumbnails; only where the window keeps image files.
    if (dependencies.images) {
      this.imageAttachmentHandler = new WorkshopImageAttachmentHandler(session, dependencies.images, shell, postMessage, outputChannel, {
        postSessionState: host.postSessionState,
        markDirty,
        isRoomRunActive: host.isRoomRunActive,
        trackStage: (room, stage) => this.contextHandler.trackMessageAttachmentRead(room, stage)
      });
    }
    this.excerptScopeHandler = new WorkshopExcerptScopeHandler(
      session,
      shell,
      contextIntakeService,
      outputChannel,
      {
        excerptMutationBlockedReason: host.excerptMutationBlockedReason
      },
      {
        postSessionState: host.postSessionState,
        postTurn: host.postTurn,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopExcerptScopeHandler'),
        runRoomOperation: (work) => sessionPersistence.runContextRefresh(work),
        sendStatus: host.sendStatus,
        discardConversations: (conversationIds) => host.discardConversations(conversationIds)
      }
    );
    this.sessionMessageHandler = new WorkshopSessionMessageHandler(
      sessionPersistence,
      postMessage,
      shell,
      outputChannel,
      {
        // A loaded, opened or restored room settles any persona to-do row left `saving` (ADR 2026-11-19 D8a).
        postSessionState: () => { host.postSessionState(); void this.todoHandler.reconcileTodoStatus(); },
        refreshContextFiles: (origin) => this.contextHandler.refreshChangedContextFiles(origin),
        flushDeferredConversationSettings: host.flushDeferredConversationSettings,
        // A load's check of the followed file (ADR 2026-12-09 D6) leaves a banner, or clears one.
        postSessionFileBanner: () => this.sessionFileSyncHandler.postCurrentBanner(),
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopSessionMessageHandler'),
        revealWorkshopRoom: dependencies.revealWorkshopRoom,
        reserveWorkshopBranch: dependencies.reserveWorkshopBranch,
        activeRunLabel: host.activeRunLabel,
        readRoomRevision: () => session.readRoomRevision(),
        rewindCutForBubble: (turnId) => session.rewindCutForBubble(turnId)
      }
    );
    this.sessionExportHandler = new WorkshopSessionExportHandler(
      transcriptExport,
      sessionPersistence,
      shell,
      postMessage,
      outputChannel
    );
    this.gesturePlaygroundHandler = new WorkshopGesturePlaygroundHandler(
      session,
      widgetRuntime.gesturePlayground,
      WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY,
      postMessage,
      outputChannel
    );
    this.creativeVariationsHandler = new WorkshopCreativeVariationsHandler(
      session,
      widgetRuntime.creativeVariations,
      createCreativeVariationsWorkupIdFactory(),
      WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY,
      postMessage,
      outputChannel
    );
    this.showVsTellHandler = new WorkshopShowVsTellHandler(
      session,
      widgetRuntime.showVsTell,
      createShowVsTellWorkupIdFactory(),
      WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY,
      postMessage,
      outputChannel
    );
    const oneShotCommitCoordinator = new WorkshopOneShotWidgetCommitCoordinator(
      session,
      outputChannel,
      {
        sendRoomMessage: host.sendRoomMessage,
        postSessionState: host.postSessionState,
        markDirty
      }
    );
    const oneShotGenerationActivity = {
      'gesture-playground': () => this.gesturePlaygroundHandler.isGenerationActive(),
      'creative-variations': () => this.creativeVariationsHandler.isGenerationActive(),
      'show-vs-tell': () => this.showVsTellHandler.isGenerationActive()
    } satisfies Record<WorkshopOneShotWidgetId, () => boolean>;
    this.widgetHostHandler = new WorkshopWidgetHostHandler(
      session,
      oneShotCommitCoordinator,
      WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY,
      postMessage,
      outputChannel,
      {
        isRoomRunActive: host.isRoomRunActive,
        isWidgetGenerationActive: (widgetId) => oneShotGenerationActivity[widgetId]()
      }
    );
    this.lexicalGravityHandler = new WorkshopLexicalGravityHandler(
      widgetRuntime.lexicalGravity.model,
      widgetRuntime.lexicalGravity.repository,
      postMessage,
      outputChannel
    );
    this.standingDirectiveHandler = new WorkshopStandingDirectiveHandler(
      widgetRuntime.standingDirectives,
      postMessage,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        postTurn: host.postTurn,
        markDirty
      }
    );
    // A Lightbox tile handed over (Lightbox Slice 4): staged above the composer only after a granted claim.
    this.lightboxTileHandler = new WorkshopLightboxTileHandler(
      session,
      postMessage,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        markDirty,
        isRoomRunActive: host.isRoomRunActive
      }
    );
    // The editor's selection (ADR 2026-11-14 D12): staged by snapshot id, only after a granted claim.
    this.selectedTextHandler = new WorkshopSelectedTextHandler(
      selectedText,
      session,
      postMessage,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        markDirty,
        isRoomRunActive: host.isRoomRunActive
      }
    );
    this.todoHandler = new WorkshopTodoHandler(
      session,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop.todo', message, details, 'WorkshopTodoHandler')
      },
      { port: savedSessionTodos, room: sessionPersistence, postMessage }
    );
    // A persona's context-paths card and the writer's Apply (ADR 2026-11-19 D27).
    this.locationsProposalHandler = new WorkshopLocationsProposalHandler(session, locationsProposals, postMessage, outputChannel, {
      postSessionState: host.postSessionState,
      markDirty
    }, sessionPersistence);
    // A persona's passage-search card: its price, Run, Stop, Cancel, Send, Discard and Open report (ADR 2026-11-20 D20).
    this.paidRuns = new WorkshopPaidRunSlot({
      readRoomRevision: () => session.readRoomRevision(), openRoomInstance: () => sessionPersistence.openRoomInstance()
    });
    this.passageSearchHandler = new WorkshopPassageSearchHandler(
      session,
      passageSearch,
      { activeRunLabel: host.activeRunLabel, sessionOperationPending: () => sessionPersistence.isSessionOperationPending(), runDirected: host.runDirected, openRoomInstance: sessionPersistence.openRoomInstance, onRoomReplaced: sessionPersistence.onRoomReplaced },
      { postSessionState: host.postSessionState, markDirty, searchSettled: () => this.afterRoomRunSettled() },
      postMessage,
      outputChannel,
      this.paidRuns
    );
    this.draftEdit = new WorkshopDraftEditHandler({
      paid: this.paidRuns, session, persistence: sessionPersistence, starter: dependencies.draftEditRunStarter,
      files: { intake: contextIntakeService, getExcerpt: () => session.getExcerpt() },
      postMessage, postSessionState: host.postSessionState, settled: () => this.afterRoomRunSettled(),
      log: line => outputChannel.appendLine(line)
    });
    this.reportBatch = new WorkshopReportBatchHandler({
      paid: this.paidRuns, session, persistence: sessionPersistence, ports: dependencies.reportBatch,
      postMessage, postSessionState: host.postSessionState, settled: () => this.afterRoomRunSettled()
    });
    this.readAloud = new WorkshopReadAloudHandler({
      paid: this.paidRuns, session, persistence: sessionPersistence, ports: dependencies.readAloud,
      postMessage, postSessionState: host.postSessionState, settled: () => this.afterRoomRunSettled()
    });
    this.bookmarkHandler = new WorkshopBookmarkHandler(
      session,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop.bookmark', message, details, 'WorkshopBookmarkHandler')
      },
      postMessage,
      sessionPersistence
    );
    // A long room's earlier turns (ADR 2026-11-17 D4): a read beside the preview, never behind the gate.
    this.findInChatHandler = new WorkshopFindInChatHandler(session, sessionPersistence, postMessage, outputChannel);
    // A persona's saved-session link (ADR 2026-12-04 D13): a read of this room's ledger, then the panel's tab port.
    this.savedSessionOpenHandler = new WorkshopSavedSessionOpenHandler({
      session, room: sessionPersistence, read: bookmarkBrowser,
      ...(dependencies.revealWorkshopRoom ? { showTab: dependencies.revealWorkshopRoom } : {}),
      ...(dependencies.openSavedWorkshopSession ? { openTab: dependencies.openSavedWorkshopSession } : {})
    }, postMessage, outputChannel);
    this.earlierTurnsHandler = new WorkshopEarlierTurnsHandler(
      session, outputChannel, postMessage, sessionPersistence, host.editOfferRoomView
    );
    this.reactionHandler = new WorkshopReactionHandler(session, outputChannel, {
      postSessionState: host.postSessionState, markDirty,
      isRoomBusy: () => host.isRoomRunActive() || this.contextHandler.isRunning(),
      reportError: (message, details) => host.reportRouteError('workshop.reaction', message, details, 'WorkshopReactionHandler')
    });
    // A tab follows its session file on disk (ADR 2026-12-09; #72): the window watch, this room's check, the tab's update.
    this.sessionFileSyncHandler = new WorkshopSessionFileSyncHandler({
      room: sessionPersistence,
      ...(dependencies.sessionFiles ? { watch: dependencies.sessionFiles } : {}),
      session,
      // A reply, the Context wizard or a running paid search defers the check (ADR 2026-12-09 D6). A paid search,
      // running or holding a result not yet sent, holds a clean reload: the tab says it waits for Send or Discard.
      runActive: () => host.activeRunLabel() !== undefined || this.paidRuns.live() !== undefined,
      reloadHeld: () => this.paidRuns.live() !== undefined || this.passageSearchHandler.searchState() !== undefined,
      postSessionState: host.postSessionState,
      postRecoveryNotices: () => this.sessionMessageHandler.postRecoveryNotices(),
      ...(dependencies.closeWorkshopRoom ? { closeRoom: () => dependencies.closeWorkshopRoom!(sessionPersistence.roomSlotId()) } : {})
    }, postMessage, outputChannel);
    // A dropped trailer's warning (ADR 2026-12-04 D2): Dismiss, behind the gate; a run doesn't block it.
    this.trailerWarningHandler = new WorkshopTrailerWarningHandler(session, {
      postSessionState: host.postSessionState, markDirty,
      reportError: (message, details) => host.reportRouteError('workshop', message, details, 'WorkshopTrailerWarningHandler')
    }, postMessage, outputChannel);
    // Try again on it (ADR 2026-12-04 D5): a host-directed run on the room's own message path.
    this.trailerRetryHandler = new WorkshopTrailerRetryHandler(session, {
      activeRunLabel: host.activeRunLabel,
      sessionOperationPending: () => sessionPersistence.isSessionOperationPending(),
      onRoomReplaced: sessionPersistence.onRoomReplaced,
      warningRoom: () => host.editOfferRoomView(),
      runDirected: host.runDirected
    }, new WorkshopTrailerRetryAidService(new WorkshopTrailerFrameHelperService({
      helper: memoryDrafts.helper,
      settings: memoryDrafts.settings,
      listing: () => this.passageSearchHandler.listing(),
      // The room's own resolution, as a reply's is: H2's check reads only, and commits nothing.
      settlers: {
        passageSearch: (reply, signal) => this.replyPassageSearch(reply, signal),
        categorySearch: (reply, signal) => this.replyCategorySearch(reply, signal)
      },
      readPrompt: host.readPersonaPrompt,
      log: (line) => outputChannel.appendLine(line)
    }), (line) => outputChannel.appendLine(line)), postMessage, outputChannel);
    // The Bookmarks screen's reads beside them (ADR 2026-11-05 D8): through recall, never the gate.
    this.bookmarkBrowserHandler = new WorkshopBookmarkBrowserHandler(
      bookmarkBrowser,
      session,
      sessionPersistence,
      postMessage,
      outputChannel,
      (message) => host.reportRouteError('workshop.bookmark', message, undefined, 'WorkshopBookmarkBrowserHandler')
    );
    // The To-dos screen (ADR 2026-12-04 D3–D6): its page reads, and its changes behind the gate.
    this.todoBrowserHandler = new WorkshopTodoBrowserHandler(
      session,
      sessionPersistence,
      {
        markDirty,
        postSessionState: host.postSessionState,
        reportError: (message) => host.reportRouteError('workshop.todo', message, undefined, 'WorkshopTodoBrowserHandler'),
        ...(dependencies.revealWorkshopRoom ? { revealWorkshopRoom: dependencies.revealWorkshopRoom } : {})
      },
      postMessage,
      outputChannel,
      savedScreens,
      savedSessionTodos,
      // #74: Open at message falls back to a persona link's own steps, so it never replaces this room.
      { read: bookmarkBrowser, ...(dependencies.openSavedWorkshopSession ? { openTab: dependencies.openSavedWorkshopSession } : {}) }
    );
    // The Reactions tab's reads (ADR 2026-12-04 D10): pages and the open room's full ledger, never the gate.
    this.reactionBrowserHandler = new WorkshopReactionBrowserHandler(
      session,
      sessionPersistence,
      postMessage,
      outputChannel,
      (message) => host.reportRouteError('workshop.reaction', message, undefined, 'WorkshopReactionBrowserHandler'),
      savedScreens
    );
    // The Reports tab (ADR 2026-12-15 addendum R1): the window's one SavedReports, reads and the writer's delete, never the gate.
    this.reportBrowserHandler = new WorkshopReportBrowserHandler(dependencies.savedReports, postMessage, outputChannel);
    // Project memory's write routes (ADR 2026-11-04 D13; Slice 3).
    this.projectMemoryHandler = new WorkshopProjectMemoryHandler(
      session,
      projectMemory,
      {
        isRoomRunActive: host.isRoomRunActive,
        isSessionOperationPending: () => sessionPersistence.isSessionOperationPending(),
        waitForSessionOperations: () => sessionPersistence.waitForSessionOperations(),
        liveSessionId: () => {
          const scope = sessionPersistence.recallScope();
          return scope.available ? scope.liveSessionId : undefined;
        }
      },
      {
        postSessionState: host.postSessionState,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopProjectMemoryHandler')
      },
      postMessage,
      outputChannel
    );
    // "Remember this" on a saved session's bookmark (ADR 2026-11-05 D9): checked through recall, written through the route above.
    this.savedTurnMemoryHandler = new WorkshopSavedTurnMemoryHandler(
      bookmarkBrowser,
      this.projectMemoryHandler,
      session,
      postMessage,
      outputChannel,
      (message) => host.reportRouteError('workshop', message, undefined, 'WorkshopSavedTurnMemoryHandler')
    );
    // The helper's draft of a memory opened from a turn (Helper Agent Slice 2): it reads the turn itself and writes nothing.
    this.memoryDraftHandler = new WorkshopMemoryDraftHandler(memoryDrafts, session, bookmarkBrowser, postMessage, outputChannel);
    // The helper's draft of a session's name and topics (#3, #18): it reads the room or a saved file and lands topics only by the machine rule.
    this.sessionDraftHandler = new WorkshopSessionDraftHandler(memoryDrafts, {
      readRoomRevision: () => session.readRoomRevision(),
      // Reads that never throw while a run is active (the committed export does).
      facts: () => workshopSessionDraftFactsOfState({
        turns: session.readRoomLedger(),
        todos: session.getSnapshot().todos,
        scope: session.getScope(),
        excerpt: session.getExcerpt()
      }, host.roomStart()),
      namedSessionId: () => sessionPersistence.openRoomIdentity().namedSessionId
    }, sessionPersistence, postMessage, outputChannel);
    // The memory manager's own routes beside them (Slice 4b): listing, Always load in full, Delete, Open file and folder.
    this.projectMemoryManagerHandler = new WorkshopProjectMemoryManagerHandler(
      projectMemory,
      shell,
      postMessage,
      outputChannel,
      (message) => host.reportRouteError('workshop', message, undefined, 'WorkshopProjectMemoryManagerHandler')
    );
    // The Pinned context tab's routes (Pinned Context Slice 3): the list's changes direct, Attach missing behind the gate.
    this.pinnedContextHandler = new WorkshopPinnedContextHandler(
      pinnedContext,
      session,
      shell,
      postMessage,
      outputChannel,
      {
        postSessionState: host.postSessionState,
        postTurn: host.postTurn,
        markDirty,
        sendStatus: host.sendStatus,
        activeRunLabel: host.activeRunLabel,
        roomReady: () => sessionPersistence.initialize(),
        runRoomOperation: (work) => sessionPersistence.runContextRefresh(work)
      }
    );
    // A persona file-edit card's Apply, Review in editor…, Decline and Preview (ADR 2026-11-05 D8, D9; Slice 4a).
    this.fileEditHandler = new WorkshopFileEditHandler(
      session,
      fileEditApply,
      sessionPersistence,
      { isRoomRunActive: host.isRoomRunActive, fileEditsMode: host.fileEditsMode },
      {
        postSessionState: host.postSessionState,
        markDirty,
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopFileEditHandler')
      },
      postMessage,
      outputChannel,
      dependencies.creation
    );
    // A press on a reply's edit offer (ADR 2026-11-10 D4): a host-directed run on the room's own message path.
    this.editOfferHandler = new WorkshopEditOfferHandler(
      session,
      {
        activeRunLabel: host.activeRunLabel,
        fileEditsMode: host.fileEditsMode,
        formatTurnTime: host.formatTurnTime,
        runDirected: host.runDirected
      },
      {
        reportError: (message, details) =>
          host.reportRouteError('workshop', message, details, 'WorkshopEditOfferHandler')
      },
      postMessage,
      outputChannel
    );
  }

  highlightPrompt = () => this.highlightHandler.highlightPrompt();
  askHighlightProposal = (...args: Parameters<WorkshopHighlightProposal['ask']>) => this.highlightProposal.ask(...args);

  registerRoutes(
    router: MessageRouter,
    registerRoomRoutes: WorkshopRoomRouteRegistration
  ): void {
    registerRoomRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopRoomHandler')
    );
    this.excerptScopeHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopExcerptScopeHandler')
    );
    this.contextHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopContextHandler')
    );
    this.sessionMessageHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopSessionMessageHandler'),
      this.host.readEffectiveModel,
      this.host.prepareEffectiveModel,
      this.host.readPickedModel
    );
    this.sessionExportHandler.registerRoutes(router);
    this.highlightHandler.registerRoutes(router);
    this.gesturePlaygroundHandler.registerRoutes(router);
    this.creativeVariationsHandler.registerRoutes(router);
    this.showVsTellHandler.registerRoutes(router);
    this.widgetHostHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopWidgetHostHandler')
    );
    this.standingDirectiveHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopStandingDirectiveHandler')
    );
    this.lexicalGravityHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopLexicalGravityHandler')
    );
    this.todoHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopTodoHandler')
    );
    this.locationsProposalHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopLocationsProposalHandler'));
    this.draftEdit.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopDraftEditHandler'));
    this.reportBatch.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopReportBatchHandler'));
    this.readAloud.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopReadAloudHandler'));
    this.passageSearchHandler.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopPassageSearchHandler'));
    this.bookmarkHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopBookmarkHandler')
    );
    this.earlierTurnsHandler.registerRoutes(router);
    this.findInChatHandler.registerRoutes(router);
    this.savedSessionOpenHandler.registerRoutes(router);
    this.imageAttachmentHandler?.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopImageAttachmentHandler'));
    this.bookmarkBrowserHandler.registerRoutes(router);
    this.todoBrowserHandler.registerRoutes(router, this.createMutationRegistrar(router, 'WorkshopTodoBrowserHandler'));
    this.reactionBrowserHandler.registerRoutes(router);
    this.reportBrowserHandler.registerRoutes(router);
    this.reactionHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopReactionHandler'));
    this.trailerWarningHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopTrailerWarningHandler'));
    this.sessionFileSyncHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopSessionFileSyncHandler'));
    this.trailerRetryHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopTrailerRetryHandler'));
    this.lightboxTileHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopLightboxTileHandler')
    );
    this.selectedTextHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopSelectedTextHandler')
    );
    this.projectMemoryHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopProjectMemoryHandler')
    );
    this.savedTurnMemoryHandler.registerRoutes(
      this.createMutationRegistrar(router, 'WorkshopSavedTurnMemoryHandler')
    );
    this.memoryDraftHandler.registerRoutes(router);
    this.sessionDraftHandler.registerRoutes(router);
    this.projectMemoryManagerHandler.registerRoutes(router);
    this.pinnedContextHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopPinnedContextHandler')
    );
    this.fileEditHandler.registerRoutes(
      router,
      this.createMutationRegistrar(router, 'WorkshopFileEditHandler')
    );
    this.editOfferHandler.registerRoutes(this.createMutationRegistrar(router, 'WorkshopEditOfferHandler'));
  }

  /** Save and tell me (Slice 5): a recorded reply's cards at `indexes`, saved now in order, as the tail of the run `signal` belongs to. */
  autoSaveMemoryProposals(turn: WorkshopTurn, indexes: readonly number[], signal: AbortSignal): Promise<void> {
    return this.projectMemoryHandler.autoSaveProposals(turn.id, indexes, signal);
  }

  /** A reply's to-do status context, resolved before completion (ADR 2026-11-19 D5). */
  replyTodoStatus = (reply: string) => this.todoHandler.replyTodoStatus(reply);

  /** A reply's passage-search request, checked before completion (ADR 2026-11-20 D17); no await without the tag. */
  replyReportBatch = (reply: string, signal: AbortSignal) => resolveWorkshopReplyReportBatch(reply, {
    hasExcerpt: this.host.hasExcerpt(), listing: this.passageSearchHandler.listing(), signal
  }, this.dependencies.session.getExcerpt());

  replyReadAloud = (reply: string, signal: AbortSignal) => resolveWorkshopReplyReadAloud(reply, {
    files: this.dependencies.readAloud?.files, excerpt: () => this.dependencies.session.getExcerpt(), signal
  });
  readAloudCard = (turn: WorkshopTurn) => this.readAloud.card(turn);
  readAloudSettingsChanged(): void { this.readAloud.settingsChanged(); }

  replyDraftEditRun = (reply: string, signal: AbortSignal) => resolveWorkshopReplyDraftEdit(reply, {
    intake: this.dependencies.contextIntakeService, getExcerpt: () => this.dependencies.session.getExcerpt()
  }, signal);

  replyCategorySearch = (reply: string, signal: AbortSignal) => resolveWorkshopReplyCategorySearch(reply, {
    hasExcerpt: this.host.hasExcerpt(), listing: this.passageSearchHandler.listing(), signal
  });

  replyPassageSearch = (reply: string, signal: AbortSignal) => resolveWorkshopReplyPassageSearch(reply, {
    hasExcerpt: this.host.hasExcerpt(), listing: this.passageSearchHandler.listing(), signal
  });

  /** A reply's saved-session link, read through recall before completion (ADR 2026-12-04 D12); no read without the tag. */
  replySavedGoTo = (reply: string, wasSavedDelivered: (ref: string) => boolean, signal: AbortSignal) =>
    resolveWorkshopReplySavedGoTo(reply, { wasSavedDelivered, savedSession: (...read) => this.dependencies.bookmarkBrowser.savedSession(...read) }, signal);

  /** What this window is doing for a passage-search card (ADR 2026-11-20 D19): read when a turn is sent to the webview. */
  runningDraftEdit = (turnId: string) => this.draftEdit.running(turnId);
  runningReportBatch = (turnId: string) => this.reportBatch.running(turnId);

  passageSearchWindowCard = (turnId: string) => this.passageSearchHandler.windowCard(turnId);

  /** Automatic report saving changed: an open Reports tab says so (ADR 2026-12-15 D4b). */
  reportSavingChanged(): void { this.reportBrowserHandler.savingChanged(); }

  /** The room's automatic saves, landed and in flight, for Save and tell me's cap (PR #201 F-04). */
  memoryAutoSavesInRoom(): number {
    return this.projectMemoryHandler.autoSavesInRoom();
  }

  /** True while a file picked for the next message is still being read (PR #271 F-01). */
  messageAttachmentReadsPending(room: number): boolean {
    return this.contextHandler.messageAttachmentReadsPending(room);
  }

  /** What the reads ahead of a send came to: the send waits for them before it collects its attachments. */
  settleMessageAttachmentReads(room: number): ReturnType<WorkshopContextHandler['settleMessageAttachmentReads']> {
    return this.contextHandler.settleMessageAttachmentReads(room);
  }

  /** A send's Selected Text (ADR 2026-11-14 D14): staged inside the send's own mutation, or the whole send is refused. */
  stageSelectedTextForSend(payload: Parameters<WorkshopSelectedTextHandler['stageForSend']>[0]) {
    return this.selectedTextHandler.stageForSend(payload);
  }

  /** The panel's tab became visible or hidden: Selected Text's watch pushes only to a visible tab. */
  setSurfaceVisible(visible: boolean): void {
    this.selectedTextHandler.setVisible(visible);
  }

  isContextRunActive(): boolean {
    return this.contextHandler.isRunning();
  }

  /** The room's run settled: a change to its session file noted during the run is checked now (ADR 2026-12-09 D6). */
  afterRoomRunSettled(): void {
    this.sessionFileSyncHandler.afterRoomRunSettled();
  }

  /** Before a writer-started run stages anything (ADR 2026-12-09 D6): false refuses it, and the caller gives the draft back. */
  /** D6: `true`, or the words a refused run gives the writer (PR #444 Astra P2-1). */
  sessionFileAllowsRun(): true | Promise<true | string> {
    return this.sessionFileSyncHandler.checkBeforeRun();
  }

  cancelContextRun(requestId: string): boolean {
    return this.contextHandler.cancelRun(requestId);
  }

  dispose(): void {
    // Preserve the lifecycle phases: feature work, room listeners, session
    // work, active room run, context work, then the final persistence flush.
    this.gesturePlaygroundHandler.dispose();
    this.creativeVariationsHandler.dispose();
    this.showVsTellHandler.dispose();
    this.lexicalGravityHandler.dispose();
    this.lightboxTileHandler.dispose();
    this.selectedTextHandler.dispose();
    this.imageAttachmentHandler?.dispose();
    this.bookmarkBrowserHandler.dispose();
    this.todoBrowserHandler.dispose();
    this.reactionBrowserHandler.dispose();
    this.reportBrowserHandler.dispose();
    this.memoryDraftHandler.dispose();
    this.sessionDraftHandler.dispose();
    this.draftEdit.dispose();
    this.reportBatch.dispose();
    this.readAloud.dispose();
    this.passageSearchHandler.dispose();
    this.trailerRetryHandler.dispose();
    this.highlightHandler.dispose();
    this.sessionFileSyncHandler.dispose();
    this.host.disposeRoomSubscriptions();
    this.sessionMessageHandler.dispose();
    this.host.disposeActiveRoomRun();
    this.contextHandler.dispose();
    void this.dependencies.sessionPersistence.flush();
  }

  private createMutationRegistrar(
    router: MessageRouter,
    owner: WorkshopMutationRouteOwner
  ): WorkshopMutationRouteRegistrar {
    return (
      messageType: MessageType,
      handler: (message: never) => Promise<void>,
      sessionAction?: WorkshopSessionAction,
      onBlocked?: (reason: string, message: never) => void
    ): void => {
      router.register(messageType, async (message) => {
        const reportBlocked = onBlocked
          ? (reason: string) => onBlocked(reason, message as never)
          : undefined;
        if (this.rejectMutationDuringSessionOperation(owner, sessionAction, reportBlocked,
          messageType === MessageType.WORKSHOP_SEND_MESSAGE || messageType === MessageType.WORKSHOP_COMMIT_WIDGET)) {
          return;
        }
        await handler(message as never);
      });
    };
  }

  private rejectMutationDuringSessionOperation(
    owner: WorkshopMutationRouteOwner,
    sessionAction?: WorkshopSessionAction,
    onBlocked?: (message: string) => void,
    needsEdit = false
  ): boolean {
    const pendingDraft = needsEdit && this.dependencies.sessionPersistence.pendingBranchEdit?.();
    if (!pendingDraft && !this.dependencies.sessionPersistence.isSessionOperationPending()) {
      return false;
    }
    const message = pendingDraft ? 'Wait for the branch draft to finish opening.' :
      'Wait for the current session save or replacement to finish before changing the room.';
    if (onBlocked) {
      onBlocked(message);
    } else if (sessionAction) {
      this.sessionMessageHandler.postActionResult(sessionAction, false, message);
    } else {
      this.host.reportRouteError('workshop', message, undefined, owner);
    }
    return true;
  }
}
