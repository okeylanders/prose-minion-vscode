import { WORKSHOP_CATEGORY_DEFAULT_SECTIONS } from '@shared/constants/workshopResultSections';
import type { WorkshopCategorySearchRequest } from '@messages';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_CATEGORY_SEARCH_TAG, type WorkshopReplyCategorySearchControl } from '@/utils/workshopReplyCategorySearch';
import { checkWorkshopSearchScopes, type WorkshopReplyPassageSearchRoom, type WorkshopPassageSearchDropCode } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';

export type WorkshopCategorySearchDropCode = WorkshopPassageSearchDropCode | 'malformed';
export interface WorkshopReplyCategorySearchContext {
  reply: string;
  card?: WorkshopCategorySearchRequest;
  reason?: WorkshopCategorySearchDropCode;
}

export async function resolveWorkshopReplyCategorySearch(
  reply: string, room: WorkshopReplyPassageSearchRoom
): Promise<WorkshopReplyCategorySearchContext | undefined> {
  if (!reply.toLowerCase().includes(WORKSHOP_CATEGORY_SEARCH_TAG)) {
    return undefined;
  }
  const controls = extractWorkshopReplyControls(reply, { memoryOpen: false });
  const request = controls.categorySearch?.request;
  if (!request) {
    return undefined;
  }
  const scopes = await checkWorkshopSearchScopes(request.scopes, room);
  return typeof scopes === 'string' ? { reply, reason: scopes } : { reply, card: { ...request, scopes } };
}

export function settleWorkshopReplyCategorySearch(control?: WorkshopReplyCategorySearchControl, context?: WorkshopReplyCategorySearchContext) {
  const drops: WorkshopCategorySearchDropCode[] = [...control?.rejections ?? []];
  const card = control?.request && context?.card;
  if (control?.request && !card) {
    drops.push(context?.reason ?? 'listing-not-read');
  }
  const sections = card ? ` sections=${(card.sections ?? WORKSHOP_CATEGORY_DEFAULT_SECTIONS).join(',')}` : '';
  const logs = control ? [`Category search request ${card ? 'shown' : 'dropped'} (scopes=${card?.scopes.length ?? 0}, dropped=${drops.length}${sections})`] : [];
  return { card, drops, logs };
}
