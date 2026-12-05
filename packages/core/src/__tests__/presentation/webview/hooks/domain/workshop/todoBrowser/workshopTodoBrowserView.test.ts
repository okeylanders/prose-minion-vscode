/**
 * The To-dos screen in words (ADR 2026-12-04 D1, D7): items, the Show filter
 * and its counts, search over text, finding, who and session, groupings,
 * coverage, empty lines and row words. *Alice*, made-up ids.
 */

import type { WorkshopTodoBrowserSession, WorkshopTodoItem } from '@messages';
import {
  filterTodos,
  groupTodosByDate,
  groupTodosBySession,
  liveEmptyText,
  liveTodoItems,
  savedEmptyText,
  savedTodoItems,
  todoClosedByWords,
  todoCounts,
  todoCoverageLine,
  todoPriorityWords,
  todoSearchCoverageNote,
  todoShownAnnouncement,
  todoSourceName,
  withStatus
} from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';

const todo = (id: string, status: WorkshopTodoItem['status'], extra: Partial<WorkshopTodoItem> = {}): WorkshopTodoItem => ({
  id,
  text: `Move the key ${id}`,
  status,
  source: { kind: 'host_turn', turnId: `turn-${id}`, participantLabel: 'Jill', personaId: 'jill', findingKey: 'f', findingText: 'The glass table is too high.', excerptVersion: 1 },
  createdAt: 1_000,
  stale: false,
  ...extra
});

const session = (sessionId: string, todos: WorkshopTodoItem[], extra: Partial<WorkshopTodoBrowserSession> = {}): WorkshopTodoBrowserSession => ({
  sessionId, title: `Croquet ${sessionId}`, savedAt: '2026-11-04T00:00:00.000Z', todos, ...extra
});

const coverage = (read: number, remaining: number, started = true) => ({ read, unreadable: 0, ambiguous: 0, remaining, started });

describe('workshopTodoBrowserView', () => {
  const live = liveTodoItems([todo('a', 'open'), todo('b', 'completed')]);
  const saved = savedTodoItems([
    session('s-1', [todo('c', 'open'), todo('d', 'dismissed')], { lock: 'busy', openInTab: true }),
    session('s-2', [todo('e', 'open')])
  ], new Set(['s-2']));

  it('keys items by source, carrying a saved session’s lock, tab and shared id', () => {
    expect(live.map((item) => item.key)).toEqual(['live/a', 'live/b']);
    expect(saved.map((item) => item.key)).toEqual(['s-1/c', 's-1/d', 's-2/e']);
    expect(saved[0].source).toMatchObject({ kind: 'saved', lock: 'busy', openInTab: true });
    expect(saved[2].ambiguous).toBe(true);
  });

  it('filters by Show, keeping rows the screen just changed, and counts what the search matches', () => {
    const all = [...live, ...saved];
    expect(filterTodos(all, 'open', '').map((item) => item.key)).toEqual(['live/a', 's-1/c', 's-2/e']);
    expect(filterTodos(all, 'open', '', new Set(['live/b'])).map((item) => item.key)).toEqual(['live/a', 'live/b', 's-1/c', 's-2/e']);
    expect(filterTodos(all, 'dismissed', '').map((item) => item.key)).toEqual(['s-1/d']);
    expect(todoCounts(all, '')).toEqual({ open: 3, completed: 1, dismissed: 1, all: 5 });
    expect(todoCounts(all, 'croquet s-1')).toEqual({ open: 1, completed: 0, dismissed: 1, all: 2 });
  });

  it('searches the text, the finding, who it came from and the session, every word, accents aside', () => {
    const all = [...live, ...saved];
    expect(filterTodos(all, 'all', 'GLASS table').length).toBe(5);
    expect(filterTodos(all, 'all', 'jill dismissed key d').map((item) => item.key)).toEqual([]);
    expect(filterTodos(all, 'all', 'jill high table croquet s-1').map((item) => item.key)).toEqual(['s-1/c', 's-1/d']);
    expect(filterTodos(all, 'all', 'croquét s-2').map((item) => item.key)).toEqual(['s-2/e']);
    expect(filterTodos(all, 'all', 'this conversation').map((item) => item.key)).toEqual(['live/a', 'live/b']);
  });

  it('shows the screen’s own status, clearing a persona’s close, and the host’s when they agree', () => {
    const closed = liveTodoItems([todo('x', 'completed', {
      closedBy: { personaId: 'wren', personaLabel: 'Wren', sessionId: 's', sessionTitle: 't', turnId: 'u', at: 1, operationId: 'o' }
    })])[0];
    expect(todoClosedByWords(closed.todo)).toBe('closed by Wren');
    const reopened = withStatus(closed, 'open');
    expect(reopened.todo).toMatchObject({ status: 'open' });
    expect(reopened.todo).not.toHaveProperty('closedBy');
    expect(withStatus(closed, 'completed')).toBe(closed);
    expect(todoClosedByWords(withStatus(live[0], 'dismissed').todo)).toBe('closed by you');
  });

  it('groups by session in arrival order, or by date, newest first', () => {
    const groups = groupTodosBySession([...live, ...saved]);
    expect(groups.map((group) => [group.label, group.items.length])).toEqual([
      ['This conversation', 2], ['Croquet s-1', 2], ['Croquet s-2', 1]
    ]);
    const now = new Date(2026, 11, 4, 12);
    const today = liveTodoItems([todo('t', 'open', { createdAt: now.getTime() - 1000 })]);
    expect(groupTodosByDate([...live, ...today], now).map((group) => group.label)).toEqual(['Today', 'Earlier']);
  });

  it('says what has been read, and what a search covers while sessions remain', () => {
    expect(todoCoverageLine(coverage(0, 0, false))).toBeUndefined();
    expect(todoCoverageLine(coverage(12, 25))).toBe('Read 12 of 37 saved sessions.');
    expect(todoCoverageLine(coverage(3, 0))).toBe('Read all 3 saved sessions.');
    expect(todoSearchCoverageNote('rabbit', coverage(12, 25))).toBe('This search covers the 12 saved sessions read so far.');
    expect(todoSearchCoverageNote('rabbit', coverage(12, 0))).toBeUndefined();
    expect(todoSearchCoverageNote('', coverage(12, 25))).toBeUndefined();
  });

  it('words the empty states as the design does', () => {
    expect(liveEmptyText('open', '')).toBe('No open to-dos in this conversation.');
    expect(liveEmptyText('open', 'x')).toBe('No to-dos match this search in this conversation.');
    expect(savedEmptyText('open', '', coverage(5, 0), true)).toBe('No open to-dos in your saved sessions. Completed and dismissed ones are under Show.');
    expect(savedEmptyText('open', '', coverage(5, 3), true)).toBe('No open to-dos in the saved sessions read so far.');
    expect(savedEmptyText('all', '', coverage(5, 0), false)).toBe('No to-dos yet. Keep one from a reply or a report, and it shows here.');
    expect(savedEmptyText('open', 'x', coverage(5, 0), true)).toBe('No to-dos read so far match this search.');
  });

  it('names the row’s source, priority and announcement', () => {
    expect(todoSourceName(todo('g', 'open', { source: { kind: 'guest_turn', turnId: 't', participantLabel: 'Wren', personaId: 'wren', findingKey: 'f', findingText: 'x', excerptVersion: 1 } }))).toBe('Wren (guest)');
    expect(todoPriorityWords(todo('p', 'open', { priority: 'high' }))).toBe('High priority');
    expect(todoShownAnnouncement(9, 'open')).toBe('9 open to-dos.');
    expect(todoShownAnnouncement(1, 'all')).toBe('1 to-do.');
  });
});
