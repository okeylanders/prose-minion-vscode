/**
 * The Searched well's rows (ADR 2026-11-03 D11): what each session state's
 * `searched` holds, taken whole. The host derives the rows from the whole
 * ledger; the webview derives nothing and persists nothing.
 */

import * as React from 'react';
import type { WorkshopSearchedRow, WorkshopSessionStateMessage } from '@messages';

export interface WorkshopSearchedState {
  /** Oldest first, as the host sent them. */
  rows: readonly WorkshopSearchedRow[];
  /** Earlier searches the host left out. */
  omitted: number;
}

export interface WorkshopSearchedActions {
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
}

/** Nothing persists: the next session state brings the rows again. */
export type WorkshopSearchedPersistence = Record<string, never>;

export type UseWorkshopSearchedReturn = WorkshopSearchedState & WorkshopSearchedActions & {
  persistedState: WorkshopSearchedPersistence;
};

const NO_ROWS: readonly WorkshopSearchedRow[] = [];
const PERSISTED: WorkshopSearchedPersistence = {};

export function useWorkshopSearched(): UseWorkshopSearchedReturn {
  const [state, setState] = React.useState<WorkshopSearchedState>({ rows: NO_ROWS, omitted: 0 });

  const handleSessionState = React.useCallback((message: WorkshopSessionStateMessage) => {
    const searched = message.payload.session.searched;
    setState(searched ? { rows: searched.rows, omitted: searched.omitted } : { rows: NO_ROWS, omitted: 0 });
  }, []);

  return { ...state, handleSessionState, persistedState: PERSISTED };
}
