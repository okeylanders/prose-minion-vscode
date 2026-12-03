/**
 * Writer-facing reasons a Workshop rewind is unavailable (ADR 2026-09-30 §4).
 *
 * The host's refusal and the bubble's disabled tooltip use the same phrase,
 * so the product cannot explain one refusal two different ways.
 */

import type { WorkshopTurnRewindUnavailableReason } from '@messages';

export type WorkshopRewindRefusalReason =
  | WorkshopTurnRewindUnavailableReason
  | 'not-a-rest-point';

/**
 * Rewind and Branch share one cut policy, so they share its reasons. Only a
 * position that is no rest point names the action, because no bubble ever
 * shows that one.
 */
export function workshopRewindUnavailableReason(
  reason: WorkshopRewindRefusalReason,
  action: 'rewind' | 'branch' = 'rewind'
): string {
  switch (reason) {
    case 'busy':
      return 'Wait for the current response to finish';
    case 'before-rewind-support':
      return 'Saved before rewind support';
    case 'before-directive-change':
      return "Can't cross a prose directive change yet";
    case 'not-a-rest-point':
      return action === 'branch' ? "Can't branch from this point" : "Can't rewind to this point";
  }
}
