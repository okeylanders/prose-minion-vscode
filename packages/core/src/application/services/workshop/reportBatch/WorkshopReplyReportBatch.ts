import type { WorkshopExcerpt, WorkshopReportBatchCard } from '@messages';
import type { WorkshopReportBatchTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_REPORT_BATCH_TAG, type WorkshopReplyReportBatchControl } from '@/utils/workshopReplyReportBatch';
import { checkWorkshopSearchScopes, type WorkshopReplyPassageSearchRoom } from '../passageSearch/WorkshopReplyPassageSearch';

export interface WorkshopReplyReportBatchContext {
  readonly reply: string;
  readonly card?: WorkshopReportBatchCard;
  readonly reason?: Drop;
}

/** Settlement checks only the declared names and the host pin. No pricing or manuscript reads. */
export async function resolveWorkshopReplyReportBatch(
  reply: string, room: WorkshopReplyPassageSearchRoom, excerpt?: WorkshopExcerpt
): Promise<WorkshopReplyReportBatchContext | undefined> {
  if (room.signal.aborted || !reply.toLowerCase().includes(WORKSHOP_REPORT_BATCH_TAG)) { return undefined; }
  const request = extractWorkshopReplyControls(reply, { memoryOpen: false }).reportBatch?.request;
  if (!request) { return undefined; }
  const pinned = request.scopes.some(scope => scope.kind === 'excerpt');
  if (pinned && (!excerpt || excerpt.truncation || excerpt.source.kind !== 'file' || !excerpt.sourceFingerprint)) {
    return { reply, reason: excerpt ? 'whole-file-required' : 'no-excerpt' };
  }
  try {
    const scopes = await checkWorkshopSearchScopes(request.scopes, room);
    if (typeof scopes === 'string') {
      switch (scopes) {
        case 'unknown-group': case 'unknown-file': case 'ambiguous-file': case 'no-excerpt':
        case 'unsafe-match': case 'match-found-nothing': return { reply, reason: scopes };
        default: return { reply, reason: 'catalog-unreadable' };
      }
    }
    if (room.signal.aborted) { return undefined; }
    return { reply, card: { toolIds: request.toolIds, scopes, ...(pinned && { excerptVersion: excerpt!.version }) } };
  } catch { return { reply, reason: 'catalog-unreadable' }; }
}

export function settleWorkshopReplyReportBatch(
  control: WorkshopReplyReportBatchControl, context: WorkshopReplyReportBatchContext | undefined,
  allowed: boolean, excerptVersion: number | undefined
) {
  if (!allowed) {
    return { card: undefined, drops: Array<Drop>(control.rejections.length + Number(!!control.request)).fill('wrong-run') };
  }
  const drops = [...control.rejections];
  const card = control.request && context?.card;
  if (control.request && !card) { drops.push(context?.reason ?? 'catalog-unreadable'); }
  if (card?.excerptVersion !== undefined && card.excerptVersion !== excerptVersion) {
    drops.push('whole-file-required');
    return { card: undefined, drops };
  }
  return { card, drops };
}
