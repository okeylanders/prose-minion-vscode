/**
 * The To-dos screen in words (ADR 2026-12-04 D1–D7): its items, the Show
 * filter and its counts, search, groupings, coverage, and each row's words.
 * Pure; the host sends to-dos, this decides how they read.
 *
 * - **Items** are the open room's to-dos (the snapshot's list, in its order)
 *   and each saved session's, keyed by their source.
 * - **Show:** Open (the default), Completed, Dismissed, All. A row the
 *   screen just changed stays shown under the filter it was changed in
 *   (design Q2), so its Undo stays in reach.
 * - **Search** covers the to-do's text, its original finding, who it came
 *   from and the session's title, every word required, case and accents
 *   aside. Over saved sessions it covers only what has loaded.
 * - **Counts** cover what has been read (design Q5).
 */

import type { WorkshopTodoBrowserSession, WorkshopTodoItem, WorkshopTodoStatus } from '@messages';
import { groupSavedItems, groupSavedItemsByDate, type SavedItemGroup } from '@utils/savedItemGroups';
import type { WorkshopBookmarkBrowserCoverage } from '@hooks/domain/workshop/bookmarks/workshopBookmarkBrowserView';

export type WorkshopTodoBrowserSource =
  | { kind: 'live' }
  | {
      kind: 'saved';
      sessionId: string;
      sessionTitle: string;
      savedAt: string;
      lock?: 'busy' | 'recovery-required';
      openInTab?: true;
    };

export interface WorkshopTodoBrowserItem {
  /** `live/{todoId}` or `{sessionId}/{todoId}`. */
  key: string;
  source: WorkshopTodoBrowserSource;
  todo: WorkshopTodoItem;
  /** Another saved file claims this session's id: the row previews but never opens or changes. */
  ambiguous?: true;
}

export type WorkshopTodoShow = 'open' | 'completed' | 'dismissed' | 'all';

export const WORKSHOP_TODO_SHOWS: ReadonlyArray<{ key: WorkshopTodoShow; label: string }> = [
  { key: 'open', label: 'Open' },
  { key: 'completed', label: 'Completed' },
  { key: 'dismissed', label: 'Dismissed' },
  { key: 'all', label: 'All' }
];

export const LIVE_TODO_SESSION_LABEL = 'This conversation';

export function liveTodoItems(todos: readonly WorkshopTodoItem[]): WorkshopTodoBrowserItem[] {
  return todos.map((todo) => ({ key: `live/${todo.id}`, source: { kind: 'live' }, todo }));
}

export function savedTodoItems(
  sessions: readonly WorkshopTodoBrowserSession[],
  ambiguousSessionIds: ReadonlySet<string> = new Set()
): WorkshopTodoBrowserItem[] {
  return sessions.flatMap((session) => session.todos.map((todo): WorkshopTodoBrowserItem => ({
    key: `${session.sessionId}/${todo.id}`,
    source: {
      kind: 'saved',
      sessionId: session.sessionId,
      sessionTitle: session.title,
      savedAt: session.savedAt,
      ...(session.lock ? { lock: session.lock } : {}),
      ...(session.openInTab ? { openInTab: true as const } : {})
    },
    todo,
    ...(ambiguousSessionIds.has(session.sessionId) ? { ambiguous: true as const } : {})
  })));
}

/**
 * The status the screen shows: the host's, or what the screen's own change
 * set since. The writer's change clears `closedBy`; an Undo back to the
 * host's status shows the to-do as the host sent it.
 */
export function withStatus(item: WorkshopTodoBrowserItem, status: WorkshopTodoStatus | undefined): WorkshopTodoBrowserItem {
  if (status === undefined || status === item.todo.status) {
    return item;
  }
  const { closedBy: _cleared, ...todo } = item.todo;
  return { ...item, todo: { ...todo, status } };
}

export function todoSessionLabel(item: WorkshopTodoBrowserItem): string {
  return item.source.kind === 'live' ? LIVE_TODO_SESSION_LABEL : item.source.sessionTitle;
}

export function matchesShow(item: WorkshopTodoBrowserItem, show: WorkshopTodoShow): boolean {
  return show === 'all' || item.todo.status === show;
}

export function matchesTodoQuery(item: WorkshopTodoBrowserItem, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const { todo } = item;
  const haystack = fold([todo.text, todo.source.findingText, todo.source.participantLabel, todoSessionLabel(item)].join('\n'));
  return words.every((word) => haystack.includes(word));
}

/** The rows a filter and search show; a row in `kept` stays whatever its status now. */
export function filterTodos(
  items: readonly WorkshopTodoBrowserItem[],
  show: WorkshopTodoShow,
  query: string,
  kept: ReadonlySet<string> = new Set()
): WorkshopTodoBrowserItem[] {
  return items.filter((item) => (kept.has(item.key) || matchesShow(item, show)) && matchesTodoQuery(item, query));
}

export type WorkshopTodoCounts = Record<WorkshopTodoShow, number>;

/** Each filter's count, over the rows the search matches. */
export function todoCounts(items: readonly WorkshopTodoBrowserItem[], query: string): WorkshopTodoCounts {
  const counts: WorkshopTodoCounts = { open: 0, completed: 0, dismissed: 0, all: 0 };
  for (const item of items) {
    if (matchesTodoQuery(item, query)) {
      counts[item.todo.status] += 1;
      counts.all += 1;
    }
  }
  return counts;
}

/** By session, in the order the sessions arrived (the open room first), the list's order within each. */
export function groupTodosBySession(items: readonly WorkshopTodoBrowserItem[]): Array<SavedItemGroup<WorkshopTodoBrowserItem>> {
  const order = new Map<string, number>();
  return groupSavedItems(items, (item) => {
    const key = item.source.kind === 'live' ? 'live' : `saved:${item.source.sessionId}`;
    if (!order.has(key)) {
      order.set(key, order.size);
    }
    return { key, label: todoSessionLabel(item), order: order.get(key)! };
  });
}

/** By when the to-do was kept: Today, This week, Earlier, newest first. */
export function groupTodosByDate(
  items: readonly WorkshopTodoBrowserItem[],
  now: Date = new Date()
): Array<SavedItemGroup<WorkshopTodoBrowserItem>> {
  const newestFirst = [...items].sort((left, right) => right.todo.createdAt - left.todo.createdAt);
  return groupSavedItemsByDate(newestFirst, (item) => item.todo.createdAt, now);
}

/** "Read 12 of 37 saved sessions.", and what could not be read. */
export function todoCoverageLine(coverage: WorkshopBookmarkBrowserCoverage): string | undefined {
  if (!coverage.started) {
    return undefined;
  }
  const total = coverage.read + coverage.unreadable + coverage.ambiguous + coverage.remaining;
  if (total === 0) {
    return 'No saved sessions yet.';
  }
  const sessions = total === 1 ? 'saved session' : 'saved sessions';
  const head = coverage.remaining === 0 && coverage.unreadable === 0 && coverage.ambiguous === 0
    ? `Read all ${total} ${sessions}`
    : `Read ${coverage.read} of ${total} ${sessions}`;
  return `${head}${coverage.unreadable > 0 ? ` · ${coverage.unreadable} couldn’t be read` : ''}.`;
}

/** What a search covers while saved sessions remain unread; nothing once every page is in. */
export function todoSearchCoverageNote(query: string, coverage: WorkshopBookmarkBrowserCoverage): string | undefined {
  if (!query.trim() || !coverage.started || coverage.remaining === 0) {
    return undefined;
  }
  return `This search covers the ${coverage.read} saved ${coverage.read === 1 ? 'session' : 'sessions'} read so far.`;
}

/** "9 open to-dos.": what a filter or search announces, once. */
export function todoShownAnnouncement(count: number, show: WorkshopTodoShow): string {
  const noun = count === 1 ? 'to-do' : 'to-dos';
  return show === 'all' ? `${count} ${noun}.` : `${count} ${show} ${noun}.`;
}

/** What "This conversation" says when it shows nothing. */
export function liveEmptyText(show: WorkshopTodoShow, query: string): string {
  if (query.trim()) {
    return 'No to-dos match this search in this conversation.';
  }
  return show === 'all' ? 'No to-dos in this conversation yet.' : `No ${show} to-dos in this conversation.`;
}

/** What "Saved sessions" says when it shows nothing. */
export function savedEmptyText(show: WorkshopTodoShow, query: string, coverage: WorkshopBookmarkBrowserCoverage, anyLive: boolean): string {
  if (!coverage.started) {
    return 'Reading saved sessions…';
  }
  if (query.trim()) {
    return 'No to-dos read so far match this search.';
  }
  const allRead = coverage.remaining === 0;
  if (show === 'all') {
    return allRead && !anyLive
      ? 'No to-dos yet. Keep one from a reply or a report, and it shows here.'
      : allRead ? 'No to-dos in your saved sessions.' : 'No to-dos in the saved sessions read so far.';
  }
  if (!allRead) {
    return `No ${show} to-dos in the saved sessions read so far.`;
  }
  return show === 'open'
    ? 'No open to-dos in your saved sessions. Completed and dismissed ones are under Show.'
    : `No ${show} to-dos in your saved sessions.`;
}

/** "Jill", "Pacing report", "Wren (guest)": who a to-do came from. */
export function todoSourceName(todo: WorkshopTodoItem): string {
  return todo.source.kind === 'guest_turn' ? `${todo.source.participantLabel} (guest)` : todo.source.participantLabel;
}

/** "closed by you" or "closed by Wren", for a closed to-do. */
export function todoClosedByWords(todo: WorkshopTodoItem): string | undefined {
  if (todo.status === 'open') {
    return undefined;
  }
  return `closed by ${todo.closedBy ? todo.closedBy.personaLabel : 'you'}`;
}

export function todoPriorityWords(todo: WorkshopTodoItem): string | undefined {
  return todo.priority ? `${todo.priority[0].toUpperCase()}${todo.priority.slice(1)} priority` : undefined;
}

function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}
