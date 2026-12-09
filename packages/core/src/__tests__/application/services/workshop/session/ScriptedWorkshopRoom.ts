/**
 * A scripted Workshop room for retained-history tests (ADR 2026-09-30).
 *
 * It drives a real `WorkshopSessionService`, a real `ConversationManager`
 * standing in for the provider store, the real room-delivery service, and the
 * production completion boundary (`completeWorkshopRun`,
 * `WorkshopAnalysisSidePass.adoptWriterReport`) with the same sequencing the
 * room handler uses:
 *
 *   prepare room delivery → begin the run → [capability evidence] →
 *   commit provider history → complete with settlement → mark
 *
 * After every step that leaves the room at rest it captures an oracle snapshot
 * of BOTH halves — the exported aggregate and the conversation archive — the
 * same pair `capture()` persists. Sprint 01 proves marks exact at every rest
 * point; Sprint 02 rewinds to each one and compares (the equivalence oracle).
 */

import { resolveWorkshopReplyEdits, type WorkshopReplyEditsContext } from '@/application/services/workshop/fileEdits/WorkshopReplyEditOffers';
import {
  completeWorkshopEditOfferRun,
  workshopEditOfferRetainedReply
} from '@/application/services/workshop/fileEdits/WorkshopEditOfferAnswerCompletion';
import type { FileEditStaging } from '@/domain/models/FileEditStaging';
import { workshopEditOfferRequestLine } from '@shared/constants/workshopEditOfferWords';
import { workshopEditOfferAnswerVerdict } from '@/utils/workshopEditOfferAnswer';
import type { WorkshopReplyMemoryContext } from '@/application/services/workshop/memory/WorkshopReplyMemory';
import {
  completeWorkshopRun,
  workshopMessageCompletionCopy,
  workshopSynthesisCompletionCopy,
  WorkshopRunCompletionEvents
} from '@/application/services/workshop/WorkshopRunCompletion';
import { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
import { WorkshopRoomDeliveryService } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import {
  prepareWorkshopReactionDelivery,
  stageWorkshopReactionDelivery,
  workshopReactionHoldsAfterCatchUp,
  workshopReactionHoldsTranscript,
  type WorkshopReactionHolds
} from '@/application/services/workshop/reactions/WorkshopReactionDeliveryStage';
import { workshopReactionInviteFor } from '@/application/services/workshop/reactions/WorkshopReactionInvite';
import {
  workshopTrailerOutcomeFrames,
  type WorkshopTrailerOutcomesReader
} from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerOutcomesFrame';
import type {
  WorkshopConversationLogicalKey,
  WorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import type {
  WorkshopMessageAttachment,
  WorkshopMessageAttachmentInput
} from '@/application/services/workshop/WorkshopSessionRecords';
import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import {
  WORKSHOP_STANDING_DIRECTIVE_OPERATIONS
} from '@/application/services/workshop/directives/WorkshopStandingDirectiveOperations';
import {
  builtInLexicalGravityLens
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityLenses';
import {
  ConversationArchiveEntryV1,
  ConversationManager
} from '@orchestration/ConversationManager';
import type { OpenRouterMessage } from '@providers/OpenRouterClient';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type {
  ContextSourceEntry,
  WorkshopChatTarget,
  WorkshopEditOfferKind,
  WorkshopGesturePlaygroundDraft,
  WorkshopPersonaId,
  WorkshopProjectMemoryDelivery,
  WorkshopToolId,
  WorkshopTurn
} from '@messages';
import { workshopWidgetArtifactKind } from '@shared/constants/workshopWidgets';
import { workshopMessageAttachmentKind } from '@shared/constants/workshopThreadArtifactKinds';
import type { LogSink } from '@/platform';

export interface ScriptedRestPoint {
  label: string;
  headTurnId: string;
  workshop: WorkshopSessionStateV1;
  archive: ConversationArchiveEntryV1<WorkshopConversationLogicalKey>[];
}

export interface ScriptedAttachment {
  label: string;
  content: string;
  /** The staged input as production builds it (a Lightbox tile's, PR #151 F-01); otherwise a plain file. */
  input?: WorkshopMessageAttachmentInput;
}

const toolConversationName = (toolId: WorkshopToolId): string =>
  toolId === 'dialogue'
    ? 'dialogue-microbeat-assistant'
    : toolId === 'prose'
      ? 'prose-assistant'
      : `writing-tools-${toolId}`;

const GESTURE_DRAFT: WorkshopGesturePlaygroundDraft = {
  targetPhrase: 'she smiled',
  writerInstructions: '',
  contextText: '',
  characterNotes: '',
  sourceReferences: [],
  dictionaryMarkdown: '# Gesture Dictionary\n\nA quiet refusal.',
  menu: Array.from({ length: 4 }, (_, index) => ({
    heading: `Route ${index + 1}`,
    options: [`Option ${index + 1}.1`, `Option ${index + 1}.2`, `Option ${index + 1}.3`]
  })),
  selections: ['Option 1.1'],
  note: '',
  includeDictionaryInCommit: false
};

const silentEvents = (): WorkshopRunCompletionEvents => ({
  streamCompleted: () => undefined,
  turnCompleted: () => undefined,
  status: () => undefined,
  error: () => undefined,
  widgetRecommendationRejected: () => undefined
});

export class ScriptedWorkshopRoom {
  readonly session: WorkshopSessionService;
  readonly conversations = new ConversationManager();
  readonly delivery: WorkshopRoomDeliveryService;
  readonly restPoints: ScriptedRestPoint[] = [];
  /** Completion-boundary log lines, for asserting mark diagnostics. */
  readonly log: string[] = [];
  private clock = 1_000;
  private runCounter = 0;
  private readonly sidePass: WorkshopAnalysisSidePass;

  /** The project-memory context completion reads (ADR 2026-11-04 D6); closed unless a test opens it. */
  memoryContext?: WorkshopReplyMemoryContext;
  /** Save and tell me's saver (Slice 5); absent, a card waits as under Ask first. */
  memoryAutoSave?: (turn: WorkshopTurn, indexes: readonly number[]) => void;
  /** A reply's staged file edits (ADR 2026-11-05 D4): a test resolves them first; used only for the reply they match. */
  fileEdits?: WorkshopReplyEditsContext;
  /** Whether personas may react (ADR 2026-11-07 Q8); absent, a reaction trailer is dropped as `reactions-off`. */
  reactionsOpen?: boolean;
  /** Whether each reply's run had web search tools attached (Slice 5's hold). */
  webResearchAttached = false;

  constructor() {
    this.session = new WorkshopSessionService(() => ++this.clock);
    this.delivery = new WorkshopRoomDeliveryService(this.session);
    const assistant = {
      readWorkshopRetainedHistory: (id: string) =>
        this.conversations.getCommittedHistoryCounts(id),
      discardConversation: (id: string) => this.conversations.deleteConversation(id)
    } as unknown as AssistantToolService;
    const sink: LogSink = {
      appendLine: (line: string) => this.log.push(line),
      clear: () => undefined,
      show: () => undefined
    };
    this.sidePass = new WorkshopAnalysisSidePass(assistant, this.session, sink);
  }

  /** A fresh excerpt-scoped room: start marker plus a pinned passage. */
  start(excerpt = 'The first cup waits on the sill.'): this {
    this.session.recordSessionMarker('start', 'Session started.');
    this.session.setExcerpt({ text: excerpt, source: { kind: 'manual' } });
    this.session.setSessionScope('excerpt');
    return this.rest('start');
  }

  /**
   * @param options.resources Labels the capability rounds deliver, in round
   * order; re-using a label re-delivers that resource.
   * @param options.reply The host's reply, when a test needs its content
   * (for example a `### Next steps` section that yields findings).
   */
  hostMessage(
    text: string,
    options: {
      capabilityRounds?: number;
      attachment?: ScriptedAttachment;
      resources?: string[];
      reply?: string;
      /** Project memory this message delivered, staged as the persona capability stages it (D14). */
      projectMemory?: WorkshopProjectMemoryDelivery;
    } = {}
  ): WorkshopTurn {
    this.session.setChatTarget({ kind: 'host' });
    const staged = this.stage(options.attachment);
    const requestId = this.requestId('host');
    const roomDelivery = this.delivery.prepare({ kind: 'host' });
    const pendingHostUpdates = this.session.hasHostConversation()
      ? this.session.collectPendingHostUpdates()
      : { contextAttachments: this.session.prepareInitialHostContextDelivery() };
    const reactions = this.reactions({ kind: 'host' }, this.session.hasHostConversation() ? 'update' : 'start',
      workshopReactionHoldsAfterCatchUp(this.session.readRoomLedger(), { kind: 'host' }, roomDelivery));
    const outcomes = this.outcomes({ kind: 'host' });
    const writerTurn = this.session.beginPersonaMessage(requestId, text, this.refs(staged));
    reactions.stage(requestId);
    if (options.projectMemory) {
      this.session.stageProjectMemoryDelivery(requestId, options.projectMemory);
    }
    const evidence = this.recordCapabilityEvidence(requestId, options.capabilityRounds ?? 0);
    const replyContent = options.reply ?? `Host reply to "${text}".`;
    const conversationId = this.commitHistory(
      this.session.getHostConversationId(),
      `workshop_persona_${this.session.getSelectedPersonaId()}`,
      `${reactions.lead}${this.invite(requestId)}${outcomes}[host] ${text}`,
      replyContent,
      evidence,
      options.resources
    );
    const reply = this.complete(requestId, 'Jill', conversationId, replyContent, () => {
      this.delivery.commit(roomDelivery);
      if (pendingHostUpdates) {
        this.session.commitPendingHostUpdates(pendingHostUpdates);
      }
      this.shipAttachments(staged, writerTurn, { kind: 'host' }, true);
    });
    this.rest(`host reply: ${text}`);
    return reply;
  }

  /**
   * A committed one-shot widget sent to the host, sequenced as the widget
   * commit route and the room handler do: config and `ta-N` minted first,
   * the artifact published with the writer turn before inference, linkage and
   * the manifest row stamped at room acceptance, and the mark recorded after
   * the reply settles.
   */
  hostWidgetCommit(): WorkshopTurn {
    this.session.setChatTarget({ kind: 'host' });
    const config = this.session.createWidgetConfig({
      widgetId: 'gesture-playground',
      draft: GESTURE_DRAFT
    });
    const artifactId = this.session.mintWidgetArtifactId();
    const artifact = {
      label: 'Gesture Playground',
      content: 'Gesture directions I want:\n· Option 1.1',
      selectionCount: 1
    };
    const requestId = this.requestId('widget');
    const roomDelivery = this.delivery.prepare({ kind: 'host' });
    const pendingHostUpdates = this.session.hasHostConversation()
      ? this.session.collectPendingHostUpdates()
      : { contextAttachments: this.session.prepareInitialHostContextDelivery() };
    const writerTurn = this.session.beginPersonaMessage(
      requestId,
      'Here are the directions I want.',
      undefined,
      {
        widgetId: 'gesture-playground',
        widgetConfigId: config.id,
        rail: 'thread-artifact',
        artifactId,
        selectionCount: artifact.selectionCount
      }
    );
    this.session.recordRoomThreadArtifacts(writerTurn.id, [{
      id: artifactId,
      kind: workshopWidgetArtifactKind('gesture-playground'),
      name: artifact.label,
      content: artifact.content
    }]);
    this.session.recordWidgetCommit(config.id, { turnId: writerTurn.id, artifactId });
    this.session.recordWidgetArtifactDelivery(
      artifactId,
      artifact.label,
      artifact.content.length,
      { kind: 'host' }
    );
    const conversationId = this.commitHistory(
      this.session.getHostConversationId(),
      `workshop_persona_${this.session.getSelectedPersonaId()}`,
      `[host] gesture directions ${artifactId}`,
      'Host reply to the gesture directions.'
    );
    const reply = this.complete(requestId, 'Jill', conversationId, 'Host reply to the gesture directions.', () => {
      this.delivery.commit(roomDelivery);
      if (pendingHostUpdates) {
        this.session.commitPendingHostUpdates(pendingHostUpdates);
      }
    });
    this.rest('host reply: gesture directions');
    return reply;
  }

  /**
   * Install a standing prose directive the way the directive service does
   * between runs. Its retained-prompt replacement is left out: it rewrites
   * system prompts, which no conversation archive persists.
   */
  installStandingDirective(): WorkshopTurn {
    const request = WORKSHOP_STANDING_DIRECTIVE_OPERATIONS.prepareApply({
      requestToken: 'scripted-directive',
      widgetId: 'lexical-gravity',
      draft: {
        lensSlug: 'photography',
        applicationMode: 'interpret',
        evidenceMode: 'blend',
        weight: 60,
        reach: 2,
        metaphorPull: true,
        resolvedLens: builtInLexicalGravityLens('photography')!
      }
    });
    const preparedConfig = this.session.prepareWidgetConfigCreation(request.widgetConfigInput);
    const preparedDirective = this.session.prepareStandingDirectiveUpsert({
      family: request.family,
      widgetId: request.widgetId,
      widgetConfigId: preparedConfig.config.id,
      revision: preparedConfig.config.revision
    });
    const turn = this.session.commitStandingDirectiveMutation(preparedDirective, preparedConfig);
    this.rest('standing directive installed');
    return turn;
  }

  /** Writer-requested tool run: report (sidecar commit) then host synthesis. */
  toolRun(
    toolId: WorkshopToolId,
    options: { projectMemory?: WorkshopProjectMemoryDelivery } = {}
  ): { report: WorkshopTurn; synthesis: WorkshopTurn } {
    const toolRequestId = this.requestId(`tool-${toolId}`);
    this.session.beginToolRun(toolId, toolRequestId);
    const toolConversationId = this.commitHistory(
      undefined,
      toolConversationName(toolId),
      `[tool ${toolId}] analyze the excerpt`,
      `${toolId} report.`
    );
    const completion = this.sidePass.adoptWriterReport({
      requestId: toolRequestId,
      content: `${toolId} report.`,
      conversationId: toolConversationId,
      toolId
    });
    if (!completion) {
      throw new Error(`Scripted ${toolId} report was refused`);
    }
    // The aggregate holds no run between the report commit and synthesis.
    this.rest(`${toolId} report`);

    const roomDelivery = this.delivery.prepare({ kind: 'host' });
    const pendingHostUpdates = this.session.hasHostConversation()
      ? this.session.collectPendingHostUpdates()
      : { contextAttachments: this.session.prepareInitialHostContextDelivery() };
    // A synthesis request tells the host of its last reply's trailers, as a writer's message does.
    const outcomes = this.outcomes({ kind: 'host' });
    const synthesisRequestId = this.requestId(`synthesis-${toolId}`);
    this.session.beginPersonaSynthesis(synthesisRequestId, completion.turn.id);
    if (options.projectMemory) {
      this.session.stageProjectMemoryDelivery(synthesisRequestId, options.projectMemory);
    }
    const hostConversationId = this.commitHistory(
      this.session.getHostConversationId(),
      `workshop_persona_${this.session.getSelectedPersonaId()}`,
      `${outcomes}[host] synthesize ${toolId}`,
      `Host synthesis of ${toolId}.`
    );
    const synthesis = completeWorkshopRun({
      session: this.session,
      requestId: synthesisRequestId,
      label: 'Jill synthesis',
      result: this.result(`Host synthesis of ${toolId}.`, hostConversationId),
      aborted: false,
      createsRetainedConversation: false,
      copy: workshopSynthesisCompletionCopy('Jill', toolId),
      discardConversation: (id) => this.conversations.deleteConversation(id),
      readRetainedHistory: (id) => this.conversations.getCommittedHistoryCounts(id),
      settleCommittedRun: () => {
        this.delivery.commit(roomDelivery);
        if (pendingHostUpdates) {
          this.session.commitPendingHostUpdates(pendingHostUpdates);
        }
      },
      log: (line) => this.log.push(line),
      events: silentEvents()
    });
    if (!synthesis) {
      throw new Error(`Scripted ${toolId} synthesis was refused`);
    }
    this.rest(`${toolId} synthesis`);
    return { report: completion.turn, synthesis };
  }

  directToolMessage(
    toolId: WorkshopToolId,
    text: string,
    options: { attachment?: ScriptedAttachment } = {}
  ): WorkshopTurn {
    const staged = this.stage(options.attachment);
    const requestId = this.requestId(`direct-${toolId}`);
    this.session.setChatTarget({ kind: 'tool', toolId });
    const writerTurn = this.session.beginDirectToolMessage(toolId, requestId, text, this.refs(staged));
    const conversationId = this.commitHistory(
      this.session.getToolSidecarConversationId(toolId),
      toolConversationName(toolId),
      `[tool ${toolId}] ${text}`,
      `${toolId} follow-up to "${text}".`
    );
    // Direct tool messages are private: they never publish room artifacts.
    const reply = this.complete(requestId, toolId, conversationId, `${toolId} follow-up to "${text}".`, () => {
      this.shipAttachments(staged, writerTurn, { kind: 'tool', toolId }, false);
    });
    this.rest(`${toolId} follow-up: ${text}`);
    return reply;
  }

  inviteGuest(personaId: WorkshopPersonaId, opening: string): WorkshopTurn {
    const requestId = this.requestId(`join-${personaId}`);
    const joinStart = this.session.beginPersonaGuestJoin(personaId, requestId, opening);
    const joinTurns = this.delivery.prepareJoinSnapshot(
      { kind: 'personaGuest', personaId },
      joinStart.turn.id
    );
    const reactions = this.reactions({ kind: 'personaGuest', personaId }, 'start',
      workshopReactionHoldsTranscript(joinTurns.map((turn) => turn.id)));
    reactions.stage(requestId);
    const conversationId = this.commitHistory(
      undefined,
      `workshop_guest_${personaId}`,
      `${reactions.lead}${this.invite(requestId)}[join ${personaId}] ${joinTurns.length} room turns; ${opening}`,
      `${personaId} joins.`
    );
    const reply = completeWorkshopRun({
      session: this.session,
      requestId,
      label: personaId,
      result: this.result(`${personaId} joins.`, conversationId),
      aborted: false,
      createsRetainedConversation: true,
      copy: workshopMessageCompletionCopy(personaId),
      discardConversation: (id) => this.conversations.deleteConversation(id),
      readRetainedHistory: (id) => this.conversations.getCommittedHistoryCounts(id),
      settleCommittedRun: () => {
        this.session.recordRoomThreadArtifactDeliveries(
          joinTurns.map((turn) => turn.id),
          { kind: 'personaGuest', personaId }
        );
      },
      log: (line) => this.log.push(line),
      events: silentEvents()
    });
    if (!reply) {
      throw new Error(`Scripted ${personaId} join was refused`);
    }
    this.session.setChatTarget({ kind: 'personaGuest', personaId });
    this.rest(`${personaId} joined`);
    return reply;
  }

  guestMessage(personaId: WorkshopPersonaId, text: string, options: { reply?: string } = {}): WorkshopTurn {
    const replyContent = options.reply ?? `${personaId} reply to "${text}".`;
    const requestId = this.requestId(`guest-${personaId}`);
    this.session.setChatTarget({ kind: 'personaGuest', personaId });
    const roomDelivery = this.delivery.prepare({ kind: 'personaGuest', personaId });
    const reactions = this.reactions({ kind: 'personaGuest', personaId }, 'update',
      workshopReactionHoldsAfterCatchUp(this.session.readRoomLedger(), { kind: 'personaGuest', personaId }, roomDelivery));
    const outcomes = this.outcomes({ kind: 'personaGuest', personaId });
    this.session.beginPersonaGuestMessage(personaId, requestId, text);
    reactions.stage(requestId);
    const conversationId = this.commitHistory(
      this.session.getPersonaGuestConversationId(personaId),
      `workshop_guest_${personaId}`,
      `${reactions.lead}${this.invite(requestId)}${outcomes}[guest ${personaId}] ${text}`,
      replyContent
    );
    const reply = this.complete(requestId, personaId, conversationId, replyContent, () => {
      this.delivery.commit(roomDelivery);
    });
    this.rest(`${personaId} reply: ${text}`);
    return reply;
  }

  /**
   * A reply whose trailers are staged first, as the room stages them (a
   * file-edit card, an edit offer): `send` is `hostMessage` or
   * `guestMessage` with that reply.
   */
  async withStagedReply(reply: string, staging: FileEditStaging, send: (reply: string) => WorkshopTurn): Promise<WorkshopTurn> {
    this.fileEdits = await resolveWorkshopReplyEdits({ reply, open: true, staging });
    try {
      return send(reply);
    } finally {
      this.fileEdits = undefined;
    }
  }

  /**
   * A press on a reply's edit offer (ADR 2026-11-10 D4, D5), sequenced as
   * the room handler runs it: the request turn, the author's own
   * conversation, the answer staged, then the answer's own completion.
   * Returns the answer turn, or undefined when the answer was none.
   */
  async editOfferPress(
    source: WorkshopTurn,
    kind: WorkshopEditOfferKind,
    answer: string,
    staging: FileEditStaging,
    /** One version of an offer with options, by its index (second addendum). */
    option?: number
  ): Promise<WorkshopTurn | undefined> {
    const offer = source.editOffers?.find((candidate) => candidate.kind === kind);
    if (!offer || !source.personaId) {
      throw new Error(`Scripted press: ${source.id} offers no ${kind}`);
    }
    const guest = source.participant === 'guest' ? source.personaId : undefined;
    const reader = guest ? { kind: 'personaGuest' as const, personaId: guest } : { kind: 'host' as const };
    const requestId = this.requestId(`press-${kind}`);
    const roomDelivery = this.delivery.prepare(reader);
    const request = { sourceTurnId: source.id, kind, ...(option !== undefined ? { option } : {}) };
    const optionLabel = option !== undefined ? offer.options?.[option] : undefined;
    const line = workshopEditOfferRequestLine(source.personaLabel ?? 'Jill', kind, optionLabel);
    if (guest) {
      this.session.beginPersonaGuestMessage(guest, requestId, line, undefined, undefined, request);
    } else {
      this.session.beginPersonaMessage(requestId, line, undefined, undefined, request);
    }
    const boundExcerpt = offer.target.kind === 'excerpt' && offer.target.documentUri
      ? { kind: 'excerpt' as const, documentUri: offer.target.documentUri, relativePath: offer.target.relativePath }
      : undefined;
    const fileEdits = await resolveWorkshopReplyEdits({ reply: answer, open: true, staging, ...(boundExcerpt ? { boundExcerpt } : {}) });
    const committed = workshopEditOfferAnswerVerdict(answer, { incomplete: false }) === undefined;
    const conversationId = guest
      ? this.session.getPersonaGuestConversationId(guest)
      : this.session.getHostConversationId();
    if (committed) {
      // The engine retains nothing for a rejected final reply.
      this.commitHistory(conversationId, 'press', `[press ${kind}] ${source.id}`, workshopEditOfferRetainedReply(kind, answer));
    }
    const turn = completeWorkshopEditOfferRun({
      session: this.session,
      requestId,
      label: source.personaLabel ?? 'Jill',
      result: this.result(answer, conversationId),
      aborted: false,
      createsRetainedConversation: false,
      copy: workshopMessageCompletionCopy(source.personaLabel ?? 'Jill'),
      discardConversation: (id) => this.conversations.deleteConversation(id),
      readRetainedHistory: (id) => this.conversations.getCommittedHistoryCounts(id),
      settleCommittedRun: () => this.delivery.commit(roomDelivery),
      // Suggestions on, as the room handler reads the setting (addendum 2026-12-09, N2): an answer still drops one.
      nextPromptOpen: true,
      ...(fileEdits ? { fileEdits } : {}),
      log: (entry) => this.log.push(entry),
      events: silentEvents()
    }, { request, offer, ...(optionLabel !== undefined ? { optionLabel } : {}), sourceAt: '2:02 pm', fileEditsOpen: () => true, commitRetained: () => true, settled: () => undefined });
    if (turn) {
      this.rest(`press answered: ${kind} on ${source.id}`);
    }
    return turn;
  }

  /**
   * Reaction delivery as the room handler does it (ADR 2026-11-07 D4, D6):
   * planned before the run begins, staged once it has. The frame leads the
   * scripted user message, so retained history shows what was delivered.
   */
  private reactions(
    reader: { kind: 'host' } | { kind: 'personaGuest'; personaId: WorkshopPersonaId },
    kind: 'start' | 'update',
    holds: WorkshopReactionHolds
  ): { lead: string; stage: (requestId: string) => void } {
    const plan = prepareWorkshopReactionDelivery(this.session, reader, kind, holds);
    return {
      lead: plan.frame ? `${plan.frame}\n` : '',
      stage: (requestId) => stageWorkshopReactionDelivery(this.session, requestId, reader, plan, (line) => this.log.push(line))
    };
  }

  /**
   * The per-turn reaction invite as the room handler adds it (2026-11-10
   * addendum): after the run began, only while persona reactions are on and
   * the run has a writer message to react to. It follows the reactions frame.
   */
  private invite(requestId: string): string {
    const invite = workshopReactionInviteFor(this.reactionsOpen === true, this.session.personaReplyReactionTarget(requestId));
    return invite ? `${invite}\n` : '';
  }

  /**
   * The host's line on the reader's last reply's trailers, as the room
   * handler adds it (ADR 2026-11-17 D14, D15): derived from the ledger's
   * latest reply, whether the conversation continues or starts again.
   */
  private outcomes(reader: WorkshopTrailerOutcomesReader | undefined): string {
    return workshopTrailerOutcomeFrames(reader, () => this.session.readRoomLedger(), (line) => this.log.push(line))
      .map((frame) => `${frame}\n`).join('');
  }

  dismissGuest(personaId: WorkshopPersonaId): this {
    const conversationId = this.session.dismissPersonaGuest(personaId);
    if (conversationId) {
      this.conversations.deleteConversation(conversationId);
    }
    return this.rest(`${personaId} dismissed`);
  }

  /** Revise the pinned passage: retires tool sidecars and queues the host frame. */
  reviseExcerpt(text: string): this {
    const replacement = this.session.replaceExcerpt({ text, source: { kind: 'manual' } });
    replacement.disposedConversationIds.forEach((id) => this.conversations.deleteConversation(id));
    return this.rest(`excerpt revised to v${replacement.excerpt.version}`);
  }

  addContext(label: string, content: string): this {
    this.session.addContextAttachment({
      kind: 'text',
      origin: 'writer',
      label,
      words: content.split(/\s+/).length,
      content
    });
    return this.rest(`context added: ${label}`);
  }

  /** A host message the writer cancels before any provider history commits. */
  cancelledHostMessage(text: string): WorkshopTurn {
    this.session.setChatTarget({ kind: 'host' });
    const requestId = this.requestId('cancelled-host');
    const writerTurn = this.session.beginPersonaMessage(requestId, text);
    completeWorkshopRun({
      session: this.session,
      requestId,
      label: 'Jill',
      result: this.result('', this.session.getHostConversationId()),
      aborted: true,
      createsRetainedConversation: false,
      copy: workshopMessageCompletionCopy('Jill'),
      discardConversation: (id) => this.conversations.deleteConversation(id),
      readRetainedHistory: (id) => this.conversations.getCommittedHistoryCounts(id),
      log: (line) => this.log.push(line),
      events: silentEvents()
    });
    this.rest(`cancelled: ${text}`);
    return writerTurn;
  }

  /** Both persisted halves exactly as `capture()` would pair them. */
  archive(): ConversationArchiveEntryV1<WorkshopConversationLogicalKey>[] {
    const state = this.session.exportCommittedState();
    const targets: Array<{ key: WorkshopConversationLogicalKey; conversationId: string }> = [];
    const hostId = this.session.getHostConversationId();
    if (state.participants.host.conversationKey && hostId) {
      targets.push({ key: 'host', conversationId: hostId });
    }
    for (const sidecar of state.participants.toolSidecars) {
      const id = this.session.getToolSidecarConversationId(sidecar.toolId);
      if (id) {
        targets.push({ key: sidecar.conversationKey, conversationId: id });
      }
    }
    for (const guest of state.participants.personaGuests) {
      const id = this.session.getPersonaGuestConversationId(guest.personaId);
      if (guest.conversationKey && guest.liveness === 'live' && id) {
        targets.push({ key: guest.conversationKey, conversationId: id });
      }
    }
    return this.conversations.exportConversations(targets);
  }

  rest(label: string): this {
    const headTurnId = this.session.readRoomLedger().at(-1)?.id;
    if (!headTurnId) {
      throw new Error(`Scripted rest point "${label}" has an empty ledger`);
    }
    this.restPoints.push({
      label,
      headTurnId,
      workshop: this.session.exportCommittedState(),
      archive: this.archive()
    });
    return this;
  }

  private complete(
    requestId: string,
    label: string,
    conversationId: string,
    content: string,
    settle: () => void
  ): WorkshopTurn {
    const turn = completeWorkshopRun({
      session: this.session,
      requestId,
      label,
      result: this.result(content, conversationId),
      aborted: false,
      createsRetainedConversation: false,
      copy: workshopMessageCompletionCopy(label),
      discardConversation: (id) => this.conversations.deleteConversation(id),
      readRetainedHistory: (id) => this.conversations.getCommittedHistoryCounts(id),
      settleCommittedRun: settle,
      memory: this.memoryContext,
      ...(this.fileEdits ? { fileEdits: this.fileEdits } : {}),
      ...(this.reactionsOpen !== undefined ? { reactionsOpen: this.reactionsOpen } : {}),
      ...(this.memoryAutoSave ? { memoryAutoSave: this.memoryAutoSave } : {}),
      log: (line) => this.log.push(line),
      events: silentEvents()
    });
    if (!turn) {
      throw new Error(`Scripted run ${requestId} was refused`);
    }
    return turn;
  }

  /**
   * One committed provider turn, as the engine would write it: the user
   * message, a request/evidence pair per capability round, and the final
   * reply, plus one manifest row per round. A missing conversation starts
   * fresh, as a first host, tool, or guest run does.
   */
  private commitHistory(
    conversationId: string | undefined,
    toolName: string,
    userMessage: string,
    reply: string,
    evidence: string[] = [],
    resourceLabels: readonly string[] = []
  ): string {
    const id = conversationId ?? this.conversations.startConversation(toolName, `${toolName} system`);
    const messages: OpenRouterMessage[] = [{ role: 'user', content: userMessage }];
    const sources: ContextSourceEntry[] = [];
    for (const [round, request] of evidence.entries()) {
      const artifactId = this.conversations.nextArtifactId(id);
      messages.push(
        { role: 'assistant', content: `<capability-request>${request}</capability-request>` },
        { role: 'user', content: `<agent-evidence id="${artifactId}">${request} result</agent-evidence>` }
      );
      sources.push({
        kind: 'resource',
        origin: 'host',
        label: resourceLabels[round] ?? `Characters/scripted-${this.runCounter}-${round}.md`,
        sizeChars: 120,
        isEstimate: true,
        deliveredAt: this.clock,
        artifactId
      });
    }
    messages.push({ role: 'assistant', content: reply });
    this.conversations.addMessages(id, messages);
    if (sources.length > 0) {
      this.conversations.appendContextSources(id, sources);
    }
    return id;
  }

  /** Visible capability cards the host's run leaves in the ledger. */
  private recordCapabilityEvidence(requestId: string, rounds: number): string[] {
    const requests: string[] = [];
    for (let round = 0; round < rounds; round += 1) {
      const summary = `Continuity check ${round + 1}`;
      const recorded = this.session.recordCapabilityArtifact({
        requestId,
        excerptVersion: this.session.getExcerptVersion(),
        toolId: 'continuity',
        details: {
          operation: 'analysis.run',
          status: 'success',
          requestSummary: summary,
          requestedByPersonaId: this.session.getSelectedPersonaId(),
          invokedBy: { kind: 'host' },
          metadata: { toolId: 'continuity' }
        },
        result: {
          capability: 'analysis.run',
          status: 'success',
          requestSummary: summary,
          content: `${summary}: the cup changes hands twice.`
        }
      });
      if (!recorded) {
        throw new Error(`Scripted capability round ${round} was refused`);
      }
      requests.push(summary);
    }
    return requests;
  }

  private stage(attachment: ScriptedAttachment | undefined): WorkshopMessageAttachment[] {
    if (!attachment) {
      return [];
    }
    const staged = this.session.addMessageAttachment(attachment.input ?? {
      label: attachment.label,
      words: attachment.content.split(/\s+/).length,
      content: attachment.content
    });
    if (!staged.ok) {
      throw new Error(`Scripted attachment ${attachment.label} was refused: ${staged.reason}`);
    }
    return this.session.collectMessageAttachments();
  }

  private refs(staged: readonly WorkshopMessageAttachment[]) {
    return staged.map(({ content: _content, sourceUri: _sourceUri, ...ref }) => ref);
  }

  private shipAttachments(
    staged: readonly WorkshopMessageAttachment[],
    writerTurn: WorkshopTurn,
    target: WorkshopChatTarget,
    publishesRoomArtifacts: boolean
  ): void {
    if (staged.length === 0) {
      return;
    }
    if (publishesRoomArtifacts) {
      this.session.recordRoomThreadArtifacts(
        writerTurn.id,
        staged.map((attachment) => {
          // The kind its shape gives it, as the room handler frames it.
          const kind = workshopMessageAttachmentKind(attachment);
          return {
            id: attachment.id,
            ...(kind ? { kind } : {}),
            name: attachment.label,
            content: attachment.content,
            // An image's artifact keeps its reference, as the room handler records it (ADR 2026-12-09 D6).
            ...(attachment.image ? { image: { ...attachment.image } } : {})
          };
        })
      );
    }
    this.session.commitMessageAttachments(staged.map((attachment) => attachment.id), target);
  }

  private result(content: string, conversationId: string | undefined): AnalysisResult {
    return {
      toolName: 'scripted', content, conversationId, ...(this.webResearchAttached ? { webResearchAttached: true } : {})
    } as AnalysisResult;
  }

  private requestId(kind: string): string {
    this.runCounter += 1;
    return `${kind}-${this.runCounter}`;
  }
}

/**
 * The canonical script: every commit type, every discard, and every rest
 * shape the retained-history epic cares about, in one room.
 */
export function runCanonicalScriptedRoom(): ScriptedWorkshopRoom {
  const room = new ScriptedWorkshopRoom().start();
  // Installed before the host's first reply, so every later rest point sits
  // on the rewindable side of the v1 directive floor (ADR 2026-09-30 §4) and
  // only the start point is refused.
  room.installStandingDirective();
  room.hostMessage('What is this scene doing?', {
    capabilityRounds: 2,
    resources: ['Characters/margot.md', 'Chapters/ch-02.md']
  });
  room.toolRun('prose');
  room.directToolMessage('prose', 'Which sentence drags?', {
    attachment: { label: 'draft-notes.md', content: 'The second sentence runs long.' }
  });
  // A second report replaces the still-live sidecar, follow-up history and all.
  room.toolRun('prose');
  room.inviteGuest('margot', 'Margot, read this with us.');
  room.guestMessage('margot', 'How does the voice sound?');
  room.hostWidgetCommit();
  room.reviseExcerpt('The first cup waits on the cold sill.');
  room.addContext('Continuity note', 'The cup was blue in chapter two.');
  room.hostMessage('Does the revision land?', {
    attachment: { label: 'beat-sheet.md', content: 'Beat one: the cup. Beat two: the sill.' }
  });
  room.dismissGuest('margot');
  room.inviteGuest('margot', 'Margot, back for another look?');
  room.cancelledHostMessage('Never mind that.');
  // Re-reading a resource the host already holds supersedes its first row.
  room.hostMessage('Where should the chapter end?', {
    capabilityRounds: 1,
    resources: ['Characters/margot.md']
  });
  return room;
}
