/**
 * One page of the To-dos screen's saved sessions (ADR 2026-12-04 D3): the
 * store's page, read file by file, as the screen receives it.
 *
 * - **The page is the store's.** `listPage` bounds it by files and bytes;
 *   every file it took is read here, from the file its own entry names
 *   (`read`), never through the store's exact-read path cache.
 * - **Rows are the writer's to-dos whole:** text, finding, original wording,
 *   who closed one, and `stale` against the excerpt version the session
 *   ended on (the rail's rule). Recall's documents strip the finding, which
 *   is why this reads the session itself.
 * - **The open room is left out**, under every id that names it.
 * - **An id two files claim is never resolved** (PR #216 F-01, F-03): an id
 *   repeated within the page, or met on an earlier page of the walk, is
 *   reported ambiguous and not read.
 * - **Every file is accounted for:** read, unreadable (named when its
 *   summary was readable), ambiguous, or remaining.
 *
 * Pure but for `read`.
 */

import type { WorkshopTodoBrowserSession, WorkshopTodoItem, WorkshopTodoPage } from '@messages';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionPage } from '@/infrastructure/storage/WorkshopSessionStorePage';

export interface WorkshopTodoBrowserPageRead extends WorkshopTodoPage {
  /** Every id this page met: what its walk remembers. */
  readonly metSessionIds: readonly string[];
}

export interface WorkshopTodoBrowserPageInputs {
  readonly page: WorkshopSessionPage;
  /** Every id that names the open room. */
  readonly openRoomIds: ReadonlySet<string>;
  /** Ids met on earlier pages of this walk. */
  readonly priorIds: ReadonlySet<string>;
  /** Another tab of this window has the session open. */
  readonly openInTab: (sessionId: string) => boolean;
  /** The session from the file its entry names, if it holds that id; throws when unreadable. */
  readonly read: (cursor: string, sessionId: string) => Promise<WorkshopPersistedSessionV2 | undefined>;
  readonly throwIfAborted: () => void;
}

export async function readWorkshopTodoBrowserPage(inputs: WorkshopTodoBrowserPageInputs): Promise<WorkshopTodoBrowserPageRead> {
  const { page, openRoomIds, priorIds } = inputs;
  const claims = new Map<string, number>();
  for (const { summary } of page.entries) {
    if (summary && !openRoomIds.has(summary.sessionId)) {
      claims.set(summary.sessionId, (claims.get(summary.sessionId) ?? 0) + 1);
    }
  }
  const sessions: WorkshopTodoBrowserSession[] = [];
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
    const todos = workshopTodoBrowserItems(session);
    if (todos.length > 0) {
      sessions.push({
        sessionId: session.sessionId,
        title: session.title,
        savedAt: session.savedAt ?? session.updatedAt,
        ...(summary.lock ? { lock: summary.lock } : {}),
        ...(inputs.openInTab(session.sessionId) ? { openInTab: true as const } : {}),
        todos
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

/** A saved session's to-dos as the rail would show them: each stored item, with `stale` derived. */
export function workshopTodoBrowserItems(session: WorkshopPersistedSessionV2): WorkshopTodoItem[] {
  const excerptVersion = session.workshop.revisions.excerpt;
  return session.workshop.todos.map((todo) => ({ ...todo, stale: todo.source.excerptVersion !== excerptVersion }));
}

/** The page's log line: counts only, never a title or a to-do. */
export function workshopTodoBrowserPageLogLine(page: WorkshopTodoBrowserPageRead): string {
  const todos = page.sessions.reduce((total, session) => total + session.todos.length, 0);
  return `todo-page read=${page.read} unreadable=${page.unreadable} ambiguous=${page.ambiguous} remaining=${page.remaining} ` +
    `withTodos=${page.sessions.length} todos=${todos}`;
}
