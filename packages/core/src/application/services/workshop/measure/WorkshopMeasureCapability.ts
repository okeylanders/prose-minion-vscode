import { WORKSHOP_WORD_SEARCH_DEFAULT_SECTIONS, WORKSHOP_RESULT_SECTIONS, type WorkshopResultSection } from '@shared/constants/workshopResultSections';
import { randomUUID } from 'crypto';
import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type {
  WorkshopCapabilityResult,
  WorkshopMeasureOperation,
  WorkshopMeasureRequest
} from '@shared/types/workshopCapabilities';
import {
  acceptWorkshopReadDelivery, fitWorkshopReadToWindow, workshopReadEvidenceTokens, type StageWorkshopReadDelivery
} from '../reads/WorkshopReadWindowFit';
import { workshopMeasureRequestSummary } from './WorkshopMeasureCopy';
import type { WorkshopMeasureContext, WorkshopMeasureOutcome, WorkshopMeasurePort } from './WorkshopMeasurePort';

/** Ordinal among this message's Selected Text attachments. Only the retained word counts enter a receipt. */
interface ClippedSelection {
  readonly selection: number;
  readonly keptWords: number;
  readonly totalWords: number;
}

interface Measurement {
  readonly sections?: readonly WorkshopResultSection[];
  readonly clippedExcerpt?: WorkshopMeasureContext['excerptTruncation'];
  readonly clippedSelections: readonly ClippedSelection[];
  readonly id: string;
  readonly operation: WorkshopMeasureOperation;
  readonly table: Extract<WorkshopMeasureOutcome, { kind: 'rows' }>;
}

interface Continuation {
  readonly measurement: Measurement;
  readonly offset: number;
}

/** One participant turn owns its snapshots. A hint can only continue a result this instance produced. */
export class WorkshopMeasureCapability {
  private readonly continuations = new Map<string, Continuation>();

  constructor(
    private readonly port: WorkshopMeasurePort | undefined,
    private readonly context: WorkshopMeasureContext,
    private readonly clippedSelections: readonly ClippedSelection[] = []
  ) {}

  async fulfill(
    request: WorkshopMeasureRequest,
    window?: CapabilityContextWindow,
    evidenceTokens: (result: WorkshopCapabilityResult) => number = workshopReadEvidenceTokens,
    stageDelivery: StageWorkshopReadDelivery = acceptWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    const capability = request.capability;
    const header = { capability, requestSummary: workshopMeasureRequestSummary(request) };
    if (this.context.signal.aborted) return { ...header, status: 'cancelled', error: 'Measurement cancelled.' };

    let page: Continuation;
    if ('cursor' in request) {
      const held = this.continuations.get(request.cursor);
      if (!held || held.measurement.operation !== capability) {
        return { ...header, status: 'rejected', error: 'This continuation is unavailable. Start a new measurement.' };
      }
      page = held;
    } else {
      const usesExcerpt = request.scopes.some(scope => scope.kind === 'excerpt');
      if (usesExcerpt && !this.context.excerpt?.trim()) {
        return { ...header, status: 'rejected', error: 'This room has no excerpt to measure.' };
      }
      const usesSelections = request.scopes.some(scope => scope.kind === 'selectedText');
      if (usesSelections && !this.context.selectedTexts.length) {
        return { ...header, status: 'rejected', error: 'This message has no Selected Text attachment.' };
      }
      if (!this.port) return { ...header, status: 'failed', error: 'The measurement services are unavailable.' };
      const outcome = await this.port.run(request, this.context);
      if (this.context.signal.aborted) return { ...header, status: 'cancelled', error: 'Measurement cancelled.' };
      if (outcome.kind === 'refused') return { ...header, status: 'rejected', error: outcome.reason };
      const measurement = {
        id: randomUUID(), operation: capability, table: outcome,
        ...(request.capability === 'measure.search' && { sections: [...(request.sections ?? WORKSHOP_WORD_SEARCH_DEFAULT_SECTIONS)] }),
        clippedExcerpt: usesExcerpt ? this.context.excerptTruncation : undefined,
        clippedSelections: usesSelections ? this.clippedSelections : []
      };
      page = { measurement, offset: 0 };
    }

    const { measurement, offset } = page;
    const { rows, sources, omitted } = measurement.table;
    const { clippedExcerpt, clippedSelections } = measurement;
    const remaining = rows.length - offset;
    const { sections } = measurement;
    const omittedSections = sections ? WORKSHOP_RESULT_SECTIONS.filter(section => !sections.includes(section)) : [];
    const noRows = sections
      ? `No result rows. No matching ${sections.includes('files') || sections.includes('context') ? 'occurrences' : 'clusters'} in the measured sources.`
      : 'No result rows.';
    const render = (count: number) => {
      const end = offset + count;
      const more = end < rows.length;
      const lines = [
        rows.length ? `Rows ${offset + 1}–${end} of ${rows.length}.` : noRows,
        `Sources measured: ${sources}. Unreadable sources omitted: ${omitted}.`,
        ...(clippedExcerpt ? [
          `The excerpt contributes only its pinned slice (the first ${clippedExcerpt.pinnedWords} of ${clippedExcerpt.totalWords} words). ` +
            'To measure the whole file, use its catalog <path> alone.'
        ] : []),
        ...clippedSelections.map(clip =>
          `Selected Text ${clip.selection} was clipped. These totals include only its attached slice (${clip.keptWords} of ${clip.totalWords} words).`),
        ...rows.slice(offset, end)
      ];
      if (more) {
        lines.push('Continue with this call:', `<prose-minion-tool-call name="${capability}"><cursor>${measurement.id}.${end + 1}</cursor></prose-minion-tool-call>`);
      }
      if (omittedSections.length) {
        const tags = omittedSections.map(section => `<section>${section}</section>`).join(' ');
        lines.push(`For omitted sections, start a new measure.search and include the sections you want. You can add ${tags}.`);
      }
      const result: WorkshopCapabilityResult = {
        ...header,
        status: more || omitted || clippedExcerpt || clippedSelections.length ? 'partial' : 'success',
        content: lines.join('\n'),
        metadata: {
          sources, omitted, rows: rows.length, shown: count,
          ...(sections && { sections: [...sections] }),
          ...(clippedExcerpt ? { clippedExcerpt } : {}),
          ...(clippedSelections.length ? { clippedSelections } : {})
        }
      };
      return { size: count, outcome: result, tokens: evidenceTokens(result) };
    };
    const bounds = PROMPT_BUDGETS.workshopMeasure;
    const allowance = window ? Math.floor(window.freeInputTokens / 2) : bounds.unknownWindowTokens;
    const fit = fitWorkshopReadToWindow(render, Math.min(remaining, bounds.rows), allowance, Math.min(remaining, 1)).fit;
    if (!fit) return { ...header, status: 'rejected', error: 'There is too little context space for a complete measurement row.' };
    const next = offset + fit.size;
    if (next < rows.length) {
      // The row number is predictable once a snapshot is known. Only a delivered page grants its next row.
      stageDelivery(() => this.continuations.set(`${measurement.id}.${next + 1}`, { measurement, offset: next }));
    }
    return fit.outcome;
  }
}
