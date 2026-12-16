/**
 * The saved-item screen's tab row (ADR 2026-12-04 D9; #68's design Q6, #69's
 * R1; #86 phase 1): Bookmarks, To-dos, Reactions and Reports, under each
 * tab's description. Each
 * menu item opens the one screen on its own tab, and a tab here moves to
 * another. A tablist: arrow keys, Home and End move between the tabs and
 * choose, as the design's keyboard note says.
 *
 * Presentational: which tab is open, and moving to another, are the caller's.
 */

import * as React from 'react';

export type WorkshopSavedScreenTab = 'bookmarks' | 'todos' | 'reactions' | 'reports';

export const WORKSHOP_SAVED_SCREEN_TABS: ReadonlyArray<{ key: WorkshopSavedScreenTab; label: string }> = [
  { key: 'bookmarks', label: 'Bookmarks' },
  { key: 'todos', label: 'To-dos' },
  { key: 'reactions', label: 'Reactions' },
  { key: 'reports', label: 'Reports' }
];

interface WorkshopSavedScreenTabsProps {
  active: WorkshopSavedScreenTab;
  onSelect: (tab: WorkshopSavedScreenTab) => void;
  /** The tab was chosen from this row: it takes focus once its screen is up. */
  focusActive?: boolean;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSavedScreenTabs: React.FC<WorkshopSavedScreenTabsProps> = ({ active, onSelect, focusActive = false }) => {
  const tabs = React.useRef(new Map<WorkshopSavedScreenTab, HTMLButtonElement>());
  // The browser focuses its search when it opens; a tab chosen here takes the focus back after that.
  React.useEffect(() => {
    if (!focusActive) {
      return undefined;
    }
    let inner = 0;
    const outer = window.setTimeout(() => { inner = window.setTimeout(() => tabs.current.get(active)?.focus(), 0); }, 0);
    return () => { window.clearTimeout(outer); window.clearTimeout(inner); };
  }, [active, focusActive]);

  const move = (event: React.KeyboardEvent, from: WorkshopSavedScreenTab) => {
    const index = WORKSHOP_SAVED_SCREEN_TABS.findIndex((tab) => tab.key === from);
    const count = WORKSHOP_SAVED_SCREEN_TABS.length;
    const target = event.key === 'ArrowRight' ? (index + 1) % count
      : event.key === 'ArrowLeft' ? (index - 1 + count) % count
        : event.key === 'Home' ? 0
          : event.key === 'End' ? count - 1 : -1;
    if (target < 0) {
      return;
    }
    event.preventDefault();
    onSelect(WORKSHOP_SAVED_SCREEN_TABS[target].key);
  };

  return (
    <div className="pm-ws-marks-tabs" role="tablist" aria-label="Saved items">
      {WORKSHOP_SAVED_SCREEN_TABS.map((tab) => (
        <button
          key={tab.key}
          ref={(element) => {
            if (element) {
              tabs.current.set(tab.key, element);
            } else {
              tabs.current.delete(tab.key);
            }
          }}
          type="button"
          role="tab"
          aria-selected={active === tab.key}
          tabIndex={active === tab.key ? 0 : -1}
          onClick={() => { if (active !== tab.key) { onSelect(tab.key); } }}
          onKeyDown={(event) => move(event, tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};
