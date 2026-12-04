/**
 * The warning under a reply whose trailers were dropped, as the webview
 * asks to dismiss it (ADR 2026-12-04 D2; #71 slice 1) or to try again (D5;
 * slice 2).
 *
 * - **Host-owned truth.** Each turn's warning arrives as the host's derived
 *   `trailerWarning`; nothing is worked out here. Dismiss and Try again post
 *   ids only (a webview-minted `requestId`, the room revision, the turn id)
 *   and wait for `WORKSHOP_TRAILER_WARNING_RESULT` and
 *   `WORKSHOP_TRAILER_RETRY_RESULT`.
 * - **Correlated.** Only an answer still waited for, for the room on screen,
 *   is taken: a late, duplicate or other room's answer changes nothing.
 * - **Per reply:** one Dismiss and one Try again at a time; a refusal's
 *   words stay with the reply until the next room or the next press. A Try
 *   again that answered says nothing here: the answer is in the thread.
 * - **It listens for its own answer** (`useMessageRouter`), so the app's
 *   router gains no route.
 * - **Nothing persisted.** The session keeps the dismissal.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopDismissTrailerWarningPayload,
  type WorkshopTrailerRetryPayload,
  type WorkshopTrailerRetryResultMessage,
  type WorkshopTrailerWarningResultMessage
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useMessageRouter } from '@hooks/useMessageRouter';

export interface WorkshopTrailerWarningState {
  /** Replies whose Dismiss waits for the host. */
  dismissing: ReadonlySet<string>;
  /** Replies whose Try again waits for the host: the button keeps its place and reads "Asking … again…". */
  retrying: ReadonlySet<string>;
  /** The host's words for a Dismiss that was refused, by reply. */
  feedback: ReadonlyMap<string, string>;
  /** A trailer-only retry that landed, said once (D6); keyed by `announcementSerial` so the same words are read twice. */
  announcement: string;
  announcementSerial: number;
  /** The answer whose cards take focus in the source bubble, once per landing (`serial`). */
  landedFocus?: { readonly turnId: string; readonly serial: number };
}

export interface WorkshopTrailerWarningActions {
  dismiss: (turnId: string) => void;
  retry: (turnId: string) => void;
  handleResult: (message: WorkshopTrailerWarningResultMessage) => void;
  handleRetryResult: (message: WorkshopTrailerRetryResultMessage) => void;
}

export interface WorkshopTrailerWarningPersistence {
  // The session keeps the dismissal; nothing is kept in webview state.
}

export type UseWorkshopTrailerWarningReturn = WorkshopTrailerWarningState &
  WorkshopTrailerWarningActions & {
    persistedState: WorkshopTrailerWarningPersistence;
  };

export interface UseWorkshopTrailerWarningOptions {
  /** The room's identity (`room:<revision>`, or `pending` before the first snapshot). */
  roomKey: string;
  /** The room generation warnings are shown in; absent before the first snapshot, when nothing posts. */
  roomRevision?: number;
}

const SOURCE = 'webview.workshop.trailerWarning';
const NO_PERSISTENCE: WorkshopTrailerWarningPersistence = {};

export function useWorkshopTrailerWarning({ roomKey, roomRevision }: UseWorkshopTrailerWarningOptions): UseWorkshopTrailerWarningReturn {
  const vscode = useVSCodeApi();
  const [dismissing, setDismissing] = React.useState<ReadonlySet<string>>(new Set());
  const [retrying, setRetrying] = React.useState<ReadonlySet<string>>(new Set());
  const retryingRef = React.useRef(new Set<string>());
  const retries = React.useRef(new Map<string, { turnId: string; roomKey: string }>());
  const [feedback, setFeedback] = React.useState<ReadonlyMap<string, string>>(new Map());
  const [announced, setAnnounced] = React.useState<{ text: string; serial: number; focus?: string }>({ text: '', serial: 0 });
  const room = React.useRef({ key: roomKey, revision: roomRevision });
  const pending = React.useRef(new Map<string, { turnId: string; roomKey: string }>());
  const dismissingRef = React.useRef(new Set<string>());
  const ids = React.useRef({ prefix: `ws-trailer-warning-${Math.random().toString(36).slice(2, 10)}`, count: 0 });

  const setTurnDismissing = React.useCallback((turnId: string, value: boolean) => {
    if (value) {
      dismissingRef.current.add(turnId);
    } else {
      dismissingRef.current.delete(turnId);
    }
    setDismissing(new Set(dismissingRef.current));
  }, []);

  const dismiss = React.useCallback((turnId: string) => {
    const { key, revision } = room.current;
    if (revision === undefined || dismissingRef.current.has(turnId)) {
      return;
    }
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-${ids.current.count}`;
    pending.current.set(requestId, { turnId, roomKey: key });
    setTurnDismissing(turnId, true);
    setFeedback((current) => {
      if (!current.has(turnId)) {
        return current;
      }
      const next = new Map(current);
      next.delete(turnId);
      return next;
    });
    // Ids only (D2): no text, no reason, no kind.
    const payload: WorkshopDismissTrailerWarningPayload = { requestId, roomRevision: revision, turnId };
    vscode.postMessage({ type: MessageType.WORKSHOP_DISMISS_TRAILER_WARNING, source: SOURCE, payload, timestamp: Date.now() });
  }, [setTurnDismissing, vscode]);

  const clearFeedback = React.useCallback((turnId: string) => {
    setFeedback((current) => {
      if (!current.has(turnId)) {
        return current;
      }
      const next = new Map(current);
      next.delete(turnId);
      return next;
    });
  }, []);

  const setTurnRetrying = React.useCallback((turnId: string, value: boolean) => {
    if (value) {
      retryingRef.current.add(turnId);
    } else {
      retryingRef.current.delete(turnId);
    }
    setRetrying(new Set(retryingRef.current));
  }, []);

  const retry = React.useCallback((turnId: string) => {
    const { key, revision } = room.current;
    if (revision === undefined || retryingRef.current.size > 0) {
      return;
    }
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-retry-${ids.current.count}`;
    retries.current.set(requestId, { turnId, roomKey: key });
    setTurnRetrying(turnId, true);
    clearFeedback(turnId);
    // Ids only (D5): the host reads the reply, its outcomes and its kept frames from its own ledger.
    const payload: WorkshopTrailerRetryPayload = { requestId, roomRevision: revision, turnId };
    vscode.postMessage({ type: MessageType.WORKSHOP_TRAILER_RETRY, source: SOURCE, payload, timestamp: Date.now() });
  }, [clearFeedback, setTurnRetrying, vscode]);

  const clearWhenRoomChanges = React.useCallback((key: string, revision: number | undefined) => {
    const changed = room.current.key !== key;
    room.current = { key, revision };
    if (!changed) {
      return;
    }
    pending.current.clear();
    retries.current.clear();
    dismissingRef.current.clear();
    retryingRef.current.clear();
    setDismissing((current) => (current.size === 0 ? current : new Set()));
    setRetrying((current) => (current.size === 0 ? current : new Set()));
    setFeedback((current) => (current.size === 0 ? current : new Map()));
  }, []);
  React.useEffect(() => {
    clearWhenRoomChanges(roomKey, roomRevision);
  }, [clearWhenRoomChanges, roomKey, roomRevision]);

  const handleResult = React.useCallback((message: WorkshopTrailerWarningResultMessage) => {
    const owner = pending.current.get(message.payload.requestId);
    if (!owner) {
      return;
    }
    pending.current.delete(message.payload.requestId);
    if (owner.roomKey !== room.current.key) {
      return;
    }
    setTurnDismissing(owner.turnId, false);
    if (message.payload.outcome === 'refused') {
      setFeedback((current) => new Map(current).set(owner.turnId, message.payload.message));
    }
  }, [setTurnDismissing]);

  const handleRetryResult = React.useCallback((message: WorkshopTrailerRetryResultMessage) => {
    const owner = retries.current.get(message.payload.requestId);
    if (!owner) {
      return;
    }
    retries.current.delete(message.payload.requestId);
    if (owner.roomKey !== room.current.key) {
      return;
    }
    setTurnRetrying(owner.turnId, false);
    if (message.payload.outcome !== 'answered' && message.payload.message) {
      setFeedback((current) => new Map(current).set(owner.turnId, message.payload.message));
    }
    const { announcement, answerTurnId } = message.payload;
    if (message.payload.outcome === 'answered' && announcement && answerTurnId) {
      setAnnounced((current) => ({ text: announcement, serial: current.serial + 1, focus: answerTurnId }));
    }
  }, [setTurnRetrying]);

  const routes = React.useMemo(() => ({
    [MessageType.WORKSHOP_TRAILER_WARNING_RESULT]: handleResult,
    [MessageType.WORKSHOP_TRAILER_RETRY_RESULT]: handleRetryResult
  }), [handleResult, handleRetryResult]);
  useMessageRouter(routes as Parameters<typeof useMessageRouter>[0]);

  const landedFocus = React.useMemo(
    () => (announced.focus ? { turnId: announced.focus, serial: announced.serial } : undefined),
    [announced.focus, announced.serial]
  );
  return {
    dismissing, retrying, feedback,
    announcement: announced.text, announcementSerial: announced.serial, landedFocus,
    dismiss, retry, handleResult, handleRetryResult, persistedState: NO_PERSISTENCE
  };
}
