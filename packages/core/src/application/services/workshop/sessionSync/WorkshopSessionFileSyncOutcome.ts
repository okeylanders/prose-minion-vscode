/**
 * What a tab's check of its session file came to (ADR 2026-12-09 D3–D7), a
 * closed outcome the logs carry. Pure.
 */

export type WorkshopSessionFileSyncOutcome =
  /** The file holds what the tab last read or wrote, or a never-written slot is still absent. */
  | 'unchanged'
  /** A clean tab loaded the file on disk (D4). */
  | 'reloaded'
  /** The file changed and the tab holds work its file doesn't: it asks (D5). */
  | 'dirty'
  /** A file the tab read or wrote is gone, decided under the lock (D3, D7). */
  | 'removed'
  /** Another writer holds the file's lock or claim: checked again later. */
  | 'busy'
  /** The file couldn't be read or decoded: the tab keeps its room, and its next save is guarded. */
  | 'unreadable'
  /** The slot locates a named session another tab in this window owns: nothing loads here. */
  | 'owned-elsewhere'
  /** No store, not yet initialized, or the workspace changed since load. */
  | 'unavailable'
  /** A reload began and was rolled back. */
  | 'failed';

/** A writer-started run refused by the followed file's check (ADR 2026-12-09 D6); the banner or the reload says why. */
export const WORKSHOP_SESSION_FILE_CHANGED_REFUSAL = 'This session’s file changed on disk, so nothing was sent.';

/** The banner a check leaves (D5, D7): the file changed under the tab's work, kept first in `recoveryTitle`; or a known file is gone. */
export type WorkshopSessionFileBanner = { state: 'changed'; recoveryTitle: string } | { state: 'removed' };

/** A named read's refusal as a check outcome: another writer's lock is busy, anything else unreadable. */
export function workshopSessionFileReadRefusal(error: unknown): Extract<WorkshopSessionFileSyncOutcome, 'busy' | 'unreadable'> {
  const name = error instanceof Error ? error.name : '';
  return name === 'WorkshopNamedSessionBusyError'
    || name === 'WorkshopNamedSessionRecoveryRequiredError'
    || name === 'WorkshopNamedSessionUnconfirmedError'
    ? 'busy'
    : 'unreadable';
}
