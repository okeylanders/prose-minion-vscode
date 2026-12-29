import { parseWorkshopSavedTurnRef } from './workshopSavedTurnRef';

/** `@` is no session-id character, so an open tab's id never reads as a saved session's, or the reverse. */
const OPEN_TAB_PREFIX = 'tab@';

/** An open tab's id (`tab@{session id}`), or a message in it (`tab@{session id}/{turn id}`). */
export interface WorkshopOpenTabRef {
  readonly sessionId: string;
  readonly turnId?: string;
}

/**
 * An open Workshop tab's address (ADR 2026-10-05, amendment 2026-12-29 T2):
 * copied from `transcript.tabs` or a read of a tab. This reads its form
 * only; whether a tab still answers to it is the window's question.
 */
export function parseWorkshopOpenTabRef(ref: string): WorkshopOpenTabRef | undefined {
  return ref.startsWith(OPEN_TAB_PREFIX) ? parseWorkshopSavedTurnRef(ref.slice(OPEN_TAB_PREFIX.length)) : undefined;
}

/** The one place either form is written. */
export function formatWorkshopOpenTabRef(ref: WorkshopOpenTabRef): string {
  return `${OPEN_TAB_PREFIX}${ref.sessionId}${ref.turnId === undefined ? '' : `/${ref.turnId}`}`;
}

/** The ref a read prints beside a message of tab `tabId`; undefined when it would not read back whole. */
export function workshopOpenTabMessageRef(tabId: string, turnId: string): string | undefined {
  const tab = parseWorkshopOpenTabRef(tabId);
  const ref = tab && formatWorkshopOpenTabRef({ sessionId: tab.sessionId, turnId });
  return ref !== undefined && parseWorkshopOpenTabRef(ref)?.turnId === turnId ? ref : undefined;
}

/** Whether a `transcript.read` session names an open tab: its id alone, with no message. */
export function isWorkshopOpenTabId(value: string): boolean {
  const ref = parseWorkshopOpenTabRef(value);
  return ref !== undefined && ref.turnId === undefined;
}
