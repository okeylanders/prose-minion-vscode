/** Decode only the trailer. Scope membership and the pinned version are host decisions. */
import type { WorkshopToolId } from '@messages';
import type { WorkshopReportBatchTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import { isWorkshopToolId } from '@shared/constants/workshopTools';
import { decodeWorkshopSearchFields, type WorkshopPassageSearchScopeDraft } from './workshopReplyPassageSearch';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from './workshopReplyTrailerFrames';

export const WORKSHOP_REPORT_BATCH_TAG = 'prose-minion-report-batch';
export const WORKSHOP_REPORT_BATCH_ONLY_REPLY_LINE = 'Asked for a batch of reports.';
export const WORKSHOP_REPORT_BATCH_REDACTION = '[Report batch request removed]';

export interface WorkshopReplyReportBatchControl {
  request?: { toolIds: WorkshopToolId[]; scopes: WorkshopPassageSearchScopeDraft[] };
  rejections: Drop[];
}

export function judgeWorkshopReplyReportBatch(
  frames: readonly { frame: WorkshopReplyTrailerFrame; atTail: boolean }[]
): WorkshopReplyReportBatchControl {
  const result: WorkshopReplyReportBatchControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const fault = workshopReplyTrailerStructureRejection(frame, atTail);
    if (fault) {
      result.rejections.push(fault === 'misplaced' || fault === 'cut-off' ? fault : 'malformed');
      continue;
    }
    const toolIds: WorkshopToolId[] = [];
    const fields = decodeWorkshopSearchFields(frame.inner ?? '', ['toolid'], (_, raw) => {
      const value = raw.trim();
      if (!isWorkshopToolId(value)) { return 'unknown-tool'; }
      if (toolIds.includes(value)) { return 'repeated-tool'; }
      toolIds.push(value);
    });
    if (fields.kind === 'rejected') {
      result.rejections.push(fields.fault === 'unknown-tool' || fields.fault === 'repeated-tool' ? fields.fault : 'malformed');
    } else if (!toolIds.length || !fields.scopes.length) {
      result.rejections.push('malformed');
    } else if (result.request) {
      result.rejections.push('extra-batch');
    } else {
      result.request = { toolIds, scopes: fields.scopes };
    }
  }
  return result;
}
