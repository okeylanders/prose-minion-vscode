/**
 * The saved-item screen's tabs (ADR 2026-12-04 D9; #86 phase 1): which of
 * Bookmarks, To-dos, Reactions and Reports is open, and moving between them. Each tab keeps its
 * own transport hook; opening one closes the others, so one screen shows at
 * a time and each tab reads afresh when it opens, as each screen did.
 *
 * A controller: it posts nothing; the four tabs' open and close are injected.
 */

import * as React from 'react';
import type { WorkshopSavedScreenTab } from '@components/workshop/savedScreens/WorkshopSavedScreenTabs';

export interface WorkshopSavedScreenTabPort {
  openBrowser: () => void;
  closeBrowser: () => void;
}

export interface WorkshopSavedScreenState {
  /** The tab open now, or none. */
  active: WorkshopSavedScreenTab | null;
  /** The open tab was chosen from the tab row, not the menu: its tab takes focus. */
  fromTabRow: boolean;
}

export interface WorkshopSavedScreenActions {
  /** Open the screen on a tab (a menu item, or the tab row). */
  openTab: (tab: WorkshopSavedScreenTab, fromTabRow?: boolean) => void;
}

export interface WorkshopSavedScreenPersistence {
  // The tabs' own hooks persist what they keep.
}

export type UseWorkshopSavedScreenReturn = WorkshopSavedScreenState & WorkshopSavedScreenActions & {
  persistedState: WorkshopSavedScreenPersistence;
};

export function useWorkshopSavedScreen(
  tabs: Readonly<Record<WorkshopSavedScreenTab, WorkshopSavedScreenTabPort & { browserOpen: boolean }>>
): UseWorkshopSavedScreenReturn {
  const [fromTabRow, setFromTabRow] = React.useState(false);
  const active = (Object.keys(tabs) as WorkshopSavedScreenTab[]).find((tab) => tabs[tab].browserOpen) ?? null;
  const tabsRef = React.useRef(tabs);
  tabsRef.current = tabs;

  const openTab = React.useCallback((tab: WorkshopSavedScreenTab, chosenInRow = false) => {
    for (const [key, port] of Object.entries(tabsRef.current) as Array<[WorkshopSavedScreenTab, WorkshopSavedScreenTabPort & { browserOpen: boolean }]>) {
      if (key !== tab && port.browserOpen) {
        port.closeBrowser();
      }
    }
    setFromTabRow(chosenInRow);
    tabsRef.current[tab].openBrowser();
  }, []);

  return { active, fromTabRow, openTab, persistedState: {} };
}
