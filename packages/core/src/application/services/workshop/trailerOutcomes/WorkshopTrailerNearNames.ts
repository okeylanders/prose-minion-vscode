/**
 * "Did you mean…": the host's nearest configured names for a dropped
 * search request (ADR 2026-12-04 D7, H4). No model is asked.
 *
 * - **Which frames:** a Passage or Category Search dropped as
 *   `unknown-group` (the nearest context groups) or `unknown-file` (the
 *   nearest paths in the group the frame named, from that group's
 *   authoritative listing, `listGroupFiles`). Other kinds name no group or
 *   file a listing can answer, and get none (a stated limit).
 * - **Read from the kept frame** (D4) through the kind's own decoder; a
 *   frame that does not decode gets no names.
 * - **Nearest** is a case-folded edit distance, at most `nameDistance` and
 *   at most a third of the written name's length (so a short name is not
 *   "near" every other short name), a path compared whole and by its last
 *   segment; at most `suggestedNames` names, nearest first, then in listing
 *   order.
 * - **They go to the persona and the helper, never to a log.** A listing
 *   that cannot be read gives no names, and says nothing more.
 */

import { CONTEXT_PATH_GROUPS, isContextPathGroup, type ContextPathGroup } from '@shared/types/context';
import type { WorkshopTrailerDropReason } from '@shared/types/workshopTrailerOutcomes';
import type { WorkshopDroppedTrailerFrame } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { decodeWorkshopPassageSearch, type WorkshopPassageSearchScopeDraft } from '@/utils/workshopReplyPassageSearch';
import { decodeWorkshopCategorySearch } from '@/utils/workshopReplyCategorySearch';

/** The one listing read for names: a group's files, as the settlement reads them. */
export interface WorkshopTrailerNameListing {
  listGroupFiles(groups: ContextPathGroup[]): Promise<readonly { readonly group: ContextPathGroup; readonly relativePath: string }[]>;
}

/** A frame's inside: between its opening tag and its closing tag, whatever the tag is called. */
export function workshopTrailerFrameInner(text: string): string | undefined {
  const open = /^\s*<[A-Za-z][A-Za-z0-9_-]*\s*>/.exec(text);
  const close = /<\/[A-Za-z][A-Za-z0-9_-]*\s*>\s*$/.exec(text);
  return open && close && close.index >= open[0].length ? text.slice(open[0].length, close.index) : undefined;
}

/** The scopes a kept search frame names, or undefined for any other kind or a frame that does not decode. */
export function workshopTrailerFrameScopes(frame: WorkshopDroppedTrailerFrame): readonly WorkshopPassageSearchScopeDraft[] | undefined {
  if (frame.cut) {
    return undefined;
  }
  const inner = workshopTrailerFrameInner(frame.text);
  if (inner === undefined) {
    return undefined;
  }
  if (frame.kind === 'passage-search') {
    const decoded = decodeWorkshopPassageSearch(inner);
    return decoded.kind === 'request' ? decoded.request.scopes : undefined;
  }
  return frame.kind === 'category-search' ? decodeWorkshopCategorySearch(inner)?.scopes : undefined;
}

/** Case-folded edit distance between two strings, or `limit + 1` once it is past `limit`. */
export function workshopBoundedEditDistance(a: string, b: string, limit: number): number {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (Math.abs(left.length - right.length) > limit) {
    return limit + 1;
  }
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      best = Math.min(best, row[j]);
    }
    if (best > limit) {
      return limit + 1;
    }
    previous = row;
  }
  return previous[right.length];
}

const lastSegment = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** The candidates nearest `written`, within the bound, nearest first, then in the candidates' order; never `written` itself. */
export function workshopNearestNames(written: string, candidates: readonly string[], compareLastSegment = false): string[] {
  const { suggestedNames } = PROMPT_BUDGETS.workshopTrailerRepair;
  const nameDistance = Math.min(PROMPT_BUDGETS.workshopTrailerRepair.nameDistance, Math.max(1, Math.ceil(written.length / 3)));
  const folded = written.toLowerCase();
  return candidates
    .map((candidate, order) => {
      const whole = workshopBoundedEditDistance(written, candidate, nameDistance);
      const segment = compareLastSegment ? workshopBoundedEditDistance(lastSegment(written), lastSegment(candidate), nameDistance) : whole;
      return { candidate, order, edits: Math.min(whole, segment) };
    })
    .filter(({ candidate, edits }) => edits <= nameDistance && candidate.toLowerCase() !== folded)
    .sort((a, b) => a.edits - b.edits || a.order - b.order)
    .slice(0, suggestedNames)
    .map(({ candidate }) => candidate);
}

/** The host's names for one kept frame, given the reasons its kind was dropped for. */
export async function workshopTrailerNearNames(
  frame: WorkshopDroppedTrailerFrame,
  reasons: readonly WorkshopTrailerDropReason[],
  listing: WorkshopTrailerNameListing | undefined,
  signal: AbortSignal
): Promise<string[]> {
  const scopes = workshopTrailerFrameScopes(frame);
  if (!scopes) {
    return [];
  }
  const names: string[] = [];
  const add = (found: readonly string[]): void => {
    for (const name of found) {
      if (!names.includes(name)) {
        names.push(name);
      }
    }
  };
  if (reasons.includes('unknown-group')) {
    for (const scope of scopes) {
      if (scope.kind !== 'excerpt' && !isContextPathGroup(scope.group)) {
        add(workshopNearestNames(scope.group, CONTEXT_PATH_GROUPS));
      }
    }
  }
  const files = scopes.filter((scope): scope is Extract<WorkshopPassageSearchScopeDraft, { kind: 'file' }> =>
    scope.kind === 'file' && isContextPathGroup(scope.group));
  if (reasons.includes('unknown-file') && files.length > 0 && listing && !signal.aborted) {
    const groups = [...new Set(files.map((scope) => scope.group as ContextPathGroup))];
    try {
      const listed = await listing.listGroupFiles(groups);
      for (const scope of files) {
        const inGroup = listed.filter((file) => file.group === scope.group).map((file) => file.relativePath);
        add(workshopNearestNames(scope.path, inGroup, true));
      }
    } catch {
      // An unreadable listing gives no names; the retry still carries the reason.
    }
  }
  return names.slice(0, PROMPT_BUDGETS.workshopTrailerRepair.suggestedNames);
}
