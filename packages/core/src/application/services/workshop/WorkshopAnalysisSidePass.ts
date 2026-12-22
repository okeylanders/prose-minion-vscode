import { AnalysisResult } from '@/domain/models/AnalysisResult';
import { LogSink } from '@/platform';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import {
  buildWorkshopContextAttachmentsFrame,
  buildWorkshopExcerptSourceFrame
} from '@/application/services/workshop/WorkshopPromptBuilder';
import {
  describeWorkshopInheritedContext,
  describeWorkshopInheritedExcerpt,
  workshopScansionSource,
  WorkshopPersonaAnalysisRunInputs
} from '@/application/services/workshop/WorkshopAnalysisInputs';
import type { WorkshopToolReportCompletion } from '@/application/services/workshop/WorkshopSessionRecords';
import {
  AnalysisStreamingOptions,
  AssistantToolService
} from '@services/analysis/AssistantToolService';
import {
  WorkshopExcerpt,
  WorkshopToolId,
  WorkshopTurn,
  WorkshopTurnModel
} from '@messages';
import {
  WorkshopCapabilityArtifactDetails,
  WorkshopCapabilityResult
} from '@shared/types/workshopCapabilities';
import {
  inspectWorkshopActionableFindings,
  WORKSHOP_ACTIONABLE_FINDINGS_INSTRUCTION
} from './WorkshopActionableFindings';
import {
  recordWorkshopRetainedHistoryCommit
} from '@/application/services/workshop/WorkshopRetainedHistoryCommit';

export interface PersonaAnalysisAdoption {
  turn: WorkshopTurn;
}

export interface WorkshopAnalysisRunResult extends AnalysisResult {
  inputProvenance: WorkshopPersonaAnalysisRunInputs['provenance'];
}

/**
 * The one isolated Workshop analysis boundary shared by user-triggered and
 * persona-triggered side passes. It owns tool invocation, writer-sidecar
 * adoption, and isolated persona-report recording; callers own the
 * surrounding host synthesis/capability loop.
 */
export class WorkshopAnalysisSidePass {
  constructor(
    private readonly assistantToolService: AssistantToolService,
    private readonly session: WorkshopSessionService,
    private readonly outputChannel: LogSink
  ) {}

  /**
   * The raw `file:` sourceUri deliberately never reaches this prompt path
   * (Sprint 12 Phase 6): the display-safe `<workshop-excerpt-source>` frame
   * carries provenance, and the composite tool catalog carries read access.
   */
  async run(
    toolId: WorkshopToolId,
    excerpt: WorkshopExcerpt,
    streamingOptions: AnalysisStreamingOptions
  ): Promise<WorkshopAnalysisRunResult> {
    const attachments = this.session.getContextAttachments();
    const context = this.buildContext(
      buildWorkshopExcerptSourceFrame(excerpt.source),
      buildWorkshopContextAttachmentsFrame(attachments)
    );
    const inheritedExcerpt = describeWorkshopInheritedExcerpt(excerpt);
    const inheritedContext = describeWorkshopInheritedContext(attachments);
    const result = await this.execute(
      toolId,
      excerpt.text,
      context,
      {
        ...streamingOptions,
        workshopSource: excerpt.source.kind !== 'manual'
          ? excerpt.source.configuredResource
          : undefined
      },
      workshopScansionSource(excerpt.source)
    );
    return {
      ...result,
      inputProvenance: {
        excerpt: {
          mode: 'inherit',
          material: inheritedExcerpt.material,
          chosenBy: 'Writer',
          words: inheritedExcerpt.words,
          truncation: inheritedExcerpt.truncation
        },
        context: {
          mode: 'inherit',
          material: inheritedContext.material,
          chosenBy: 'Writer',
          words: inheritedContext.words,
          truncation: inheritedContext.truncation
        }
      }
    };
  }

  /** Execute one persona-selected analysis without changing session inputs. */
  async runWithInputs(
    toolId: WorkshopToolId,
    inputs: WorkshopPersonaAnalysisRunInputs,
    streamingOptions: AnalysisStreamingOptions
  ): Promise<WorkshopAnalysisRunResult> {
    const context = this.buildContext(
      inputs.excerptSourceFrame,
      inputs.context
    );
    const result = await this.execute(
      toolId,
      inputs.excerptText,
      context,
      { ...streamingOptions, workshopSource: inputs.workshopSource },
      inputs.scansionSource
    );
    return {
      ...result,
      inputProvenance: inputs.provenance
    };
  }

  private async execute(
    toolId: WorkshopToolId,
    excerptText: string,
    context: string | undefined,
    options: AnalysisStreamingOptions,
    scansionSource?: WorkshopPersonaAnalysisRunInputs['scansionSource']
  ): Promise<AnalysisResult> {
    const result = toolId === 'dialogue'
      ? await this.assistantToolService.analyzeDialogue(
          excerptText,
          context,
          undefined,
          undefined,
          options
        )
      : toolId === 'prose'
        ? await this.assistantToolService.analyzeProse(
            excerptText,
            context,
            undefined,
            options
          )
        : await this.assistantToolService.analyzeWritingTools(
            excerptText,
            context,
            toolId === 'scansion' ? scansionSource : undefined,
            toolId,
            toolId === 'scansion' ? { ...options, scansionDeliveredContext: this.deliveredContextFooter } : options
          );
    const footer = toolId === 'scansion' ? undefined : this.deliveredContextFooter(result);
    return footer ? { ...result, content: `${result.content}\n\n${footer}` } : result;
  }

  /**
   * Deterministic delivered-resource provenance in the visible report
   * (Sprint 12 Phase 6): what the run actually received is stated by the
   * host, never claimed by the model. The footer opens with its own heading
   * so the strict `### Next steps` section scan is terminated, not polluted.
   */
  private deliveredContextFooter(result: Pick<AnalysisResult, 'requestedResources' | 'usedGuides'>): string | undefined {
    const resources = result.requestedResources ?? [];
    const guides = result.usedGuides ?? [];
    if (resources.length === 0 && guides.length === 0) {
      return undefined;
    }
    return [
      '### Context delivered to this run',
      ...(resources.length > 0 ? [`- Project resources: ${resources.join(', ')}`] : []),
      ...(guides.length > 0 ? [`- Craft guides: ${guides.join(', ')}`] : [])
    ].join('\n');
  }

  adoptWriterReport(input: {
    requestId: string;
    content: string;
    conversationId: string;
    usage?: AnalysisResult['usage'];
    inferenceCalls?: AnalysisResult['inferenceCalls'];
    serviceTiers?: AnalysisResult['serviceTiers'];
    truncated?: boolean;
    toolId: WorkshopToolId;
    inputProvenance?: WorkshopAnalysisRunResult['inputProvenance'];
    /** The report's stamp (`workshopTurnModelOf`), when its run earns one (ADR 2026-11-03 D7). */
    model?: WorkshopTurnModel;
  }): WorkshopToolReportCompletion | undefined {
    const actionableFindings = this.inspectActionableFindings(
      input.content,
      `${input.toolId} writer-requested report`
    );
    const completion = this.session.completeToolReport(
      input.requestId,
      input.content,
      input.conversationId,
      input.usage,
      input.truncated,
      actionableFindings,
      input.inputProvenance,
      input.model,
      input.serviceTiers,
      input.inferenceCalls
    );
    if (completion) {
      // Adoption settles the sidecar completely — its conversation and
      // manifest — so its retained-history mark is recorded right here.
      recordWorkshopRetainedHistoryCommit({
        session: this.session,
        turn: completion.turn,
        conversationId: input.conversationId,
        readRetainedHistory: (id) => this.assistantToolService.readWorkshopRetainedHistory(id),
        log: (line) => this.outputChannel.appendLine(`[WorkshopAnalysisSidePass] ${line}`)
      });
    }
    if (completion?.replacedConversationId) {
      this.assistantToolService.discardConversation(completion.replacedConversationId);
      this.outputChannel.appendLine(
        `[WorkshopAnalysisSidePass] Tool sidecar replaced: ${completion.replacedConversationId} → ${input.conversationId} (${input.toolId}, writer-requested)`
      );
    }
    return completion;
  }

  /**
   * A writer's tool run that returned no report (ADR 2026-07-10, addendum
   * 2026-12-22b T9): the thread keeps the host's line and the run's cost. Its
   * conversation is discarded, and no retained-history mark is recorded,
   * because nothing was committed.
   */
  recordNoWriterReport(input: { requestId: string; result: WorkshopAnalysisRunResult; truncated: boolean }): WorkshopTurn | undefined {
    const { requestId, result, truncated } = input;
    if (result.conversationId) {
      this.assistantToolService.discardConversation(result.conversationId);
    }
    return this.session.completeToolReport(requestId, result.content, undefined, result.usage, truncated, [],
      result.inputProvenance, undefined, result.serviceTiers, result.inferenceCalls)?.turn;
  }

  adoptPersonaReport(input: {
    requestId: string;
    excerptVersion: number;
    toolId: WorkshopToolId;
    details: WorkshopCapabilityArtifactDetails;
    result: WorkshopCapabilityResult;
    conversationId?: string;
    truncated?: boolean;
    /** The persona-run analysis's stamp, when its run earns one (ADR 2026-11-03 D7). */
    model?: WorkshopTurnModel;
  }): PersonaAnalysisAdoption | undefined {
    // Persona-requested runs are transcript evidence, not direct conversation
    // participants. Never let one adopt or replace the writer-owned sidecar.
    if (input.conversationId) {
      this.assistantToolService.discardConversation(input.conversationId);
    }
    const actionableFindings = this.inspectActionableFindings(
      input.result.content ?? input.result.error ?? '',
      `${input.toolId} persona-requested report`
    );
    const completion = this.session.recordCapabilityArtifact({
      requestId: input.requestId,
      excerptVersion: input.excerptVersion,
      toolId: input.toolId,
      details: input.details,
      result: input.result,
      truncated: input.truncated,
      actionableFindings,
      model: input.model
    });
    if (!completion) {
      this.outputChannel.appendLine(
        `[WorkshopAnalysisSidePass] Refused persona-requested ${input.toolId} report for ${input.requestId} ` +
        `reason=${this.session.describeCapabilityArtifactRefusal(input) ?? 'unknown'}.`
      );
      return undefined;
    }
    return completion;
  }

  discardConversation(conversationId: string): void {
    this.assistantToolService.discardConversation(conversationId);
  }

  private inspectActionableFindings(content: string, context: string) {
    const inspection = inspectWorkshopActionableFindings(content);
    if (inspection.outcome !== 'absent') {
      this.outputChannel.appendLine(
        `[WorkshopAnalysisSidePass] Actionable findings ${inspection.outcome} (${context}; ${inspection.findings.length} items${inspection.outcome === 'rejected' ? `; reason=${inspection.rejection}` : ''})`
      );
    }
    return inspection.findings;
  }

  private buildContext(
    excerptSourceFrame: string | undefined,
    inputContext: string | undefined
  ): string | undefined {
    return [excerptSourceFrame, inputContext, WORKSHOP_ACTIONABLE_FINDINGS_INSTRUCTION]
      .filter((section): section is string => !!section)
      .join('\n\n');
  }
}
