import { parseWorkshopReplyParts } from '@/utils/workshopReplyParts';
/**
 * The single Workshop run-completion decision tree, shared by the composer
 * path (WorkshopRoomHandler.executeMessage) and the synthesis leg of the tool
 * side-pass (RunWorkshopToolSidePass).
 *
 * PR #72 review #7: the two inline copies of this four-branch machine had
 * already drifted (one sent a cancellation status, the other didn't; their
 * zombie-discard predicates disagreed). This is now the one implementation:
 * cancelled → api-key-missing → retention-failure → adopt, where a refused
 * (zombie) completion is discarded WITHOUT streaming its content to the
 * webview and always leaves a log trail (reviews #5/#10).
 */

import { workshopReplyCutOff } from '@/application/services/workshop/WorkshopReplyCutOff';
import { AnalysisResult } from '@/domain/models/AnalysisResult';
import {
  WorkshopSessionService,
  type WorkshopPersonaReactionOutcome
} from '@/application/services/workshop/WorkshopSessionService';
import {
  isApiKeyNotConfiguredWarning,
  TokenUsage,
  type WorkshopCategorySearchDelivery,
  type WorkshopPassageSearchDelivery,
  WorkshopTurn,
  WorkshopWidgetRecommendation,
  WorkshopWidgetSourceReference
} from '@messages';
import { inspectWorkshopActionableFindings } from './WorkshopActionableFindings';
import { workshopTurnModelOf } from '@/application/services/workshop/WorkshopTurnModel';
import {
  inspectWorkshopWidgetRecommendation,
  type WorkshopWidgetRecommendationInspection
} from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';
import {
  WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY
} from '@/application/services/workshop/widgets/WorkshopWidgetAvailabilityPolicy';
import {
  widgetRecommendationRejectionNotice,
  widgetRecommendationRejectionReason
} from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationRejectionCopy';
import {
  stripWorkshopWidgetRecommendationControl
} from '@/utils/workshopWidgetRecommendationProtocol';
import {
  extractWorkshopReplyControls,
  withWorkshopTruncationNotice,
  workshopTrailersOnlyReplyLine
} from '@/utils/workshopReplyControls';
import { reportWorkshopEditOffers, settleWorkshopReplyEditOffers, type WorkshopReplyEditsContext } from '@/application/services/workshop/fileEdits/WorkshopReplyEditOffers';
import {
  WORKSHOP_FILE_EDIT_NOT_STAGED,
  workshopFileEditProposalDropLog,
  type WorkshopFileEditProposalDrop
} from '@/application/services/workshop/fileEdits/WorkshopReplyFileEditProposals';
import { workshopReplyReactionDropLog } from '@/utils/workshopReplyReaction';
import {
  settleWorkshopMemoryProposals,
  WORKSHOP_REPLY_MEMORY_CLOSED,
  type WorkshopReplyMemoryContext
} from '@/application/services/workshop/memory/WorkshopReplyMemory';
import { countWorkshopRoomAutoSaves } from '@/application/services/workshop/memory/WorkshopMemoryAutoSave';
import { buildWorkshopTrailerOutcomes } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerOutcomesRecord';
import { workshopDroppedTrailerFrames } from '@/application/services/workshop/trailerOutcomes/WorkshopDroppedTrailerFrames';
import {
  settleWorkshopReplyTodoStatus,
  type WorkshopReplyTodoStatusContext
} from '@/application/services/workshop/todos/WorkshopReplyTodoStatus';
import { settleWorkshopReplyLocations, type WorkshopReplyLocationsContext } from '@/application/services/workshop/locations/WorkshopReplyLocations';
import { settleWorkshopReplyGoTo, type WorkshopReplyGoToContext } from './WorkshopReplyGoTo';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';
import { parseWorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import { settleWorkshopReplyCategorySearch, type WorkshopReplyCategorySearchContext } from './categorySearch/WorkshopReplyCategorySearch';
import { settleWorkshopReplyDraftEdit, type WorkshopReplyDraftEditContext } from './draftEdit/WorkshopReplyDraftEdit';
import { settleWorkshopReplyReportBatch, type WorkshopReplyReportBatchContext } from './reportBatch/WorkshopReplyReportBatch';
import { settleWorkshopReplyReadAloud, type WorkshopReplyReadAloudContext } from './readAloud/WorkshopReplyReadAloud';
import { settleWorkshopReplyPassageSearch, type WorkshopReplyPassageSearchContext } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import { displayCommittedWorkshopHighlights, type WorkshopHighlightChoice } from './highlights/WorkshopReplyHighlights';
import { isAgentRunIncomplete } from '@orchestration/AgentRunContracts';
import { workshopWidgetLabel } from '@shared/constants/workshopWidgets';
import {
  recordWorkshopRetainedHistoryCommit,
  WorkshopRetainedHistoryReader
} from '@/application/services/workshop/WorkshopRetainedHistoryCommit';

export interface WorkshopRunCompletionCopy {
  cancelledStatus: string;
  apiKeyMissingError: string;
  retentionFailedError: string;
}

/** Copy for the host-synthesis leg of a tool side-pass. */
export function workshopSynthesisCompletionCopy(
  personaLabel: string,
  toolLabel: string
): WorkshopRunCompletionCopy {
  return {
    cancelledStatus: `${personaLabel} synthesis cancelled; ${toolLabel}'s report remains available.`,
    apiKeyMissingError: `${toolLabel} completed, but ${personaLabel} could not synthesize it because the OpenRouter API key is not configured.`,
    retentionFailedError: `${toolLabel} completed, but ${personaLabel} synthesis could not be retained.`
  };
}

/** Copy for an ordinary composer message (host or direct-tool target). */
export function workshopMessageCompletionCopy(label: string): WorkshopRunCompletionCopy {
  return {
    cancelledStatus: `${label} cancelled`,
    apiKeyMissingError: 'OpenRouter API key not configured.',
    retentionFailedError: `Failed to retain ${label}'s conversation.`
  };
}

export interface WorkshopRunCompletionEvents {
  streamCompleted(
    requestId: string,
    content: string,
    cancelled: boolean,
    usage?: TokenUsage,
    truncated?: boolean
  ): void;
  turnCompleted(turn: WorkshopTurn): void;
  status(message: string): void;
  error(message: string, details?: string): void;
  widgetRecommendationRejected(message: string, details?: string): void;
}

export interface WorkshopRunCompletionInput {
  session: WorkshopSessionService;
  requestId: string;
  /** Display label for log lines ("Jill", "Prose"). */
  label: string;
  result: AnalysisResult;
  /** The run's abort signal state at completion time. */
  aborted: boolean;
  /**
   * True when this run creates a NEW retained conversation (fresh host).
   * Continuations of an existing retained conversation must never discard it
   * on failure — the sidecar/host still owns that id.
   */
  createsRetainedConversation: boolean;
  copy: WorkshopRunCompletionCopy;
  discardConversation: (conversationId: string) => void;
  /**
   * Committed history counts of the retained conversation this run wrote,
   * for its retained-history mark (ADR 2026-09-30 §3). Supplied through the
   * application seam; the aggregate never reaches into provider history.
   */
  readRetainedHistory: WorkshopRetainedHistoryReader;
  /**
   * Caller-owned bookkeeping that belongs to this run's commit: room-delivery
   * acknowledgement, pending host updates, shipped attachments. It runs once
   * the reply is adopted and announced, and before the mark is recorded, so
   * the mark describes the settled participant — its manifest rows and room
   * offset — rather than the instant of adoption.
   */
  settleCommittedRun?: (turn: WorkshopTurn) => void;
  /**
   * Whether personas may propose a project memory now, and what is listed
   * (ADR 2026-11-04 D6), resolved before completion. Absent reads as closed:
   * a trailer is still stripped, and dropped.
   */
  memory?: WorkshopReplyMemoryContext;
  /**
   * Save and tell me (Slice 5): the recorded reply, and the indexes of its
   * cards to save at once, in order (Slice 6b); absent, every card waits.
   */
  memoryAutoSave?: (turn: WorkshopTurn, indexes: readonly number[]) => void;
  /** The room's automatic saves, landed and in flight (PR #201 F-04); absent, its landed receipts. */
  memoryAutoSavesInRoom?: () => number;
  /**
   * The reply's file edits, staged before completion (ADR 2026-11-05 D4,
   * D11; `resolveWorkshopReplyFileEdits`), with the setting read when the
   * reply was read. Used only for the reply it was resolved from. Absent, a
   * frame is still stripped, and dropped and counted (`not-staged`), which
   * the reply's `trailerOutcomes` records (ADR 2026-11-17 D13). It
   * carries the reply's edit offers too, resolved (ADR 2026-11-10 D2).
   */
  fileEdits?: WorkshopReplyEditsContext;
  /**
   * Whether personas may react (`proseMinion.workshop.reactions.personas`,
   * read with the reply; ADR 2026-11-07 Q8). Absent reads as off: a trailer
   * is still stripped, and dropped as `reactions-off`.
   */
  reactionsOpen?: boolean;
  /**
   * Whether suggested next messages are on (`proseMinion.workshop.instructions.nextPrompt`, the optional instructions' `nextPrompt` entry,
   * read with the reply; ADR 2026-12-04, addendum 2026-12-09, N3). Absent reads as off:
   * a frame is still stripped, and dropped as `off`.
   */
  nextPromptOpen?: boolean;
  highlights?: WorkshopHighlightChoice;
  /**
   * The reply's to-do status frames, resolved before completion (ADR
   * 2026-11-19 D5): the open room's ids and each saved session named, read.
   * Used only for the reply it was resolved from. Absent, the open room's
   * changes still land, and a saved session's drop as not available.
   */
  todoStatus?: WorkshopReplyTodoStatusContext;
  /**
   * The reply's context-paths proposal, checked before completion (ADR
   * 2026-11-19 D27). Used only for the reply it was resolved from. Absent,
   * a frame is still stripped, and dropped as not checked.
   */
  locations?: WorkshopReplyLocationsContext;
  /** The reply's passage-search request, checked before completion (ADR 2026-11-20 D17), for that reply only. Absent, a frame is dropped as not listed. */
  passageSearch?: WorkshopReplyPassageSearchContext;
  goTo?: WorkshopReplyGoToContext;
  categorySearch?: WorkshopReplyCategorySearchContext;
  draftEditRun?: WorkshopReplyDraftEditContext;
  reportBatch?: WorkshopReplyReportBatchContext;
  readAloud?: WorkshopReplyReadAloudContext;
  /**
   * What a run that is not adopted does with its writer turn (ADR 2026-11-20 D19a): `abandon` (the default) keeps
   * it; `rollback` removes it, where the run is given up and while it is still the active run. Names no feature.
   */
  notAdopted?: 'abandon' | 'rollback';
  /** Commit the run's held exchange (the engine's `deferRetention`), once the reply is adopted; absent, the engine already committed it. */
  commitRetained?: () => boolean;
  /** The receipt this reply carries when it answers a delivery of search results (D19a): stamped in the reply's own commit. */
  passageSearchDelivery?: WorkshopPassageSearchDelivery;
  categorySearchDelivery?: WorkshopCategorySearchDelivery;
  /** The reply pressed, when this run answers a Try again (ADR 2026-12-04 D5): stamped on the reply in its own commit. */
  trailerRetryAnswer?: { readonly sourceTurnId: string };
  log: (line: string) => void;
  events: WorkshopRunCompletionEvents;
}

/**
 * Settle a resolved provider result against the session. Returns the adopted
 * turn, or undefined when the result was cancelled, unusable, or refused.
 */
export function completeWorkshopRun(input: WorkshopRunCompletionInput): WorkshopTurn | undefined {
  const { session, requestId, label, result, copy, events } = input;
  const truncated = isAgentRunIncomplete(result.finishReason);
  // Given up here, never after: `abandonRun` clears the active run, and a rollback then finds nothing (D19a).
  const giveUp = (): void => { if (input.notAdopted !== 'rollback' || !session.rollbackMessageRun(requestId)) { session.abandonRun(requestId); } };

  if (input.aborted) {
    input.log(`Run cancelled: ${requestId} (${label}, ${result.content.length} chars discarded)`);
    giveUp();
    if (input.createsRetainedConversation && result.conversationId) {
      input.discardConversation(result.conversationId);
    }
    events.streamCompleted(requestId, '', true);
    events.status(copy.cancelledStatus);
    return undefined;
  }

  if (isApiKeyNotConfiguredWarning(result.content)) {
    giveUp();
    events.streamCompleted(requestId, '', true);
    events.error(copy.apiKeyMissingError, result.content);
    return undefined;
  }

  if (input.createsRetainedConversation && !result.conversationId) {
    giveUp();
    events.streamCompleted(requestId, '', true);
    events.error(
      copy.retentionFailedError,
      'The participant response did not return a retained conversation.'
    );
    return undefined;
  }

  // No usable reply: the host wrote the line (ADR 2026-07-10, addendum 2026-12-22b T9). The run says so, never the text.
  const hostWritten = result.replySource === 'host-fallback';
  if (hostWritten && input.notAdopted === 'rollback') {
    // It answers nothing, so the card or warning it was for stays to be pressed again; the writer reads why.
    giveUp();
    if (input.createsRetainedConversation && result.conversationId) {
      input.discardConversation(result.conversationId);
    }
    events.streamCompleted(requestId, '', true);
    events.error(`${label} sent no reply.`, result.content);
    input.log(`Run answered nothing: ${requestId} (${label}, finish=${result.finishReason ?? 'unknown'}); rolled back`);
    return undefined;
  }

  // Adopt BEFORE announcing completion: a zombie (session reset or run
  // preempted after dispatch) must not stream its full content to the webview
  // as if it landed, and it always leaves a log trail before the API-billed
  // turn evaporates.
  //
  // The reply's tail has one owner (ADR 2026-11-04 D6, PR #192 F-01): the
  // project-memory frame is split off first, and every other reader takes
  // the rest. Completion diagnostics only record counts and closed outcomes.
  const memoryContext = input.memory ?? WORKSHOP_REPLY_MEMORY_CLOSED;
  const todoContext = input.todoStatus?.reply === result.content ? input.todoStatus : undefined;
  const controls = extractWorkshopReplyControls(result.content, {
    memoryOpen: memoryContext.open,
    reactions: { open: input.reactionsOpen === true, hasTarget: session.personaReplyReactionTarget(requestId) !== undefined },
    todoStatus: { openRoomIds: todoContext?.openRoom?.ids ?? [] },
    // N2: a host or guest reply, never a search-results delivery's answer (an edit offer's answer completes elsewhere).
    nextPrompt: {
      open: input.nextPromptOpen === true,
      allowedRun: session.isPersonaReplyRun(requestId) && !input.passageSearchDelivery && !input.categorySearchDelivery
    },
    // A reply cut at its ceiling (amendment 2026-12-17b): the frame it cut is `cut-off`, and the engine's notice is kept.
    cutOff: workshopReplyCutOff(result.finishReason)
  });
  // The engine's notice, set aside before the trailers were read, follows whatever the bubble shows.
  const withNotice = (text: string): string => withWorkshopTruncationNotice(text, controls.truncationNotice);
  const memory = settleWorkshopMemoryProposals(controls.memory, memoryContext, input.memoryAutoSave && {
    webResearchAttached: result.webResearchAttached === true,
    autoSavesInRoom: input.memoryAutoSavesInRoom ?? (() => countWorkshopRoomAutoSaves(session.readRoomLedger()))
  });
  // A context resolved for another reply stages nothing here: every frame is the typed `not-staged`.
  const fileEdits: Pick<WorkshopReplyEditsContext, 'proposals' | 'logs' | 'drops' | 'editOffers'> = input.fileEdits?.reply === result.content
    ? input.fileEdits
    : notStagedFileEdits(controls.fileEdits ? controls.fileEdits.proposals.length + controls.fileEdits.rejections.length : 0);
  // Settled in the same synchronous step as the commit below, so an open to-do stays open until it lands.
  const todos = settleWorkshopReplyTodoStatus(controls.todoStatus, todoContext, (id) => session.findTodo(id));
  const locations = settleWorkshopReplyLocations(controls.locations, input.locations?.reply === result.content ? input.locations : undefined);
  const categorySearch = settleWorkshopReplyCategorySearch(controls.categorySearch, input.categorySearch?.reply === result.content ? input.categorySearch : undefined);
  const reportBatch = controls.reportBatch && settleWorkshopReplyReportBatch(
    controls.reportBatch, input.reportBatch?.reply === result.content ? input.reportBatch : undefined,
    session.isPersonaReplyRun(requestId), session.draftEditExcerptVersion(requestId)
  );
  const readAloud = controls.readAloud && settleWorkshopReplyReadAloud(
    controls.readAloud, input.readAloud?.reply === result.content ? input.readAloud : undefined, session.isPersonaReplyRun(requestId)
  );
  const draftEditRun = controls.draftEditRun && settleWorkshopReplyDraftEdit(
    controls.draftEditRun, input.draftEditRun?.reply === result.content ? input.draftEditRun : undefined,
    session.isPersonaReplyRun(requestId), session.draftEditExcerptVersion(requestId)
  );
  const passageSearch = settleWorkshopReplyPassageSearch(controls.passageSearch, input.passageSearch?.reply === result.content ? input.passageSearch : undefined);
  for (const line of [...memory.logs, ...fileEdits.logs, ...(controls.reaction?.rejections ?? []).map(workshopReplyReactionDropLog), ...todos.logs,
    ...locations.logs, ...passageSearch.logs, ...categorySearch.logs]) {
    input.log(`${line} (${label})`);
  }
  // A saved ref's read is used only for the reply it was read from (ADR 2026-12-04 D12).
  const goToContext = input.goTo && { ...input.goTo, saved: input.goTo.saved?.reply === result.content ? input.goTo.saved : undefined };
  const goTo = controls.goTo && settleWorkshopReplyGoTo(controls.goTo, goToContext, session);
  // A tab that holds a saved session is linked by its session, so its record says saved (amendment 2026-12-29 T6).
  const goToRef = controls.goTo?.ref;
  const goToSaved = !!goTo?.savedTarget || (goToRef !== undefined && parseWorkshopSavedTurnRef(goToRef) !== undefined);
  const goToTab = !goToSaved && goToRef !== undefined && parseWorkshopOpenTabRef(goToRef) !== undefined;
  const reply = controls.rest;
  const actionableFindings = inspectWorkshopActionableFindings(reply);
  if (actionableFindings.outcome !== 'absent') {
    input.log(
      `Actionable findings ${actionableFindings.outcome}: ${actionableFindings.findings.length} items (${label}${actionableFindings.outcome === 'rejected' ? `; reason=${actionableFindings.rejection}` : ''})`
    );
  }
  const widgetRecommendation = inspectWorkshopWidgetRecommendation(
    reply,
    WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY
  );
  const unavailableWidgetSource = widgetRecommendation.outcome === 'accepted'
    ? unavailableWidgetSourceReference(session, widgetRecommendation.recommendation)
    : undefined;
  const recommendationRejected = widgetRecommendation.outcome === 'rejected'
    || unavailableWidgetSource !== undefined;
  const recommendationWidgetId = widgetRecommendation.outcome === 'accepted'
    ? widgetRecommendation.recommendation.widgetId
    : widgetRecommendation.outcome === 'rejected'
      ? widgetRecommendation.widgetId
      : undefined;
  if (recommendationRejected) {
    const rejectionReason = unavailableWidgetSource
      ? `unavailable_source_reference:${unavailableWidgetSource}`
      : widgetRecommendation.outcome === 'rejected'
        ? widgetRecommendationRejectionReason(widgetRecommendation)
        : undefined;
    input.log(
      'Widget recommendation rejected '
      + `(${label}${recommendationWidgetId ? `; widget=${recommendationWidgetId}` : ''}${
        rejectionReason ? `; reason=${rejectionReason}` : ''
      })`
    );
    input.log(
      `Rejected widget recommendation response (${label}`
      + `${recommendationWidgetId ? `; widget=${recommendationWidgetId}` : ''}; `
      + `${result.content.length} characters)`
    );
  }
  const prose = widgetRecommendation.outcome !== 'absent'
    ? stripWorkshopWidgetRecommendationControl(reply)
    : reply;
  const parts = session.isPersonaReplyRun(requestId) ? parseWorkshopReplyParts(prose) : { content: prose };
  const strippedDisplayContent = parts.content;
  // A control-only reply (a widget, a memory proposal, a file edit, or any
  // of them together) leaves no provider prose to show, so completion
  // writes the displayed note itself, and the turn must not be attributed
  // to a model (Astra F-02, completion-stage note; ADR 2026-11-04 D6).
  const { trailers } = controls;
  // A reply of edit offers alone names nothing: it reads "Replied without a message." (ADR 2026-11-10 addendum).
  const hostWritesDisplay = (widgetRecommendation.outcome !== 'absent' || parts.content !== prose || trailers.memory || trailers.fileEdits
    || trailers.reaction !== undefined || controls.editOffers !== undefined || trailers.todos === true
    || trailers.locations === true || trailers.passageSearch === true || trailers.categorySearch === true || trailers.draftEditRun === true || trailers.reportBatch === true || trailers.readAloud === true || controls.highlights !== undefined || controls.goTo !== undefined
    || controls.nextPrompt !== undefined) && strippedDisplayContent.trim().length === 0;
  const target = input.highlights;
  const highlightChoice = target?.requestId === requestId && target.reply === result.content && target.roomRevision === session.readRoomRevision()
    && (target.targetKind !== 'excerpt' || target.excerptVersion === session.getExcerptVersion())
    && session.personaReplyReactionTarget(requestId) ? target : undefined;
  const highlightTarget = highlightChoice?.kind === 'approved' ? highlightChoice : undefined;
  const keepsHighlights = highlightTarget !== undefined && controls.highlights?.set !== undefined;
  // The bubble names only what landed (#71 H7): each kind from its own settlement, the counts the outcomes record
  // carries, never the frames found. Whether the host writes the line at all still reads the frames found above.
  const kinds = {
    goTo: !!(goTo?.target || goTo?.savedTarget || goTo?.tabTarget),
    goToSaved: !!goTo?.savedTarget,
    goToTab: !!goTo?.tabTarget,
    highlights: keepsHighlights,
    memory: memory.proposals.length > 0,
    fileEdits: fileEdits.proposals.length > 0,
    todos: (todos.commit?.rows.length ?? 0) > 0,
    locations: locations.card !== undefined,
    passageSearch: passageSearch.card !== undefined,
    categorySearch: categorySearch.card !== undefined,
    draftEditRun: draftEditRun?.card !== undefined,
    reportBatch: reportBatch?.card !== undefined,
    readAloud: readAloud?.card !== undefined,
    nextPrompt: controls.nextPrompt?.text !== undefined
  };
  const landedAny = kinds.goTo || kinds.highlights || kinds.memory || kinds.fileEdits || kinds.todos || kinds.locations
    || kinds.passageSearch || kinds.categorySearch || kinds.draftEditRun || kinds.reportBatch || kinds.readAloud || kinds.nextPrompt;
  // R1: a reply that was only its reaction is drawn as a slim line; with cards or a widget it is a reply.
  // The ledger's line names only a reaction that lands (PR #247 M1); retention keeps the reply's intent.
  const kept = controls.reaction?.reaction;
  const hostLine = hostWritesDisplay && widgetRecommendation.outcome === 'absent';
  const reaction = controls.reaction && {
    reaction: kept,
    // A cut-off reply is never drawn as a slim reaction line: its notice must show.
    only: hostLine && !landedAny && !controls.truncationNotice,
    ...(hostLine ? { unlandedContent: withNotice(workshopTrailersOnlyReplyLine(kinds)) } : {}),
    outcome: (outcome: WorkshopPersonaReactionOutcome) => input.log(outcome === 'added'
      ? `Persona reaction kept (reaction=${kept}; ${label})`
      : `Persona reaction dropped (reason=${outcome}; reaction=${kept}; ${label})`)
  };
  const displayContent = withNotice(!hostWritesDisplay
    ? strippedDisplayContent
    : widgetRecommendation.outcome === 'absent'
      ? workshopTrailersOnlyReplyLine({ ...kinds, ...(kept ? { reaction: kept } : {}) })
      : recommendationRejected
        ? `${label}'s widget setup could not be displayed on that pass. Ask ${label} to try again.`
        : `${label} returned a widget setup without an accompanying note.`);
  // An offer says what the reply's prose holds (ADR 2026-11-10 D1): settled once the display is known.
  const editOffers = settleWorkshopReplyEditOffers(controls.editOffers, fileEdits.editOffers,
    { content: displayContent, hostWritten: hostWritesDisplay }, (line) => input.log(`${line} (${label})`));
  let turn = session.completeRun(
    requestId,
    displayContent,
    result.usage,
    truncated,
    result.conversationId,
    actionableFindings.findings,
    result.citations,
    widgetRecommendation.outcome === 'accepted' && !unavailableWidgetSource
      ? widgetRecommendation.recommendation
      : undefined,
    hostWritesDisplay ? undefined : workshopTurnModelOf(result),
    memory.proposals,
    fileEdits.proposals,
    editOffers,
    undefined,
    reaction,
    // What became of the reply's notes and file edits, for the persona's next message (ADR 2026-11-17 D13).
    buildWorkshopTrailerOutcomes({
      memory: { cards: memory.proposals.length, drops: memory.drops },
      fileEdits: { proposals: fileEdits.proposals, drops: fileEdits.drops },
      todos: { changes: todos.commit?.rows.length ?? 0, drops: todos.drops },
      locations: { cards: locations.card ? 1 : 0, drops: locations.drops, patterns: locations.patterns },
      goTo: goTo && { kept: goTo.target || goTo.savedTarget || goTo.tabTarget ? 1 : 0, drops: goTo.drops, saved: goToSaved, tab: goToTab },
      nextPrompt: controls.nextPrompt && { kept: controls.nextPrompt.text === undefined ? 0 : 1, drops: controls.nextPrompt.rejections },
      categorySearch: { cards: categorySearch.card ? 1 : 0, drops: categorySearch.drops },
      draftEditRun: draftEditRun && { cards: draftEditRun.card ? 1 : 0, drops: draftEditRun.drops },
      reportBatch: reportBatch && { cards: reportBatch.card ? 1 : 0, drops: reportBatch.drops },
      readAloud: readAloud && { cards: readAloud.card ? 1 : 0, drops: readAloud.drops },
      passageSearch: { cards: passageSearch.card ? 1 : 0, drops: passageSearch.drops }
    }),
    todos.commit,
    locations.card,
    { request: passageSearch.card, delivery: input.passageSearchDelivery },
    highlightTarget && controls.highlights?.set ? { source: highlightTarget.source, set: controls.highlights.set } : undefined,
    result.serviceTiers,
    result.inferenceCalls,
    hostWritesDisplay ? undefined : parts.replyPartStarts,
    { request: categorySearch.card, delivery: input.categorySearchDelivery },
    goTo?.target,
    goTo?.savedTarget,
    draftEditRun?.card,
    reportBatch?.card,
    readAloud?.card,
    goTo?.tabTarget
  );
  if (!turn) {
    if (input.createsRetainedConversation && result.conversationId) {
      input.discardConversation(result.conversationId);
    }
    events.streamCompleted(requestId, '', true);
    input.log(
      `Discarded zombie completion: ${requestId} (${label}) — session was reset or the run preempted mid-stream`
    );
    return undefined;
  }
  if (hostWritten) {
    turn = session.recordHostWrittenReply(turn.id) ?? turn;
  }
  // Adopted: only now is a held exchange retained, before the mark that describes it is recorded.
  if (input.commitRetained && !input.commitRetained()) {
    input.log(`Reply adopted without its retained exchange (${label})`);
  }
  // What a Try again needs, in the reply's own commit (ADR 2026-12-04 D4, D5): the dropped frames' text, host-only.
  const droppedFrames = workshopDroppedTrailerFrames(result.content, controls.trailerFrames, turn.trailerOutcomes);
  turn = (droppedFrames && session.recordDroppedTrailerFrames(turn.id, droppedFrames)) || turn;
  turn = (input.trailerRetryAnswer
    && session.recordTrailerRetryAnswer(turn.id, { sourceTurnId: input.trailerRetryAnswer.sourceTurnId, trailersOnly: hostWritesDisplay })) || turn;
  // The suggestion, in the reply's own commit (N4); its log is counts and reasons, never the text (N12).
  turn = (controls.nextPrompt?.text !== undefined && session.recordNextPrompt(turn.id, controls.nextPrompt.text)) || turn;
  if (turn.trailerOutcomes?.draftEditRun) {
    input.log(`Workshop Draft Edit turn=${turn.id} pass=${turn.draftEditRun?.pass ?? 'none'} ${JSON.stringify(turn.trailerOutcomes.draftEditRun)}`);
  }
  if (turn.trailerOutcomes?.nextPrompt) {
    input.log(`Workshop next prompt: ${JSON.stringify(turn.trailerOutcomes.nextPrompt)} (turn=${turn.id}; ${label})`);
  }
  if (turn.trailerOutcomes?.goTo) {
    input.log(`Workshop go-to message: ${JSON.stringify(turn.trailerOutcomes.goTo)}`);
  }
  if (controls.highlights && (turn.participant === 'host' || turn.participant === 'guest')) {
    const counts = displayCommittedWorkshopHighlights(turn, controls.highlights, highlightChoice);
    turn = session.recordHighlightOutcome(turn.id, counts) ?? turn;
    input.log(`Workshop highlights: ${JSON.stringify(counts)}`);
  }
  reportWorkshopEditOffers(editOffers, turn, (line) => input.log(`${line} (${label})`));

  try {
    announceCommittedRun(input, turn, {
      widgetRecommendation,
      unavailableWidgetSource,
      // The session may have rewritten the host's line when a reaction did not land.
      displayContent: turn.content,
      truncated
    });
    input.settleCommittedRun?.(turn);
  } finally {
    // The history is committed whether or not settlement finished, so the
    // mark is always recorded: it describes whatever the participant now is.
    recordWorkshopRetainedHistoryCommit({
      session,
      turn,
      conversationId: result.conversationId,
      readRetainedHistory: input.readRetainedHistory,
      log: input.log
    });
  }
  if (memory.autoSave.length > 0 && turn.memoryProposals) {
    input.memoryAutoSave?.(turn, memory.autoSave);
  }
  // A saved session's rows committed `saving`: their writes run just after the commit (ADR 2026-11-19 D5).
  if (todos.writes.length > 0) {
    todoContext?.afterCommit?.(turn.id, todos.writes);
  }
  return turn;
}

function notStagedFileEdits(frames: number): Pick<WorkshopReplyEditsContext, 'proposals' | 'logs' | 'drops'> {
  const drops = Array.from({ length: frames }, (): WorkshopFileEditProposalDrop => ({ at: 'completion', reason: WORKSHOP_FILE_EDIT_NOT_STAGED }));
  return { proposals: [], logs: drops.map(workshopFileEditProposalDropLog), drops };
}

function announceCommittedRun(
  input: WorkshopRunCompletionInput,
  turn: WorkshopTurn,
  completion: {
    widgetRecommendation: ReturnType<typeof inspectWorkshopWidgetRecommendation>;
    unavailableWidgetSource: string | undefined;
    displayContent: string;
    truncated: boolean;
  }
): void {
  const { label, requestId, result, events } = input;
  const { widgetRecommendation, unavailableWidgetSource, displayContent, truncated } = completion;
  if (widgetRecommendation.outcome === 'accepted' && !unavailableWidgetSource) {
    const attached = turn.widgetRecommendation !== undefined;
    input.log(
      `Widget recommendation ${attached ? 'accepted' : 'rejected'} `
      + `(${label}; widget=${widgetRecommendation.recommendation.widgetId}`
      + `${attached ? '' : '; reason=participant_not_persona'})`
    );
  }

  if (widgetRecommendation.outcome === 'rejected') {
    const notice = widgetRecommendationRejectionNotice(label, widgetRecommendation);
    events.widgetRecommendationRejected(notice.message, notice.details);
  } else if (unavailableWidgetSource && widgetRecommendation.outcome === 'accepted') {
    const notice = {
      message: `${label}'s ${workshopWidgetLabel(
        widgetRecommendation.recommendation.widgetId
      )} setup could not be prepared.`,
      details: `It referenced context that is no longer available (${unavailableWidgetSource}). Ask ${label} to try again.`
    };
    events.widgetRecommendationRejected(notice.message, notice.details);
  }

  events.streamCompleted(requestId, displayContent, false, result.usage, truncated);
  events.turnCompleted(turn);
}

/**
 * Persona output may name only source addresses the current session minted.
 * Syntax is validated in the pure frame parser; availability belongs here,
 * where the session aggregate is in scope. A later removal still fails
 * visibly at Generate, because source bodies are deliberately resolved live.
 */
function unavailableWidgetSourceReference(
  session: WorkshopSessionService,
  recommendation: WorkshopWidgetRecommendation
): string | undefined {
  let references: readonly WorkshopWidgetSourceReference[];
  switch (recommendation.widgetId) {
    case 'gesture-playground':
    case 'creative-variations':
      references = recommendation.seed?.sourceReferences ?? [];
      break;
    case 'show-vs-tell':
      references = recommendation.seed.sourceReferences;
      break;
    case 'lexical-gravity':
      references = [];
      break;
    default:
      return assertNeverWidgetRecommendation(recommendation);
  }
  for (const reference of references) {
    if (reference.kind === 'active-excerpt') {
      if (!session.getExcerpt()) {
        return 'active-excerpt';
      }
      continue;
    }
    if (!session.getContextAttachment(reference.attachmentId)) {
      return `context-attachment:${reference.attachmentId}`;
    }
  }
  return undefined;
}

function assertNeverWidgetRecommendation(value: never): never {
  throw new Error(`Unhandled Workshop widget recommendation: ${JSON.stringify(value)}`);
}
