/**
 * One page of a saved-item screen's saved sessions (ADR 2026-12-04 D3, D10):
 * the store's page, read file by file, with each session's rows taken by the
 * screen's own rule (`rowsOf`: the To-dos tab's to-dos, the Reactions tab's
 * reacted messages).
 *
 * - **The page is the store's.** `listPage` bounds it by files and bytes;
 *   every file it took is read here, from the file its own entry names
 *   (`read`), never through the store's exact-read path cache.
 * - **The open room is left out**, under every id that names it.
 * - **An id two files claim is never resolved** (PR #216 F-01, F-03): an id
 *   repeated within the page, or met on an earlier page of the walk, is
 *   reported ambiguous and not read.
 * - **Every file is accounted for:** read, unreadable (named when its
 *   summary was readable), ambiguous, or remaining.
 * - **Only sessions with rows are sent.**
 *
 * Pure but for `read`.
 */

import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionPage } from '@/infrastructure/storage/WorkshopSessionStorePage';

/** A saved session as a page carries it: who it is, its lock and tab, and its rows. */
export interface WorkshopSavedScreenSession<T> {
  sessionId: string;
  title: string;
  /** ISO time it was last saved. */
  savedAt: string;
  lock?: 'busy' | 'recovery-required';
  openInTab?: true;
  items: T[];
}

export interface WorkshopSavedScreenPageRead<T> {
  readonly sessions: WorkshopSavedScreenSession<T>[];
  readonly read: number;
  readonly unreadable: number;
  readonly unreadableSessions: Array<{ sessionId: string; title: string }>;
  readonly ambiguous: number;
  readonly ambiguousSessionIds: string[];
  readonly remaining: number;
  readonly next?: string;
  /** Every id this page met: what its walk remembers. */
  readonly metSessionIds: readonly string[];
}

export interface WorkshopSavedScreenPageInputs<T> {
  readonly page: WorkshopSessionPage;
  /** Every id that names the open room. */
  readonly openRoomIds: ReadonlySet<string>;
  /** Ids met on earlier pages of this walk. */
  readonly priorIds: ReadonlySet<string>;
  /** Another tab of this window has the session open. */
  readonly openInTab: (sessionId: string) => boolean;
  /** The session from the file its entry names, if it holds that id; throws when unreadable. */
  readonly read: (cursor: string, sessionId: string) => Promise<WorkshopPersistedSessionV2 | undefined>;
  /** The screen's rows of one session. */
  readonly rowsOf: (session: WorkshopPersistedSessionV2) => T[];
  readonly throwIfAborted: () => void;
}

export async function readWorkshopSavedScreenPage<T>(inputs: WorkshopSavedScreenPageInputs<T>): Promise<WorkshopSavedScreenPageRead<T>> {
  const { page, openRoomIds, priorIds } = inputs;
  const claims = new Map<string, number>();
  for (const { summary } of page.entries) {
    if (summary && !openRoomIds.has(summary.sessionId)) {
      claims.set(summary.sessionId, (claims.get(summary.sessionId) ?? 0) + 1);
    }
  }
  const sessions: WorkshopSavedScreenSession<T>[] = [];
  const unreadableSessions: Array<{ sessionId: string; title: string }> = [];
  const ambiguousIds = new Set<string>();
  let ambiguous = 0;
  let unnamed = 0;
  let read = 0;
  for (const { cursor, summary } of page.entries) {
    inputs.throwIfAborted();
    if (!summary) {
      unnamed += 1;
      continue;
    }
    if (openRoomIds.has(summary.sessionId)) {
      continue;
    }
    if (priorIds.has(summary.sessionId) || (claims.get(summary.sessionId) ?? 0) > 1) {
      ambiguous += 1;
      ambiguousIds.add(summary.sessionId);
      continue;
    }
    let session: WorkshopPersistedSessionV2 | undefined;
    try {
      session = await inputs.read(cursor, summary.sessionId);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      session = undefined;
    }
    if (!session) {
      unreadableSessions.push({ sessionId: summary.sessionId, title: summary.title });
      continue;
    }
    read += 1;
    const items = inputs.rowsOf(session);
    if (items.length > 0) {
      sessions.push({
        sessionId: session.sessionId,
        title: session.title,
        savedAt: session.savedAt ?? session.updatedAt,
        ...(summary.lock ? { lock: summary.lock } : {}),
        ...(inputs.openInTab(session.sessionId) ? { openInTab: true as const } : {}),
        items
      });
    }
  }
  return {
    sessions,
    read,
    unreadable: unnamed + unreadableSessions.length,
    unreadableSessions,
    ambiguous,
    ambiguousSessionIds: [...ambiguousIds],
    metSessionIds: [...claims.keys()],
    remaining: page.remaining,
    ...(page.next !== undefined ? { next: page.next } : {})
  };
}

/** The page's log line: counts only, never a title or a row's text. */
export function workshopSavedScreenPageLogLine<T>(screen: string, page: WorkshopSavedScreenPageRead<T>): string {
  const rows = page.sessions.reduce((total, session) => total + session.items.length, 0);
  return `${screen}-page read=${page.read} unreadable=${page.unreadable} ambiguous=${page.ambiguous} remaining=${page.remaining} ` +
    `withRows=${page.sessions.length} rows=${rows}`;
}
