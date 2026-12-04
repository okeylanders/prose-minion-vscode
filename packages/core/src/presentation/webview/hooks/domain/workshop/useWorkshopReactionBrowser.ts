/**
 * The Reactions tab's transport (ADR 2026-12-04 D10): whether it is open, the
 * open room's reacted messages, saved sessions page by page, the two filters
 * and search. Read-only: reacting stays in the thread.
 *
 * Correlation follows the Bookmarks and To-dos screens' rule: every request
 * carries an id this hook mints, and only the pending request's answer is
 * taken.
 * - **This conversation** is read from the host's full ledger (the snapshot's
 *   reactions cover only the window): on open, and again after each session
 *   state while open, one request at a time. A new room clears the rows it
 *   holds before it asks, so a late or failed answer never leaves the last
 *   room's messages on screen (PR #405 P2).
 * - **Pages** are asked one at a time by the host's cursor. Closing the tab,
 *   or the room changing under it, cancels the page in flight and drops any
 *   late answer; a changed room reads its pages again from the start.
 *
 * Persisted: the reaction chips picked and By (`reactionBrowserPicked`,
 * `reactionBrowserBy`), per window (design: "Both filters are remembered").
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopLiveReactionsMessage,
  type WorkshopReactedMessage,
  type WorkshopReactionBrowserSession,
  type WorkshopReactionPageMessage,
  type WorkshopSessionStateMessage
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import type { WorkshopBookmarkBrowserCoverage } from '@hooks/domain/workshop/bookmarks/workshopBookmarkBrowserView';
import { WORKSHOP_REACTIONS, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { WorkshopReactionBy } from '@hooks/domain/workshop/reactionBrowser/workshopReactionBrowserView';

export interface WorkshopReactionBrowserSaved {
  sessions: readonly WorkshopReactionBrowserSession[];
  unreadableSessions: ReadonlyArray<{ sessionId: string; title: string }>;
  ambiguousSessionIds: ReadonlySet<string>;
  coverage: WorkshopBookmarkBrowserCoverage;
  next?: string;
  loading: boolean;
  error?: string;
}

export interface WorkshopReactionBrowserState {
  browserOpen: boolean;
  liveMessages: readonly WorkshopReactedMessage[];
  liveError?: string;
  saved: WorkshopReactionBrowserSaved;
  query: string;
  picked: ReadonlySet<WorkshopReactionId>;
  by: WorkshopReactionBy;
  roomRevision: number | undefined;
}

export interface WorkshopReactionBrowserActions {
  openBrowser: () => void;
  closeBrowser: () => void;
  setQuery: (query: string) => void;
  /** Press or release one reaction chip. */
  toggleReaction: (reaction: WorkshopReactionId) => void;
  /** "All": release every chip. */
  clearReactions: () => void;
  setBy: (by: WorkshopReactionBy) => void;
  loadMore: () => void;
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  handleReactionPage: (message: WorkshopReactionPageMessage) => void;
  handleLiveReactions: (message: WorkshopLiveReactionsMessage) => void;
}

export interface WorkshopReactionBrowserPersistence {
  reactionBrowserPicked?: WorkshopReactionId[];
  reactionBrowserBy?: WorkshopReactionBy;
}

export type UseWorkshopReactionBrowserReturn = WorkshopReactionBrowserState &
  WorkshopReactionBrowserActions & {
    persistedState: WorkshopReactionBrowserPersistence;
  };

const SOURCE = 'webview.workshop.reactionBrowser';
const BYS: readonly WorkshopReactionBy[] = ['anyone', 'writer', 'persona'];
const KNOWN = new Set<string>(WORKSHOP_REACTIONS.map((reaction) => reaction.id));
const NO_MESSAGES: readonly WorkshopReactedMessage[] = [];
const EMPTY_SAVED: WorkshopReactionBrowserSaved = {
  sessions: [],
  unreadableSessions: [],
  ambiguousSessionIds: new Set(),
  coverage: { read: 0, unreadable: 0, ambiguous: 0, remaining: 0, started: false },
  loading: false
};

function persistedPicks(value: unknown): Set<WorkshopReactionId> {
  return new Set(Array.isArray(value) ? value.filter((id): id is WorkshopReactionId => typeof id === 'string' && KNOWN.has(id)) : []);
}

export function useWorkshopReactionBrowser(): UseWorkshopReactionBrowserReturn {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<WorkshopReactionBrowserPersistence>>();
  const [picked, setPicked] = React.useState<ReadonlySet<WorkshopReactionId>>(() => persistedPicks(persisted?.reactionBrowserPicked));
  const [by, setBy] = React.useState<WorkshopReactionBy>(
    BYS.includes(persisted?.reactionBrowserBy as WorkshopReactionBy) ? persisted!.reactionBrowserBy! : 'anyone'
  );
  const [browserOpen, setBrowserOpen] = React.useState(false);
  const [liveMessages, setLiveMessages] = React.useState<readonly WorkshopReactedMessage[]>(NO_MESSAGES);
  const [liveError, setLiveError] = React.useState<string | undefined>(undefined);
  const [saved, setSaved] = React.useState<WorkshopReactionBrowserSaved>(EMPTY_SAVED);
  const [query, setQuery] = React.useState('');
  const [roomRevision, setRoomRevision] = React.useState<number | undefined>(undefined);
  const roomRevisionRef = React.useRef<number | undefined>(undefined);
  const openRef = React.useRef(false);
  const pendingPageRef = React.useRef<string | undefined>(undefined);
  const pendingLiveRef = React.useRef<string | undefined>(undefined);
  const ids = React.useRef({ prefix: `ws-reaction-browser-${Math.random().toString(36).slice(2, 10)}`, count: 0 });
  const mintRequestId = React.useCallback((): string => {
    ids.current.count += 1;
    return `${ids.current.prefix}-${ids.current.count}`;
  }, []);

  const post = React.useCallback((type: MessageType, payload: object) => {
    vscode.postMessage({ type, source: SOURCE, payload, timestamp: Date.now() });
  }, [vscode]);

  const cancelPage = React.useCallback(() => {
    const pending = pendingPageRef.current;
    if (pending !== undefined) {
      pendingPageRef.current = undefined;
      post(MessageType.WORKSHOP_CANCEL_REACTION_PAGE, { requestId: pending });
    }
  }, [post]);

  const requestPage = React.useCallback((after?: string) => {
    const requestId = mintRequestId();
    pendingPageRef.current = requestId;
    setSaved((current) => ({ ...current, loading: true, error: undefined }));
    post(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, {
      requestId,
      roomRevision: roomRevisionRef.current ?? -1,
      ...(after !== undefined ? { after } : {})
    });
  }, [mintRequestId, post]);

  /** One request for the open room's reacted messages; a newer one replaces any still waiting. */
  const requestLive = React.useCallback(() => {
    const requestId = mintRequestId();
    pendingLiveRef.current = requestId;
    post(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS, { requestId, roomRevision: roomRevisionRef.current ?? -1 });
  }, [mintRequestId, post]);

  const readFromStart = React.useCallback(() => {
    cancelPage();
    setSaved(EMPTY_SAVED);
    requestPage();
  }, [cancelPage, requestPage]);

  const openBrowser = React.useCallback(() => {
    openRef.current = true;
    setBrowserOpen(true);
    setQuery('');
    setLiveError(undefined);
    requestLive();
    readFromStart();
  }, [readFromStart, requestLive]);

  const closeBrowser = React.useCallback(() => {
    openRef.current = false;
    setBrowserOpen(false);
    cancelPage();
    pendingLiveRef.current = undefined;
  }, [cancelPage]);

  const toggleReaction = React.useCallback((reaction: WorkshopReactionId) => {
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(reaction)) {
        next.add(reaction);
      }
      return next;
    });
  }, []);

  const clearReactions = React.useCallback(() => setPicked(new Set()), []);

  const loadMore = React.useCallback(() => {
    if (pendingPageRef.current !== undefined || saved.next === undefined) {
      return;
    }
    requestPage(saved.next);
  }, [requestPage, saved.next]);

  const handleSessionState = React.useCallback((message: WorkshopSessionStateMessage) => {
    const next = message.payload.session.roomRevision;
    const previous = roomRevisionRef.current;
    roomRevisionRef.current = next;
    setRoomRevision(next);
    const roomChanged = previous !== undefined && previous !== next;
    if (roomChanged) {
      // Another room: the last room's rows never show under "This conversation", while the new room's
      // answer is on its way or if it fails (PR #405 P2). Its pending answer is dropped too.
      pendingLiveRef.current = undefined;
      setLiveMessages(NO_MESSAGES);
      setLiveError(undefined);
    }
    if (!openRef.current) {
      return;
    }
    // The room's reactions may have changed (a reaction in the thread, a reply landing): read them again.
    requestLive();
    if (roomChanged) {
      readFromStart();
    }
  }, [readFromStart, requestLive]);

  const handleReactionPage = React.useCallback((message: WorkshopReactionPageMessage) => {
    const { requestId, page, error } = message.payload;
    if (requestId !== pendingPageRef.current) {
      return;
    }
    pendingPageRef.current = undefined;
    if (!page) {
      setSaved((current) => ({ ...current, loading: false, error: error ?? 'The saved sessions couldn’t be read just now.' }));
      return;
    }
    setSaved((current) => ({
      sessions: [...current.sessions, ...page.sessions],
      unreadableSessions: [...current.unreadableSessions, ...page.unreadableSessions],
      ambiguousSessionIds: new Set([...current.ambiguousSessionIds, ...page.ambiguousSessionIds]),
      coverage: {
        read: current.coverage.read + page.read,
        unreadable: current.coverage.unreadable + page.unreadable,
        ambiguous: current.coverage.ambiguous + page.ambiguous,
        remaining: page.remaining,
        started: true
      },
      ...(page.next !== undefined ? { next: page.next } : {}),
      loading: false
    }));
  }, []);

  const handleLiveReactions = React.useCallback((message: WorkshopLiveReactionsMessage) => {
    const { requestId, roomRevision: answered, messages, error } = message.payload;
    // Only the pending answer, and only for the room on screen.
    if (requestId !== pendingLiveRef.current || answered !== roomRevisionRef.current) {
      return;
    }
    pendingLiveRef.current = undefined;
    if (messages) {
      setLiveMessages(messages);
      setLiveError(undefined);
    } else {
      setLiveError(error ?? 'This conversation’s reactions couldn’t be read just now.');
    }
  }, []);

  const pickedList = React.useMemo(() => WORKSHOP_REACTIONS.map((reaction) => reaction.id).filter((id) => picked.has(id)), [picked]);

  return {
    browserOpen,
    liveMessages,
    ...(liveError ? { liveError } : {}),
    saved,
    query,
    picked,
    by,
    roomRevision,
    openBrowser,
    closeBrowser,
    setQuery,
    toggleReaction,
    clearReactions,
    setBy,
    loadMore,
    handleSessionState,
    handleReactionPage,
    handleLiveReactions,
    persistedState: { reactionBrowserPicked: pickedList, reactionBrowserBy: by }
  };
}
