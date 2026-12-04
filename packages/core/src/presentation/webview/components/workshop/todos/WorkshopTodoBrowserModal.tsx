/**
 * WorkshopTodoBrowserModal — the To-dos screen (ADR 2026-12-04 D1, D7; the
 * design note's "The screen"). A second user of the Bookmarks screen's parts:
 * the full tabs' `SavedItemBrowserModal` with `readOnly`, so it speaks the
 * session browser's markup with no Rename or Delete.
 *
 * - **This conversation** fills `leading`, in the list's own order.
 * - **Saved sessions** are the list, page by page, newest first; a coverage
 *   line says how many have been read, and "Load more" reads the next.
 * - **Show** (Open, Completed, Dismissed, All, each with its count) is a
 *   radio group in the browser's status slot; arrow keys move between chips.
 * - **Search** covers the to-do, its finding, who it came from and the
 *   session's title; over saved sessions it covers what has loaded, and says so.
 * - **Group by** Session (the default) or Date.
 *
 * Presentational: rows come through `useWorkshopTodoBrowser`, and every action
 * is a callback. To-do text and findings are writer text.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { SavedItemBrowserModal, type SavedItemGrouping } from '@components/fulltab/SavedItemBrowserModal';
import type { SavedItemRowControls } from '@components/fulltab/SavedItemRow';
import type { UseWorkshopTodoBrowserReturn } from '@hooks/domain/workshop/useWorkshopTodoBrowser';
import {
  filterTodos,
  groupTodosByDate,
  groupTodosBySession,
  liveEmptyText,
  liveTodoItems,
  savedEmptyText,
  savedTodoItems,
  todoCounts,
  todoCoverageLine,
  todoSearchCoverageNote,
  todoShownAnnouncement,
  withStatus,
  WORKSHOP_TODO_SHOWS,
  type WorkshopTodoBrowserItem,
  type WorkshopTodoShow
} from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import { WorkshopTodoBrowserRow, type WorkshopTodoBrowserRowActions } from './WorkshopTodoBrowserRow';

export interface WorkshopTodoBrowserModalProps extends WorkshopTodoBrowserRowActions {
  browser: Pick<UseWorkshopTodoBrowserReturn,
    'browserOpen' | 'liveTodos' | 'saved' | 'query' | 'show' | 'statuses' | 'rows' | 'kept' | 'announcement' |
    'setQuery' | 'setShow' | 'loadMore' | 'closeBrowser'>;
  /** Room-changing actions are off (a run, a pending action, or no saving). */
  openDisabled: boolean;
  now?: Date;
}

/** A read-only row has nothing to rename or delete. */
const NO_CONTROLS: SavedItemRowControls = {
  editing: false,
  renameDraft: '',
  confirmingDelete: false,
  beginRename: () => undefined,
  changeRenameDraft: () => undefined,
  commitRename: () => true,
  cancelRename: () => undefined,
  beginDelete: () => undefined,
  acceptDelete: () => undefined,
  cancelDelete: () => undefined,
  renameButton: () => undefined,
  deleteButton: () => undefined,
  keepButton: () => undefined
};

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopTodoBrowserModal: React.FC<WorkshopTodoBrowserModalProps> = ({
  browser,
  openDisabled,
  now,
  ...actions
}) => {
  const { saved, query, show, statuses, rows, kept } = browser;
  const status = React.useCallback((item: WorkshopTodoBrowserItem) => withStatus(item, statuses.get(item.key)), [statuses]);
  const allLive = React.useMemo(() => liveTodoItems(browser.liveTodos).map(status), [browser.liveTodos, status]);
  const allSaved = React.useMemo(
    () => savedTodoItems(saved.sessions, saved.ambiguousSessionIds).map(status),
    [saved.ambiguousSessionIds, saved.sessions, status]
  );
  const liveItems = React.useMemo(() => filterTodos(allLive, show, query, kept), [allLive, show, query, kept]);
  const savedItems = React.useMemo(() => filterTodos(allSaved, show, query, kept), [allSaved, show, query, kept]);
  const counts = React.useMemo(() => todoCounts([...allLive, ...allSaved], query), [allLive, allSaved, query]);
  const groupings = React.useMemo<ReadonlyArray<SavedItemGrouping<WorkshopTodoBrowserItem>>>(() => [
    { key: 'session', label: 'Session', group: (items) => groupTodosBySession(items) },
    { key: 'date', label: 'Date', group: (items) => groupTodosByDate(items, now) }
  ], [now]);
  const coverage = todoCoverageLine(saved.coverage);
  const searchNote = todoSearchCoverageNote(query, saved.coverage);
  const canLoadMore = saved.next !== undefined && !saved.loading;

  // "9 open to-dos.", once, after the filter or the search settles.
  const shown = liveItems.length + savedItems.length;
  const [shownLine, setShownLine] = React.useState('');
  React.useEffect(() => {
    if (!browser.browserOpen) {
      setShownLine('');
      return undefined;
    }
    const timer = window.setTimeout(() => setShownLine(todoShownAnnouncement(shown, show)), 400);
    return () => window.clearTimeout(timer);
    // Announced on a filter or search change, not as pages land: `shown` is read, not watched.
  }, [browser.browserOpen, show, query]);

  const renderRow = (item: WorkshopTodoBrowserItem) => (
    <WorkshopTodoBrowserRow
      key={item.key}
      item={item}
      state={rows.get(item.key)}
      openDisabled={openDisabled}
      controls={NO_CONTROLS}
      {...actions}
    />
  );

  return (
    <SavedItemBrowserModal<WorkshopTodoBrowserItem>
      open={browser.browserOpen}
      titleId="pm-ws-todo-browser-title"
      closeLabel="Close to-dos"
      className="pm-ws-session-browser-modal pm-ws-todo-browser-modal"
      eyebrow="Workshop · To-dos"
      title="To-dos"
      description="Every to-do you kept from a reply or a report, in this conversation and in your saved sessions. Complete or dismiss one, preview the message it came from, or open its session there."
      search={{
        label: 'Search to-dos',
        placeholder: 'Search to-dos, findings and session names…',
        scope: 'searches to-dos',
        query,
        disabled: false,
        onChange: browser.setQuery
      }}
      groupLabel="Group to-dos by"
      groupings={groupings}
      status={
        <>
          <TodoShowFilter show={show} counts={counts} onShow={browser.setShow} />
          {coverage && <div className="pm-ws-bookmark-browser-coverage" role="status">{coverage}</div>}
          {saved.loading && <div className="pm-ws-sessions-pending" role="status">Reading saved sessions…</div>}
          {saved.error && (
            <div className="pm-ws-sessions-unavailable" role="alert">
              <Icon name="x" size={14} /> {saved.error}
            </div>
          )}
          {saved.unreadableSessions.length > 0 && (
            <div className="pm-ws-sessions-truncated" role="status">
              Couldn’t read: {saved.unreadableSessions.map((session) => session.title).join(', ')}.
            </div>
          )}
          {searchNote && (
            <div className="pm-ws-sessions-truncated" role="status">
              {searchNote}{' '}
              <button className="pm-ws-session-quiet" type="button" disabled={!canLoadMore} onClick={browser.loadMore}>
                Load more
              </button>
            </div>
          )}
          <div className="sr-only" role="status" aria-live="polite">{shownLine}</div>
          <div className="sr-only" role={browser.announcement?.alert ? 'alert' : 'status'} aria-live={browser.announcement?.alert ? 'assertive' : 'polite'}>
            {browser.announcement?.text ?? ''}
          </div>
        </>
      }
      leading={
        <section className="pm-ws-session-browser-section" aria-labelledby="pm-ws-todo-live-heading">
          <div className="pm-ws-sessions-section-title" id="pm-ws-todo-live-heading">
            {'This conversation '}<span>as its list orders them</span>
          </div>
          {liveItems.length === 0 && <div className="pm-ws-sessions-empty">{liveEmptyText(show, query)}</div>}
          {liveItems.map(renderRow)}
        </section>
      }
      section={{ id: 'pm-ws-todo-saved-heading', title: 'Saved sessions', note: 'newest first' }}
      emptyText={savedEmptyText(show, query, saved.coverage, allLive.length > 0)}
      items={savedItems}
      itemKey={(item) => item.key}
      itemTitle={(item) => item.todo.text}
      renderRow={(item) => renderRow(item)}
      footer={
        <>
          <span>Saved sessions are read a page at a time. To add, reword or reorder a to-do, open its session: that’s done in the room’s own list.</span>
          <button className="pm-ws-session-secondary" type="button" disabled={!canLoadMore} onClick={browser.loadMore}>
            {saved.loading ? 'Loading…' : 'Load more'}
          </button>
        </>
      }
      onClose={browser.closeBrowser}
      readOnly
    />
  );
};

interface TodoShowFilterProps {
  show: WorkshopTodoShow;
  counts: Record<WorkshopTodoShow, number>;
  onShow: (show: WorkshopTodoShow) => void;
}

/** Show: four chips as one radio group; arrow keys move and choose, as a radio group's do. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
const TodoShowFilter: React.FC<TodoShowFilterProps> = ({ show, counts, onShow }) => {
  const chips = React.useRef(new Map<WorkshopTodoShow, HTMLButtonElement>());
  const move = (event: React.KeyboardEvent, from: WorkshopTodoShow) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const index = WORKSHOP_TODO_SHOWS.findIndex((entry) => entry.key === from);
    const next = WORKSHOP_TODO_SHOWS[(index + step + WORKSHOP_TODO_SHOWS.length) % WORKSHOP_TODO_SHOWS.length].key;
    onShow(next);
    chips.current.get(next)?.focus();
  };
  return (
    <div className="pm-ws-todo-browser-show">
      <span className="pm-ws-todo-browser-show-label" aria-hidden="true">Show</span>
      <div role="radiogroup" aria-label="Show to-dos">
        {WORKSHOP_TODO_SHOWS.map((entry) => (
          <button
            key={entry.key}
            ref={(element) => {
              if (element) {
                chips.current.set(entry.key, element);
              } else {
                chips.current.delete(entry.key);
              }
            }}
            type="button"
            role="radio"
            aria-checked={show === entry.key}
            tabIndex={show === entry.key ? 0 : -1}
            className={`pm-ws-todo-browser-chip${show === entry.key ? ' pm-ws-todo-browser-chip-active' : ''}`}
            onClick={() => onShow(entry.key)}
            onKeyDown={(event) => move(event, entry.key)}
          >
            {entry.label} <span className="pm-ws-todo-browser-chip-count">{counts[entry.key]}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
