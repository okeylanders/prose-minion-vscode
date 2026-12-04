/**
 * The saved-item screen's reveal (ADR 2026-12-04 D6, D10): show a saved
 * session's message, or a part of a split reply, in the Workshop tab that has
 * that session open. The To-dos and Reactions tabs share it.
 *
 * Each request carries an id this hook mints, and only its own answer is
 * taken. When no tab had the session open, the caller's `otherwise` runs
 * (the screen then opens the session here, behind Open's confirmation).
 * A reveal still waiting when the screen closes or changes tab is dropped,
 * so a late answer never opens a session the writer has moved on from
 * (PR #405 review F6). Nothing is persisted.
 */

import * as React from 'react';
import { MessageType, type WorkshopSavedScreenRevealResultMessage } from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

export interface WorkshopSavedScreenRevealTarget {
  sessionId: string;
  turnId: string;
  part?: number;
}

export interface WorkshopSavedScreenRevealState {
  // Nothing to show: a reveal either lands in another tab or hands back to its caller.
}

export interface WorkshopSavedScreenRevealActions {
  revealAt: (target: WorkshopSavedScreenRevealTarget, otherwise: () => void) => void;
  handleRevealResult: (message: WorkshopSavedScreenRevealResultMessage) => void;
}

export interface WorkshopSavedScreenRevealPersistence {
  // A reveal never outlives the webview.
}

export type UseWorkshopSavedScreenRevealReturn = WorkshopSavedScreenRevealState &
  WorkshopSavedScreenRevealActions & { persistedState: WorkshopSavedScreenRevealPersistence };

const SOURCE = 'webview.workshop.savedScreens';

/** `screen` names what the saved-item screen shows (its tab, or nothing when closed); a change drops waiting reveals. */
export function useWorkshopSavedScreenReveal(screen?: string | null): UseWorkshopSavedScreenRevealReturn {
  const vscode = useVSCodeApi();
  const pending = React.useRef(new Map<string, () => void>());
  const ids = React.useRef({ prefix: `ws-saved-reveal-${Math.random().toString(36).slice(2, 10)}`, count: 0 });

  const dropPendingWhenScreenChanges = React.useCallback(() => {
    pending.current.clear();
  }, []);
  React.useEffect(dropPendingWhenScreenChanges, [screen, dropPendingWhenScreenChanges]);

  const revealAt = React.useCallback((target: WorkshopSavedScreenRevealTarget, otherwise: () => void) => {
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-${ids.current.count}`;
    pending.current.set(requestId, otherwise);
    vscode.postMessage({
      type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT,
      source: SOURCE,
      payload: { requestId, sessionId: target.sessionId, turnId: target.turnId, ...(target.part !== undefined ? { part: target.part } : {}) },
      timestamp: Date.now()
    });
  }, [vscode]);

  const handleRevealResult = React.useCallback((message: WorkshopSavedScreenRevealResultMessage) => {
    const { requestId, revealed } = message.payload;
    const otherwise = pending.current.get(requestId);
    if (!otherwise) {
      return;
    }
    pending.current.delete(requestId);
    if (!revealed) {
      otherwise();
    }
  }, []);

  return { revealAt, handleRevealResult, persistedState: {} };
}
