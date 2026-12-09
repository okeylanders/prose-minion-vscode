/**
 * From a stored card to the engine's request, and from the engine's plan to
 * what the card shows (ADR 2026-11-20 D20). Pure.
 *
 * - **Only three kinds of scope leave the Workshop:** a context group
 *   (narrowed by the card's patterns when it has them: S43), a configured
 *   file by catalog key, and the room's excerpt by value. A path or a free
 *   pattern the writer never typed is never built here: a persona's words
 *   can only name, or narrow, what the project's context paths already
 *   hold.
 * - **The excerpt is read when the plan is made,** so the plan prices the
 *   passage the room holds now.
 * - **The search organizes its results** when the engine can: the price the
 *   card shows says so.
 */

import type { WorkshopPassageSearchEstimateView, WorkshopPassageSearchRequest } from '@messages';
import type { PassageSearchRequest } from '@/application/services/passageSearch/PassageSearchRequest';
import type { ProjectScope } from '@/application/services/projectScopes/ProjectScope';
import type { PassageSearchPlan } from '@services/search/passage/PassageSearchContracts';
import { describePassageSearchLeftOut } from '@services/search/passage/PassageSearchRefusals';

/** What a search's results call the room's excerpt. */
export const WORKSHOP_PASSAGE_SEARCH_EXCERPT_LABEL = 'Excerpt';

/** The engine's request for a card; `no-excerpt` when the card names the excerpt and the room has none now. */
export function workshopPassageSearchEngineRequest(
  card: Pick<WorkshopPassageSearchRequest, 'question' | 'scopes'>,
  excerptText: string | undefined,
  recovering = false
): PassageSearchRequest | 'no-excerpt' {
  const scopes = workshopPaidSearchScopes(card.scopes, excerptText, recovering);
  return scopes === 'no-excerpt' ? scopes : { question: card.question, scopes, organize: true };
}

/** Translate only authorized card scopes. The host resolves each catalog identity when pricing. */
export function workshopPaidSearchScopes(
  stored: WorkshopPassageSearchRequest['scopes'], excerptText: string | undefined, recovering = false
): ProjectScope[] | 'no-excerpt' {
  const scopes: ProjectScope[] = [];
  for (const scope of stored) {
    if (scope.kind === 'group') {
      // A narrowed group stays a group (S43): the engine reads only its files the patterns find.
      scopes.push({ kind: 'group', group: scope.group, ...(scope.match ? { match: [...scope.match] } : {}) });
    } else if (scope.kind === 'file') {
      scopes.push({ kind: 'file', file: { group: scope.group, path: scope.path } });
    } else if (recovering || excerptText?.trim()) {
      // Text scopes are identified by position. An empty slot lets recovery mark the excerpt
      // changed while still checking the missing reads of the card's other sources.
      scopes.push({ kind: 'text', label: WORKSHOP_PASSAGE_SEARCH_EXCERPT_LABEL, text: excerptText ?? '' });
    } else {
      return 'no-excerpt';
    }
  }
  return scopes;
}

/** A plan as the card shows it: the key, the counts, the price when one is known, and the model. */
export function workshopPassageSearchEstimateView(plan: PassageSearchPlan): WorkshopPassageSearchEstimateView {
  const { estimate } = plan;
  const leftOut = describePassageSearchLeftOut(estimate.leftOut);
  return {
    planKey: plan.planKey,
    calls: estimate.calls,
    files: estimate.files,
    model: estimate.model,
    ...(estimate.usd !== undefined ? { usd: estimate.usd } : {}),
    ...(leftOut ? { leftOut } : {}),
    ...(estimate.changedFiles && { changedFiles: estimate.changedFiles }),
    organizes: estimate.organize !== undefined
  };
}
