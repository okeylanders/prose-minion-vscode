import type { WorkshopPersistedSessionCheckpointDecodeResult } from '@/application/services/workshop/WorkshopPersistedSession';

/** Keep the original when the ordinary reader could only recover part of a saved session. */
export function needsCheckpointRecovery(decoded: WorkshopPersistedSessionCheckpointDecodeResult): boolean {
  // Routine legacy defaults, migrated room offsets and unverified history marks do not drop
  // writer content. Never prune a checkpoint whose widget, bookmark, or reaction had to be discarded.
  return decoded.recoveryNotices.length > 0 || decoded.normalizations.some(change =>
    change === 'dropped-dangling-bookmarks' || change === 'dropped-dangling-reactions' ||
    change === 'discarded-nonpersona-widget-recommendation' || change === 'dropped-duplicate-pending-lightbox-tiles');
}
