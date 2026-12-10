/**
 * WorkshopReactionBrowserModal — the Reactions tab (ADR 2026-12-04 D10; #69's
 * approved design). The Bookmarks screen's shape, through the full tabs'
 * `SavedItemBrowserModal` with `readOnly`:
 *
 * - **This conversation** fills `leading`, in thread order.
 * - **Saved sessions** are the list, page by page, newest first; a coverage
 *   line says how many have been read, and "Load more" reads the next.
 * - **Reaction** chips are toggles (`aria-pressed`) in a group named "Show
 *   reactions", one per reaction that occurs, after **All**, which clears them.
 *   **By** (Anyone, You, A persona) is a radio group named "Reacted by".
 * - **Search** covers the message, who said it and the session's title.
 * - **Group by** Date (the default) or Session.
 *
 * Presentational: rows come through `useWorkshopReactionBrowser`, and every
 * action is a callback.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { LoadingState } from '@components/shared/LoadingState';
import { SavedItemBrowserModal, type SavedItemGrouping } from '@components/fulltab/SavedItemBrowserModal';
import { SAVED_ITEM_ROW_READ_ONLY_CONTROLS } from '@components/fulltab/SavedItemRow';
import type { UseWorkshopReactionBrowserReturn } from '@hooks/domain/workshop/useWorkshopReactionBrowser';
import {
  filterReactions,
  groupReactionsByDate,
  groupReactionsBySession,
  liveReactionEmptyText,
  liveReactionItems,
  reactionCounts,
  reactedRowText,
  reactionOpening,
  reactionShownAnnouncement,
  savedReactionEmptyText,
  savedReactionItems,
  WORKSHOP_REACTION_BYS,
  type WorkshopReactionBrowserItem,
  type WorkshopReactionBy,
  type WorkshopReactionCounts
} from '@hooks/domain/workshop/reactionBrowser/workshopReactionBrowserView';
import { todoCoverageLine, todoSearchCoverageNote } from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import { workshopReaction, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import { WorkshopReactionBrowserRow, type WorkshopReactionBrowserRowActions } from './WorkshopReactionBrowserRow';

export interface WorkshopReactionBrowserModalProps extends WorkshopReactionBrowserRowActions {
  browser: Pick<UseWorkshopReactionBrowserReturn,
    'browserOpen' | 'liveMessages' | 'liveError' | 'saved' | 'query' | 'picked' | 'by' |
    'setQuery' | 'toggleReaction' | 'clearReactions' | 'setBy' | 'loadMore' | 'closeBrowser'>;
  /** Room-changing actions are off (a run, a pending action, or no saving). */
  openDisabled: boolean;
  /** The screen's tab row. */
  tabs?: React.ReactNode;
  now?: Date;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReactionBrowserModal: React.FC<WorkshopReactionBrowserModalProps> = ({
  browser,
  openDisabled,
  tabs,
  now,
  ...actions
}) => {
  const { saved, query, picked, by } = browser;
  const allLive = React.useMemo(() => liveReactionItems(browser.liveMessages), [browser.liveMessages]);
  const allSaved = React.useMemo(
    () => savedReactionItems(saved.sessions, saved.ambiguousSessionIds),
    [saved.ambiguousSessionIds, saved.sessions]
  );
  const liveItems = React.useMemo(() => filterReactions(allLive, picked, by, query), [allLive, picked, by, query]);
  const savedItems = React.useMemo(() => filterReactions(allSaved, picked, by, query), [allSaved, picked, by, query]);
  const counts = React.useMemo(() => reactionCounts([...allLive, ...allSaved], picked, by, query), [allLive, allSaved, picked, by, query]);
  const groupings = React.useMemo<ReadonlyArray<SavedItemGrouping<WorkshopReactionBrowserItem>>>(() => [
    { key: 'date', label: 'Date', group: (items) => groupReactionsByDate(items, now) },
    { key: 'session', label: 'Session', group: (items) => groupReactionsBySession(items) }
  ], [now]);
  const filtered = picked.size > 0 || by !== 'anyone';
  const coverage = todoCoverageLine(saved.coverage);
  const searchNote = todoSearchCoverageNote(query, saved.coverage);
  const canLoadMore = saved.next !== undefined && !saved.loading;

  // "12 messages.", once, after a filter or the search settles.
  const shown = liveItems.length + savedItems.length;
  const firstRead = saved.loading && allSaved.length === 0;
  const [shownLine, setShownLine] = React.useState('');
  React.useEffect(() => {
    if (!browser.browserOpen) {
      setShownLine('');
      return undefined;
    }
    const timer = window.setTimeout(() => setShownLine(reactionShownAnnouncement(shown)), 400);
    return () => window.clearTimeout(timer);
    // Announced on a filter or search change, not as pages land: `shown` is read, not watched.
  }, [browser.browserOpen, picked, by, query]);

  const renderRow = (item: WorkshopReactionBrowserItem) => (
    <WorkshopReactionBrowserRow
      key={item.key}
      item={item}
      openDisabled={openDisabled}
      controls={SAVED_ITEM_ROW_READ_ONLY_CONTROLS}
      {...actions}
    />
  );

  return (
    <SavedItemBrowserModal<WorkshopReactionBrowserItem>
      open={browser.browserOpen}
      titleId="pm-ws-reaction-browser-title"
      closeLabel="Close reactions"
      className="pm-ws-session-browser-modal pm-ws-reactscreen-modal"
      eyebrow="Workshop · Reactions"
      title="Reactions"
      description="Every message with a reaction, yours or a persona’s, in this conversation and in your saved sessions. Preview one, open its session, or open the session at the message."
      headerAction={tabs}
      search={{
        label: 'Search reacted messages',
        placeholder: 'Search reacted messages and session names…',
        scope: 'searches messages',
        query,
        disabled: false,
        onChange: browser.setQuery
      }}
      groupLabel="Group reactions by"
      groupings={groupings}
      status={
        <>
          <div className="pm-ws-reactscreen-filters">
            {/* The counts mean something only once the first saved page is read (2.19 design patches, item 4). */}
            <ReactionChips picked={picked} counts={counts} counted={!firstRead} onToggle={browser.toggleReaction} onClear={browser.clearReactions} />
            <ReactedByFilter by={by} counts={counts.by} counted={!firstRead} onBy={browser.setBy} />
          </div>
          {coverage && <div className="pm-ws-bookmark-browser-coverage" role="status">{coverage}</div>}
          {saved.loading && savedItems.length > 0 && <LoadingState className="pm-loading-state-compact">Reading saved sessions…</LoadingState>}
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
        </>
      }
      leading={
        <section className="pm-ws-session-browser-section" aria-labelledby="pm-ws-reaction-live-heading">
          <div className="pm-ws-sessions-section-title" id="pm-ws-reaction-live-heading">
            {'This conversation '}<span>thread order</span>
          </div>
          {browser.liveError && (
            <div className="pm-ws-sessions-unavailable" role="alert">
              <Icon name="x" size={14} /> {browser.liveError}
            </div>
          )}
          {liveItems.length === 0 && !browser.liveError && <div className="pm-ws-sessions-empty">{liveReactionEmptyText(filtered, query)}</div>}
          {liveItems.map(renderRow)}
        </section>
      }
      section={{ id: 'pm-ws-reaction-saved-heading', title: 'Saved sessions', note: 'newest first' }}
      emptyText={savedReactionEmptyText(filtered, query, saved.coverage)}
      sectionLoading={saved.loading ? 'Reading saved sessions…' : undefined}
      items={savedItems}
      itemKey={(item) => item.key}
      itemTitle={(item) => reactionOpening(reactedRowText(item.row))}
      renderRow={(item) => renderRow(item)}
      footer={
        <>
          <span>Saved sessions are read a page at a time. To add or remove a reaction, open the message: that’s done in the thread.</span>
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

interface ReactionChipsProps {
  picked: ReadonlySet<WorkshopReactionId>;
  counts: WorkshopReactionCounts;
  counted: boolean;
  onToggle: (reaction: WorkshopReactionId) => void;
  onClear: () => void;
}

/** Reaction: All, then a toggle per reaction that occurs; several can be pressed at once. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
const ReactionChips: React.FC<ReactionChipsProps> = ({ picked, counts, counted, onToggle, onClear }) => (
  <div className="pm-ws-marks-filter">
    <span aria-hidden="true">Reaction</span>
    <div className="pm-ws-marks-filter" role="group" aria-label="Show reactions">
      <button type="button" aria-pressed={picked.size === 0} aria-label={counted ? `All, ${counts.all}` : 'All'} onClick={onClear}>
        All{counted && <> <small aria-hidden="true">{counts.all}</small></>}
      </button>
      {counts.reactions.map(({ id, count }) => {
        const reaction = workshopReaction(id);
        return (
          <button key={id} type="button" aria-pressed={picked.has(id)} aria-label={counted ? `${reaction.label}, ${count}` : reaction.label} onClick={() => onToggle(id)}>
            <span className="pm-ws-reactscreen-glyph" aria-hidden="true">{reaction.glyph}</span>
            {counted && <small aria-hidden="true">{count}</small>}
          </button>
        );
      })}
    </div>
  </div>
);

interface ReactedByFilterProps {
  by: WorkshopReactionBy;
  counts: Record<WorkshopReactionBy, number>;
  counted: boolean;
  onBy: (by: WorkshopReactionBy) => void;
}

/** By: three chips as one radio group; arrow keys move and choose, as a radio group's do. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
const ReactedByFilter: React.FC<ReactedByFilterProps> = ({ by, counts, counted, onBy }) => {
  const chips = React.useRef(new Map<WorkshopReactionBy, HTMLButtonElement>());
  const move = (event: React.KeyboardEvent, from: WorkshopReactionBy) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const index = WORKSHOP_REACTION_BYS.findIndex((entry) => entry.key === from);
    const next = WORKSHOP_REACTION_BYS[(index + step + WORKSHOP_REACTION_BYS.length) % WORKSHOP_REACTION_BYS.length].key;
    onBy(next);
    chips.current.get(next)?.focus();
  };
  return (
    <div className="pm-ws-marks-filter">
      <span aria-hidden="true">By</span>
      <div className="pm-ws-marks-filter" role="radiogroup" aria-label="Reacted by">
        {WORKSHOP_REACTION_BYS.map((entry) => (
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
            aria-checked={by === entry.key}
            tabIndex={by === entry.key ? 0 : -1}
            onClick={() => onBy(entry.key)}
            onKeyDown={(event) => move(event, entry.key)}
          >
            {entry.label}{counted && <> <small>{counts[entry.key]}</small></>}
          </button>
        ))}
      </div>
    </div>
  );
};
