/** Four private reads share one participant turn's fallback allowance and have no paid dispatch port. */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityResult, WorkshopSavedRequest } from '@shared/types/workshopCapabilities';
import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import type { WorkshopResourceSources } from '../WorkshopResourceCapability';
import type { StageWorkshopReadDelivery } from '../reads/WorkshopReadWindowFit';
import { savedFailure, savedPage, savedWhole, type Measure } from './WorkshopSavedEvidence';
import { dictionaryItems, dictionaryRows, WorkshopReportRecords, type DictionaryReads, type ReportReads } from './WorkshopSavedRecords';

export class WorkshopSavedCapability {
  private fallback = PROMPT_BUDGETS.workshopSaved.fallbackTokens;

  constructor(
    private readonly resources: WorkshopResourceSources,
    private readonly reports: Partial<ReportReads> | undefined,
    private readonly dictionary: DictionaryReads | undefined,
    private readonly signal: AbortSignal
  ) {}

  async fulfill(
    request: WorkshopSavedRequest, window: CapabilityContextWindow | undefined,
    measure: Measure, stage: StageWorkshopReadDelivery
  ): Promise<WorkshopCapabilityResult> {
    const available = window ? Math.floor(window.freeInputTokens / 2) : this.fallback;
    if (available <= 0) { return savedFailure(request, 'No room remains for saved evidence this turn.'); }
    try {
      const version = this.reports?.workspaceVersion;
      if (this.signal.aborted) { throw new Error('Cancelled'); }
      const result = await this.run(request, available, measure, !window);
      if (version !== this.reports?.workspaceVersion) { return savedFailure(request); }
      if (this.signal.aborted) { throw new Error('Cancelled'); }
      if (!window && result.status === 'success') {
        const used = measure(result);
        stage(() => { this.fallback = Math.max(0, this.fallback - used); });
      }
      return result;
    } catch {
      if (this.signal.aborted) { throw Object.assign(new Error('Cancelled'), { name: 'AbortError' }); }
      return savedFailure(request);
    }
  }

  private async run(request: WorkshopSavedRequest, available: number, measure: Measure, fallback: boolean): Promise<WorkshopCapabilityResult> {
    switch (request.capability) {
      case 'dictionary.history':
        return this.dictionary ? savedPage(request, await dictionaryRows(this.dictionary, request), available, measure)
          : savedFailure(request);
      case 'dictionary.entry':
        return this.dictionary ? savedWhole(request, await dictionaryItems(this.dictionary, request.ids), available, measure, fallback)
          : savedFailure(request);
      case 'reports.catalog':
      case 'reports.read': {
        const reports = this.reports;
        if (!reports?.open || !reports.list || !reports.count) { return savedFailure(request); }
        const reader = new WorkshopReportRecords({
          open: reports.open.bind(reports), list: reports.list.bind(reports), count: reports.count.bind(reports)
        }, this.resources, this.signal);
        return request.capability === 'reports.catalog'
          ? savedPage(request, await reader.catalog(request), available, measure)
          : savedWhole(request, await reader.read(request.ids), available, measure, fallback);
      }
    }
  }
}
