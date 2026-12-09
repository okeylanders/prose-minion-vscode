/**
 * What the Workshop tab says and does when its session file changed on disk
 * (ADR 2026-12-09 D4). Pure.
 */

import { WORKSHOP_TURN_ID_ATTRIBUTE } from '@components/workshop/WorkshopTurnBubble';

/** The quiet line after a clean tab loaded the file on disk. */
export const WORKSHOP_SESSION_FILE_RELOADED_LINE = 'Reloaded: this session changed on disk.';

/** The first turn the thread scroller shows at its top: the turn a reload lands back on when the new room holds it. */
export function workshopTopVisibleTurnId(scroller: Element | null): string | undefined {
  if (!scroller) {
    return undefined;
  }
  const top = scroller.getBoundingClientRect().top;
  for (const element of Array.from(scroller.querySelectorAll(`[${WORKSHOP_TURN_ID_ATTRIBUTE}]`))) {
    if (element.getBoundingClientRect().bottom > top) {
      return element.getAttribute(WORKSHOP_TURN_ID_ATTRIBUTE) ?? undefined;
    }
  }
  return undefined;
}
