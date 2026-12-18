import { WORKSHOP_CATEGORY_DEFAULT_SECTIONS, type WorkshopCategorySection } from '@shared/constants/workshopResultSections';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createHash } from 'crypto';
import type {
  CategorySearchResult, WorkshopCategorySearchCounts, WorkshopCategorySearchRequest,
  WorkshopPassageSearchEstimateView, WorkshopPassageSearchProgress
} from '@messages';
import type { CategorySearchRunResult, CategorySearchService } from '@services/search/CategorySearchService';
import { passageSearchRefusal } from '@services/search/passage/PassageSearchRefusals';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { workshopPaidSearchScopes } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchEngineRequest';
import { fitWorkshopCategorySearchDirective } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchDirective';
import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { workshopCategorySearchCountsWords } from '@shared/constants/workshopCategorySearchWords';

type Window = Pick<CapabilityContextWindow, 'freeInputTokens'> | undefined;

export interface WorkshopCategorySearchHeldResult {
  counts: WorkshopCategorySearchCounts;
  partial: boolean;
  finishedLine: string;
  message: string;
  frame(window: Window): { frame: string; shown: number; summary: boolean } | undefined;
  openReport(): Promise<boolean>;
}

export interface WorkshopCategorySearchPlan {
  estimate: WorkshopPassageSearchEstimateView;
  run(signal: AbortSignal, progress: (value: WorkshopPassageSearchProgress) => void): Promise<WorkshopCategorySearchHeldResult>;
}

type Refusal = { reason: 'plan-refused' | 'search-failed'; message?: string };

export interface WorkshopCategorySearchPort {
  plan(card: WorkshopCategorySearchRequest, excerpt: string | undefined): Promise<WorkshopCategorySearchPlan | Refusal>;
}

interface Reports {
  openCategory(result: CategorySearchResult): Promise<boolean>;
}

export class ProjectWorkshopCategorySearch implements WorkshopCategorySearchPort {
  constructor(
    private readonly files: Pick<ProjectScopeFiles, 'editorNow' | 'resolve'>,
    private readonly service: Pick<CategorySearchService, 'plan' | 'run'>,
    private readonly reports: Reports
  ) {}

  async plan(card: WorkshopCategorySearchRequest, excerpt: string | undefined): Promise<WorkshopCategorySearchPlan | Refusal> {
    const sections = [...(card.sections ?? WORKSHOP_CATEGORY_DEFAULT_SECTIONS)];
    const scopes = workshopPaidSearchScopes(card.scopes, excerpt);
    if (scopes === 'no-excerpt') return { reason: 'plan-refused', message: 'This room has no excerpt to search.' };
    const resolved = await this.files.resolve(scopes, this.files.editorNow(), PROMPT_BUDGETS.passageSearch);
    if (resolved.kind === 'refused') {
      const { reason, count } = resolved.refusal;
      return { reason: 'plan-refused', message: passageSearchRefusal(reason, count).message };
    }
    if (!resolved.files.length) return { reason: 'plan-refused', message: 'No readable text was found in these places.' };
    const outcome = await this.service.plan({
      query: card.category,
      options: { relevance: card.relevance, wordLimit: card.wordLimit, ngramMode: card.ngramMode },
      files: resolved.files.map(file => ({ identity: file.identity, relative: file.displayPath, text: file.text }))
    });
    if (outcome.kind !== 'planned') return { reason: 'plan-refused', message: 'Category Search could not price this request. Check the model and search scope.' };
    const { plan } = outcome;
    const skipped = resolved.leftOut.length;
    const filesPlanned = resolved.files.length + skipped;
    // An unreadable file joining or leaving a narrowed catalog also changes what the writer agreed to.
    const planKey = createHash('sha256').update(JSON.stringify([plan.key, card.scopes, resolved.leftOut, sections])).digest('hex');
    return {
      estimate: {
        planKey, calls: plan.calls, files: filesPlanned, model: plan.modelId, organizes: false,
        ...(plan.usd !== undefined && { usd: plan.usd }),
        ...(skipped > 0 && { leftOut: `${skipped} unreadable file(s) will be left out.` })
      },
      run: async (signal, progress) => {
        const result = await this.service.run(plan, {
          signal, onBatchProgress: (done, planned, found) => progress({ done, planned, found })
        });
        return this.hold(result, filesPlanned, skipped, sections);
      }
    };
  }

  private hold(result: CategorySearchRunResult, filesPlanned: number, filesLeftOut: number, sections: readonly WorkshopCategorySection[]): WorkshopCategorySearchHeldResult {
    const { planned, answered, failed, cut, cancelled, unsent } = result.calls;
    const targets = result.wordSearchResult.targets.filter(target => target.totalOccurrences > 0);
    const matchedFiles = new Set(targets.flatMap(target => target.perFile.filter(file => file.count > 0).map(file => file.file)));
    const counts: WorkshopCategorySearchCounts = {
      words: targets.length, occurrences: targets.reduce((sum, target) => sum + target.totalOccurrences, 0),
      files: matchedFiles.size, filesPlanned, filesLeftOut, calls: { planned, answered, failed, cancelled, unsent, ...(cut > 0 && { cut }) }, ended: result.ended
    };
    const partial = filesLeftOut > 0 || result.partial;
    const finishedLine = workshopCategorySearchCountsWords(counts);
    return {
      counts, partial, finishedLine,
      message: '(The category search you asked for has finished. Explain the results in the evidence frame to the writer.)',
      frame: window => fitWorkshopCategorySearchDirective(result, counts, partial, window, sections),
      openReport: () => this.reports.openCategory(filesLeftOut ? {
        ...result,
        warnings: [...(result.warnings ?? []), `${filesLeftOut} of ${filesPlanned} planned file(s) could not be read.`]
      } : result)
    };
  }
}
