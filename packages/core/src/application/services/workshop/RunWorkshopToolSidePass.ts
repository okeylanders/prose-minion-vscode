/** Focused Sprint 06B use case: isolated tool report, then host synthesis. */

import { workshopReplyCutOff } from '@/application/services/workshop/WorkshopReplyCutOff';
import { assertWorkshopDispatchAvailable, workshopAdmittedChoice, type WorkshopPersonaAdmission } from './WorkshopEffectiveModel';
import type { WorkshopReplyLocationsContext } from '@/application/services/workshop/locations/WorkshopReplyLocations';
import type { WorkshopReplyCategorySearchContext } from './categorySearch/WorkshopReplyCategorySearch';
import type { WorkshopReplyDraftEditContext } from './draftEdit/WorkshopReplyDraftEdit';
import type { WorkshopReplyReportBatchContext } from './reportBatch/WorkshopReplyReportBatch';
import type { WorkshopReplyReadAloudContext } from './readAloud/WorkshopReplyReadAloud';
import type { WorkshopReplyPassageSearchContext } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import {
  hasWorkshopMemoryProposalText
} from '@/utils/workshopReplyControls';
import { resolveWorkshopReplyMemory } from '@/application/services/workshop/memory/WorkshopReplyMemory';
import type { WorkshopReplyEditsContext } from '@/application/services/workshop/fileEdits/WorkshopReplyEditOffers';
import type { WorkshopReplyTodoStatusContext } from '@/application/services/workshop/todos/WorkshopReplyTodoStatus';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import { saveWorkshopReport } from './WorkshopReportSave';
import { stageWorkshopReactionRestart } from '@/application/services/workshop/reactions/WorkshopReactionDeliveryStage';
import {
  WorkshopRoomDeliveryService,
  workshopRoomDeliveredThrough
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
import { WorkshopPersonaCapabilityFactory } from '@/application/services/workshop/WorkshopPersonaCapability';
import { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import { renderWorkshopStandingDirectiveFrames } from '@/application/services/workshop/directives/WorkshopStandingDirectiveFrames';
import {
  buildWorkshopContextAttachmentsFrame,
  buildWorkshopExcerptSourceFrame,
  buildWorkshopBehaviorActivationFrame,
  buildWorkshopHostMessage,
  buildWorkshopHostUpdateFrame,
  buildWorkshopInteractionFrame,
  buildWorkshopInteractionTransitionFrame,
  buildWorkshopTodoEvidence,
  describeWorkshopPendingHostUpdates
} from '@/application/services/workshop/WorkshopPromptBuilder';
import { workshopTurnModelOf } from '@/application/services/workshop/WorkshopTurnModel';
import {
  completeWorkshopRun,
  workshopSynthesisCompletionCopy
} from '@/application/services/workshop/WorkshopRunCompletion';
import { LogSink } from '@/platform';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';
import { isAgentRunIncomplete } from '@orchestration/AgentRunContracts';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { workshopWriterPreferredAddress } from '@/utils/workshopWriterProfile';
import { workshopTrailerOutcomeFrames } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerOutcomesFrame';
import {
  isApiKeyNotConfiguredWarning,
  type StreamStartedPayload,
  TokenUsage,
  WorkshopExcerpt,
  WorkshopToolId,
  WorkshopTurn
} from '@messages';

let sidePassRequestCounter = 0;
const createRequestId = (type: string) => `${type}-${Date.now()}-${++sidePassRequestCounter}`;

export interface WorkshopToolSidePassEvents {
  /** Capture the room model when the host synthesis is ready to begin. */
  admitSynthesis: () => WorkshopPersonaAdmission | undefined;
  activatePhase: (
    requestId: string,
    label: string,
    toolId: WorkshopToolId,
    controller: AbortController
  ) => void;
  streamStarted: (requestId: string, personaReply?: StreamStartedPayload['personaReply']) => void;
  streamChunk: (requestId: string, token: string) => void;
  streamCompleted: (
    requestId: string,
    content: string,
    cancelled: boolean,
    usage?: TokenUsage,
    truncated?: boolean
  ) => void;
  turnCompleted: (turn: WorkshopTurn) => void;
  sessionChanged: () => void;
  status: (message: string, tickerMessage?: string) => void;
  error: (message: string, details?: string) => void;
  widgetRecommendationRejected: (message: string, details?: string) => void;
  /** Save and tell me (Slice 5): the synthesis whose card is saved now; the pass awaits it as its tail (PR #201 F-03). */
  memoryAutoSave?: (turn: WorkshopTurn, indexes: readonly number[]) => Promise<void>;
  /** The room's automatic saves, landed and in flight, for the cap (PR #201 F-04). */
  memoryAutoSavesInRoom?: () => number;
  /** The synthesis's file edits, staged with the setting read now (ADR 2026-11-05 D4, D11); absent, none are staged. */
  fileEdits?: (reply: string, signal: AbortSignal, cutOff?: boolean) => Promise<WorkshopReplyEditsContext | undefined>;
  /** Whether personas may react (ADR 2026-11-07 Q8); a synthesis answers no writer message, so its trailer is `no-target`. */
  reactionsOpen?: () => boolean;
  /** Whether suggested next messages are on (ADR 2026-12-04, addendum 2026-12-09, N3): the host's synthesis may carry one. */
  nextPromptOpen?: () => boolean;
  /** The synthesis's to-do status frames, resolved before completion (ADR 2026-11-19 D5); the pass awaits their writes as its tail. */
  todoStatus?: (reply: string) => Promise<WorkshopReplyTodoStatusContext | undefined>;
  /** The synthesis's context-paths proposal, checked before completion (ADR 2026-11-19 D27). */
  locations?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyLocationsContext | undefined>;
  /** The synthesis's passage-search request, checked before completion (ADR 2026-11-20 D17). */
  categorySearch?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyCategorySearchContext | undefined>;
  draftEditRun?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyDraftEditContext | undefined>;
  reportBatch?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyReportBatchContext | undefined>;
  readAloud?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyReadAloudContext | undefined>;
  passageSearch?: (reply: string, signal: AbortSignal) => Promise<WorkshopReplyPassageSearchContext | undefined>;
  settled: (requestId: string) => void;
}

export class RunWorkshopToolSidePass {
  constructor(
    private readonly assistantToolService: AssistantToolService,
    private readonly analysisSidePass: WorkshopAnalysisSidePass,
    private readonly session: WorkshopSessionService,
    private readonly roomDelivery: WorkshopRoomDeliveryService,
    private readonly capabilityFactory: WorkshopPersonaCapabilityFactory,
    private readonly outputChannel: LogSink,
    private readonly writerProfileService: WorkshopWriterProfileService,
    private readonly webResearchEnabled: () => boolean,
    private readonly reports?: Pick<SavedReports, 'workshop' | 'completed'>
  ) {}

  async run(
    toolId: WorkshopToolId,
    excerpt: WorkshopExcerpt,
    controller: AbortController,
    events: WorkshopToolSidePassEvents
  ): Promise<void> {
    const toolLabel = workshopToolLabel(toolId);
    const personaId = this.session.getSelectedPersonaId();
    const personaLabel = workshopPersonaLabel(personaId);
    const toolRequestId = createRequestId(`workshop_${toolId}`);
    let currentRequestId = toolRequestId;
    let reportAdopted = false;
    let hostDeliveryAttempted = false;
    let pendingHostUpdates: ReturnType<WorkshopSessionService['prepareHostUpdatesForDelivery']>;

    events.activatePhase(toolRequestId, toolLabel, toolId, controller);
    const userTurn = this.session.beginToolRun(toolId, toolRequestId);
    events.turnCompleted(userTurn);
    events.sessionChanged();
    events.streamStarted(toolRequestId);
    events.status(`${personaLabel} is having ${toolLabel} look at that now…`);

    try {
      const { reports } = this;
      const roomRevision = this.session.readRoomRevision();
      const capture = reports && await reports.workshop(toolId, excerpt.text, 'inherit', excerpt);
      if (controller.signal.aborted) {
        this.session.abandonRun(toolRequestId);
        events.streamCompleted(toolRequestId, '', true);
        return;
      }
      const result = await this.analysisSidePass.run(toolId, excerpt, {
        signal: controller.signal,
        onToken: (token: string) => events.streamChunk(toolRequestId, token),
        retainConversation: true
      });
      const truncated = isAgentRunIncomplete(result.finishReason);

      if (controller.signal.aborted) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Tool cancelled: ${toolRequestId} (${toolLabel}, ${result.content.length} chars discarded)`
        );
        this.session.abandonRun(toolRequestId);
        if (result.conversationId) {
          this.assistantToolService.discardConversation(result.conversationId);
        }
        events.streamCompleted(toolRequestId, '', true);
        return;
      }
      if (isApiKeyNotConfiguredWarning(result.content)) {
        this.session.abandonRun(toolRequestId);
        events.streamCompleted(toolRequestId, '', true);
        events.error('OpenRouter API key not configured.', result.content);
        return;
      }
      if (result.hostRefusal) {
        // The host declined before any model call: say why in its own words, not as a retention failure.
        this.session.abandonRun(toolRequestId);
        events.streamCompleted(toolRequestId, '', true);
        // The refusal is markdown for a report pane; the room's error line is plain text.
        const plain = result.content.replace(/\*\*/g, '');
        const lead = `${toolLabel} didn't run. `;
        events.error(`${toolLabel} didn’t run.`, plain.startsWith(lead) ? plain.slice(lead.length) : plain);
        return;
      }
      if (result.replySource === 'host-fallback') {
        // No report came back, so there is nothing to synthesize: the writer reads why, and no second call is made.
        const turn = this.analysisSidePass.recordNoWriterReport({ requestId: toolRequestId, result, truncated });
        this.outputChannel.appendLine(`[RunWorkshopToolSidePass] No report: ${toolRequestId} (${toolLabel}, finish=${result.finishReason ?? 'unknown'}, `
          + `${turn ? 'no synthesis' : 'discarded: session was reset or the run preempted'})`);
        events.streamCompleted(toolRequestId, turn ? result.content : '', !turn, turn && result.usage, turn && truncated);
        if (turn) {
          events.turnCompleted(turn);
          reportAdopted = true;
        }
        return;
      }
      if (!result.conversationId) {
        this.session.abandonRun(toolRequestId);
        events.streamCompleted(toolRequestId, '', true);
        events.error(
          `Failed to retain ${toolLabel}`,
          'The completed tool response did not return a retained conversation.'
        );
        return;
      }

      // Adopt BEFORE announcing completion: a zombie report must not stream
      // its full content to the webview as a finished turn that then never
      // lands (PR #72 review #10).
      const completion = this.analysisSidePass.adoptWriterReport({
        requestId: toolRequestId,
        content: result.content,
        conversationId: result.conversationId,
        usage: result.usage,
        inferenceCalls: result.inferenceCalls,
        serviceTiers: result.serviceTiers,
        truncated,
        toolId,
        inputProvenance: result.inputProvenance,
        model: workshopTurnModelOf(result)
      });
      if (!completion) {
        this.assistantToolService.discardConversation(result.conversationId);
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Discarded zombie tool completion: ${toolRequestId} (${toolLabel}) — session was reset or the run preempted mid-stream`
        );
        events.streamCompleted(toolRequestId, '', true);
        events.sessionChanged();
        return;
      }

      events.streamCompleted(toolRequestId, result.content, false, result.usage, truncated);
      events.turnCompleted(completion.turn);
      reportAdopted = true;
      events.sessionChanged();
      if (reports && capture) {
        void saveWorkshopReport({ reports, capture, analysis: result, session: this.session, roomRevision,
          turnId: completion.turn.id, sessionChanged: events.sessionChanged });
      }

      const model = events.admitSynthesis();
      if (model === undefined || controller.signal.aborted) {
        return;
      }

      const writerProfile = this.writerProfileService.getProfile();
      const pendingRoomDelivery = this.roomDelivery.prepare(
        { kind: 'host' },
        {
          writerName: workshopWriterPreferredAddress(writerProfile),
          renderedAt: Date.now()
        }
      );
      const roomCatchUp = pendingRoomDelivery.frame;
      if (roomCatchUp) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Room catch-up prepared for synthesis: ${pendingRoomDelivery.deliveredTurnIds.length} whole turns included, ${pendingRoomDelivery.deferredTurns} deferred, characters=${roomCatchUp.length}`
        );
      }
      const synthesisRequestId = createRequestId(`workshop_${toolId}_synthesis`);
      currentRequestId = synthesisRequestId;
      events.activatePhase(synthesisRequestId, personaLabel, toolId, controller);
      this.session.beginPersonaSynthesis(synthesisRequestId, completion.turn.id);
      events.streamStarted(synthesisRequestId, { label: personaLabel, modelId: model.model });
      events.status(`Waiting for ${personaLabel} to synthesize ${toolLabel}…`);

      const synthesisRequest =
        `Synthesize ${toolLabel}'s newly completed room report for the writer.`;
      const behaviorMetadata = this.session.getPersonaBehaviorMetadata();
      const behaviorFrames = {
        interactionFrame: behaviorMetadata.behavior
          ? buildWorkshopInteractionFrame(behaviorMetadata.behavior)
          : undefined,
        activationFrame: behaviorMetadata.behavior
          ? buildWorkshopBehaviorActivationFrame(behaviorMetadata.behavior)
          : undefined,
        transitionFrame: behaviorMetadata.behaviorTransition
          ? buildWorkshopInteractionTransitionFrame(behaviorMetadata.behaviorTransition)
          : undefined
      };
      const hostConversationId = this.session.getHostConversationId();
      if (!hostConversationId) {
        // A synthesis that starts the host's conversation carries no reactions
        // frame, but begins its view, so the next message delivers again (PR #246 M1).
        stageWorkshopReactionRestart(this.session, synthesisRequestId, { kind: 'host' }, (line) =>
          this.outputChannel.appendLine(`[RunWorkshopToolSidePass] ${line}`));
      }
      pendingHostUpdates = this.session.prepareHostUpdatesForDelivery(hostConversationId);
      const todoEvidence = buildWorkshopTodoEvidence(this.session.collectOpenTodosForHost());
      const hostUpdateFrame = hostConversationId ? buildWorkshopHostUpdateFrame(pendingHostUpdates) : undefined;
      if (pendingHostUpdates) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Pending host update prepared for synthesis (${describeWorkshopPendingHostUpdates(pendingHostUpdates)}; ${hostConversationId ? 'retained delta frame' : 'fresh-host initial envelope'})`
        );
      }
      const hostMessage = buildWorkshopHostMessage(synthesisRequest, {
        roomCatchUp,
        todoEvidence,
        writerMessageIsTrustedEnvelope: true,
        hostUpdate: hostUpdateFrame,
        // The host's last reply's trailers (ADR 2026-11-17 D14, D15; Okey, 2026-11-17): a synthesis request tells
        // of them too, or the synthesis would become the latest reply and they would never be told. Keyed to the
        // ledger, so a synthesis that starts the host's conversation carries it as well (PR #276 F-01).
        threadArtifactFrames: workshopTrailerOutcomeFrames(
          { kind: 'host' },
          () => this.session.readRoomLedger(),
          (line) => this.outputChannel.appendLine(`[RunWorkshopToolSidePass] ${line}`)
        ),
        ...(hostConversationId ? behaviorFrames : {})
      });
      hostDeliveryAttempted = true;
      const hostCapability = this.capabilityFactory.create({
        requestId: synthesisRequestId,
        personaId,
        owner: { kind: 'host' },
        conversationId: hostConversationId,
        roomDeliveredThrough: workshopRoomDeliveredThrough(pendingRoomDelivery),
        excerpt,
        excerptVersion: excerpt.version,
        signal: controller.signal,
        events: {
          status: events.status,
          turnCompleted: events.turnCompleted,
          sessionChanged: events.sessionChanged
        }
      });
      const choice = model.options instanceof Promise ? await workshopAdmittedChoice(model.options, controller.signal) : model.options;
      assertWorkshopDispatchAvailable(model, controller.signal);
      const synthesis = hostConversationId
        ? await this.assistantToolService.continueConversation(hostConversationId, hostMessage, {
            signal: controller.signal,
            onToken: (token: string) => events.streamChunk(synthesisRequestId, token),
            capability: hostCapability,
            ...choice,
            webResearch: this.webResearchEnabled()
          })
        : await this.assistantToolService.startWorkshopPersonaConversation({
            personaId,
            excerpt,
            message: hostMessage,
            behavior: behaviorMetadata.behavior!,
            writerProfile,
            standingDirectiveFrames: renderWorkshopStandingDirectiveFrames(this.session),
            messageIsTrustedEnvelope: true,
            ...behaviorFrames,
            contextAttachmentsFrame: buildWorkshopContextAttachmentsFrame(
              pendingHostUpdates?.contextAttachments?.attachments ?? []
            ),
            excerptSourceFrame: buildWorkshopExcerptSourceFrame(excerpt.source)
          }, {
            signal: controller.signal,
            onToken: (token: string) => events.streamChunk(synthesisRequestId, token),
            capability: hostCapability,
            ...choice,
            webResearch: this.webResearchEnabled()
          });
      // A reply's memory proposal is settled at completion (ADR 2026-11-04 D6);
      // only a reply holding a frame reads the listing.
      const replyMemory = hasWorkshopMemoryProposalText(synthesis.content)
        ? await resolveWorkshopReplyMemory(
          this.capabilityFactory,
          synthesis.content,
          controller.signal,
          workshopWriterPreferredAddress(this.writerProfileService.getProfile())
        )
        : undefined;
      const replyFileEdits = events.fileEdits && await events.fileEdits(synthesis.content, controller.signal, workshopReplyCutOff(synthesis.finishReason));
      const todoStatus = events.todoStatus && await events.todoStatus(synthesis.content);
      const locations = events.locations && await events.locations(synthesis.content, controller.signal);
      const categorySearch = events.categorySearch && await events.categorySearch(synthesis.content, controller.signal);
      const draftEditRun = events.draftEditRun && await events.draftEditRun(synthesis.content, controller.signal);
      const reportBatch = events.reportBatch && await events.reportBatch(synthesis.content, controller.signal);
      const readAloud = events.readAloud && await events.readAloud(synthesis.content, controller.signal);
      const passageSearch = events.passageSearch && await events.passageSearch(synthesis.content, controller.signal);
      let memorySave: Promise<void> | undefined;
      const synthesisTurn = completeWorkshopRun({
        memory: replyMemory,
        memoryAutoSavesInRoom: events.memoryAutoSavesInRoom,
        fileEdits: replyFileEdits,
        todoStatus,
        locations,
        passageSearch, categorySearch, draftEditRun, reportBatch, readAloud,
        reactionsOpen: events.reactionsOpen?.(),
        nextPromptOpen: events.nextPromptOpen?.(),
        memoryAutoSave: events.memoryAutoSave && ((turn, indexes) => {
          memorySave = events.memoryAutoSave!(turn, indexes);
        }),
        session: this.session,
        requestId: synthesisRequestId,
        label: `${personaLabel} synthesis`,
        result: synthesis,
        aborted: controller.signal.aborted,
        createsRetainedConversation: !hostConversationId,
        copy: workshopSynthesisCompletionCopy(personaLabel, toolLabel),
        discardConversation: (id) => this.assistantToolService.discardConversation(id),
        readRetainedHistory: (id) => this.assistantToolService.readWorkshopRetainedHistory(id),
        // The host's delivery and pending updates settle before completion
        // records the synthesis's retained-history mark.
        settleCommittedRun: () => {
          try {
            this.roomDelivery.commit(pendingRoomDelivery);
            this.outputChannel.appendLine(
              `[RunWorkshopToolSidePass] Room delivery committed for host ` +
              `(through=${pendingRoomDelivery.deliveredTurnIds.at(-1) ?? '<none>'})`
            );
          } catch (error) {
            // Synthesis already landed. Keep the room offset pending and retry
            // the same contiguous prefix on the next host turn.
            this.outputChannel.appendLine(
              `[RunWorkshopToolSidePass] Room delivery acknowledgement retained for retry ` +
              `after committed synthesis: ${error instanceof Error ? error.message : String(error)}`
            );
          }
          if (pendingHostUpdates) {
            this.session.commitPendingHostUpdates(pendingHostUpdates);
            this.outputChannel.appendLine(
              `[RunWorkshopToolSidePass] Pending host update committed (${describeWorkshopPendingHostUpdates(pendingHostUpdates)})`
            );
          }
        },
        log: (line) => this.outputChannel.appendLine(`[RunWorkshopToolSidePass] ${line}`),
        events: {
          streamCompleted: events.streamCompleted,
          turnCompleted: events.turnCompleted,
          status: events.status,
          error: events.error,
          widgetRecommendationRejected: events.widgetRecommendationRejected
        }
      });
      if (!synthesisTurn) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Room delivery retained after incomplete synthesis ` +
          `(${pendingRoomDelivery.deliveredTurnIds.length} turns remain pending)`
        );
      }
      if (!synthesisTurn && pendingHostUpdates) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Pending host update retained after incomplete synthesis (${describeWorkshopPendingHostUpdates(pendingHostUpdates)})`
        );
      }
      events.sessionChanged();
      if (memorySave) {
        await memorySave;
      }
      await todoStatus?.settled?.();
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      if (error instanceof AgentRunUnavailableError && !reportAdopted) {
        this.session.rollbackToolRun(currentRequestId);
      } else {
        this.session.abandonRun(currentRequestId);
      }
      events.streamCompleted(currentRequestId, '', true);
      if (hostDeliveryAttempted && pendingHostUpdates) {
        this.outputChannel.appendLine(
          `[RunWorkshopToolSidePass] Pending host update retained after failed synthesis (${describeWorkshopPendingHostUpdates(pendingHostUpdates)}): ${details}`
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        events.status(
          reportAdopted
            ? `${personaLabel} synthesis cancelled; ${toolLabel}'s report remains available.`
            : `${toolLabel} cancelled`
        );
      } else if (error instanceof AgentRunUnavailableError) {
        events.error(error.message, error.providerDetails);
      } else {
        events.error(
          reportAdopted
            ? `${toolLabel} completed, but ${personaLabel} synthesis failed`
            : `Failed to run ${toolLabel}`,
          details
        );
      }
      events.sessionChanged();
    } finally {
      // Every exit publishes the authoritative no-longer-active snapshot;
      // cancelled/error branches otherwise leave a rehydrated activeToolId
      // stranded in the webview after STREAM_COMPLETE clears its live bubble.
      events.sessionChanged();
      events.settled(currentRequestId);
    }
  }

}
