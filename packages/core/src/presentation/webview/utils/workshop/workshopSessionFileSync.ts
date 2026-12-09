/**
 * What the Workshop tab says and does when its session file changed on disk
 * (ADR 2026-12-09 D4, D5, D7). Pure.
 */

import type { WorkshopSessionFileSyncChoice, WorkshopSessionFileSyncChoiceOutcome } from '@messages';
import { WORKSHOP_TURN_ID_ATTRIBUTE } from '@components/workshop/WorkshopTurnBubble';

/** The quiet line after a clean tab loaded the file on disk. */
export const WORKSHOP_SESSION_FILE_RELOADED_LINE = 'Reloaded: this session changed on disk.';

/** The banner the host raised for the room on screen: the file changed under kept work, or a known file is gone. */
export interface WorkshopSessionFileBannerView {
  syncId: string;
  roomRevision: number;
  state: 'changed' | 'removed';
  /** For `changed`: the recovery session that holds the tab's work. */
  recoveryTitle?: string;
}

/** Each banner's two choices, in the order drawn. */
export const WORKSHOP_SESSION_FILE_CHOICES: Record<WorkshopSessionFileBannerView['state'], readonly [WorkshopSessionFileSyncChoice, WorkshopSessionFileSyncChoice]> = {
  changed: ['reload', 'keep-mine'],
  removed: ['save-again', 'close']
};

/** A choice's label, resting and while the host works on it. */
export const WORKSHOP_SESSION_FILE_CHOICE_LABELS: Record<WorkshopSessionFileSyncChoice, { label: string; working: string }> = {
  reload: { label: 'Reload', working: 'Reloading…' },
  'keep-mine': { label: 'Save mine as a copy', working: 'Saving…' },
  'save-again': { label: 'Save again', working: 'Saving…' },
  close: { label: 'Close', working: 'Closing…' }
};

/** The banner's line (D5, D7): what happened, and where the tab's work is. */
export function workshopSessionFileBannerLine(banner: WorkshopSessionFileBannerView): { lead: string; rest?: string } {
  if (banner.state === 'removed') {
    return { lead: 'This session’s file was removed on disk.', rest: 'Your room is still open here.' };
  }
  return {
    lead: 'This session changed on disk.',
    rest: banner.recoveryTitle !== undefined
      ? `Your unsaved changes are kept as “${banner.recoveryTitle}”.`
      : 'Your unsaved changes are kept in Sessions.'
  };
}

/** What a choice that didn't land says under the banner; `done` says nothing here (the host's state tells it). */
export function workshopSessionFileChoiceWords(
  outcome: Exclude<WorkshopSessionFileSyncChoiceOutcome, 'done'>,
  banner: Pick<WorkshopSessionFileBannerView, 'state' | 'recoveryTitle'>
): string {
  switch (outcome) {
    case 'stale': return 'The file changed again. This shows what’s on disk now.';
    case 'room-changed': return 'This tab moved to another session, so nothing was changed.';
    case 'run-active': return 'A reply is running. Choose again when it finishes.';
    case 'busy': return 'Another window is saving this session. Try again in a moment.';
    case 'failed': return banner.state === 'changed'
      ? `That didn’t work. Your changes are still kept${banner.recoveryTitle !== undefined ? ` as “${banner.recoveryTitle}”` : ''} in Sessions.`
      : 'That didn’t work. Your room is still open here.';
  }
}

/** The line a landed choice leaves, when the host's state doesn't already say it (Reload says "Reloaded", Close closes the tab). */
export function workshopSessionFileChoiceDoneLine(choice: WorkshopSessionFileSyncChoice, recoveryTitle?: string): string | undefined {
  if (choice === 'keep-mine') {
    return recoveryTitle !== undefined ? `This tab now works in “${recoveryTitle}”.` : 'This tab now works in your copy.';
  }
  return choice === 'save-again' ? 'Saved again.' : undefined;
}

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
