/**
 * H2's check for a corrected search request (ADR 2026-12-04 D8): a
 * suggestion reaches the persona only after the production code accepts it.
 *
 * - **The same extractor:** the refilled text, read as a reply, holds
 *   exactly one trailer frame, of the attempted kind, spelled right, at the
 *   tail, standing alone (nothing before or after it).
 * - **The same settlement, with no drop:** the room's own resolution
 *   (`replyPassageSearch` / `replyCategorySearch`, the listing and the
 *   excerpt as they stand) and the kind's settle function give a card and no
 *   drop. Nothing is committed and no card is staged: the check reads only.
 * - **Kinds:** Passage and Category Search, whose settlement the room
 *   resolves outside a commit. Other kinds get no helper call in 2.18 (a
 *   stated limit, with the reason and names still carried).
 */

import type { WorkshopTrailerWarningKind } from '@messages';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_PASSAGE_SEARCH_TAG } from '@/utils/workshopReplyPassageSearch';
import { WORKSHOP_CATEGORY_SEARCH_TAG } from '@/utils/workshopReplyCategorySearch';
import {
  settleWorkshopReplyPassageSearch,
  type WorkshopReplyPassageSearchContext
} from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import {
  settleWorkshopReplyCategorySearch,
  type WorkshopReplyCategorySearchContext
} from '@/application/services/workshop/categorySearch/WorkshopReplyCategorySearch';

/** The room's own resolution of a reply's search request, before any commit. */
export interface WorkshopTrailerSuggestionSettlers {
  passageSearch(reply: string, signal: AbortSignal): Promise<WorkshopReplyPassageSearchContext | undefined>;
  categorySearch(reply: string, signal: AbortSignal): Promise<WorkshopReplyCategorySearchContext | undefined>;
}

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the warning's kebab-case kinds. */
/** The kinds a suggestion can be checked for, by the tag the persona should have written. */
export const WORKSHOP_CHECKED_SUGGESTION_TAGS: Readonly<Partial<Record<WorkshopTrailerWarningKind, string>>> = Object.freeze({
  'passage-search': WORKSHOP_PASSAGE_SEARCH_TAG,
  'category-search': WORKSHOP_CATEGORY_SEARCH_TAG
});
/* eslint-enable @typescript-eslint/naming-convention */

/** Whether the production code accepts `refilled` as the kind's request, as a reply holding only it. */
export async function checkWorkshopTrailerSuggestion(
  kind: WorkshopTrailerWarningKind,
  refilled: string,
  settlers: WorkshopTrailerSuggestionSettlers,
  signal: AbortSignal
): Promise<boolean> {
  const tag = WORKSHOP_CHECKED_SUGGESTION_TAGS[kind];
  if (!tag || signal.aborted) {
    return false;
  }
  const controls = extractWorkshopReplyControls(refilled, { memoryOpen: false });
  const frames = controls.trailerFrames ?? [];
  const only = frames.length === 1 ? frames[0] : undefined;
  if (!only || !only.atTail || only.frame.tag !== tag || only.frame.misspelled || only.frame.malformedTag
    || refilled.slice(only.frame.start, only.frame.end).trim() !== refilled.trim()) {
    return false;
  }
  if (kind === 'passage-search') {
    const settled = settleWorkshopReplyPassageSearch(controls.passageSearch, await settlers.passageSearch(refilled, signal));
    return settled.card !== undefined && settled.drops.length === 0;
  }
  const settled = settleWorkshopReplyCategorySearch(controls.categorySearch, await settlers.categorySearch(refilled, signal));
  return settled.card !== undefined && settled.drops.length === 0;
}
