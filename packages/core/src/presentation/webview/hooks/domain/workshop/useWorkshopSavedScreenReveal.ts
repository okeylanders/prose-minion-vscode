/**
 * Open a saved session from inside this tab without replacing its room (ADR
 * 2026-12-04 D6, D13; ADR 2026-11-25, addendum of 2026-12-08, #74). The
 * Bookmarks, To-dos and Reactions tabs' Open at message use it, landing on a
 * message (and on a split reply's part), and so does an in-tab Open of a room
 * with work, naming no message.
 *
 * The host decides where it lands, as for a persona's saved-session link:
 * this room when it is that session (`this-room`: the caller jumps in
 * place), the tab that has it open, else a new tab; a session that is gone,
 * busy, mid-save or shared by two files opens nothing. The answer carries
 * that link's closed outcomes; `onSettled` turns it into words or a jump.
 *
 * Each request carries an id this hook mints, with the room revision it was
 * made in, and only its own answer is taken. The screen closes before the
 * request goes, so nothing here drops it: the host opens nothing for a room
 * replaced meanwhile (`room-changed`). Nothing is persisted.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopSavedScreenRevealResultMessage,
  type WorkshopSavedScreenRevealResultPayload
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

export interface WorkshopSavedScreenRevealTarget {
  sessionId: string;
  /** The session's title, for the words an answer is told in. */
  title: string;
  /** The message to land on; none opens the session where it stands. */
  turnId?: string;
  /** The row's label, for the in-place jump's announcement. */
  label?: string;
  /** One part of a split reply (the Reactions tab), only beside a turn. */
  part?: number;
}

export interface UseWorkshopSavedScreenRevealOptions {
  /** The room on screen; none while the room is not ready, and then nothing is asked. */
  roomRevision: number | undefined;
  /** What an open came to, once, for the request this tab made. */
  onSettled: (target: WorkshopSavedScreenRevealTarget, result: WorkshopSavedScreenRevealResultPayload) => void;
}

export interface WorkshopSavedScreenRevealState {
  // Nothing to show: an answer is told through `onSettled`.
}

export interface WorkshopSavedScreenRevealActions {
  revealAt: (target: WorkshopSavedScreenRevealTarget) => void;
  handleRevealResult: (message: WorkshopSavedScreenRevealResultMessage) => void;
}

export interface WorkshopSavedScreenRevealPersistence {
  // A request never outlives the webview.
}

export type UseWorkshopSavedScreenRevealReturn = WorkshopSavedScreenRevealState &
  WorkshopSavedScreenRevealActions & { persistedState: WorkshopSavedScreenRevealPersistence };

const SOURCE = 'webview.workshop.savedScreens';

export function useWorkshopSavedScreenReveal({ roomRevision, onSettled }: UseWorkshopSavedScreenRevealOptions): UseWorkshopSavedScreenRevealReturn {
  const vscode = useVSCodeApi();
  const pending = React.useRef(new Map<string, WorkshopSavedScreenRevealTarget>());
  const ids = React.useRef({ prefix: `ws-saved-reveal-${Math.random().toString(36).slice(2, 10)}`, count: 0 });
  const settled = React.useRef(onSettled);
  settled.current = onSettled;

  const revealAt = React.useCallback((target: WorkshopSavedScreenRevealTarget) => {
    if (roomRevision === undefined) {
      return;
    }
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-${ids.current.count}`;
    pending.current.set(requestId, target);
    const turn = target.turnId !== undefined
      ? { turnId: target.turnId, ...(target.part !== undefined ? { part: target.part } : {}) }
      : {};
    vscode.postMessage({
      type: MessageType.WORKSHOP_SAVED_SCREEN_REVEAL_AT,
      source: SOURCE,
      payload: { requestId, roomRevision, sessionId: target.sessionId, ...turn },
      timestamp: Date.now()
    });
  }, [roomRevision, vscode]);

  const handleRevealResult = React.useCallback((message: WorkshopSavedScreenRevealResultMessage) => {
    const target = pending.current.get(message.payload.requestId);
    if (!target) {
      return;
    }
    pending.current.delete(message.payload.requestId);
    settled.current(target, message.payload);
  }, []);

  return { revealAt, handleRevealResult, persistedState: {} };
}
