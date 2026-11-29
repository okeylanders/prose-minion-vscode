/** The two paid searches share a plan, run and held result lifecycle. Each engine owns its requests and evidence. */
import type { WorkshopPassageSearchEstimateView, WorkshopPassageSearchCounts, WorkshopPassageSearchProgress } from '@messages';
import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import type { WorkshopCategorySearchHeldResult } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
import type { WorkshopPaidSearchRequest } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchStatus';
import { workshopPassageSearchEngineRequest, workshopPassageSearchEstimateView } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchEngineRequest';
import { isWorkshopPassageSearchFullyRead, workshopPassageSearchCoverage } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchCoverage';
import { fitWorkshopPassageSearchDirective, WORKSHOP_PASSAGE_SEARCH_RESULTS_MESSAGE } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchDirective';
import { workshopPassageSearchView, workshopPassageSearchCounts } from '@handlers/domain/workshop/WorkshopPassageSearchResultView';
import { workshopPassageSearchFinishedLine } from '@shared/constants/workshopPassageSearchWords';
import { workshopPassageSearchPlaceWords } from '@shared/utils/workshopPassageSearchPlaces';
import type { WorkshopPassageSearchRefused } from '@handlers/domain/workshop/WorkshopPassageSearchDelivery';
import type { WorkshopPassageSearchPorts } from '@handlers/domain/workshop/WorkshopPassageSearchHandler';

interface PassageHeldResult {
  kind: 'passage';
  counts: WorkshopPassageSearchCounts;
  partial: boolean;
  finishedLine: string;
  message: string;
  frame(window: CapabilityContextWindow | undefined): { frame: string; shown: number; summary?: boolean } | undefined;
  openReport(): Promise<boolean>;
}

export type WorkshopPaidSearchHeld = ({ kind: 'category' } & WorkshopCategorySearchHeldResult) | PassageHeldResult;

export interface WorkshopPaidSearchPlan {
  estimate: WorkshopPassageSearchEstimateView;
  run(signal: AbortSignal, progress: (value: WorkshopPassageSearchProgress) => void): Promise<WorkshopPaidSearchHeld>;
}

export async function planWorkshopPaidSearch(
  ports: WorkshopPassageSearchPorts,
  card: WorkshopPaidSearchRequest,
  turnId: string,
  excerpt: string | undefined
): Promise<WorkshopPaidSearchPlan | WorkshopPassageSearchRefused> {
  if ('category' in card) {
    if (!ports.category) {
      return { reason: 'unavailable', message: 'Category Search isn’t available here.' };
    }
    const plan = await ports.category.plan(card, excerpt);
    if ('reason' in plan) {
      return plan;
    }
    return {
      estimate: plan.estimate,
      run: async (signal, progress) => ({ ...await plan.run(signal, progress), kind: 'category' })
    };
  }
  const request = workshopPassageSearchEngineRequest(card, excerpt);
  if (request === 'no-excerpt') {
    return { reason: 'plan-refused', message: 'This room no longer has an excerpt to search.' };
  }
  const outcome = await ports.engine.plan(request);
  if (outcome.kind !== 'planned') {
    return { reason: 'plan-refused', message: outcome.refusal.message };
  }
  const places = workshopPassageSearchPlaceWords(card.scopes);
  return {
    estimate: workshopPassageSearchEstimateView(outcome.plan),
    async run(signal, progress) {
      const result = await ports.engine.run(outcome.plan, {
        signal,
        onProgress: (update) => progress({ done: update.calls.done, planned: update.calls.planned, found: update.found })
      });
      const report = workshopPassageSearchView(result, turnId);
      const counts = workshopPassageSearchCounts(report, result.requests);
      return {
        kind: 'passage',
        counts,
        partial: !isWorkshopPassageSearchFullyRead(workshopPassageSearchCoverage(report)),
        finishedLine: workshopPassageSearchFinishedLine(counts),
        message: WORKSHOP_PASSAGE_SEARCH_RESULTS_MESSAGE,
        frame: window => fitWorkshopPassageSearchDirective(report, window, places),
        openReport: async () => (await ports.reports.save(report)).status === 'saved'
      };
    }
  };
}
