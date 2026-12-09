/**
 * A persona's saved-session link (ADR 2026-12-04 D13; #70): the press, its
 * answer, and the landing this tab is sent when it is the destination.
 *
 * - **The press carries ids only:** the reply's turn id and the room
 *   revision it was drawn in, under a minted request id. Only the pending
 *   answer is taken; a new room drops every press and answer.
 * - **The landing waits for its session.** The host sends it once this
 *   webview listens; it is acted on only while the room on screen is the
 *   session it names (`liveSessionId`), and dropped when another room is.
 * - **Nothing is persisted:** the check and the line under the row last
 *   while the tab stays open (the design's Q3).
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopLandOnTurnMessage,
  type WorkshopLandOnTurnPayload,
  type WorkshopOpenSavedSessionPayload,
  type WorkshopOpenSavedSessionResultMessage,
  type WorkshopOpenSavedSessionResultPayload,
  type WorkshopSessionStateMessage,
  type WorkshopTurnLanding
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useMessageRouter } from '@hooks/useMessageRouter';

export interface WorkshopSavedSessionOpenState {
  /** Replies whose press waits for the host: the chip keeps its place and reads "Opening …". */
  opening: ReadonlySet<string>;
  /** What each reply's latest press came to. */
  results: ReadonlyMap<string, WorkshopOpenSavedSessionResultPayload>;
  /** This tab's landing, once the room on screen is the session it names; until then, none. */
  readyLanding?: WorkshopTurnLanding;
}

export interface WorkshopSavedSessionOpenActions {
  open: (turnId: string) => void;
  handleResult: (message: WorkshopOpenSavedSessionResultMessage) => void;
  handleLanding: (message: WorkshopLandOnTurnMessage) => void;
  /** Once acted on, the landing is gone. */
  consumeLanding: () => void;
}

export interface WorkshopSavedSessionOpenPersistence {
  // Nothing: the check and the line are this tab's, gone on reload.
}

export type UseWorkshopSavedSessionOpenReturn = WorkshopSavedSessionOpenState &
  WorkshopSavedSessionOpenActions & { persistedState: WorkshopSavedSessionOpenPersistence };

const SOURCE = 'webview.workshop.savedSessionOpen';

export function useWorkshopSavedSessionOpen(input: { roomKey: string; roomRevision?: number }): UseWorkshopSavedSessionOpenReturn {
  const vscode = useVSCodeApi();
  const [opening, setOpening] = React.useState<ReadonlySet<string>>(() => new Set());
  const [results, setResults] = React.useState<ReadonlyMap<string, WorkshopOpenSavedSessionResultPayload>>(() => new Map());
  const [landing, setLanding] = React.useState<WorkshopLandOnTurnPayload>();
  const pending = React.useRef(new Map<string, string>());
  const counter = React.useRef(0);
  const revision = React.useRef(input.roomRevision);
  revision.current = input.roomRevision;

  // A new room: every press and answer belongs to the room it was made in.
  React.useEffect(() => {
    pending.current.clear();
    setOpening(new Set());
    setResults(new Map());
  }, [input.roomKey]);

  const open = React.useCallback((turnId: string) => {
    const roomRevision = revision.current;
    if (roomRevision === undefined || [...pending.current.values()].includes(turnId)) {
      return;
    }
    const requestId = `saved-session-open-${Date.now()}-${++counter.current}`;
    pending.current.set(requestId, turnId);
    setOpening((current) => new Set(current).add(turnId));
    const payload: WorkshopOpenSavedSessionPayload = { requestId, roomRevision, turnId };
    vscode.postMessage({ type: MessageType.WORKSHOP_OPEN_SAVED_SESSION, source: SOURCE, payload, timestamp: Date.now() });
  }, [vscode]);

  const handleResult = React.useCallback((message: WorkshopOpenSavedSessionResultMessage) => {
    const payload = message.payload;
    const turnId = pending.current.get(payload.requestId);
    if (turnId === undefined) {
      return;
    }
    pending.current.delete(payload.requestId);
    setOpening((current) => {
      const next = new Set(current);
      next.delete(turnId);
      return next;
    });
    setResults((current) => new Map(current).set(turnId, payload));
  }, []);

  const handleLanding = React.useCallback((message: WorkshopLandOnTurnMessage) => {
    setLanding(message.payload);
  }, []);

  // The session on screen, from the host's state: a landing waits for it, and one for another session is dropped.
  const [liveSessionId, setLiveSessionId] = React.useState<string>();
  const handleSessionState = React.useCallback(({ payload }: WorkshopSessionStateMessage) => {
    setLiveSessionId(payload.session.liveSessionId);
  }, []);
  React.useEffect(() => {
    if (landing && liveSessionId !== undefined && landing.sessionId !== liveSessionId) {
      setLanding(undefined);
    }
  }, [landing, liveSessionId]);
  const consumeLanding = React.useCallback(() => setLanding(undefined), []);
  const readyLanding = landing && landing.sessionId === liveSessionId ? landing.landing : undefined;

  useMessageRouter({
    [MessageType.WORKSHOP_OPEN_SAVED_SESSION_RESULT]: handleResult,
    [MessageType.WORKSHOP_LAND_ON_TURN]: handleLanding,
    [MessageType.WORKSHOP_SESSION_STATE]: handleSessionState
  });

  return { opening, results, ...(readyLanding ? { readyLanding } : {}), open, handleResult, handleLanding, consumeLanding, persistedState: {} };
}
