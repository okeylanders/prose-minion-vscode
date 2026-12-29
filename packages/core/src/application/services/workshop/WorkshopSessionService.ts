/**
 * Host-owned Workshop session aggregate facade and lifecycle coordinator.
 *
 * Session collaborators own closed local invariants for passage/scope,
 * participants, turns, todos, widget configs, and standing directives. This
 * root remains their only production caller and keeps the cross-record work:
 * writer-source manifests derive from passages, attachments, and participant
 * lifecycles; active runs coordinate those records with turn completion;
 * context/message attachments couple revisions, event turns, prompt artifacts,
 * and manifests; behavior-transition provenance is deliberately too small to
 * split. Whole-session export, atomic hydration, reset, snapshot, and
 * integrity coordination also stay here. Provider conversation ids never
 * cross the extension/webview boundary.
 */

import type { ReportNotSavedReason } from '@shared/constants/reportNotSavedWords';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { workshopSearchedRows } from '@/application/services/workshop/session/WorkshopSearchedRows';
import {
  ContextSourceEntry,
  type PassageSearchUnsearchedReasons,
  WorkshopChatTarget,
  WorkshopActionableFinding,
  WorkshopConversationBehavior,
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  isWorkshopInteractionMode,
  isWorkshopPersonaExpressionLevel,
  isWorkshopRelationalDepth,
  WorkshopExcerpt,
  workshopExcerptSourcePath,
  workshopExcerptTitle,
  WorkshopMessageAttachmentSnapshot,
  WorkshopImageAttachmentMeta,
  WorkshopPersonaId,
  WorkshopSelectableSessionScope,
  WorkshopSessionScope,
  WorkshopSessionSnapshot,
  WorkshopPinnedModel,
  WorkshopStandingDirectiveFamily,
  WorkshopStandingDirectiveSummary,
  WorkshopToolId,
  WorkshopTodoItem,
  WorkshopTodoClosedBy,
  WorkshopEarlierTurnsPage,
  WorkshopTurn,
  WorkshopReportBatchReceipt,
  WorkshopReadAloudAudio,
  type WorkshopDroppedTrailerFrame,
  type WorkshopTrailerRetryAnswer,
  WorkshopTurnModel,
  WorkshopTurnArtifact,
  WorkshopTurnWidgetCommit,
  WorkshopWidgetConfigSnapshot,
  WorkshopWidgetRecommendation,
  WorkshopMemoryProposal,
  WorkshopEditOffer,
  WorkshopEditOfferAnswer,
  WorkshopEditOfferRequest,
  WorkshopCreateFileProposal,
  WorkshopFileEditProposal,
  WorkshopMemoryHold,
  WorkshopMemoryProposalState,
  WorkshopProjectMemoryReceipt,
  WorkshopProjectMemoryDelivery,
  WorkshopReactionDelivery,
  WorkshopTurnBookmark,
  WorkshopTurnReaction,
  WorkshopTurnReactionAuthor,
  WorkshopTurnReactionSummary
} from '@messages';
import { workshopTurnBilling } from './session/WorkshopInferenceCallRecords';
import type { WorkshopTrailerOutcomes } from '@shared/types/workshopTrailerOutcomes';
import { withWorkshopProjectMemoryDelivery } from '@/application/services/workshop/session/WorkshopProjectMemoryDeliveryRecords';
import { cloneWorkshopReactionDelivery } from '@/application/services/workshop/session/WorkshopReactionDeliveryRecords';
import { cloneWorkshopTrailerOutcomes } from '@/application/services/workshop/session/WorkshopTrailerOutcomeRecords';
import {
  answerWorkshopLocationsProposalOnTurn,
  cloneWorkshopLocationsProposal
} from '@/application/services/workshop/locations/WorkshopLocationsProposalRecords';
import type { WorkshopLocationsGroupAnswer, WorkshopLocationsProposalCard } from '@messages';
import * as categorySearchRecords from './categorySearch/WorkshopCategorySearchRecords';
import type { WorkshopDraftEditResult } from '@shared/types/messages/workshop/draftEditRun';
import { claimDraftEdit, settleDraftEdit, stampDraftEditDelivery } from './draftEdit/WorkshopDraftEditRecords';
import * as passageSearchRecords from '@/application/services/workshop/passageSearch/WorkshopPassageSearchRecords';
import * as todoRows from '@/application/services/workshop/todos/WorkshopTodoStatusRows';
import { isContextPathGroup, TokenUsage } from '@shared/types';
import type { UrlCitation } from '@messages';
import {
  WorkshopAnalysisInputProvenance,
  WorkshopCapabilityPrincipal
} from '@shared/types/workshopCapabilities';
import {
  isWorkshopPersonaId,
  workshopPersonaLabel
} from '@shared/constants/workshopPersonas';
import { isWorkshopToolId, workshopToolLabel } from '@shared/constants/workshopTools';
import { workshopCapabilityFamilyLabel } from '@shared/constants/workshopCapabilityLabels';
import { workshopWidgetArtifactKind } from '@shared/constants/workshopWidgets';
import { workshopMessageAttachmentKind } from '@shared/constants/workshopThreadArtifactKinds';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WorkshopContextDelivery } from '@/application/services/workshop/WorkshopContextDelivery';
import {
  WORKSHOP_ACTIONABLE_FINDING_BOUNDS
} from '@/application/services/workshop/WorkshopActionableFindings';
import {
  isWorkshopPublishableCapabilityEvidence,
  workshopTurnAudience
} from '@/application/services/workshop/WorkshopRoomAudience';
import {
  assertCurrentWorkshopSessionStateV1,
  WorkshopConversationLogicalKey,
  WorkshopRuntimeConversationBindings,
  WorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  validateWorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1Integrity';
import {
  normalizeWorkshopSessionCheckpointForHydration
} from '@/application/services/workshop/WorkshopSessionCheckpointNormalization';
import type { WorkshopStageMessageTextPayload } from '@messages';
import { workshopPastedTextInput } from './WorkshopPastedText';
import { cloneWorkshopImageMeta, sameWorkshopImageMeta } from './WorkshopImageAttachment';
import { sameWorkshopMessageAttachmentSource } from '@/application/services/workshop/WorkshopMessageAttachmentIdentity';
import type {
  WorkshopThreadArtifact,
  WorkshopThreadArtifactFrameInput
} from '@/application/services/workshop/WorkshopThreadArtifactFrame';
import {
  PreparedWorkshopWidgetConfigMutation,
  WorkshopWidgetConfigLedger
} from '@/application/services/workshop/widgets/WorkshopWidgetConfigLedger';
import { WorkshopWidgetConfigInput } from '@/application/services/workshop/widgets/WorkshopWidgetConfigLedger';
import { WORKSHOP_WIDGET_CONFIG_OPERATIONS } from '@/application/services/workshop/widgets/WorkshopWidgetConfigOperations';
import {
  PreparedWorkshopStandingDirectiveMutation,
  PreparedWorkshopStandingDirectiveUpsert,
  WorkshopStandingDirectiveLedger,
  WorkshopStandingDirectiveUpsertInput
} from '@/application/services/workshop/directives/WorkshopStandingDirectiveLedger';
import {
  summarizeWorkshopStandingDirective,
  workshopStandingDirectiveMarkerContent
} from '@/application/services/workshop/directives/WorkshopStandingDirectivePresentation';
import {
  WorkshopTodoLedger
} from '@/application/services/workshop/session/WorkshopTodoLedger';
import {
  WorkshopBookmarkChange,
  WorkshopBookmarkLedger
} from '@/application/services/workshop/session/WorkshopBookmarkLedger';
import {
  WorkshopReactionChange,
  WorkshopReactionIdentity,
  WorkshopReactionLedger,
  WorkshopReactionRefusedError
} from '@/application/services/workshop/session/WorkshopReactionLedger';
import { isWorkshopReactableTurn, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import {
  WorkshopTurnLedger
} from '@/application/services/workshop/session/WorkshopTurnLedger';
import type { WorkshopReactionRefusalReason } from '@/application/services/workshop/session/WorkshopReactionLedger';
import {
  WorkshopPassageScope
} from '@/application/services/workshop/session/WorkshopPassageScope';
import {
  WorkshopParticipantRoster,
  WorkshopParticipantRosterState
} from '@/application/services/workshop/session/WorkshopParticipantRoster';
import {
  WorkshopRetainedHistoryLedger,
  WorkshopRetainedParticipantFacts
} from '@/application/services/workshop/session/WorkshopRetainedHistoryLedger';
import {
  findInconsistentRetainedHistoryMarkKeys,
  hydratedRetainedHistoryMarks,
  WorkshopCommittedRetainedHistory,
  WorkshopHydratedRetainedParticipant,
  WorkshopImportedRetainedHistory,
  WorkshopRetainedHistoryMarkOutcome,
  withoutRetainedHistoryMarkKeys,
  workshopHostHeldContextRevision
} from '@/application/services/workshop/session/WorkshopRetainedHistoryMarks';
import {
  WorkshopCutEvaluation,
  WorkshopRewindCut,
  WorkshopRewindPolicy,
  workshopBubbleCut,
  workshopRewindTurnFacts
} from '@/application/services/workshop/session/WorkshopRewindPolicy';
import { cloneTurnModel } from '@/application/services/workshop/WorkshopTurnModel';
import { cloneWorkshopMemoryProposal } from '@/application/services/workshop/session/WorkshopMemoryProposalRecords';
import {
  assertWorkshopFileEditProposalShape,
  cloneWorkshopFileEditProposal,
  settleWorkshopFileEditProposal,
  settleWorkshopFileEditProposalsOnReopen,
  type WorkshopFileEditSettlement
} from '@/application/services/workshop/session/WorkshopFileEditProposalRecords';
import { cloneWorkshopEditOffer } from '@/application/services/workshop/session/WorkshopEditOfferRecords';
import { workshopMemoryProposalAt } from '@shared/constants/workshopProjectMemoryWrites';
import {
  cloneWorkshopMemoryReceipt,
  workshopMemoryReceiptContent
} from '@/application/services/workshop/session/WorkshopMemoryReceiptRecords';
import { workshopModelsBeforeWindow } from '@shared/workshop/workshopModelSlices';
import {
  workshopEarlierTurnsTake,
  workshopThreadTurnParts,
  type WorkshopEarlierTurnsBounds,
  type WorkshopThreadTurnParts
} from '@/application/services/workshop/session/WorkshopThreadTurnParts';
import {
  attachmentSnapshot,
  cloneAnalysisInputs,
  cloneAttachment,
  cloneAttachmentInput,
  cloneCapabilityDetails,
  cloneFindings,
  cloneMessageAttachment,
  cloneMessageAttachmentInput,
  cloneMessageAttachmentSnapshot,
  cloneSourceEntry,
  cloneThreadArtifact,
  cloneToolWriterSources,
  cloneTurn,
  cloneWidgetRecommendation,
  excerptSnapshot,
  messageAttachmentSnapshot,
  workshopProblemsReadReceipt
} from '@/application/services/workshop/WorkshopSessionRecords';
import type {
  WorkshopActiveRun,
  WorkshopCapabilityArtifactInput,
  WorkshopContextAttachment,
  WorkshopContextAttachmentInput,
  WorkshopContextAttachmentResult,
  WorkshopContextAttachmentUpdateResult,
  WorkshopContextFileRefreshInput,
  WorkshopContextFileRefreshResult,
  WorkshopExcerptInput,
  WorkshopExcerptReplacement,
  WorkshopMessageAttachment,
  WorkshopMessageAttachmentInput,
  WorkshopMessageAttachmentResult,
  WorkshopPendingHostUpdates,
  WorkshopParticipantSubjectStatus,
  WorkshopPersonaGuestJoinStart,
  WorkshopScopeTransition,
  WorkshopSessionHydrationResult,
  WorkshopToolReportCompletion
} from '@/application/services/workshop/WorkshopSessionRecords';
export type {
  WorkshopSessionCheckpointNormalization
} from '@/application/services/workshop/WorkshopSessionCheckpointNormalization';
export {
  WorkshopScopeLockedError,
  workshopParticipantSubjectStatus
} from '@/application/services/workshop/session/WorkshopPassageScope';

export { WORKSHOP_TODO_BOUNDS } from '@/application/services/workshop/WorkshopSessionLimits';

const assertNever = (value: never): never => {
  throw new Error(`Unhandled Workshop capability operation: ${JSON.stringify(value)}`);
};

export const WORKSHOP_SNAPSHOT_TURN_WINDOW = 200;

/**
 * A text note's display label is its first meaningful line (Sprint 13A §6) —
 * the writer's own heading, not a truncated word salad. Leading markdown
 * heading marks are stripped so `# Kayla — running notes` reads as a title.
 */
export function workshopTextNoteLabel(text: string): string {
  const firstLine = text.split('\n').map((line) => line.trim()).find((line) => line.length > 0);
  const label = (firstLine ?? '').replace(/^#{1,6}\s*/, '').trim().slice(0, 38);
  return label.length > 0 ? label : 'Text note';
}

export class WorkshopSessionActiveRunPersistenceError extends Error {
  constructor() {
    super('Cannot persist Workshop session while a run is active');
    this.name = 'WorkshopSessionActiveRunPersistenceError';
  }
}

/**
 * A pure aggregate: no I/O, no vscode, and only an injectable clock.
 *
 * Session state owners expose export/prepare/install/reset. Add a narrower
 * mutation-level prepare/install contract only when a caller must cross
 * provider I/O between those phases; otherwise mutate directly. Every
 * time-dependent collaborator requires an injected clock. Reset preserves a
 * counter when its ids must never recur during this aggregate's lifetime
 * (turns and todos); otherwise it restores the construction-time counter.
 */
/**
 * Process-wide room identity mint. A revision names a room generation; it is
 * never content. Two aggregates, or one aggregate before and after a
 * replacement, can never share a value, so a webview can tell "another room"
 * from "the same room" without comparing excerpt versions that restart at 1.
 */
let roomRevisionCounter = 0;
const mintRoomRevision = (): number => ++roomRevisionCounter;

/** What became of a persona's reaction at its reply's commit (PR #247 L1): the ledger's word, or `no-target`. */
export type WorkshopPersonaReactionOutcome = WorkshopReactionChange | WorkshopReactionRefusalReason | 'no-target';

/** A reply's reaction for `completeRun` (ADR 2026-11-07 D5, R1; PR #247 M1). */
export interface WorkshopReplyReactionCommit {
  /** The reaction the judge kept; absent when every reaction frame was dropped. */
  readonly reaction?: WorkshopReactionId;
  /** Whether reaction frames were all the reply held: no prose, widget, memory or file-edit frame. */
  readonly only: boolean;
  /** The host's line without the reaction, for a reply the host writes whose reaction does not land; absent for prose. */
  readonly unlandedContent?: string;
  /** Hears what became of a kept reaction, for the run's log. */
  readonly outcome?: (outcome: WorkshopPersonaReactionOutcome) => void;
}

export class WorkshopSessionService {
  /** Pinned/shelved passage and immutable-before-memory scope state machine. */
  private readonly passageScope: WorkshopPassageScope;
  private contextAttachments: WorkshopContextAttachment[] = [];
  private contextRevision = 0;
  /** Changes whenever this aggregate becomes a different room (reset or import). */
  private roomRevision = mintRoomRevision();
  private pendingContextRevision?: number;
  private readonly contextDelivery = new WorkshopContextDelivery();
  private attachmentCounter = 0;
  private pendingMessageAttachments: WorkshopMessageAttachment[] = [];
  /** Told (after the change, on a microtask) whenever the pending list may have changed. */
  private readonly pendingMessageAttachmentListeners = new Set<() => void>();
  /** Monotonic `ta-N` mint — never reused within a session (surgery address). */
  private threadArtifactCounter = 0;
  /**
   * Prompt-bearing bodies for committed room artifacts. Turns expose only
   * display-safe refs to the webview; participant catch-up resolves those refs
   * here and delivers each body once through that participant's room offset.
   */
  private threadArtifacts: WorkshopThreadArtifact[] = [];
  /** Session-owned widget config lifecycle; the aggregate remains its only caller. */
  private readonly widgetConfigLedger: WorkshopWidgetConfigLedger;
  /** Passage-scoped prose directives, closed to one active entry per family. */
  private readonly standingDirectiveLedger: WorkshopStandingDirectiveLedger;
  /**
   * Writer-origin manifest rows per retained participant (Phase 7): pins
   * stamped at delivery (stale-marked on revision), tool/guest rows stamped
   * at sidecar adoption, message attachments stamped at ship time. Standing
   * attachments for the HOST are derived live at collect time — the host
   * receives list changes via update frames, so the live list is what it
   * carries; tools snapshot the list at adoption because retained sidecars
   * never receive later changes.
   */
  private hostWriterSources: ContextSourceEntry[] = [];
  /** The one pin revision still live in the host manifest, if any. */
  private activeHostPin?: ContextSourceEntry;
  private toolWriterSources: Partial<Record<WorkshopToolId, ContextSourceEntry[]>> = {};
  private guestWriterSources = new Map<WorkshopPersonaId, ContextSourceEntry[]>();
  /** Shared room history; the aggregate constructs and interprets every turn. */
  private readonly turnLedger: WorkshopTurnLedger;
  private activeRun?: WorkshopActiveRun;
  /** Retained participants, room offsets, and composer routing. */
  private readonly participantRoster: WorkshopParticipantRoster;
  /** Writer-promoted tasks; staleness is derived from passage version at read time. */
  private readonly todoLedger: WorkshopTodoLedger;
  /** The writer's bookmarks; presentation only, never in a prompt (ADR 2026-11-03 D5). */
  private readonly bookmarkLedger: WorkshopBookmarkLedger;
  /** Message reactions; no change to one starts a model call (ADR 2026-11-07 D2, D4). */
  private readonly reactionLedger: WorkshopReactionLedger;
  /** Where each retained history stood at each commit (ADR 2026-09-30 §3). */
  private readonly retainedHistory: WorkshopRetainedHistoryLedger;
  private pinnedModel?: WorkshopPinnedModel;
  private behavior: WorkshopConversationBehavior;
  /** System-prompt behavior that governed the latest committed persona reply. */
  private lastCommittedPersonaBehavior?: Pick<
    WorkshopConversationBehavior,
    'interactionMode' | 'expressionLevel' | 'relationalDepth'
  >;

  constructor(
    private readonly now: () => number = Date.now,
    initialBehavior: WorkshopConversationBehavior = DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
  ) {
    this.behavior = { ...initialBehavior };
    this.widgetConfigLedger = new WorkshopWidgetConfigLedger(
      this.now,
      WORKSHOP_WIDGET_CONFIG_OPERATIONS
    );
    this.standingDirectiveLedger = new WorkshopStandingDirectiveLedger(this.now);
    this.todoLedger = new WorkshopTodoLedger(this.now);
    this.bookmarkLedger = new WorkshopBookmarkLedger(this.now);
    this.reactionLedger = new WorkshopReactionLedger(this.now);
    this.turnLedger = new WorkshopTurnLedger(this.now);
    this.retainedHistory = new WorkshopRetainedHistoryLedger(
      (turnId) => this.turnLedger.position(turnId)
    );
    this.passageScope = new WorkshopPassageScope(this.now);
    this.participantRoster = new WorkshopParticipantRoster();
  }

  getConversationBehavior(): WorkshopConversationBehavior {
    return { ...this.behavior };
  }

  getPinnedModel(): WorkshopPinnedModel | undefined {
    return this.pinnedModel && { ...this.pinnedModel };
  }

  setPinnedModel(pin: WorkshopPinnedModel | undefined): void {
    this.pinnedModel = pin && { ...pin };
  }

  /**
   * Commit one complete writer-owned behavior object. Prompt replacement, run
   * guards, and IPC validation remain application-layer concerns; the pure
   * aggregate owns only the accepted room state and per-turn provenance.
   */
  setConversationBehavior(behavior: WorkshopConversationBehavior): WorkshopConversationBehavior {
    this.behavior = { ...behavior };
    return this.getConversationBehavior();
  }

  /** Current metadata for a persona call that has no visible writer turn (tool synthesis). */
  getPersonaBehaviorMetadata(): Pick<WorkshopTurn, 'behavior' | 'behaviorTransition'> {
    return this.currentPersonaBehaviorMetadata();
  }

  /** Append one trusted, host-authored temporal boundary to the visible ledger. */
  recordSessionMarker(kind: 'start' | 'resume', content: string): WorkshopTurn {
    if (!content.trim()) {
      throw new Error('Workshop session marker content cannot be blank');
    }
    const turn: WorkshopTurn = {
      id: this.nextTurnId('system'),
      role: 'system',
      kind: 'divider',
      participant: 'session',
      artifact: kind === 'start' ? 'session_start' : 'session_resume',
      excerptVersion: this.getExcerptVersion(),
      content,
      timestamp: this.now()
    };
    this.turnLedger.append(turn);
    return cloneTurn(turn);
  }

  getScope(): WorkshopSessionScope {
    return this.passageScope.getScope();
  }

  getShelvedExcerpt(): WorkshopExcerpt | undefined {
    return this.passageScope.getShelvedExcerpt();
  }

  /**
   * True once any participant holds or has held a conversation — the host, a
   * tool sidecar, or a persona guest. This is the scope lock
   * (ADR 2026-07-25).
   *
   * Deliberately NOT "does the room have any turn". Every session records a
   * `session_start` marker before the writer does anything, and a resumed
   * session records `session_resume`, so a turn-based lock would fire the
   * instant a session was created and strand the writer on the path chooser
   * with no way to choose. Ledger events append to `turns` and never touch
   * `participants`, so no temporal frame can move this. A disposed guest stays
   * in the participant map as a tombstone, preserving the lock after its
   * provider conversation is discarded. Host/tool degradation is different:
   * a failed runtime rebind leaves no retained model memory, so those missing
   * live bindings do not lock; the persistence coordinator logs that loss.
   */
  hasRoomMemory(): boolean {
    return this.participantRoster.hasRoomMemory();
  }

  /**
   * Choose the session path, or change it while the room has no memory yet
   * (ADR 2026-07-25, superseding Sprint 13A §4).
   *
   * Because no participant has been prompted, a change here is invisible to
   * everyone: there is nothing to withdraw, nothing to re-deliver, and no
   * divider to record, since no one experienced the transition. `open` shelves
   * a pinned passage rather than deleting it; `excerpt` takes it back.
   */
  setSessionScope(scope: WorkshopSelectableSessionScope): WorkshopScopeTransition {
    return this.passageScope.setSessionScope(scope, this.hasRoomMemory());
  }

  /** Take the set-aside passage back off the shelf, before the room has a memory. */
  repinShelvedExcerpt(): WorkshopScopeTransition {
    return this.passageScope.repinShelvedExcerpt(this.hasRoomMemory());
  }

  /**
   * The excerpt version the retained host was actually HANDED — `undefined`
   * when it has never been given a passage.
   *
   * What the host holds is its OWN fact and cannot be read off `this.excerpt`:
   * shelving empties the pin slot while the host's transcript still carries
   * the passage, and a pin can sit queued for delivery that never shipped. The
   * writer-origin pin rows are the delivery record — superseded rows are kept
   * (dimmed, Phase 7) and still name what was sent.
   */
  private hostDeliveredExcerptVersion(): number | undefined {
    for (let index = this.hostWriterSources.length - 1; index >= 0; index -= 1) {
      const entry = this.hostWriterSources[index];
      if (entry.kind === 'pin' && entry.excerptVersion !== undefined) {
        return entry.excerptVersion;
      }
    }
    return undefined;
  }

  setExcerpt(input: WorkshopExcerptInput): WorkshopExcerpt {
    return this.passageScope.setExcerpt(input);
  }

  /** Repair file provenance without creating a writer-visible passage revision. */
  refreshExcerptFileSource(
    expectedVersion: number,
    source: Extract<WorkshopExcerpt['source'], { kind: 'file' }>
  ): boolean {
    return this.passageScope.refreshExcerptFileSource(expectedVersion, source);
  }

  /** Replace working text, preserve host memory, and retire stale tool sidecars. */
  replaceExcerpt(input: WorkshopExcerptInput): WorkshopExcerptReplacement {
    const passageReplacement = this.passageScope.replaceExcerpt(
      input,
      this.hasRoomMemory()
    );
    const excerpt = passageReplacement.excerpt;
    if (!passageReplacement.replaced) {
      this.queueExcerptDelivery();
      return {
        excerpt,
        disposedConversationIds: [],
        retiredSidecarCount: 0,
        replacementCount: passageReplacement.replacementCount
      };
    }

    const retired = this.participantRoster.retireToolSidecars();
    const conversationIds = retired.map(sidecar => sidecar.conversationId);
    // Retired conversations take their marks with them; a later run of the
    // same tool adopts a fresh conversation under the same key.
    retired.forEach((sidecar) => this.retainedHistory.pruneKey(`tool:${sidecar.toolId}`));
    // Retired sidecars take their manifests with them (Phase 7).
    this.toolWriterSources = {};
    this.queueExcerptDelivery();

    const retiredLabels = retired.map(sidecar => workshopToolLabel(sidecar.toolId)).sort();
    const source = workshopExcerptSourcePath(excerpt.source) ?? 'Pasted excerpt';
    const retiredText = retiredLabels.length > 0 ? retiredLabels.join(', ') : 'none';
    // A displaced shelf is NAMED here: the shelf is one slot with no history,
    // so this pin is the last moment that passage exists anywhere.
    const dividerTurn = this.recordExcerptRevision(
      `Excerpt v${excerpt.version} pinned · ${source} · retired: ${retiredText}` +
      (passageReplacement.discardedShelvedExcerpt
        ? ` · set-aside “${excerptLabel(passageReplacement.discardedShelvedExcerpt)}” ` +
          `v${passageReplacement.discardedShelvedExcerpt.version} discarded`
        : '')
    );
    return {
      excerpt,
      disposedConversationIds: conversationIds,
      dividerTurn,
      retiredSidecarCount: retired.length,
      replacementCount: passageReplacement.replacementCount,
      discardedShelvedExcerpt: passageReplacement.discardedShelvedExcerpt
    };
  }

  /**
   * Queue the retained host's excerpt delta frame.
   *
   * Under the scope lock every surviving delivery is a REVISION of a passage
   * the host already holds: an open conversation can never adopt one, and a
   * re-pin can only happen before any host exists. `hostDeliveredExcerptVersion`
   * is what makes that claim checkable rather than assumed — it is the honest
   * answer to "what does the host actually have," and the one guard against
   * queueing a revision to a host that was never handed the original.
   */
  private queueExcerptDelivery(): void {
    this.passageScope.queueExcerptDelivery(
      this.hasHostConversation(),
      this.hostDeliveredExcerptVersion()
    );
  }

  /** Append the visible "excerpt vN pinned" boundary for a passage revision. */
  private recordExcerptRevision(content: string): WorkshopTurn {
    const turn: WorkshopTurn = {
      id: this.nextTurnId('system'),
      role: 'system',
      kind: 'divider',
      participant: 'session',
      artifact: 'excerpt_revision',
      excerptVersion: this.getExcerptVersion(),
      content,
      timestamp: this.now()
    };
    this.turnLedger.append(turn);
    return cloneTurn(turn);
  }

  getExcerpt(): WorkshopExcerpt | undefined {
    return this.passageScope.getExcerpt();
  }

  /**
   * The current excerpt revision. Deliberately readable independently of
   * `getExcerpt()`: shelving a passage leaves the version standing, and
   * capability artifacts correlate on the version, not on the text.
   */
  getExcerptVersion(): number {
    return this.passageScope.getExcerptVersion();
  }

  getContextAttachments(): WorkshopContextAttachment[] {
    return this.contextAttachments.map(cloneAttachment);
  }

  contextWordsUsed(): number {
    return this.contextAttachments.reduce((total, attachment) => total + attachment.words, 0);
  }

  /**
   * Attach validated content to the ordered list (Sprint 12). The aggregate
   * owns the invariants: one word budget across all attachments, and a
   * duplicate guard on the canonical source for file attachments. Mid-session
   * changes surface as a visible event turn — never a silent prompt mutation.
   */
  addContextAttachment(input: WorkshopContextAttachmentInput): WorkshopContextAttachmentResult {
    const remainingWords = PROMPT_BUDGETS.contextAttachments.words - this.contextWordsUsed();
    const duplicates = (existing: WorkshopContextAttachment): boolean => {
      if (input.kind !== 'file') {
        return false;
      }
      if (input.sourceUri !== undefined && existing.sourceUri === input.sourceUri) {
        return true;
      }
      return input.configuredResource !== undefined &&
        existing.configuredResource?.group === input.configuredResource.group &&
        existing.configuredResource?.path === input.configuredResource.path;
    };
    if (this.contextAttachments.some(duplicates)) {
      return { ok: false, reason: 'duplicate', remainingWords };
    }
    if (input.words > remainingWords) {
      return { ok: false, reason: 'over-budget', remainingWords };
    }
    this.attachmentCounter += 1;
    const attachment: WorkshopContextAttachment = {
      ...cloneAttachmentInput(input),
      id: `ctx-${this.attachmentCounter}`,
      addedAt: this.now()
    };
    this.contextAttachments.push(attachment);
    const eventTurn = this.recordContextChange(
      `Added context: ${attachment.label} · ${attachment.words.toLocaleString('en-US')} words`
    );
    return { ok: true, attachment: cloneAttachment(attachment), eventTurn };
  }

  /** One attachment by id, content included — host-side callers only. */
  getContextAttachment(id: string): WorkshopContextAttachment | undefined {
    const attachment = this.contextAttachments.find((candidate) => candidate.id === id);
    return attachment ? cloneAttachment(attachment) : undefined;
  }

  /**
   * Replace one text attachment's body from the shared Edit/Preview sheet.
   * File attachments always remain source-backed, regardless of whether the
   * writer or the Context wizard added them.
   */
  updateContextAttachmentText(
    id: string,
    text: string,
    words: number
  ): WorkshopContextAttachmentUpdateResult {
    const attachment = this.contextAttachments.find((candidate) => candidate.id === id);
    if (!attachment) {
      return { ok: false, reason: 'unknown', remainingWords: 0 };
    }
    const editable = attachment.kind === 'text';
    if (!editable) {
      return { ok: false, reason: 'not-editable', remainingWords: 0 };
    }
    // Budget headroom excludes the attachment being replaced — an edit that
    // shrinks a note must never be refused for exceeding a cap it is under.
    const remainingWords = PROMPT_BUDGETS.contextAttachments.words
      - (this.contextWordsUsed() - attachment.words);
    if (words > remainingWords) {
      return { ok: false, reason: 'over-budget', remainingWords };
    }
    attachment.content = text;
    attachment.words = words;
    if (attachment.kind === 'text') {
      attachment.label = workshopTextNoteLabel(text);
    }
    const eventTurn = this.recordContextChange(
      `Edited context: ${attachment.label} · ${words.toLocaleString('en-US')} words`
    );
    return { ok: true, attachment: cloneAttachment(attachment), eventTurn };
  }

  /**
   * Atomically replace the stored bodies of file-backed context attachments.
   * The caller has already re-read and bounded each source; this aggregate
   * preserves attachment identity and re-checks the shared budget before it
   * makes any prompt-bearing mutation visible to a retained conversation.
   */
  refreshContextFileAttachments(
    inputs: readonly WorkshopContextFileRefreshInput[],
    eventContent?: string
  ): WorkshopContextFileRefreshResult {
    const replacements = new Map(inputs.map((input) => [input.id, input]));
    for (const input of inputs) {
      const attachment = this.contextAttachments.find((candidate) => candidate.id === input.id);
      if (!attachment) {
        return { ok: false, reason: 'unknown' };
      }
      if (attachment.kind !== 'file') {
        return { ok: false, reason: 'not-file' };
      }
    }

    const refreshedWords = this.contextAttachments.reduce((total, attachment) => {
      return total + (replacements.get(attachment.id)?.words ?? attachment.words);
    }, 0);
    if (refreshedWords > PROMPT_BUDGETS.contextAttachments.words) {
      return { ok: false, reason: 'over-budget' };
    }

    const refreshed: WorkshopContextAttachment[] = [];
    for (const attachment of this.contextAttachments) {
      const input = replacements.get(attachment.id);
      if (!input) {
        continue;
      }
      attachment.content = input.content;
      attachment.words = input.words;
      attachment.truncation = input.truncation ? { ...input.truncation } : undefined;
      attachment.sourceUri = input.sourceUri;
      attachment.relativePath = input.relativePath;
      attachment.configuredResource = input.configuredResource
        ? { ...input.configuredResource }
        : undefined;
      if (input.seeded) {
        attachment.seeded = true;
      }
      refreshed.push(cloneAttachment(attachment));
    }
    const eventTurn = this.recordContextChange(eventContent);
    return { ok: true, refreshed, eventTurn };
  }

  /** Record a file-refresh warning without claiming the prompt changed. */
  recordContextRefreshNotice(content: string): WorkshopTurn | undefined {
    return this.recordContextEvent(content);
  }

  private hasMessages(): boolean {
    return this.turnLedger.some(turn => turn.kind !== 'divider');
  }

  /** Check the whole ledger and clear standing context in one synchronous room mutation. */
  removeAllContextAttachments(roomRevision: number, contextRevision: number): number | 'room-changed' | 'has-messages' | 'context-changed' {
    if (this.roomRevision !== roomRevision) {
      return 'room-changed';
    }
    if (this.hasMessages()) {
      return 'has-messages';
    }
    if (contextRevision !== this.contextRevision) {
      return 'context-changed';
    }
    const removed = this.contextAttachments.length;
    if (removed > 0) {
      this.contextAttachments = [];
      this.recordContextChange();
    }
    return removed;
  }

  removeContextAttachment(id: string): { removed?: WorkshopContextAttachment; eventTurn?: WorkshopTurn } {
    const index = this.contextAttachments.findIndex((attachment) => attachment.id === id);
    if (index === -1) {
      return {};
    }
    const [removed] = this.contextAttachments.splice(index, 1);
    const eventTurn = this.recordContextChange(`Removed context: ${removed.label}`);
    return { removed: cloneAttachment(removed), eventTurn };
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Message attachments (Phase 6B) — staged thread-artifacts for the NEXT
  // composer message. No event turns: the message turn itself is the visible
  // artifact, and nothing here mutates any retained prompt until send.
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Stage validated content for the next composer message. Per-message item
   * cap and a duplicate guard on the canonical source; word bounding
   * (head-slice + truncation provenance) happens at read time in the handler.
   */
  addMessageAttachment(input: WorkshopMessageAttachmentInput): WorkshopMessageAttachmentResult {
    // Duplicate outranks the cap: "already attached" is the actionable error
    // even when the list is also full. A Lightbox tile is its board and tile
    // ids, whatever its source key (PR #151 F-01).
    if (this.pendingMessageAttachments.some((existing) => sameWorkshopMessageAttachmentSource(input, existing))) {
      return { ok: false, reason: 'duplicate' };
    }
    if (this.pendingMessageAttachments.length >= PROMPT_BUDGETS.workshopThreadArtifacts.itemsPerMessage) {
      return { ok: false, reason: 'limit' };
    }
    this.threadArtifactCounter += 1;
    const attachment: WorkshopMessageAttachment = {
      ...cloneMessageAttachmentInput(input),
      id: `ta-${this.threadArtifactCounter}`
    };
    this.pendingMessageAttachments.push(attachment);
    this.announcePendingMessageAttachments();
    return { ok: true, attachment: cloneMessageAttachment(attachment) };
  }

  applyPendingPastedText(request: WorkshopStageMessageTextPayload):
    { ok: true; attachmentId: string; text?: string } | { ok: false; reason: string } {
    if (this.readRoomRevision() !== request.roomRevision) {
      return { ok: false, reason: 'The Workshop room changed. Paste into the current room.' };
    }
    if (this.activeRun && request.action !== 'read') {
      return { ok: false, reason: 'Wait for the current reply before changing pasted text.' };
    }
    if (request.action === 'stage' || request.action === 'update') {
      if (typeof request.text !== 'string' || !request.text.length) {
        return { ok: false, reason: 'Paste or enter some text first.' };
      }
      if (request.action === 'stage') {
        if (request.text.length < PROMPT_BUDGETS.workshopPastedText.thresholdCharacters) {
          return { ok: false, reason: 'This paste is short enough for the message itself.' };
        }
        const staged = this.addMessageAttachment(workshopPastedTextInput(request.text));
        return staged.ok ? { ok: true, attachmentId: staged.attachment.id } : { ok: false, reason: 'The attachment tray is full.' };
      }
    }
    const index = this.pendingMessageAttachments.findIndex((item) => item.id === request.attachmentId && item.pastedText !== undefined);
    const item = this.pendingMessageAttachments[index];
    if (!item) {
      return { ok: false, reason: 'That pasted text is no longer in the tray.' };
    }
    if (request.action === 'update') {
      this.pendingMessageAttachments[index] = { id: item.id, ...workshopPastedTextInput(request.text) };
      this.announcePendingMessageAttachments();
    } else if (request.action === 'remove' || request.action === 'take') {
      this.removePendingMessageAttachmentAt(index);
    }
    return { ok: true, attachmentId: item.id, ...(request.action === 'read' || request.action === 'take' ? { text: item.content } : {}) };
  }

  removeMessageAttachment(id: string): WorkshopMessageAttachment | undefined {
    // Pasted text is removed only by a room-bound request, including Take.
    const index = this.pendingMessageAttachments.findIndex((attachment) => attachment.id === id && !attachment.pastedText);
    if (index === -1) {
      return undefined;
    }
    return this.removePendingMessageAttachmentAt(index);
  }

  private removePendingMessageAttachmentAt(index: number): WorkshopMessageAttachment {
    const [removed] = this.pendingMessageAttachments.splice(index, 1);
    this.announcePendingMessageAttachments();
    return cloneMessageAttachment(removed);
  }

  /**
   * Hear when the pending list may have changed: staged, removed, sent, or a
   * different room (reset, open, rewind, branch). Read it again with
   * `collectMessageAttachments()`. Listeners run on a microtask after the
   * change, never inside it, and a listener that throws is ignored (the
   * Lightbox's tray, Slice 4). Returns the unsubscribe closure.
   */
  addPendingMessageAttachmentsListener(listener: () => void): () => void {
    this.pendingMessageAttachmentListeners.add(listener);
    return () => {
      this.pendingMessageAttachmentListeners.delete(listener);
    };
  }

  private announcePendingMessageAttachments(): void {
    if (this.pendingMessageAttachmentListeners.size === 0) {
      return;
    }
    queueMicrotask(() => {
      for (const listener of Array.from(this.pendingMessageAttachmentListeners)) {
        try {
          listener();
        } catch {
          // A listener's failure is its own; the session never depends on one.
        }
      }
    });
  }

  hasPendingMessageAttachments(): boolean {
    return this.pendingMessageAttachments.length > 0;
  }

  /** Pure read for send assembly — nothing is consumed until the turn succeeds. */
  collectMessageAttachments(): WorkshopMessageAttachment[] {
    return this.pendingMessageAttachments.map(cloneMessageAttachment);
  }

  /**
   * Publish the exact artifacts that rode a successful persona-directed room
   * turn. Direct tool messages are private and may never enter this ledger.
   */
  recordRoomThreadArtifacts(
    turnId: string,
    artifacts: readonly WorkshopThreadArtifactFrameInput[]
  ): void {
    if (artifacts.length === 0) {
      return;
    }
    const turn = this.turnLedger.find(turnId);
    if (!turn) {
      throw new Error(`Cannot publish thread artifacts for unknown turn ${turnId}`);
    }
    if (workshopTurnAudience(turn).kind !== 'room') {
      throw new Error(`Cannot publish room thread artifacts for private turn ${turnId}`);
    }
    const threadWidgetCommit = turn.widgetCommit?.rail === 'thread-artifact'
      ? turn.widgetCommit
      : undefined;
    const referencedIds = new Set([
      ...(turn.messageAttachments ?? []).map((attachment) => attachment.id),
      ...(threadWidgetCommit ? [threadWidgetCommit.artifactId] : [])
    ]);
    const suppliedIds = new Set<string>();
    for (const artifact of artifacts) {
      if (!referencedIds.has(artifact.id)) {
        throw new Error(
          `Thread artifact ${artifact.id} is not referenced by room turn ${turnId}`
        );
      }
      if (
        suppliedIds.has(artifact.id)
        || this.threadArtifacts.some((existing) => existing.id === artifact.id)
      ) {
        throw new Error(`Duplicate committed Workshop thread artifact ${artifact.id}`);
      }
      suppliedIds.add(artifact.id);
      const widgetReference = threadWidgetCommit?.artifactId === artifact.id;
      if (widgetReference && turn.messageAttachments?.some((candidate) => candidate.id === artifact.id)) {
        throw new Error(
          `Thread artifact ${artifact.id} is referenced both as a message attachment and as a widget artifact on ${turnId}`
        );
      }
      if (
        widgetReference
        && artifact.kind !== workshopWidgetArtifactKind(threadWidgetCommit.widgetId)
      ) {
        throw new Error(
          `Thread artifact ${artifact.id} does not match its widget reference on ${turnId}`
        );
      }
      // A message attachment's kind follows from its own shape (a Lightbox tile's, Slice 4); a file has none.
      const attachment = widgetReference
        ? undefined
        : turn.messageAttachments?.find((candidate) => candidate.id === artifact.id);
      if (attachment && artifact.kind !== workshopMessageAttachmentKind(attachment)) {
        throw new Error(
          `Message attachment ${artifact.id} carries the wrong attachment kind on ${turnId}`
        );
      }
      // An image artifact names the picture its reference names, and nothing else carries one (ADR 2026-12-09 D6).
      if ((attachment?.image !== undefined || artifact.image !== undefined)
        && !(attachment?.image && artifact.image && sameWorkshopImageMeta(attachment.image, artifact.image) && artifact.content === '')) {
        throw new Error(
          `Image attachment ${artifact.id} does not match its reference on ${turnId}`
        );
      }
    }
    if (suppliedIds.size !== referencedIds.size) {
      const missingIds = [...referencedIds].filter((id) => !suppliedIds.has(id));
      throw new Error(
        `Room turn ${turnId} is missing thread artifact bodies: ${missingIds.join(', ')}`
      );
    }
    this.threadArtifacts.push(
      ...artifacts.map((artifact) => cloneThreadArtifact({ ...artifact, turnId }))
    );
  }

  pendingSentAttachmentTurnId(): string | undefined {
    return this.activeRun?.artifact === 'persona_message' ? this.activeRun.writerTurnId : undefined;
  }

  /** One writer-visible body, only from the successful room turn that actually published it. */
  readSentMessageAttachment(turnId: string, artifactId: string):
    { attachment: WorkshopMessageAttachmentSnapshot; content: string } | { error: string } {
    const turn = this.turnLedger.find(turnId);
    const ref = turn?.messageAttachments?.find(attachment => attachment.id === artifactId);
    if (!turn || turn.role !== 'user' || turn.kind !== 'message' || turn.participant !== 'writer' || !ref
      || (turn.widgetCommit?.rail === 'thread-artifact' && turn.widgetCommit.artifactId === artifactId)) {
      return { error: 'That attachment is no longer on this message.' } as const;
    }
    if (workshopTurnAudience(turn).kind !== 'room') {
      return { error: 'This was a private instrument message. Its attachment text was not kept in the room.' } as const;
    }
    if (ref.image) {
      // An image has no text to show; its viewer reads the stored file (ADR 2026-12-09 D10).
      return { error: 'That attachment is an image.' } as const;
    }
    const body = this.threadArtifacts.find(item => item.turnId === turnId && item.id === artifactId);
    if (!body || body.kind !== workshopMessageAttachmentKind(ref)) {
      return { error: 'No sent copy is available for this message.' } as const;
    }
    return { attachment: cloneMessageAttachmentSnapshot(ref), content: body.content } as const;
  }

  /** Every image this room was sent, oldest first, by artifact (ADR 2026-12-09 P15: the request's byte bound counts newest first). */
  readRoomImageArtifacts(): Array<{ artifactId: string; image: WorkshopImageAttachmentMeta }> {
    return this.threadArtifacts.flatMap((artifact) => artifact.kind === 'image' && artifact.image
      ? [{ artifactId: artifact.id, image: cloneWorkshopImageMeta(artifact.image) }]
      : []);
  }

  /** Host-private artifact projection for room catch-up and guest join only. */
  getRoomThreadArtifactsForTurn(turnId: string): WorkshopThreadArtifact[] {
    return this.threadArtifacts
      .filter((artifact) => artifact.turnId === turnId)
      .map(cloneThreadArtifact);
  }

  /**
   * Keep the participant's "In context" manifest honest when room catch-up or
   * a cold join delivers artifacts originally addressed to somebody else.
   */
  recordRoomThreadArtifactDeliveries(
    deliveredTurnIds: readonly string[],
    reader: WorkshopCapabilityPrincipal
  ): void {
    const deliveredTurns = new Set(deliveredTurnIds);
    const current = (() => {
      if (reader.kind === 'host') {
        return this.hostWriterSources;
      }
      const guestSources = this.guestWriterSources.get(reader.personaId);
      if (!guestSources) {
        throw new Error(
          `Cannot record artifact delivery for non-live Workshop guest ${reader.personaId}`
        );
      }
      return guestSources;
    })();
    const alreadyRecorded = new Set(
      current.flatMap((entry) => entry.artifactId ? [entry.artifactId] : [])
    );
    const entries = this.threadArtifacts
      .filter(
        (artifact) =>
          deliveredTurns.has(artifact.turnId)
          && !alreadyRecorded.has(artifact.id)
      )
      .map((artifact): ContextSourceEntry => ({
        kind: 'message-attachment',
        origin: 'writer',
        label: artifact.name,
        sizeChars: artifact.content.length,
        isEstimate: true,
        artifactId: artifact.id,
        deliveredAt: this.now()
      }));
    current.push(...entries);
  }

  /**
   * Clear exactly the attachments a successful send actually shipped
   * (mirrors commitPendingHostUpdates): a failed or cancelled turn retains
   * them, so the pills survive and a retry ships the same artifacts. The
   * shipped artifacts are stamped into the receiving participant's
   * writer-origin manifest (Phase 7) before leaving the pending list.
   */
  commitMessageAttachments(
    shippedIds: readonly string[],
    target: WorkshopChatTarget = { kind: 'host' }
  ): void {
    const shipped = new Set(shippedIds);
    const entries = this.pendingMessageAttachments
      .filter((attachment) => shipped.has(attachment.id))
      .map((attachment): ContextSourceEntry => ({
        kind: 'message-attachment',
        origin: 'writer',
        label: attachment.label,
        configuredResource: attachment.configuredResource ? { ...attachment.configuredResource } : undefined,
        sizeChars: attachment.content.length,
        isEstimate: true,
        artifactId: attachment.id,
        deliveredAt: this.now()
      }));
    if (entries.length > 0) {
      if (target.kind === 'tool') {
        this.toolWriterSources[target.toolId] = [
          ...(this.toolWriterSources[target.toolId] ?? []),
          ...entries
        ];
      } else if (target.kind === 'personaGuest') {
        this.guestWriterSources.set(target.personaId, [
          ...(this.guestWriterSources.get(target.personaId) ?? []),
          ...entries
        ]);
      } else {
        this.hostWriterSources.push(...entries);
      }
    }
    const before = this.pendingMessageAttachments.length;
    this.pendingMessageAttachments = this.pendingMessageAttachments.filter(
      (attachment) => !shipped.has(attachment.id)
    );
    if (this.pendingMessageAttachments.length !== before) {
      this.announcePendingMessageAttachments();
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Conversation Widgets (ADR 2026-07-22). The commit is one atomic host
  // route: it mints from the SAME `ta-N` counter as message attachments (ids
  // stay globally unique for tombstone surgery) but never enters the pending
  // list — the Phase 6B doctrine reserves that list for explicit composer
  // sends, and a persisted pending entry would orphan on a failed commit.
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Persist a widget authoring Draft under a fresh `wc-N` id. Created before
   * the send so the visible turn can reference it; a config whose commit
   * never landed is the durable retry token, not garbage.
   */
  createWidgetConfig(
    input: WorkshopWidgetConfigInput & { clonedFromConfigId?: string }
  ): WorkshopWidgetConfigSnapshot {
    return this.widgetConfigLedger.create(input);
  }

  prepareWidgetConfigCreation(
    input: WorkshopWidgetConfigInput & { clonedFromConfigId?: string }
  ) {
    return this.widgetConfigLedger.prepareCreation(input);
  }

  prepareWidgetConfigRevision(
    configId: string,
    input: WorkshopWidgetConfigInput
  ) {
    return this.widgetConfigLedger.prepareRevision(configId, input);
  }

  installPreparedWidgetConfigRevision(
    prepared: ReturnType<WorkshopWidgetConfigLedger['prepareRevision']>
  ): WorkshopWidgetConfigSnapshot {
    return this.widgetConfigLedger.installPreparedRevision(prepared);
  }

  getWidgetConfig(id: string): WorkshopWidgetConfigSnapshot | undefined {
    return this.widgetConfigLedger.get(id);
  }

  /** Stamp the landed commit's turn/artifact identities onto its config. */
  recordWidgetCommit(configId: string, linkage: { turnId: string; artifactId: string }): void {
    this.widgetConfigLedger.recordCommit(configId, linkage);
  }

  getStandingDirective(family: WorkshopStandingDirectiveFamily) {
    return this.standingDirectiveLedger.get(family);
  }

  getStandingDirectives() {
    return this.standingDirectiveLedger.list();
  }

  prepareStandingDirectiveUpsert(
    input: WorkshopStandingDirectiveUpsertInput
  ): PreparedWorkshopStandingDirectiveUpsert {
    return this.standingDirectiveLedger.prepareUpsert(input);
  }

  prepareStandingDirectiveRemoval(
    family: WorkshopStandingDirectiveFamily
  ): PreparedWorkshopStandingDirectiveMutation | undefined {
    return this.standingDirectiveLedger.prepareRemoval(family);
  }

  /**
   * Commit a prompt-replaced standing mutation as one room marker. The marker
   * and linked configs are resolved before either prepared ledger is installed.
   */
  commitStandingDirectiveMutation(
    prepared: PreparedWorkshopStandingDirectiveMutation,
    preparedConfig?: PreparedWorkshopWidgetConfigMutation
  ): WorkshopTurn {
    const previousDirective = this.standingDirectiveLedger.get(prepared.directive.family);
    const previousConfig = previousDirective
      ? this.widgetConfigLedger.get(previousDirective.widgetConfigId)
      : undefined;
    const directive = prepared.directive;
    const currentConfig = prepared.action === 'removed'
      ? previousConfig
      : preparedConfig?.config ?? this.widgetConfigLedger.get(directive.widgetConfigId);
    const markerContent = workshopStandingDirectiveMarkerContent(
      prepared.action,
      directive,
      previousConfig,
      currentConfig
    );
    if (preparedConfig) {
      this.widgetConfigLedger.installPreparedMutation(preparedConfig);
    }
    this.standingDirectiveLedger.installPreparedState(prepared.state);
    const turn: WorkshopTurn = {
      id: this.nextTurnId('system'),
      role: 'system',
      kind: 'divider',
      participant: 'session',
      artifact: 'standing_directive_change',
      excerptVersion: this.getExcerptVersion(),
      content: markerContent,
      timestamp: this.now(),
      widgetCommit: {
        widgetId: directive.widgetId,
        widgetConfigId: directive.widgetConfigId,
        rail: 'standing',
        directiveId: directive.id,
        revision: directive.revision
      },
      standingDirectiveChange: {
        action: prepared.action,
        family: directive.family,
        widgetId: directive.widgetId,
        directiveId: directive.id,
        widgetConfigId: directive.widgetConfigId,
        revision: directive.revision
      }
    };
    this.turnLedger.append(turn);
    this.widgetConfigLedger.recordCommit(directive.widgetConfigId, {
      turnId: turn.id,
      directiveId: directive.id
    });
    return cloneTurn(turn);
  }

  /**
   * Mint a thread-artifact id for a widget commit from the shared monotonic
   * counter. Deliberately NOT staged: the widget commit route holds the id
   * synchronously from mint to ship, so nothing can interleave.
   */
  mintWidgetArtifactId(): string {
    this.threadArtifactCounter += 1;
    return `ta-${this.threadArtifactCounter}`;
  }

  /**
   * Stamp a shipped widget artifact into the receiving participant's
   * writer-origin manifest — the same accounting commitMessageAttachments
   * performs for composer attachments, minus the pending list.
   */
  recordWidgetArtifactDelivery(
    artifactId: string,
    label: string,
    sizeChars: number,
    target: WorkshopChatTarget = { kind: 'host' }
  ): void {
    const entry: ContextSourceEntry = {
      kind: 'message-attachment',
      origin: 'writer',
      label,
      sizeChars,
      isEstimate: true,
      artifactId,
      deliveredAt: this.now()
    };
    if (target.kind === 'tool') {
      this.toolWriterSources[target.toolId] = [
        ...(this.toolWriterSources[target.toolId] ?? []),
        entry
      ];
    } else if (target.kind === 'personaGuest') {
      this.guestWriterSources.set(target.personaId, [
        ...(this.guestWriterSources.get(target.personaId) ?? []),
        entry
      ]);
    } else {
      this.hostWriterSources.push(entry);
    }
  }

  /** Bump the revision, queue host delivery, and mint the visible event turn mid-session. */
  private recordContextChange(content?: string): WorkshopTurn | undefined {
    this.contextRevision += 1;
    if (!this.hasHostConversation() && this.activeRun?.target !== 'host') {
      return undefined;
    }
    this.pendingContextRevision = this.contextRevision;
    return content === undefined ? undefined : this.recordContextEvent(content);
  }

  /** Mint a visible context event without changing the context revision. */
  private recordContextEvent(content: string): WorkshopTurn | undefined {
    if (!this.hasHostConversation() && this.activeRun?.target !== 'host') {
      return undefined;
    }
    const eventTurn: WorkshopTurn = {
      id: this.nextTurnId('system'),
      role: 'system',
      kind: 'divider',
      participant: 'session',
      artifact: 'context_change',
      excerptVersion: this.getExcerptVersion(),
      content,
      timestamp: this.now()
    };
    this.turnLedger.append(eventTurn);
    return cloneTurn(eventTurn);
  }

  collectPendingHostUpdates(): WorkshopPendingHostUpdates | undefined {
    const excerpt = this.passageScope.collectPendingExcerptDelivery();
    const contextAttachments = this.pendingContextRevision !== undefined
      ? this.contextDelivery.prepare(this.pendingContextRevision, this.getContextAttachments())
      : undefined;
    return excerpt || contextAttachments
      ? { excerpt, contextAttachments }
      : undefined;
  }

  /** Capture the exact initial envelope before provider I/O, including an empty working set. */
  prepareInitialHostContextDelivery(): NonNullable<WorkshopPendingHostUpdates['contextAttachments']> {
    return this.contextDelivery.prepare(this.contextRevision, this.getContextAttachments(), true);
  }

  /** One capture seam for host chat and tool synthesis, before their provider I/O. */
  prepareHostUpdatesForDelivery(conversationId?: string): WorkshopPendingHostUpdates | undefined {
    const pending = this.collectPendingHostUpdates();
    return conversationId ? pending : {
      ...pending,
      contextAttachments: this.prepareInitialHostContextDelivery()
    };
  }

  /** Clear pending generations covered by the successful delivery, leaving newer edits queued. */
  commitPendingHostUpdates(delivered: WorkshopPendingHostUpdates): void {
    if (
      delivered.excerpt
      && this.passageScope.commitPendingExcerptDelivery(delivered.excerpt.version)
    ) {
      // The revision frame actually reached the host: only the one live pin
      // can change state. Earlier rows were made stale at their own revision.
      const pin = this.pinEntry();
      if (pin) {
        this.appendHostPin(pin);
      }
    }
    if (delivered.contextAttachments) {
      this.contextDelivery.acknowledge(delivered.contextAttachments.baseline);
      if (this.pendingContextRevision !== undefined
        && delivered.contextAttachments.revision >= this.pendingContextRevision) {
        this.pendingContextRevision = undefined;
      }
    }
  }

  /**
   * The active participant's writer-origin manifest rows (Phase 7).
   * Display-safe clones only.
   */
  collectWriterSources(target: WorkshopChatTarget): ContextSourceEntry[] {
    if (target.kind === 'tool') {
      return (this.toolWriterSources[target.toolId] ?? []).map(cloneSourceEntry);
    }
    if (target.kind === 'personaGuest') {
      return (this.guestWriterSources.get(target.personaId) ?? []).map(cloneSourceEntry);
    }
    return [
      ...this.hostWriterSources.map(cloneSourceEntry),
      ...this.contextAttachments.map((attachment) => this.attachmentEntry(attachment))
    ];
  }

  /** One captured pin as a manifest row; current pin by default. */
  private pinEntry(excerpt = this.getExcerpt()): ContextSourceEntry | undefined {
    if (!excerpt) {
      return undefined;
    }
    const source = excerpt.source;
    return {
      kind: 'pin',
      origin: 'writer',
      label: workshopExcerptSourcePath(source) ?? 'Pasted excerpt',
      configuredResource: source.kind !== 'manual' && source.configuredResource
        ? { ...source.configuredResource }
        : undefined,
      sizeChars: excerpt.text.length,
      isEstimate: true,
      excerptVersion: excerpt.version,
      deliveredAt: excerpt.pinnedAt
    };
  }

  /**
   * Add the next delivered host pin without revisiting historical revisions.
   * Superseded rows remain for Phase 7's dimmed-history display.
   */
  private appendHostPin(pin: ContextSourceEntry): void {
    if (this.activeHostPin) {
      this.activeHostPin.stale = true;
    }
    this.hostWriterSources.push(pin);
    this.activeHostPin = pin;
  }

  private attachmentEntry(attachment: WorkshopContextAttachment): ContextSourceEntry {
    return {
      kind: 'attachment',
      origin: 'writer',
      label: attachment.label,
      configuredResource: attachment.configuredResource ? { ...attachment.configuredResource } : undefined,
      sizeChars: attachment.content.length,
      isEstimate: true,
      deliveredAt: attachment.addedAt
    };
  }

  getSelectedPersonaId(): WorkshopPersonaId {
    return this.participantRoster.getSelectedPersonaId();
  }

  hasHostConversation(): boolean {
    return this.participantRoster.hasHostConversation();
  }

  hasPersonaConversation(): boolean {
    return this.participantRoster.hasPersonaConversation();
  }

  getHostConversationId(): string | undefined {
    return this.participantRoster.getHostConversationId();
  }

  getChatTarget(): WorkshopChatTarget {
    return this.participantRoster.getChatTarget();
  }

  getToolSidecarConversationId(toolId: WorkshopToolId): string | undefined {
    return this.participantRoster.getToolSidecarConversationId(toolId);
  }

  isLiveToolReport(toolId: WorkshopToolId, reportTurnId: string): boolean {
    return this.participantRoster.isLiveToolReport(toolId, reportTurnId);
  }

  isLivePersonaGuest(personaId: WorkshopPersonaId): boolean {
    return this.participantRoster.isLivePersonaGuest(personaId);
  }

  getPersonaGuestConversationId(personaId: WorkshopPersonaId): string | undefined {
    return this.participantRoster.getPersonaGuestConversationId(personaId);
  }

  /**
   * Narrow aggregate port for WorkshopRoomDeliveryService. The aggregate
   * exposes durable facts; projection and acknowledgement policy stay in the
   * injected delivery collaborator.
   */
  readRoomDeliveryState(reader: WorkshopCapabilityPrincipal): {
    turns: WorkshopTurn[];
    lastSeenRoomTurnId?: string;
  } {
    const lastSeenRoomTurnId = this.participantRoster.readRoomDeliveryOffset(reader);
    return {
      turns: this.turnLedger.all(),
      lastSeenRoomTurnId
    };
  }

  /**
   * Full defensive ledger read: a new participant's snapshot, and the
   * transcript export, which must include turns outside the snapshot window.
   */
  readRoomLedger(): WorkshopTurn[] {
    return this.turnLedger.all();
  }

  readRoomTurn(turnId: string): WorkshopTurn | undefined {
    return this.turnLedger.find(turnId);
  }

  /** The rewind listener keeps drawn sets belonging to surviving replies, including offscreen turns. */
  readHighlightTurnIds(): ReadonlySet<string> {
    return new Set(this.turnLedger.project((turn) => turn.highlights ? turn.id : undefined)
      .filter((id): id is string => id !== undefined));
  }

  /** Scan the whole ledger, including offscreen replies. The caller authorizes each source on this host. */
  readHighlightPromptCandidates(): { turnId: string; source: { sourceUri: string; relativePath: string }; count: number }[] {
    return this.turnLedger.project(turn => {
      const record = turn.highlights;
      return record && !record.suppressRestorePrompt
        ? { turnId: turn.id, source: { ...record.source }, count: record.set.places.length }
        : undefined;
    }).filter(candidate => candidate !== undefined);
  }

  /** A restore dialog affects only the exact set IDs it offered, in the same opening of the room. */
  suppressHighlightPrompts(roomRevision: number, turnIds: readonly string[]): boolean {
    if (roomRevision !== this.roomRevision) {
      return false;
    }
    let changed = false;
    for (const id of new Set(turnIds)) {
      this.turnLedger.update(id, turn => {
        if (turn.highlights && !turn.highlights.suppressRestorePrompt) {
          turn.highlights.suppressRestorePrompt = true;
          changed = true;
        }
      });
    }
    return changed;
  }

  /** The panel closed: even a reader returning before the final flush must drop its result. */
  invalidatePendingRoomReads(): void {
    this.roomRevision = mintRoomRevision();
  }

  /** This room generation's identity, as the snapshot's `roomRevision` gives it. */
  readRoomRevision(): number {
    return this.roomRevision;
  }

  /**
   * Compare-and-set the durable room offset after the delivery collaborator
   * has proved an exact contiguous receipt.
   */
  advanceRoomDeliveryOffset(
    reader: WorkshopCapabilityPrincipal,
    expectedOffset: string | undefined,
    deliveredThroughTurnId: string
  ): void {
    const readerLabel = reader.kind === 'host'
      ? 'host'
      : `guest:${reader.personaId}`;
    if (!this.turnLedger.contains(deliveredThroughTurnId)) {
      throw new Error(
        `Cannot advance Workshop room offset for ${readerLabel} to unknown turn ` +
        `${deliveredThroughTurnId} (expected offset=${expectedOffset ?? '<start>'})`
      );
    }
    this.participantRoster.advanceDeliveryOffset(
      reader,
      expectedOffset,
      deliveredThroughTurnId
    );
  }

  /** Validate a user invitation before the provider conversation is created. */
  validatePersonaGuestInvitation(personaId: WorkshopPersonaId): void {
    this.participantRoster.validatePersonaGuestInvitation(personaId);
  }

  /** Adopt a successful fresh guest conversation at the join snapshot's head. */
  adoptPersonaGuest(
    personaId: WorkshopPersonaId,
    conversationId: string,
    deliveredWriterSources: readonly ContextSourceEntry[]
  ): void {
    const roomHead = this.turnLedger.head()?.id;
    this.participantRoster.adoptPersonaGuest(personaId, conversationId, roomHead);
    // A re-invited guest reuses its key; no mark from an earlier membership
    // may describe the fresh conversation.
    this.retainedHistory.pruneKey(`guest:${personaId}`);
    // Never re-read live room state here: adoption follows an awaited provider
    // call, so only the join-time snapshot can truthfully describe what shipped.
    this.guestWriterSources.set(
      personaId,
      deliveredWriterSources.map(cloneSourceEntry)
    );
  }

  /** Dispose one guest while preserving its historical thread attribution. */
  dismissPersonaGuest(personaId: WorkshopPersonaId): string | undefined {
    const dismissal = this.participantRoster.dismissPersonaGuest(personaId);
    if (!dismissal) {
      return undefined;
    }
    this.guestWriterSources.delete(personaId);
    this.retainedHistory.pruneKey(`guest:${personaId}`);
    if (this.activeRun?.target === 'personaGuest' && this.activeRun.guestPersonaId === personaId) {
      this.activeRun = undefined;
    }
    return dismissal.conversationId;
  }

  isPersonaSelectionLocked(): boolean {
    return this.participantRoster.isPersonaSelectionLocked(this.activeRun !== undefined);
  }

  /** A selected host can change only before its first run or conversation. */
  selectPersona(personaId: WorkshopPersonaId): void {
    this.participantRoster.selectPersona(personaId, this.activeRun !== undefined);
  }

  /** Host target is always valid; sidecar targets must name a live participant. */
  setChatTarget(target: WorkshopChatTarget): boolean {
    return this.participantRoster.setChatTarget(target);
  }

  /** Start a fresh isolated tool sidecar run; the permanent host is untouched. */
  beginToolRun(toolId: WorkshopToolId, requestId: string): WorkshopTurn {
    this.passageScope.chooseExcerptScopeIfUnchosen();
    this.participantRoster.selectToolForRun(toolId);
    const turn: WorkshopTurn = {
      id: this.nextTurnId('user'),
      role: 'user',
      kind: 'tool_run',
      participant: 'writer',
      artifact: 'tool_request',
      toolId,
      toolLabel: workshopToolLabel(toolId),
      content: `Run **${workshopToolLabel(toolId)}** on the pinned excerpt.`,
      timestamp: this.now(),
      excerptVersion: this.getExcerptVersion()
    };
    this.turnLedger.append(turn);
    this.activeRun = {
      requestId,
      kind: 'tool_run',
      artifact: 'tool_report',
      phase: 'tool_report',
      target: 'tool',
      toolId,
      writerTurnId: turn.id,
      excerptVersion: this.getExcerptVersion()
    };
    return cloneTurn(turn);
  }

  /**
   * Atomically append the verbatim report and adopt/replace its retained
   * sidecar. A stale completion cannot mutate either the thread or registry.
   *
   * With no `conversationId` the run returned no report, and `content` is the
   * host's line for it: the turn is marked `noMessage`, and the tool's
   * earlier sidecar, if any, is left as it was (ADR 2026-07-10, addendum
   * 2026-12-22b T9).
   */
  completeToolReport(
    requestId: string,
    content: string,
    conversationId: string | undefined,
    usage?: TokenUsage,
    truncated?: boolean,
    actionableFindings: WorkshopActionableFinding[] = [],
    analysisInputs?: {
      excerpt: WorkshopAnalysisInputProvenance;
      context: WorkshopAnalysisInputProvenance;
    },
    model?: WorkshopTurnModel,
    serviceTiers?: WorkshopTurn['serviceTiers'],
    inferenceCalls?: WorkshopTurn['inferenceCalls']
  ): WorkshopToolReportCompletion | undefined {
    const active = this.activeRun;
    if (
      active?.requestId !== requestId ||
      active.phase !== 'tool_report' ||
      active.target !== 'tool' ||
      !active.toolId
    ) {
      return undefined;
    }

    this.activeRun = undefined;
    const turnId = this.nextTurnId('assistant');
    const turn: WorkshopTurn = {
      id: turnId,
      role: 'assistant',
      kind: 'tool_run',
      participant: 'tool',
      artifact: 'tool_report',
      toolId: active.toolId,
      toolLabel: workshopToolLabel(active.toolId),
      reportTurnId: turnId,
      content,
      timestamp: this.now(),
      usage: usage ? { ...usage } : undefined,
      truncated: truncated || undefined,
      model: model ? cloneTurnModel(model) : undefined,
      ...workshopTurnBilling(serviceTiers, inferenceCalls),
      analysisInputs: analysisInputs ? cloneAnalysisInputs(analysisInputs) : undefined,
      excerptVersion: active.excerptVersion,
      actionableFindings: actionableFindings.length > 0
        ? cloneFindings(actionableFindings)
        : undefined,
      ...(conversationId === undefined && { noMessage: true as const })
    };

    const replacedConversationId = conversationId === undefined
      ? undefined
      : this.adoptToolSidecar(active.toolId, conversationId, turnId);
    this.turnLedger.append(turn);

    return {
      turn: cloneTurn(turn),
      replacedConversationId
    };
  }

  /**
   * Append completed nested capability evidence without replacing the active
   * run. Capability artifacts are transcript evidence only and can never
   * adopt a direct-tool sidecar. A reset/preemption refuses the late artifact
   * atomically.
   *
   * Sprint 13C: the invoking principal (host or persona guest) must match the
   * run that is actually active. This is an EVIDENCE-ADMISSION gate, not
   * authorization (PR #89 review #8): the capability call has already fully
   * executed by the time this runs — the real privilege boundary is the
   * closed request catalog. `invokedBy` is caller-supplied; today every mint
   * site builds it from the same locals that set `activeRun`, and this guard
   * exists so a future mis-wired site drops evidence loudly (callers log
   * `describeCapabilityArtifactRefusal`) instead of misattributing it.
   */
  recordCapabilityArtifact(
    candidate: WorkshopCapabilityArtifactInput
  ): WorkshopToolReportCompletion | undefined {
    if (this.capabilityArtifactRefusal(candidate)) {
      return undefined;
    }
    const input = candidate.details.operation === 'problems.read' ? workshopProblemsReadReceipt(candidate) : candidate;
    const isAnalysis = input.details.operation === 'analysis.run';
    const turnId = this.nextTurnId('assistant');
    const artifact: WorkshopTurnArtifact = (() => {
      switch (input.details.operation) {
        case 'analysis.run': return 'tool_report';
        case 'dictionary.lookup': return 'dictionary_lookup';
        case 'dictionary.full-entry': return 'dictionary_full_entry';
        case 'dictionary.history': return 'dictionary_history';
        case 'dictionary.entry': return 'dictionary_entry';
        case 'reports.catalog': return 'reports_catalog';
        case 'reports.read': return 'reports_read';
        case 'resource.catalog': return 'resource_catalog';
        case 'resource.search': return 'resource_search';
        case 'resource.read': return 'resource_read';
        case 'transcript.catalog': return 'transcript_catalog';
        case 'transcript.search': return 'transcript_search';
        case 'transcript.read': return 'transcript_read';
        case 'transcript.todos': return 'transcript_todos';
        case 'transcript.bookmarks': return 'transcript_bookmarks';
        case 'transcript.reactions': return 'transcript_reactions';
        case 'transcript.tabs': return 'transcript_tabs';
        case 'memory.catalog': return 'memory_catalog';
        case 'memory.search': return 'memory_search';
        case 'memory.read': return 'memory_read';
        case 'lens.catalog': return 'lens_catalog';
        case 'lens.read': return 'lens_read';
        case 'help.search': return 'help_search';
        case 'help.read': return 'help_read';
        case 'history.log': return 'history_log';
        case 'history.diff': return 'history_diff';
        case 'locations.current': return 'locations_current';
        case 'locations.folders': return 'locations_folders';
        case 'locations.check': return 'locations_check';
        case 'problems.read': return 'problems_read';
        case 'measure.stats': return 'measure_stats';
        case 'measure.flags': return 'measure_flags';
        case 'measure.frequency': return 'measure_frequency';
        case 'measure.search': return 'measure_search';
        case 'measure.cadence': return 'measure_cadence';
        default: return assertNever(input.details.operation);
      }
    })();
    const turn: WorkshopTurn = {
      id: turnId,
      role: 'assistant',
      kind: 'tool_run',
      participant: 'tool',
      artifact,
      toolId: isAnalysis ? input.toolId : undefined,
      toolLabel: workshopCapabilityFamilyLabel(
        input.details.operation,
        isAnalysis && input.toolId ? workshopToolLabel(input.toolId) : undefined
      ),
      capability: cloneCapabilityDetails(input.details),
      content: input.result.content ?? input.result.error ?? 'No capability result was returned.',
      timestamp: this.now(),
      usage: input.result.usage ? { ...input.result.usage } : undefined,
      truncated: input.truncated || undefined,
      model: input.model ? cloneTurnModel(input.model) : undefined,
      excerptVersion: input.excerptVersion,
      actionableFindings: input.actionableFindings && input.actionableFindings.length > 0
        ? cloneFindings(input.actionableFindings)
        : undefined
    };

    this.turnLedger.append(turn);
    this.activeRun!.capabilityTurnIds = [
      ...(this.activeRun!.capabilityTurnIds ?? []),
      turn.id
    ];
    return { turn: cloneTurn(turn) };
  }

  /**
   * Why `recordCapabilityArtifact` would refuse this artifact, for caller
   * logging (PR #89 review #6): a benign late arrival and a principal-wiring
   * bug must not produce byte-identical log lines. Returns undefined when the
   * artifact would be accepted.
   */
  describeCapabilityArtifactRefusal(
    input: Pick<WorkshopCapabilityArtifactInput, 'requestId' | 'excerptVersion'> & { details: { invokedBy: WorkshopCapabilityPrincipal } }
  ): string | undefined {
    return this.capabilityArtifactRefusal(input);
  }

  private capabilityArtifactRefusal(
    input: Pick<WorkshopCapabilityArtifactInput, 'requestId' | 'excerptVersion'> & { details: { invokedBy: WorkshopCapabilityPrincipal } }
  ): string | undefined {
    const active = this.activeRun;
    if (!active) {
      return 'no-active-run';
    }
    if (active.requestId !== input.requestId) {
      return `request-mismatch (artifact=${input.requestId}, active=${active.requestId})`;
    }
    const principal = input.details.invokedBy;
    const principalLabel = principal.kind === 'host' ? 'host' : `personaGuest:${principal.personaId}`;
    const activeLabel = active.target === 'personaGuest' && active.guestPersonaId
      ? `personaGuest:${active.guestPersonaId}`
      : active.target;
    const principalMatchesRun = principal.kind === 'host'
      ? active.target === 'host'
      : active.target === 'personaGuest' && active.guestPersonaId === principal.personaId;
    if (!principalMatchesRun) {
      return `principal-mismatch (artifact=${principalLabel}, active=${activeLabel})`;
    }
    if (active.excerptVersion !== input.excerptVersion) {
      return `stale-excerpt-version (artifact=${input.excerptVersion}, active=${active.excerptVersion})`;
    }
    return undefined;
  }

  /** Begin the host-only synthesis phase correlated to a visible report. */
  beginPersonaSynthesis(requestId: string, reportTurnId: string): void {
    const report = this.turnLedger.find(reportTurnId);
    if (!report || report.artifact !== 'tool_report') {
      throw new Error(`Cannot synthesize unknown Workshop report ${reportTurnId}`);
    }
    const behaviorMetadata = this.currentPersonaBehaviorMetadata();
    this.activeRun = {
      requestId,
      kind: 'tool_run',
      artifact: 'persona_synthesis',
      phase: 'persona_synthesis',
      target: 'host',
      toolId: report.toolId,
      reportTurnId,
      excerptVersion: report.excerptVersion,
      ...behaviorMetadata
    };
  }

  /** Begin a normal message to the selected permanent persona host. */
  beginPersonaMessage(
    requestId: string,
    displayText: string,
    messageAttachments?: readonly WorkshopMessageAttachmentSnapshot[],
    widgetCommit?: WorkshopTurnWidgetCommit,
    editOfferRequest?: WorkshopEditOfferRequest
  ): WorkshopTurn {
    this.requireParticipantSubject();
    return this.beginMessage(
      requestId,
      displayText,
      'host',
      undefined,
      undefined,
      messageAttachments,
      widgetCommit,
      editOfferRequest
    );
  }

  /** Begin a message to a live guest; guests never receive host capabilities. */
  beginPersonaGuestMessage(
    personaId: WorkshopPersonaId,
    requestId: string,
    displayText: string,
    messageAttachments?: readonly WorkshopMessageAttachmentSnapshot[],
    widgetCommit?: WorkshopTurnWidgetCommit,
    editOfferRequest?: WorkshopEditOfferRequest
  ): WorkshopTurn {
    this.requireParticipantSubject();
    if (!this.isLivePersonaGuest(personaId)) {
      throw new Error(`Cannot message Workshop guest ${workshopPersonaLabel(personaId)} without a live sidecar`);
    }
    return this.beginMessage(
      requestId,
      displayText,
      'personaGuest',
      undefined,
      personaId,
      messageAttachments,
      widgetCommit,
      editOfferRequest
    );
  }

  /** Begin the first invitation turn before the provider conversation exists. */
  beginPersonaGuestJoin(
    personaId: WorkshopPersonaId,
    requestId: string,
    displayText: string
  ): WorkshopPersonaGuestJoinStart {
    this.requireParticipantSubject();
    this.validatePersonaGuestInvitation(personaId);
    const excerpt = this.getExcerpt();
    const contextAttachments = this.getContextAttachments();
    const turn = this.beginMessage(
      requestId,
      displayText,
      'personaGuest',
      undefined,
      personaId
    );
    const pin = this.pinEntry(excerpt);
    this.activeRun!.guestJoinWriterSources = [
      ...(pin ? [pin] : []),
      ...contextAttachments.map((attachment) => this.attachmentEntry(attachment))
    ];
    return { turn, excerpt, contextAttachments };
  }

  /** Begin a direct follow-up to a retained tool sidecar. */
  beginDirectToolMessage(
    toolId: WorkshopToolId,
    requestId: string,
    displayText: string,
    messageAttachments?: readonly WorkshopMessageAttachmentSnapshot[]
  ): WorkshopTurn {
    if (!this.participantRoster.hasToolSidecar(toolId)) {
      throw new Error(`Cannot message Workshop tool ${toolId} without a retained sidecar`);
    }
    return this.beginMessage(requestId, displayText, 'tool', toolId, undefined, messageAttachments);
  }

  /** Finish an active host or direct-tool message/synthesis. */
  completeRun(
    requestId: string,
    content: string,
    usage?: TokenUsage,
    truncated?: boolean,
    conversationId?: string,
    actionableFindings: WorkshopActionableFinding[] = [],
    citations?: UrlCitation[],
    widgetRecommendation?: WorkshopWidgetRecommendation,
    model?: WorkshopTurnModel,
    memoryProposals: readonly WorkshopMemoryProposal[] = [],
    fileEditProposals: readonly WorkshopFileEditProposal[] = [],
    editOffers: readonly WorkshopEditOffer[] = [],
    editOfferAnswer?: WorkshopEditOfferAnswer,
    reaction?: WorkshopReplyReactionCommit,
    trailerOutcomes?: WorkshopTrailerOutcomes,
    todoStatus?: todoRows.WorkshopReplyTodoStatusCommit,
    locationsProposal?: WorkshopLocationsProposalCard,
    passageSearch?: passageSearchRecords.WorkshopPassageSearchReplyCommit,
    highlights?: WorkshopTurn['highlights'],
    serviceTiers?: WorkshopTurn['serviceTiers'],
    inferenceCalls?: WorkshopTurn['inferenceCalls'],
    replyPartStarts?: readonly number[],
    categorySearch?: categorySearchRecords.WorkshopCategorySearchReplyCommit,
    goToTurn?: WorkshopTurn['goToTurn'],
    goToSavedSession?: WorkshopTurn['goToSavedSession'],
    draftEditRun?: WorkshopTurn['draftEditRun'],
    reportBatch?: WorkshopTurn['reportBatch'],
    readAloudRequest?: WorkshopTurn['readAloudRequest'],
    goToOpenTab?: WorkshopTurn['goToOpenTab']
  ): WorkshopTurn | undefined {
    if (this.activeRun?.requestId !== requestId) {
      return undefined;
    }
    const reactionTarget = reaction?.reaction ? this.personaReplyReactionTarget(requestId) : undefined;

    const active = this.activeRun;
    const isHost = active.target === 'host';
    const isGuest = active.target === 'personaGuest';
    const toolReportTurnId = active.toolId
      ? this.participantRoster.getToolSidecarLatestReportTurnId(active.toolId)
      : undefined;
    const hostPersonaId = this.getSelectedPersonaId();
    const turn: WorkshopTurn = {
      id: this.nextTurnId('assistant'),
      role: 'assistant',
      kind: active.kind,
      participant: isHost ? 'host' : isGuest ? 'guest' : 'tool',
      artifact: active.artifact,
      toolId: !isHost && !isGuest ? active.toolId : undefined,
      toolLabel: !isHost && !isGuest && active.toolId ? workshopToolLabel(active.toolId) : undefined,
      personaId: isHost
        ? hostPersonaId
        : isGuest
          ? active.guestPersonaId
          : undefined,
      personaLabel: isHost
        ? workshopPersonaLabel(hostPersonaId)
        : isGuest && active.guestPersonaId
          ? workshopPersonaLabel(active.guestPersonaId)
          : undefined,
      reportTurnId: active.reportTurnId ?? toolReportTurnId,
      content,
      ...((isHost || isGuest) && replyPartStarts?.length && { replyPartStarts: [...replyPartStarts] }),
      timestamp: this.now(),
      usage: usage ? { ...usage } : undefined,
      citations: citations?.map((citation) => ({ ...citation })),
      truncated: truncated || undefined,
      model: model ? cloneTurnModel(model) : undefined,
      ...workshopTurnBilling(serviceTiers, inferenceCalls),
      excerptVersion: active.excerptVersion,
      actionableFindings: (isHost || isGuest) && actionableFindings.length > 0
        ? cloneFindings(actionableFindings)
        : undefined,
      behavior: (isHost || isGuest) && active.behavior
        ? { ...active.behavior }
        : undefined,
      // Persona-only decoration: tool reports never carry recommendation chips.
      widgetRecommendation: (isHost || isGuest) && widgetRecommendation
        ? cloneWidgetRecommendation(widgetRecommendation)
        : undefined,
      // Memory cards belong to a persona's reply (ADR 2026-11-04 D6; never an empty list).
      memoryProposals: (isHost || isGuest) && memoryProposals.length > 0
        ? memoryProposals.map(cloneWorkshopMemoryProposal)
        : undefined,
      // File-edit cards too (ADR 2026-11-05 D8; never an empty list).
      fileEditProposals: (isHost || isGuest) && fileEditProposals.length > 0
        ? fileEditProposals.map(cloneWorkshopFileEditProposal)
        : undefined,
      // What the reply offers as edits (ADR 2026-11-10 D2; never an empty list).
      editOffers: (isHost || isGuest) && editOffers.length > 0 ? editOffers.map(cloneWorkshopEditOffer) : undefined,
      // The answer to a press names the reply and kind it answers (ADR 2026-11-10 D3).
      ...((isHost || isGuest) && editOfferAnswer ? { editOfferAnswer: { ...editOfferAnswer } } : {})
    };

    if (highlights && (isHost || isGuest) && active.artifact === 'persona_message') {
      turn.highlights = highlights;
    }

    if (isHost && conversationId) {
      if (this.getHostConversationId() !== conversationId) {
        // Marks describe one conversation: binding another restarts them.
        this.retainedHistory.pruneKey('host');
      }
      if (!this.hasHostConversation()) {
        // First host adoption: the initial envelope delivered the current
        // pin — stamp it as the host's first writer-origin manifest row.
        const pin = this.pinEntry();
        if (pin) {
          this.appendHostPin(pin);
        }
      }
      this.participantRoster.setHostConversationId(conversationId);
    }
    if (isGuest && active.guestPersonaId && conversationId) {
      if (!this.isLivePersonaGuest(active.guestPersonaId)) {
        if (!active.guestJoinWriterSources) {
          throw new Error(
            `Cannot adopt Workshop guest ${workshopPersonaLabel(active.guestPersonaId)} ` +
            'without a join-time writer-source snapshot'
          );
        }
        this.adoptPersonaGuest(
          active.guestPersonaId,
          conversationId,
          active.guestJoinWriterSources
        );
      }
      if (this.isLivePersonaGuest(active.guestPersonaId)) {
        if (this.getPersonaGuestConversationId(active.guestPersonaId) !== conversationId) {
          this.retainedHistory.pruneKey(`guest:${active.guestPersonaId}`);
        }
        this.participantRoster.setPersonaGuestConversationId(
          active.guestPersonaId,
          conversationId
        );
      }
    }
    // What project memory the run's message delivered rides the reply that
    // received it, so any cut that removes the delivery removes its record,
    // a synthesis's included (ADR 2026-11-04 D14; PR #198 F-01).
    if ((isHost || isGuest) && active.projectMemoryDelivery) {
      turn.projectMemoryDelivery = withWorkshopProjectMemoryDelivery(undefined, active.projectMemoryDelivery);
    }
    // Reactions too (ADR 2026-11-07 D6): a reply that never commits records nothing, so they arrive again.
    if ((isHost || isGuest) && active.reactionDelivery) {
      turn.reactionDelivery = [cloneWorkshopReactionDelivery(active.reactionDelivery)];
    }
    // What became of the reply's trailers rides the reply too (ADR 2026-11-17 D13): host-only, written once.
    if ((isHost || isGuest) && trailerOutcomes) {
      turn.trailerOutcomes = cloneWorkshopTrailerOutcomes(trailerOutcomes);
    }
    // A persona's context-paths card commits with the reply (ADR 2026-11-19 D27); Apply is the writer's.
    if ((isHost || isGuest) && locationsProposal) {
      turn.locationsProposal = cloneWorkshopLocationsProposal(locationsProposal);
    }
    // A passage-search card, and a delivery's receipt, ride the reply's own commit (ADR 2026-11-20 D17, D19a).
    if ((isHost || isGuest) && goToTurn) {
      turn.goToTurn = { ref: goToTurn.ref };
    }
    // A saved session's link (ADR 2026-12-04 D12): ids only, never a title.
    if ((isHost || isGuest) && goToSavedSession) {
      turn.goToSavedSession = { sessionId: goToSavedSession.sessionId, ...(goToSavedSession.turnId ? { turnId: goToSavedSession.turnId } : {}) };
    }
    // An unsaved tab's link (ADR 2026-10-05, amendment 2026-12-29 T6): ids only, never its name.
    if ((isHost || isGuest) && goToOpenTab) {
      turn.goToOpenTab = { sessionId: goToOpenTab.sessionId, ...(goToOpenTab.turnId ? { turnId: goToOpenTab.turnId } : {}) };
    }
    categorySearchRecords.stampWorkshopCategorySearchOnReply(turn, isHost || isGuest, categorySearch);
    if ((isHost || isGuest) && reportBatch) { turn.reportBatch = reportBatch; }
    if ((isHost || isGuest) && readAloudRequest) { turn.readAloudRequest = readAloudRequest; }
    if ((isHost || isGuest) && draftEditRun) {
      turn.draftEditRun = draftEditRun;
    }
    passageSearchRecords.stampWorkshopPassageSearchOnReply(turn, isHost || isGuest, passageSearch);
    // A persona's to-do changes land in this one commit; its receipt rides the reply (ADR 2026-11-19 D5, D8).
    todoRows.commitWorkshopReplyTodoStatusOnReply(isHost || isGuest, todoStatus, turn, (id, status, closedBy) => this.setTodoStatus(id, status, closedBy));
    // The persona's own reaction (ADR 2026-11-07 D5) rides the reply that carried it, written
    // through the ledger in this one commit, so a cut or rollback of the reply takes it too.
    if (reaction && (isHost || isGuest)) {
      const outcome = reaction.reaction === undefined
        ? undefined
        : reactionTarget ? this.addPersonaReplyReaction(reaction.reaction, reactionTarget, turn) : 'no-target';
      if (outcome !== undefined) {
        reaction.outcome?.(outcome);
      }
      if (outcome === 'added') {
        if (reaction.only) {
          turn.reactionOnly = reaction.reaction;
        }
      } else {
        // Nothing landed, so the host's line names no reaction, and a reply of nothing else takes none (PR #247 M1).
        if (reaction.unlandedContent !== undefined) {
          turn.content = reaction.unlandedContent;
        }
        if (reaction.only) {
          turn.noMessage = true;
        }
      }
    }
    this.turnLedger.append(turn);
    for (const capabilityTurnId of new Set(active.capabilityTurnIds ?? [])) {
      this.turnLedger.update(capabilityTurnId, (capabilityTurn) => {
        if (
          capabilityTurn.capability
          && isWorkshopPublishableCapabilityEvidence(capabilityTurn.capability)
        ) {
          capabilityTurn.capability.publishedWithTurnId = turn.id;
        }
      });
    }
    this.activeRun = undefined;
    if ((isHost || isGuest) && active.behavior) {
      this.lastCommittedPersonaBehavior = {
        interactionMode: active.behavior.interactionMode,
        expressionLevel: active.behavior.expressionLevel,
        relationalDepth: active.behavior.relationalDepth
      };
    }
    return cloneTurn(turn);
  }

  /**
   * The writer dismissed a reply's dropped-trailer warning (ADR 2026-12-04
   * D2): kept on the turn, in the room it was shown in. Never told to the
   * persona; nothing else changes.
   */
  dismissTrailerWarning(roomRevision: number, turnId: string): 'dismissed' | 'room-changed' | 'no-turn' | 'no-warning' {
    if (roomRevision !== this.roomRevision) {
      return 'room-changed';
    }
    const turn = this.turnLedger.find(turnId);
    if (!turn) {
      return 'no-turn';
    }
    if (!workshopTrailerWarningView(turn)) {
      return 'no-warning';
    }
    this.turnLedger.update(turnId, (stored) => {
      stored.trailerWarningDismissed = true;
    });
    return 'dismissed';
  }

  /** Why a tool report has no saved copy (ADR 2026-12-15 D4b). A save can settle late, so it names the room it began in. */
  recordReportNotSaved(roomRevision: number, turnId: string, reason: ReportNotSavedReason): boolean {
    if (roomRevision !== this.roomRevision || this.turnLedger.find(turnId)?.artifact !== 'tool_report') { return false; }
    this.turnLedger.update(turnId, (turn) => { turn.reportNotSaved = reason; });
    return true;
  }

  /** The run returned no usable reply, so the host wrote this turn's words (ADR 2026-07-10, addendum 2026-12-22b T9), in the turn's own commit. */
  recordHostWrittenReply(turnId: string): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      if (turn.role === 'assistant' && turn.capability === undefined && turn.reactionOnly === undefined) {
        turn.noMessage = true;
      }
    });
  }

  /** The reply's dropped frames, host-only, in its own commit (ADR 2026-12-04 D4); a host or guest reply only. */
  recordDroppedTrailerFrames(turnId: string, frames: readonly WorkshopDroppedTrailerFrame[]): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      if (turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest') && turn.trailerOutcomes) {
        turn.droppedTrailerFrames = frames.map((frame) => ({ ...frame }));
      }
    });
  }

  /** A persona's suggested next message, in the reply's own commit (ADR 2026-12-04, addendum 2026-12-09, N4). */
  recordNextPrompt(turnId: string, text: string): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      if (turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest')) {
        turn.nextPrompt = { text };
      }
    });
  }

  /** A Try again's writer-role turn names the reply pressed (D5). */
  markTrailerRetryRequestTurn(turnId: string, sourceTurnId: string): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      turn.trailerRetryRequest = { sourceTurnId };
    });
  }

  /** The reply that answers a Try again names the reply pressed, and whether it held no prose (D5, D6). */
  recordTrailerRetryAnswer(turnId: string, answer: WorkshopTrailerRetryAnswer): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      if (turn.role === 'assistant' && (turn.participant === 'host' || turn.participant === 'guest')) {
        turn.trailerRetryAnswer = { ...answer };
      }
    });
  }

  /** Placement reads the live editor after adoption. Store its counts before the reply is announced or saved. */
  recordHighlightOutcome(turnId: string, highlights: NonNullable<WorkshopTrailerOutcomes['highlights']>): WorkshopTurn | undefined {
    return this.turnLedger.update(turnId, (turn) => {
      turn.trailerOutcomes = { ...turn.trailerOutcomes, highlights };
    });
  }

  /**
   * The writer message the active run's reply answers, which a persona's
   * reaction trailer may react to (ADR 2026-11-07 D5): the run's own writer
   * room message, for a host or guest message (a guest's join included).
   * Undefined for a tool run, its synthesis, or a sidecar: those answer no
   * writer message, so their trailer is `no-target`.
   */
  isPersonaReplyRun(requestId: string): boolean {
    const run = this.activeRun;
    return run?.requestId === requestId && (run.target === 'host' || run.target === 'personaGuest');
  }

  personaReplyReactionTarget(requestId: string): WorkshopTurn | undefined {
    const active = this.activeRun;
    if (active?.requestId !== requestId || (active.target !== 'host' && active.target !== 'personaGuest')
      || active.artifact !== 'persona_message' || !active.writerTurnId) {
      return undefined;
    }
    const author: WorkshopTurnReactionAuthor = active.target === 'personaGuest' && active.guestPersonaId
      ? { kind: 'personaGuest', personaId: active.guestPersonaId }
      : { kind: 'host' };
    const turn = this.turnLedger.find(active.writerTurnId);
    return turn && isWorkshopReactableTurn(turn, author) ? turn : undefined;
  }

  /** Add the reply's reaction on `target`: the ledger's change, or the reason it refused. */
  private addPersonaReplyReaction(reaction: WorkshopReactionId, target: WorkshopTurn, reply: WorkshopTurn): WorkshopPersonaReactionOutcome {
    const author: WorkshopTurnReactionAuthor = reply.participant === 'guest' && reply.personaId
      ? { kind: 'personaGuest', personaId: reply.personaId }
      : { kind: 'host' };
    try {
      return this.reactionLedger.add({ turnId: target.id, reaction, author, viaTurnId: reply.id }, target);
    } catch (error) {
      if (error instanceof WorkshopReactionRefusedError) {
        return error.reason;
      }
      throw error;
    }
  }

  /**
   * Stage what project memory this run's message delivered (ADR 2026-11-04
   * D14). It is written onto the reply only if the reply commits, so a
   * cancelled, abandoned or rolled-back run leaves no record. False when the
   * run is no longer the active one.
   */
  stageProjectMemoryDelivery(requestId: string, delivery: WorkshopProjectMemoryDelivery): boolean {
    const active = this.activeRun;
    if (active?.requestId !== requestId) {
      return false;
    }
    // A record belongs to the conversation this run's reply answers for.
    const own = active.target === 'host'
      ? delivery.participant.kind === 'host'
      : active.target === 'personaGuest' && delivery.participant.kind === 'personaGuest'
        && delivery.participant.personaId === active.guestPersonaId;
    if (!own) {
      return false;
    }
    this.activeRun!.projectMemoryDelivery = withWorkshopProjectMemoryDelivery(undefined, delivery)[0];
    return true;
  }

  /**
   * Stage what reactions this run's message delivered (ADR 2026-11-07 D6),
   * as `stageProjectMemoryDelivery` does: written onto the reply only if it
   * commits. False when the run is no longer active, or answers for another
   * conversation.
   */
  stageReactionDelivery(requestId: string, delivery: WorkshopReactionDelivery): boolean {
    const active = this.activeRun;
    const own = active?.requestId === requestId && (active.target === 'host'
      ? delivery.participant.kind === 'host'
      : active.target === 'personaGuest' && delivery.participant.kind === 'personaGuest'
        && delivery.participant.personaId === active.guestPersonaId);
    if (!own) {
      return false;
    }
    active!.reactionDelivery = cloneWorkshopReactionDelivery(delivery);
    return true;
  }

  addTodoFromFinding(sourceTurnId: string, findingKey: string): WorkshopTodoItem {
    const sourceTurn = this.turnLedger.find(sourceTurnId);
    return this.todoLedger.addFromFinding(sourceTurn, findingKey, this.getExcerptVersion());
  }

  editTodo(todoId: string, text: string): WorkshopTodoItem {
    return this.todoLedger.edit(todoId, text, this.getExcerptVersion());
  }

  /** The writer's change clears `closedBy`; a persona's close names it (ADR 2026-11-19 D5, D9). */
  setTodoStatus(todoId: string, status: WorkshopTodoItem['status'], closedBy?: WorkshopTodoClosedBy): WorkshopTodoItem {
    return this.todoLedger.setStatus(todoId, status, this.getExcerptVersion(), closedBy);
  }

  findTodo = (todoId: string): WorkshopTodoItem | undefined => this.todoLedger.find(todoId, this.getExcerptVersion());

  /** Settle receipt rows on a reply (D5, D8): a saved write's outcome, or an Undo. */
  /** Answer a reply's context-paths card (ADR 2026-11-19 D27): the writer's Apply or decline, once. */
  answerLocationsProposal = (turnId: string, answers: readonly WorkshopLocationsGroupAnswer[]): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, (turn) => answerWorkshopLocationsProposalOnTurn(turn, answers));

  /** A terminal card records either one receipt or a cancellation before dispatch. */
  settleReportBatch(turnId: string, result: WorkshopReportBatchReceipt | 'cancelled'): boolean {
    let accepted = false;
    this.turnLedger.update(turnId, turn => {
      const card = turn.reportBatch;
      if (card && !card.receipt && !card.cancelled) {
        accepted = true;
        turn.reportBatch = result === 'cancelled' ? { ...card, cancelled: true } : { ...card, receipt: result };
      }
    });
    return accepted;
  }

  /** The writer cancels a request that made no audio. */
  cancelReadAloud(turnId: string): boolean {
    let accepted = false;
    this.turnLedger.update(turnId, turn => {
      if (turn.readAloudRequest && !turn.readAloudRequest.cancelled && !turn.readAloudAudio) {
        accepted = true;
        turn.readAloudRequest = { ...turn.readAloudRequest, cancelled: true };
      }
    });
    return accepted;
  }

  /** The newest reading replaces the last, or with none the card asks again. */
  settleReadAloudAudio(turnId: string, audio: WorkshopReadAloudAudio | undefined): boolean {
    let accepted = false;
    this.turnLedger.update(turnId, turn => {
      if (turn.readAloudRequest && !turn.readAloudRequest.cancelled) {
        accepted = true;
        if (audio) { turn.readAloudAudio = audio; } else { delete turn.readAloudAudio; }
      }
    });
    return accepted;
  }

  commitReportBatchHints(writerId: string, batches: readonly { turnId: string; receiptId: string }[]): void {
    for (const { turnId, receiptId } of batches) {
      this.turnLedger.update(turnId, turn => {
        const card = turn.reportBatch;
        const receipt = card?.receipt;
        if (card && receipt?.id === receiptId && !receipt.consumed && !receipt.deliveredWith) {
          turn.reportBatch = { ...card, receipt: { ...receipt, deliveredWith: writerId } };
        }
      });
    }
  }

  commitDraftEditReports(writerId: string, reports: readonly { turnId: string; claimId: string }[]): void {
    for (const report of reports) {
      this.turnLedger.update(report.turnId, turn => {
        if (turn.draftEditRun?.claim?.id === report.claimId) {
          stampDraftEditDelivery(turn, writerId);
        }
      });
    }
  }

  draftEditExcerptVersion(requestId: string): number | undefined {
    const run = this.activeRun;
    return run?.requestId === requestId && run.excerptVersion === this.getExcerpt()?.version ? run.excerptVersion : undefined;
  }

  cancelDraftEditRun(turnId: string): void {
    this.turnLedger.update(turnId, turn => {
      if (turn.draftEditRun && !turn.draftEditRun.claim) {
        turn.draftEditRun = { ...turn.draftEditRun, cancelled: true };
      }
    });
  }

  claimDraftEditRun(turnId: string, claimId: string, scope: 'document' | 'selection'): WorkshopTurn | undefined {
    let accepted = false;
    const updated = this.turnLedger.update(turnId, turn => { accepted = claimDraftEdit(turn, claimId, scope); });
    return accepted ? updated : undefined;
  }

  settleDraftEditRun(turnId: string, claimId: string, result: WorkshopDraftEditResult | 'unsent'): WorkshopTurn | undefined {
    let accepted = false;
    const updated = this.turnLedger.update(turnId, turn => { accepted = settleDraftEdit(turn, claimId, result); });
    return accepted ? updated : undefined;
  }

  /** A paid search: the writer's cancellation and the mark on a delivery's request turn (ADR 2026-11-20 D18, D20). */
  cancelCategorySearch = (turnId: string): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, categorySearchRecords.cancelWorkshopCategorySearchOnTurn);
  markCategorySearchResultsTurn = (turnId: string, cardTurnId: string): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, turn => categorySearchRecords.markWorkshopCategorySearchResultsTurn(turn, cardTurnId));

  cancelPassageSearch = (turnId: string): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, passageSearchRecords.cancelWorkshopPassageSearchOnTurn);
  markPassageSearchResultsTurn = (turnId: string, cardTurnId: string, reasons?: PassageSearchUnsearchedReasons): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, (turn) => passageSearchRecords.markWorkshopPassageSearchResultsTurn(turn, cardTurnId, reasons));

  setTodoStatusChangeStates = (turnId: string, settle: todoRows.WorkshopTodoStatusChangeSettlement): WorkshopTurn | undefined =>
    this.turnLedger.update(turnId, (turn) => todoRows.settleWorkshopTodoStatusChanges(turn, settle));

  reorderTodo(todoId: string, direction: 'up' | 'down'): void {
    this.todoLedger.reorder(todoId, direction);
  }

  collectOpenTodosForHost(): WorkshopTodoItem[] {
    return this.todoLedger.collectOpen(this.getExcerptVersion());
  }

  /**
   * Settle one of a persona's memory cards (ADR 2026-11-04 D6; Slice 6b):
   * saved (naming the memory it became), dismissed, or shown again. Refuses
   * a turn that holds no card at `index`.
   */
  setMemoryProposalState(turnId: string, index: number, state: WorkshopMemoryProposalState, memoryId?: string): WorkshopTurn {
    const turn = this.turnLedger.update(turnId, (current) => {
      const proposal = workshopMemoryProposalAt(current, index);
      if (!proposal || !current.memoryProposals) {
        return;
      }
      const { memoryId: _previous, ...rest } = proposal;
      current.memoryProposals = current.memoryProposals.map((item, at) => at !== index
        ? item
        : state === 'saved' && memoryId ? { ...rest, state, memoryId } : { ...rest, state });
    });
    if (!workshopMemoryProposalAt(turn, index)) {
      throw Object.assign(new Error('That message no longer holds a memory suggestion.'), { reason: 'no-proposal' });
    }
    return cloneTurn(turn!);
  }

  /**
   * Settle one of a persona's file-edit cards (ADR 2026-11-05 D8, D10): its
   * state, reason, per-operation outcomes and landed records, held to the
   * session codec's rules. Throws (`reason: 'no-card'`) on a turn with no
   * card there, and on a settlement the codec would refuse.
   */
  setFileEditProposalState(turnId: string, index: number, settlement: WorkshopFileEditSettlement): WorkshopTurn {
    let found = false;
    const turn = this.turnLedger.update(turnId, (current) => {
      const next = settleWorkshopFileEditProposal(current, index, settlement);
      found = true;
      current.fileEditProposals = next;
    });
    if (!turn || !found) {
      throw Object.assign(new Error('That message no longer holds this suggested edit.'), { reason: 'no-card' });
    }
    return cloneTurn(turn);
  }

  /** D19. A claimed new-file card gets a complete, codec-checked replacement at its own index. */
  setFileCreationProposal(turnId: string, index: number, card: WorkshopCreateFileProposal): void {
    const turn = this.turnLedger.update(turnId, current => {
      if (!current.fileEditProposals?.[index]?.creation) { throw new Error('Missing new file suggestion.'); }
      const next = current.fileEditProposals.map((proposal, at) => at === index ? cloneWorkshopFileEditProposal(card) : proposal);
      assertWorkshopFileEditProposalShape({ ...current, fileEditProposals: next }, 'turn', false);
      current.fileEditProposals = next;
    });
    if (!turn) { throw new Error('Missing new file suggestion.'); }
  }

  /** An edit card whose Save found its note changed since it was suggested (Slice 6c): only Dismiss is offered now. */
  markMemoryEditStale(turnId: string, index: number): void {
    this.turnLedger.update(turnId, (current) => {
      if (current.memoryProposals && workshopMemoryProposalAt(current, index)?.proposes === 'edit') {
        current.memoryProposals = current.memoryProposals.map((item, at) => at === index && item.proposes === 'edit' ? { ...item, stale: true } : item);
      }
    });
  }

  /** Hold one pending card for the writer, with why (Save and tell me's cap reached at its commit: PR #201 F-04). */
  holdMemoryProposal(turnId: string, index: number, held: WorkshopMemoryHold): void {
    this.turnLedger.update(turnId, (current) => {
      if (current.memoryProposals && workshopMemoryProposalAt(current, index)?.state === 'pending') {
        current.memoryProposals = current.memoryProposals.map((item, at) => at === index ? { ...item, held } : item);
      }
    });
  }

  /** Record a memory receipt as a session divider every participant receives (D7). */
  appendMemoryReceipt(receipt: WorkshopProjectMemoryReceipt): WorkshopTurn {
    const turn: WorkshopTurn = {
      id: this.nextTurnId('system'),
      role: 'system',
      kind: 'divider',
      participant: 'session',
      artifact: 'memory_receipt',
      excerptVersion: this.getExcerptVersion(),
      content: workshopMemoryReceiptContent(
        receipt,
        receipt.proposedBy && isWorkshopPersonaId(receipt.proposedBy) ? workshopPersonaLabel(receipt.proposedBy) : undefined
      ),
      timestamp: this.now(),
      projectMemoryReceipt: cloneWorkshopMemoryReceipt(receipt)
    };
    this.turnLedger.append(turn);
    return cloneTurn(turn);
  }

  setTurnBookmark(turnId: string, bookmarked: boolean): WorkshopBookmarkChange {
    return this.bookmarkLedger.set(turnId, this.turnLedger.find(turnId), bookmarked);
  }

  renameBookmark(bookmarkId: string, label: string | null): WorkshopBookmarkChange {
    return this.bookmarkLedger.rename(bookmarkId, label);
  }

  /** Add (`true`) or remove (`false`) one of the writer's reactions on a turn (ADR 2026-11-07 D2). */
  setWriterReaction(turnId: string, reaction: WorkshopReactionId, reacted: boolean, part?: number): WorkshopReactionChange {
    const identity = { turnId, part, reaction, author: { kind: 'writer' as const } };
    const turn = this.turnLedger.find(turnId);
    return reacted ? this.reactionLedger.add(identity, turn) : this.reactionLedger.remove(identity, turn);
  }

  /** Remove one reaction by its identity: the writer's own, or Hide on a persona's (Q6). */
  removeReaction(identity: WorkshopReactionIdentity): WorkshopReactionChange {
    return this.reactionLedger.remove(identity, this.turnLedger.find(identity.turnId));
  }

  /** The stored reactions, defensively copied. */
  readRoomReactions(): WorkshopTurnReaction[] {
    return this.reactionLedger.list();
  }

  /** Visible reactions on the supplied turns, with the same speaker attribution as the room. */
  readTurnReactionSummaries(turns: readonly Readonly<WorkshopTurn>[]): WorkshopTurnReactionSummary[] {
    return this.reactionLedger.summaries(
      turns,
      (turnId) => this.turnLedger.find(turnId),
      this.participantRoster.snapshot().host.personaId
    );
  }

  /** The bookmarks themselves, for recall's live-room port (ADR 2026-11-05 D1). */
  readRoomBookmarks(): WorkshopTurnBookmark[] {
    return this.bookmarkLedger.list();
  }

  /** The bookmarked turns, for transcript export (ADR 2026-11-03 D10). */
  readBookmarkedTurnIds(): ReadonlySet<string> {
    return new Set(this.bookmarkLedger.list().map((bookmark) => bookmark.turnId));
  }

  /**
   * Cancel or preempt only the active request; keep its visible writer turn.
   *
   * A one-shot widget artifact is stamped into its target's manifest when the
   * room accepts the turn, before inference. An abandoned run committed no
   * history, so the target never received it: the row leaves with the run,
   * exactly as it does on rollback. Participant state therefore changes only
   * at commits, which is what lets a retained-history mark describe every
   * rest point up to the participant's next commit. The widget config keeps
   * its linkage, because the writer turn stays visible.
   */
  abandonRun(requestId: string): void {
    if (this.activeRun?.requestId !== requestId) {
      return;
    }
    const writerTurn = this.activeRun.writerTurnId
      ? this.turnLedger.find(this.activeRun.writerTurnId)
      : undefined;
    if (writerTurn?.widgetCommit?.rail === 'thread-artifact') {
      this.removeWriterSourceArtifact(writerTurn.widgetCommit.artifactId);
    }
    this.activeRun = undefined;
  }

  /**
   * Roll a transiently unavailable message back to its pre-send room state.
   *
   * The writer turn is provisional until a participant reply commits.
   * Capability evidence is not: it may already be visible, billed, and the
   * source of a durable to-do, so rollback retains it. Composer attachments
   * remain pending for a retry; writer-turn-bound artifact bodies and widget
   * linkage leave with the writer turn.
   */
  rollbackMessageRun(requestId: string): WorkshopTurn | undefined {
    const active = this.activeRun;
    if (
      active?.requestId !== requestId
      || active.kind !== 'message'
      || !active.writerTurnId
    ) {
      return undefined;
    }

    const writerTurn = this.turnLedger.find(active.writerTurnId);
    if (!writerTurn || writerTurn.role !== 'user') {
      throw new Error(`Cannot roll back missing Workshop writer turn ${active.writerTurnId}`);
    }

    const widgetCommit = writerTurn.widgetCommit?.rail === 'thread-artifact'
      ? writerTurn.widgetCommit
      : undefined;
    if (widgetCommit) {
      this.widgetConfigLedger.rollbackThreadCommit(widgetCommit.widgetConfigId, {
        turnId: writerTurn.id,
        artifactId: widgetCommit.artifactId
      });
      this.removeWriterSourceArtifact(widgetCommit.artifactId);
    }

    const rollbackTurnIds = new Set([writerTurn.id]);
    this.turnLedger.removeByIds(rollbackTurnIds);
    this.bookmarkLedger.pruneTo(new Set(this.turnLedger.project((turn) => turn.id)));
    this.reactionLedger.pruneTo(new Set(this.turnLedger.project((turn) => turn.id)));
    this.threadArtifacts = this.threadArtifacts.filter(
      (artifact) => !rollbackTurnIds.has(artifact.turnId)
    );
    this.activeRun = undefined;
    return writerTurn;
  }

  /** Remove a provisional tool request when the tool could not answer; adopted reports stay. */
  rollbackToolRun(requestId: string): WorkshopTurn | undefined {
    const active = this.activeRun;
    if (active?.requestId !== requestId || active.phase !== 'tool_report' || !active.writerTurnId) {
      return undefined;
    }
    const turn = this.turnLedger.find(active.writerTurnId);
    if (!turn || turn.artifact !== 'tool_request') {
      throw new Error(`Cannot roll back missing Workshop tool request ${active.writerTurnId}`);
    }
    this.turnLedger.removeByIds(new Set([turn.id]));
    this.bookmarkLedger.pruneTo(new Set(this.turnLedger.project((candidate) => candidate.id)));
    this.reactionLedger.pruneTo(new Set(this.turnLedger.project((candidate) => candidate.id)));
    this.activeRun = undefined;
    return turn;
  }

  /** Clear every retained participant after an assistant-resource generation loss. */
  clearAllConversations(): string[] {
    const conversationIds = this.participantRoster.clearAllConversations();
    this.passageScope.clearPendingExcerptDelivery();
    this.pendingContextRevision = undefined;
    this.contextDelivery.install();
    // Manifests live and die with their conversations (Phase 7).
    this.hostWriterSources = [];
    this.activeHostPin = undefined;
    this.toolWriterSources = {};
    this.guestWriterSources.clear();
    this.retainedHistory.pruneAll();
    return conversationIds;
  }

  /**
   * Fresh room boundary: preserve the working set, clear thread, sidecars, and
   * host.
   *
   * Sprint 13A refines what "the working set" means (§3): the pinned excerpt
   * and every context attachment survive the boundary, but `scope` returns to
   * `null` so the new room opens on the path chooser and offers "Continue with
   * current excerpt". A shelved passage comes back off the shelf — the next
   * session should not inherit the previous one's set-aside decision.
   *
   * `clearWorkingSet` asks for the other boundary: an empty room. The excerpt,
   * the shelf, and every context attachment go too. Nothing on disk is deleted
   * — the caller replaces the rolling checkpoint; named sessions are untouched.
   */
  reset(options: { clearWorkingSet?: boolean } = {}): string[] {
    const conversationIds = this.clearAllConversations();
    this.roomRevision = mintRoomRevision();
    if (options.clearWorkingSet) {
      this.contextAttachments = [];
      this.contextRevision = 0;
      this.attachmentCounter = 0;
    }
    this.pinnedModel = undefined;
    this.passageScope.reset(options);
    this.turnLedger.reset();
    this.activeRun = undefined;
    this.pendingMessageAttachments = [];
    this.announcePendingMessageAttachments();
    this.threadArtifacts = [];
    this.widgetConfigLedger.reset();
    this.standingDirectiveLedger.reset();
    this.pendingContextRevision = undefined;
    this.todoLedger.reset();
    this.bookmarkLedger.reset();
    this.reactionLedger.reset();
    this.retainedHistory.reset();
    this.lastCommittedPersonaBehavior = undefined;
    this.participantRoster.reset();
    return conversationIds;
  }

  /**
   * Export the complete host-private aggregate for a coordinated durable
   * checkpoint. This is intentionally distinct from getSnapshot(): the
   * webview projection is bounded and strips prompt-bearing content, private
   * provenance, counters, cursors, and retained-participant state.
   *
   * An active run has already appended its visible writer turn but has not
   * necessarily committed matching provider history. Refuse that ambiguous
   * boundary rather than persisting two state owners from different moments.
   */
  exportCommittedState(): WorkshopSessionStateV1 {
    if (this.activeRun) {
      throw new WorkshopSessionActiveRunPersistenceError();
    }
    const widgetConfigState = this.widgetConfigLedger.exportState();
    const standingDirectiveState = this.standingDirectiveLedger.exportState();
    const todoState = this.todoLedger.exportState();
    const bookmarkState = this.bookmarkLedger.exportState();
    const reactions = this.reactionLedger.list();
    const turnState = this.turnLedger.exportState();
    const passageState = this.passageScope.exportState();
    const rosterState = this.participantRoster.exportState();
    const retainedHistoryState = this.retainedHistory.exportState();

    const state: WorkshopSessionStateV1 = {
      ...(this.pinnedModel && { pinnedModel: this.getPinnedModel() }),
      excerpt: passageState.excerpt,
      scope: passageState.scope,
      shelvedExcerpt: passageState.shelvedExcerpt,
      contextAttachments: this.contextAttachments.map(cloneAttachment),
      hostContextDelivery: this.contextDelivery.exportState(),
      pendingMessageAttachments: this.pendingMessageAttachments.map(cloneMessageAttachment),
      threadArtifacts: this.threadArtifacts.map(cloneThreadArtifact),
      revisions: {
        excerpt: passageState.excerptVersion,
        replacementCount: passageState.replacementCount,
        context: this.contextRevision,
        pendingExcerpt: passageState.pendingRevisionVersion,
        pendingContext: this.pendingContextRevision
      },
      counters: {
        attachment: this.attachmentCounter,
        threadArtifact: this.threadArtifactCounter,
        turn: turnState.counter,
        todo: todoState.counter,
        widgetConfig: widgetConfigState.counter,
        standingDirective: standingDirectiveState.counter
      },
      widgetConfigs: widgetConfigState.configs,
      standingDirectives: standingDirectiveState.directives,
      writerSources: {
        host: this.hostWriterSources.map(cloneSourceEntry),
        tools: cloneToolWriterSources(this.toolWriterSources),
        guests: [...this.guestWriterSources.entries()].map(([personaId, sources]) => ({
          personaId,
          sources: sources.map(cloneSourceEntry)
        }))
      },
      turns: turnState.turns,
      participants: {
        host: {
          personaId: rosterState.host.personaId,
          conversationKey: rosterState.host.conversationId ? 'host' : undefined,
          lastSeenRoomTurnId: rosterState.host.lastSeenRoomTurnId
        },
        toolSidecars: Object.entries(rosterState.toolSidecars).flatMap(
          ([rawToolId, sidecar]) => {
            if (!sidecar) {
              return [];
            }
            const toolId = rawToolId as WorkshopToolId;
            return [{
              toolId,
              conversationKey: `tool:${toolId}` as `tool:${WorkshopToolId}`,
              latestReportTurnId: sidecar.latestReportTurnId
            }];
          }
        ),
        personaGuests: [...rosterState.personaGuests.values()].map((guest) => ({
          personaId: guest.personaId,
          conversationKey: guest.conversationId
            ? `guest:${guest.personaId}` as `guest:${WorkshopPersonaId}`
            : undefined,
          lastSeenRoomTurnId: guest.lastSeenRoomTurnId,
          liveness: guest.liveness
        })),
        chatTarget: rosterState.chatTarget
      },
      selectedToolId: rosterState.selectedToolId,
      todos: todoState.todos,
      // Written only when the room holds one (ADR 2026-11-03 D9).
      bookmarks: bookmarkState.bookmarks.length > 0 ? bookmarkState.bookmarks : undefined,
      ...(reactions.length > 0 ? { reactions } : {}),
      retainedHistoryMarks: retainedHistoryState.marks,
      lastCommittedPersonaBehavior: this.lastCommittedPersonaBehavior
        ? { ...this.lastCommittedPersonaBehavior }
        : undefined
    };
    // Recording and pruning keep marks consistent; this is the backstop. A
    // bookkeeping slip must cost rewindability, never block a save.
    return withoutRetainedHistoryMarkKeys(state, findInconsistentRetainedHistoryMarkKeys(state));
  }

  /**
   * Replace the live aggregate from one validated product checkpoint and a set
   * of freshly imported runtime conversation ids. Validation and defensive
   * cloning finish before the first assignment, so callers never observe a
   * half-hydrated room.
   *
   * Missing/blank/duplicate runtime bindings degrade only their logical
   * participant. Tool sidecars are dropped, guests become disposed, host
   * memory becomes fresh, and an invalid active target falls back to host.
   * The current global behavior is injected rather than replayed from disk.
   *
   * `importedHistory` carries the archive counts of freshly imported
   * conversations (ADR 2026-09-30 §3): a live participant without a mark
   * gains a baseline at the ledger head, and a mark that disagrees with the
   * history just imported is dropped. Rebinding still-live conversations
   * (rollback) passes none and keeps the exported marks as they are.
   */
  hydrateCommittedState(
    state: WorkshopSessionStateV1,
    runtimeBindings: WorkshopRuntimeConversationBindings,
    currentBehavior: WorkshopConversationBehavior,
    importedHistory: WorkshopImportedRetainedHistory = {}
  ): WorkshopSessionHydrationResult {
    validateWorkshopSessionStateV1(state, {
      allowLegacyOpenSessionWithExcerpt: true,
      skipWidgetDraftIntegrity: true,
      skipRetainedHistoryMarkIntegrity: true,
      allowDanglingBookmarks: true,
      allowDanglingReactions: true
    });
    const normalization = normalizeWorkshopSessionCheckpointForHydration(state);
    const normalized = normalization.state;
    // The compatibility exception terminates at the migration boundary. From
    // this point on, the current invariant is absolute.
    assertCurrentWorkshopSessionStateV1(normalized);
    validateWorkshopSessionStateV1(normalized);

    const passageState = this.passageScope.prepareState({
      excerpt: normalized.excerpt,
      scope: normalized.scope ?? null,
      shelvedExcerpt: normalized.shelvedExcerpt,
      excerptVersion: normalized.revisions.excerpt,
      replacementCount: normalized.revisions.replacementCount,
      pendingRevisionVersion: normalized.revisions.pendingExcerpt
    });
    const contextAttachments = normalized.contextAttachments.map(cloneAttachment);
    const pendingMessageAttachments =
      normalized.pendingMessageAttachments.map(cloneMessageAttachment);
    const threadArtifacts = (normalized.threadArtifacts ?? []).map(cloneThreadArtifact);
    const turnState = this.turnLedger.prepareState({
      // A card found `applying` reads as `unknown` (ADR 2026-11-05 D8's reopen rule).
      turns: normalized.turns.map(settleWorkshopFileEditProposalsOnReopen),
      counter: normalized.counters.turn
    });
    const todoState = this.todoLedger.prepareState({
      todos: normalized.todos,
      counter: normalized.counters.todo
    });
    const bookmarkState = this.bookmarkLedger.prepareState(normalized.bookmarks ?? []);
    const reactionState = this.reactionLedger.prepareState(normalized.reactions ?? []);
    const widgetConfigState = this.widgetConfigLedger.prepareState({
      configs: normalized.widgetConfigs ?? [],
      counter: normalized.counters.widgetConfig ?? 0
    });
    const standingDirectiveState = this.standingDirectiveLedger.prepareState({
      directives: normalized.standingDirectives ?? [],
      counter: normalized.counters.standingDirective ?? 0
    });
    const behavior = { ...currentBehavior };
    const lastCommittedPersonaBehavior = normalized.lastCommittedPersonaBehavior
      ? { ...normalized.lastCommittedPersonaBehavior }
      : undefined;
    const hostWriterSources = normalized.writerSources.host.map(cloneSourceEntry);
    const toolWriterSources = cloneToolWriterSources(normalized.writerSources.tools);
    const guestWriterSources = new Map<WorkshopPersonaId, ContextSourceEntry[]>(
      normalized.writerSources.guests.map(({ personaId, sources }) => [
        personaId,
        sources.map(cloneSourceEntry)
      ])
    );

    const degradedConversationKeys: WorkshopConversationLogicalKey[] = [];
    const usableBindings = usableRuntimeBindings(runtimeBindings);
    const hostExpected = normalized.participants.host.conversationKey === 'host';
    const hostConversationId = hostExpected ? usableBindings.get('host') : undefined;
    let pendingContextRevision = normalized.revisions.pendingContext;
    if (!hostConversationId) {
      if (hostExpected) {
        degradedConversationKeys.push('host');
      }
      hostWriterSources.length = 0;
      passageState.pendingRevisionVersion = undefined;
      pendingContextRevision = undefined;
    }

    const toolSidecars: WorkshopParticipantRosterState['toolSidecars'] = {};
    for (const sidecar of normalized.participants.toolSidecars) {
      const conversationId = usableBindings.get(sidecar.conversationKey);
      if (!conversationId) {
        degradedConversationKeys.push(sidecar.conversationKey);
        delete toolWriterSources[sidecar.toolId];
        continue;
      }
      toolSidecars[sidecar.toolId] = {
        conversationId,
        latestReportTurnId: sidecar.latestReportTurnId
      };
    }

    const personaGuests: WorkshopParticipantRosterState['personaGuests'] = new Map();
    for (const guest of normalized.participants.personaGuests) {
      const conversationId = guest.conversationKey
        ? usableBindings.get(guest.conversationKey)
        : undefined;
      const restoredLive = guest.liveness === 'live' && conversationId !== undefined;
      if (guest.liveness === 'live' && guest.conversationKey && !conversationId) {
        degradedConversationKeys.push(guest.conversationKey);
      }
      if (!restoredLive) {
        guestWriterSources.delete(guest.personaId);
      }
      personaGuests.set(guest.personaId, {
        personaId: guest.personaId,
        conversationId: restoredLive ? conversationId : undefined,
        lastSeenRoomTurnId: guest.lastSeenRoomTurnId,
        liveness: restoredLive ? 'live' : 'disposed'
      });
    }

    const rosterState = this.participantRoster.prepareState({
      host: {
        personaId: normalized.participants.host.personaId,
        conversationId: hostConversationId,
        lastSeenRoomTurnId: normalized.participants.host.lastSeenRoomTurnId
      },
      toolSidecars,
      personaGuests,
      chatTarget: normalized.participants.chatTarget,
      selectedToolId: normalized.selectedToolId
    });

    const activeHostPins = hostWriterSources.filter(
      (source) => source.kind === 'pin' && source.stale !== true
    );
    const activeHostPin = hostConversationId ? activeHostPins[0] : undefined;
    const retainedParticipants: WorkshopHydratedRetainedParticipant[] = [
      ...(hostConversationId
        ? [{
            conversationKey: 'host' as const,
            writerSourceCount: hostWriterSources.length,
            lastSeenRoomTurnId: rosterState.host.lastSeenRoomTurnId,
            contextRevision: normalized.hostContextDelivery?.revision ?? workshopHostHeldContextRevision({
              context: normalized.revisions.context,
              pendingContext: pendingContextRevision
            })
          }]
        : []),
      ...Object.keys(toolSidecars).map((rawToolId) => {
        const toolId = rawToolId as WorkshopToolId;
        return {
          conversationKey: `tool:${toolId}` as const,
          writerSourceCount: toolWriterSources[toolId]?.length ?? 0
        };
      }),
      ...[...rosterState.personaGuests.values()]
        .filter((guest) => guest.liveness === 'live')
        .map((guest) => ({
          conversationKey: `guest:${guest.personaId}` as const,
          writerSourceCount: guestWriterSources.get(guest.personaId)?.length ?? 0,
          lastSeenRoomTurnId: guest.lastSeenRoomTurnId
        }))
    ];
    // Degradation discarded some conversations above; their marks go with
    // them, and every surviving participant without a mark gains a baseline.
    const hydratedMarks = hydratedRetainedHistoryMarks({
      marks: normalized.retainedHistoryMarks ?? [],
      participants: retainedParticipants,
      headTurnId: normalized.turns.at(-1)?.id,
      importedHistory
    });
    const retainedHistoryState = this.retainedHistory.prepareState({
      marks: hydratedMarks.marks
    });
    const normalizations = hydratedMarks.unverifiedKeys.length > 0
      ? [...normalization.normalizations, 'dropped-unverifiable-retained-history-marks' as const]
      : normalization.normalizations;
    const discardedConversationIds = this.participantRoster.conversationIds();

    // Prepared collaborator values are aggregate-owned mutable drafts until
    // this shared barrier: degradation may reconcile them above it, but no
    // throwing work may cross below it. Everything after here is synchronous,
    // assignment-only installation of the fully reconciled room.
    this.setPinnedModel(normalized.pinnedModel);
    this.contextAttachments = contextAttachments;
    this.contextRevision = normalized.revisions.context;
    this.roomRevision = mintRoomRevision();
    this.pendingContextRevision = pendingContextRevision;
    this.contextDelivery.install(hostConversationId ? normalized.hostContextDelivery : undefined);
    this.attachmentCounter = normalized.counters.attachment;
    this.pendingMessageAttachments = pendingMessageAttachments;
    this.threadArtifactCounter = normalized.counters.threadArtifact;
    this.threadArtifacts = threadArtifacts;
    this.hostWriterSources = hostWriterSources;
    this.activeHostPin = activeHostPin;
    this.toolWriterSources = toolWriterSources;
    this.guestWriterSources = guestWriterSources;
    this.activeRun = undefined;
    this.widgetConfigLedger.installPreparedState(widgetConfigState);
    this.standingDirectiveLedger.installPreparedState(standingDirectiveState);
    this.todoLedger.installPreparedState(todoState);
    this.bookmarkLedger.installPreparedState(bookmarkState);
    this.reactionLedger.installPreparedState(reactionState);
    this.turnLedger.installPreparedState(turnState);
    this.retainedHistory.installPreparedState(retainedHistoryState);
    this.passageScope.installPreparedState(passageState);
    this.participantRoster.installPreparedState(rosterState);
    this.behavior = behavior;
    this.lastCommittedPersonaBehavior = lastCommittedPersonaBehavior;
    this.announcePendingMessageAttachments();

    return {
      discardedConversationIds,
      degradedConversationKeys,
      normalizations,
      recoveryNotices: normalization.notices
    };
  }

  /**
   * Record where a committed participant's retained history now stands (ADR
   * 2026-09-30 §3). The run-completion boundary calls this once the run has
   * fully settled — delivery acknowledged, host updates and shipped
   * attachments committed — so the writer-source rows and reader offset
   * describe the rest point after this turn, not the instant of adoption.
   *
   * The boundary supplies provider counts it read from the conversation the
   * run committed into. An unreadable or mismatched history prunes the
   * participant's marks instead of recording a guess: a hole in the sequence
   * would make a later cut slice at the wrong commit.
   */
  recordRetainedHistoryMark(
    turnId: string,
    committed: WorkshopCommittedRetainedHistory | undefined
  ): WorkshopRetainedHistoryMarkOutcome {
    return this.retainedHistory.recordCommit({
      turn: this.turnLedger.find(turnId),
      committed,
      participant: (key, turn) => this.retainedParticipantFacts(key, turn)
    });
  }

  /** Aggregate-owned facts a mark records for one live, bound participant. */
  private retainedParticipantFacts(
    key: WorkshopConversationLogicalKey,
    turn: Readonly<WorkshopTurn>
  ): WorkshopRetainedParticipantFacts | undefined {
    if (key === 'host') {
      const conversationId = this.getHostConversationId();
      return conversationId === undefined ? undefined : {
        conversationId,
        writerSourceCount: this.hostWriterSources.length,
        lastSeenRoomTurnId: this.participantRoster.readRoomDeliveryOffset({ kind: 'host' }),
        contextRevision: this.contextDelivery.acknowledgedRevision() ?? workshopHostHeldContextRevision({
          context: this.contextRevision,
          pendingContext: this.pendingContextRevision
        })
      };
    }
    if (turn.participant === 'guest' && turn.personaId) {
      const personaId = turn.personaId;
      const conversationId = this.getPersonaGuestConversationId(personaId);
      return conversationId === undefined ? undefined : {
        conversationId,
        writerSourceCount: this.guestWriterSources.get(personaId)?.length ?? 0,
        lastSeenRoomTurnId: this.participantRoster.readRoomDeliveryOffset({
          kind: 'personaGuest',
          personaId
        })
      };
    }
    const toolId = turn.toolId;
    const conversationId = toolId ? this.getToolSidecarConversationId(toolId) : undefined;
    // A report describes its sidecar only while it is that sidecar's latest.
    const liveReport = turn.artifact !== 'tool_report'
      || (toolId !== undefined && this.isLiveToolReport(toolId, turn.id));
    return toolId === undefined || conversationId === undefined || !liveReport
      ? undefined
      : { conversationId, writerSourceCount: this.toolWriterSources[toolId]?.length ?? 0 };
  }

  /**
   * Re-check one cut against the live room (ADR 2026-09-30 §4). Snapshot
   * verdicts are advisory, so every rewind operation asks again here; the
   * caller adds pending session operations to `busy`.
   */
  evaluateRewindCut(cut: WorkshopRewindCut): WorkshopCutEvaluation {
    return this.rewindPolicy().evaluateCut(cut);
  }

  /** The cut a thread bubble offers (ADR 2026-09-30 §1); undefined when it offers none. */
  rewindCutForBubble(turnId: string): WorkshopRewindCut | undefined {
    const turn = this.turnLedger.find(turnId);
    return turn ? workshopBubbleCut(workshopRewindTurnFacts(turn)) : undefined;
  }

  /** Rewind policy over the live ledger; built per read, never cached. */
  private rewindPolicy(): WorkshopRewindPolicy {
    return new WorkshopRewindPolicy({
      turns: this.turnLedger.project(workshopRewindTurnFacts),
      marks: this.retainedHistory.all(),
      busy: this.activeRun !== undefined
    });
  }

  /**
   * What a thread bubble needs beside its turn, for the snapshot window and
   * for a page of earlier turns alike (ADR 2026-11-17 D2). Neither computes
   * these another way.
   */
  private threadTurnParts(
    turns: WorkshopTurn[],
    alsoWidgetConfigIds: readonly string[] = []
  ): WorkshopThreadTurnParts {
    return workshopThreadTurnParts(turns, {
      rewindability: (turnIds) => this.rewindPolicy().bubbleRewindability(turnIds),
      reactions: (threadTurns) => this.readTurnReactionSummaries(threadTurns),
      widgetConfigs: (configIds) => this.widgetConfigLedger.summariesFor(configIds)
    }, alsoWidgetConfigIds);
  }

  /**
   * How far a walk of earlier pages from `beforeTurnId` must read to hold
   * `targetTurnId` (ADR 2026-11-17 D6, amended 2026-11-18): the turns from
   * the target up to, not including, `beforeTurnId`. Zero or less when the
   * target is not before it. A read: it changes nothing.
   */
  readTurnsBackTo(
    beforeTurnId: string,
    targetTurnId: string
  ): { kind: 'unknown-turn' } | { kind: 'unknown-target' } | { kind: 'turns'; turns: number } {
    const before = this.turnLedger.position(beforeTurnId);
    if (before === undefined) {
      return { kind: 'unknown-turn' };
    }
    const target = this.turnLedger.position(targetTurnId);
    if (target === undefined) {
      return { kind: 'unknown-target' };
    }
    return { kind: 'turns', turns: before - target };
  }

  /**
   * The turns directly before `beforeTurnId`, within `bounds`, with the same
   * per-turn parts the snapshot gives its window (ADR 2026-11-17 D1–D3).
   * A read: it changes nothing. Undefined when the room holds no such turn.
   */
  readEarlierTurns(
    beforeTurnId: string,
    bounds: WorkshopEarlierTurnsBounds = PROMPT_BUDGETS.workshopThread
  ): WorkshopEarlierTurnsPage | undefined {
    const page = this.turnLedger.before(beforeTurnId, workshopEarlierTurnsTake(bounds));
    if (!page) {
      return undefined;
    }
    const modelsBefore = workshopModelsBeforeWindow(
      this.turnLedger.project((turn) => turn),
      page.remainingBefore
    );
    return {
      ...this.threadTurnParts(page.turns),
      ...(modelsBefore ? { modelsBefore } : {}),
      remainingBefore: page.remainingBefore
    };
  }

  getSnapshot(): WorkshopSessionSnapshot {
    const windowed = this.turnLedger.window(WORKSHOP_SNAPSHOT_TURN_WINDOW);
    const ledger = this.turnLedger.project((turn) => turn);
    const windowIds = new Set(windowed.map((turn) => turn.id));
    // The model-slice seed (ADR 2026-11-03 D8): undefined unless the window truncates.
    const modelsBeforeWindow = workshopModelsBeforeWindow(ledger, this.turnLedger.count() - windowed.length);
    const passageState = this.passageScope.exportState();
    // One projection for the window and for an earlier page (ADR 2026-11-17 D2).
    const thread = this.threadTurnParts(
      windowed,
      this.standingDirectiveLedger.list().map((directive) => directive.widgetConfigId)
    );
    return {
      ...(this.pinnedModel && { pinnedModel: this.getPinnedModel() }),
      excerpt: passageState.excerpt ? excerptSnapshot(passageState.excerpt) : undefined,
      scope: passageState.scope,
      participantSubjectReady: this.getParticipantSubjectStatus().ready,
      shelvedExcerpt: passageState.shelvedExcerpt
        ? excerptSnapshot(passageState.shelvedExcerpt)
        : undefined,
      excerptVersion: passageState.excerptVersion,
      replacementCount: passageState.replacementCount,
      roomRevision: this.roomRevision,
      contextRevision: this.contextRevision,
      contextAttachments: this.contextAttachments.map(attachmentSnapshot),
      pendingMessageAttachments: this.pendingMessageAttachments.map(messageAttachmentSnapshot),
      pendingHostUpdate: passageState.pendingRevisionVersion !== undefined
        || this.pendingContextRevision !== undefined
        ? {
            excerptVersion: passageState.pendingRevisionVersion,
            context: this.pendingContextRevision !== undefined
          }
        : undefined,
      todos: this.todoLedger.list(passageState.excerptVersion),
      bookmarks: this.bookmarkLedger.summaries(ledger, windowIds),
      searched: workshopSearchedRows(ledger, windowIds),
      reactions: thread.reactions,
      widgetConfigs: thread.widgetConfigs,
      standingDirectives: this.standingDirectiveSummaries(),
      turns: thread.turns,
      turnRewindability: thread.turnRewindability,
      totalTurns: this.turnLedger.count(),
      hasMessages: this.hasMessages(),
      truncatedTurns: this.turnLedger.count() - windowed.length,
      ...(modelsBeforeWindow ? { modelsBeforeWindow } : {}),
      roomHasMemory: this.hasRoomMemory(),
      participants: this.participantRoster.snapshot(),
      conversationBehavior: { ...this.behavior },
      selectedToolId: this.participantRoster.getSelectedToolId(),
      activeToolId: this.activeRun?.target === 'tool' ? this.activeRun.toolId : undefined,
      activeRequestId: this.activeRun?.requestId
    };
  }

  private standingDirectiveSummaries(): WorkshopStandingDirectiveSummary[] {
    return this.standingDirectiveLedger.list().map((directive) => {
      const config = this.widgetConfigLedger.get(directive.widgetConfigId);
      if (!config) {
        throw new Error(
          `Standing directive ${directive.id} has no matching widget config`
        );
      }
      return summarizeWorkshopStandingDirective(directive, config);
    });
  }

  private beginMessage(
    requestId: string,
    displayText: string,
    target: 'host' | 'tool' | 'personaGuest',
    toolId?: WorkshopToolId,
    guestPersonaId?: WorkshopPersonaId,
    messageAttachments?: readonly WorkshopMessageAttachmentSnapshot[],
    widgetCommit?: WorkshopTurnWidgetCommit,
    editOfferRequest?: WorkshopEditOfferRequest
  ): WorkshopTurn {
    const reportTurnId = toolId
      ? this.participantRoster.getToolSidecarLatestReportTurnId(toolId)
      : undefined;
    const behaviorMetadata = target === 'host' || target === 'personaGuest'
      ? this.currentPersonaBehaviorMetadata()
      : {};
    const turn: WorkshopTurn = {
      id: this.nextTurnId('user'),
      role: 'user',
      kind: 'message',
      participant: 'writer',
      artifact: target === 'tool' ? 'direct_tool_message' : 'persona_message',
      toolId: target === 'tool' ? toolId : undefined,
      toolLabel: target === 'tool' && toolId ? workshopToolLabel(toolId) : undefined,
      personaId: target === 'personaGuest' ? guestPersonaId : undefined,
      personaLabel: target === 'personaGuest' && guestPersonaId
        ? workshopPersonaLabel(guestPersonaId)
        : undefined,
      reportTurnId: target === 'tool' ? reportTurnId : undefined,
      messageAttachments: messageAttachments && messageAttachments.length > 0
        ? messageAttachments.map(cloneMessageAttachmentSnapshot)
        : undefined,
      widgetCommit: widgetCommit ? { ...widgetCommit } : undefined,
      // A press's writer turn names the reply and kind pressed (ADR 2026-11-10 D3).
      ...(editOfferRequest ? { editOfferRequest: { ...editOfferRequest } } : {}),
      content: displayText,
      timestamp: this.now(),
      excerptVersion: this.getExcerptVersion(),
      ...behaviorMetadata
    };
    this.turnLedger.append(turn);
    this.activeRun = {
      requestId,
      kind: 'message',
      artifact: target === 'host' || target === 'personaGuest'
        ? 'persona_message'
        : 'direct_tool_response',
      phase: target === 'host'
        ? 'host_message'
        : target === 'personaGuest'
          ? 'guest_message'
          : 'direct_tool_message',
      target,
      toolId,
      guestPersonaId,
      reportTurnId: target === 'tool' ? reportTurnId : undefined,
      writerTurnId: turn.id,
      excerptVersion: this.getExcerptVersion(),
      ...behaviorMetadata
    };
    return cloneTurn(turn);
  }

  private removeWriterSourceArtifact(artifactId: string): void {
    const withoutArtifact = (entries: readonly ContextSourceEntry[]) =>
      entries.filter((entry) => entry.artifactId !== artifactId);
    this.hostWriterSources = withoutArtifact(this.hostWriterSources);
    for (const toolId of Object.keys(this.toolWriterSources) as WorkshopToolId[]) {
      this.toolWriterSources[toolId] = withoutArtifact(this.toolWriterSources[toolId] ?? []);
    }
    for (const [personaId, entries] of this.guestWriterSources) {
      this.guestWriterSources.set(personaId, withoutArtifact(entries));
    }
  }

  /** One replace-and-cursor policy for writer- and persona-requested reports. */
  private adoptToolSidecar(
    toolId: WorkshopToolId,
    conversationId: string,
    latestReportTurnId: string
  ): string | undefined {
    const replacedConversationId = this.participantRoster.adoptToolSidecar(
      toolId,
      conversationId,
      latestReportTurnId
    );
    // Every report adopts a fresh conversation, so the key's mark sequence
    // restarts; the completion boundary records the report's own mark.
    this.retainedHistory.pruneKey(`tool:${toolId}`);
    // A sidecar is a fresh conversation on adoption: its writer-origin rows
    // are exactly the pin + standing attachments its run received (Phase 7).
    // Replacement replaces the manifest with the conversation.
    const pin = this.pinEntry();
    this.toolWriterSources[toolId] = [
      ...(pin ? [pin] : []),
      ...this.contextAttachments.map((attachment) => this.attachmentEntry(attachment))
    ];
    return replacedConversationId;
  }

  private requireExcerpt(): void {
    this.passageScope.requireExcerpt();
  }

  /**
   * What a participant turn needs to exist: a pinned passage, or an open
   * conversation, which is a real scope rather than a blank excerpt. A session
   * whose path is still unchosen has no subject at all — the writer has not
   * told us what this room is for yet.
   */
  getParticipantSubjectStatus(): WorkshopParticipantSubjectStatus {
    return this.passageScope.getParticipantSubjectStatus();
  }

  private requireParticipantSubject(): void {
    this.passageScope.requireParticipantSubject();
  }

  private currentPersonaBehaviorMetadata(): Pick<WorkshopTurn, 'behavior' | 'behaviorTransition'> {
    const behavior = this.getConversationBehavior();
    const behaviorTransition = this.lastCommittedPersonaBehavior !== undefined
      && (
        this.lastCommittedPersonaBehavior.interactionMode !== behavior.interactionMode
        || this.lastCommittedPersonaBehavior.expressionLevel !== behavior.expressionLevel
        || this.lastCommittedPersonaBehavior.relationalDepth !== behavior.relationalDepth
      )
      ? {
          from: { ...this.lastCommittedPersonaBehavior },
          to: {
            interactionMode: behavior.interactionMode,
            expressionLevel: behavior.expressionLevel,
            relationalDepth: behavior.relationalDepth
          },
          reason: 'writer-selected' as const
        }
      : undefined;
    return { behavior, behaviorTransition };
  }

  private nextTurnId(role: 'user' | 'assistant' | 'system'): string {
    return this.turnLedger.nextId(role);
  }
}


/**
 * Display name for a passage in a visible divider. Uses the SHARED title
 * helper, so a scope divider, the center scope strip, and the rail all name the
 * same excerpt identically.
 */
function excerptLabel(excerpt: WorkshopExcerpt): string {
  return workshopExcerptTitle(excerpt.source);
}

function usableRuntimeBindings(
  bindings: WorkshopRuntimeConversationBindings
): Map<WorkshopConversationLogicalKey, string> {
  const candidates = Object.entries(bindings).flatMap(([rawKey, rawId]) => {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      return [];
    }
    return [{
      key: rawKey as WorkshopConversationLogicalKey,
      conversationId: rawId
    }];
  });
  const counts = new Map<string, number>();
  for (const { conversationId } of candidates) {
    counts.set(conversationId, (counts.get(conversationId) ?? 0) + 1);
  }
  return new Map(
    candidates
      .filter(({ conversationId }) => counts.get(conversationId) === 1)
      .map(({ key, conversationId }) => [key, conversationId])
  );
}
