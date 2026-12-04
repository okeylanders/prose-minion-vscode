/**
 * The To-dos screen's transport (ADR 2026-12-04 D1–D7): whether it is open,
 * the open room's to-dos (from the snapshot), saved sessions page by page,
 * the Show filter and search, and each row's change and Undo.
 *
 * Correlation follows the Bookmarks screen's rule: every request carries an
 * id this hook mints, and only the pending request's answer is taken.
 * - **Pages** are asked one at a time by the host's cursor. Closing the
 *   screen, or the room changing under it, cancels the page in flight and
 *   drops any late answer; a changed room reads its pages again from the start.
 * - **A change** names its target and to-do by id, the status the row showed
 *   and the one asked. The row waits ("Saving…") until its answer; a landed
 *   change stays in place with Undo, whatever the filter (design Q2).
 * - **Undo** names the change by its request id; the host reverses it only
 *   while the to-do still holds it.
 * - **A reveal** asks the tab that has a session open to show a turn; when no
 *   tab has it, the screen opens the session here instead.
 *
 * Persisted: the Show filter only (`todoBrowserShow`), per window.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopSessionStateMessage,
  type WorkshopTodoBrowserSession,
  type WorkshopTodoItem,
  type WorkshopTodoPageMessage,
  type WorkshopTodoScreenOutcome,
  type WorkshopTodoScreenResultMessage,
  type WorkshopTodoScreenTarget,
  type WorkshopTodoStatus
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import type { WorkshopBookmarkBrowserCoverage } from '@hooks/domain/workshop/bookmarks/workshopBookmarkBrowserView';
import type { WorkshopTodoBrowserItem, WorkshopTodoShow } from '@hooks/domain/workshop/todoBrowser/workshopTodoBrowserView';
import { WORKSHOP_TODO_SCREEN_LANDED_WORDS } from '@shared/constants/workshopTodoBrowserWords';

export interface WorkshopTodoBrowserSaved {
  sessions: readonly WorkshopTodoBrowserSession[];
  unreadableSessions: ReadonlyArray<{ sessionId: string; title: string }>;
  ambiguousSessionIds: ReadonlySet<string>;
  coverage: WorkshopBookmarkBrowserCoverage;
  next?: string;
  loading: boolean;
  error?: string;
}

/** What a row the screen touched is doing. */
export type WorkshopTodoRowState =
  | { phase: 'saving'; to: WorkshopTodoStatus }
  | { phase: 'landed'; changeRequestId: string; from: WorkshopTodoStatus; to: WorkshopTodoStatus; message: string }
  | { phase: 'refused'; outcome: WorkshopTodoScreenOutcome; message: string; retry?: { from: WorkshopTodoStatus; to: WorkshopTodoStatus } };

export interface WorkshopTodoBrowserState {
  browserOpen: boolean;
  liveTodos: readonly WorkshopTodoItem[];
  saved: WorkshopTodoBrowserSaved;
  query: string;
  show: WorkshopTodoShow;
  /** Statuses the screen's own changes set, by item key, until the host's rows catch up. */
  statuses: ReadonlyMap<string, WorkshopTodoStatus>;
  rows: ReadonlyMap<string, WorkshopTodoRowState>;
  /** Rows changed since the filter last changed: shown whatever their status (design Q2). */
  kept: ReadonlySet<string>;
  /** The latest announcement ("Completed.", "Undone."), said once. */
  announcement: { id: number; text: string; alert: boolean } | null;
  roomRevision: number | undefined;
}

export interface WorkshopTodoBrowserActions {
  openBrowser: () => void;
  closeBrowser: () => void;
  setQuery: (query: string) => void;
  setShow: (show: WorkshopTodoShow) => void;
  loadMore: () => void;
  change: (item: WorkshopTodoBrowserItem, to: WorkshopTodoStatus) => void;
  undo: (item: WorkshopTodoBrowserItem) => void;
  retry: (item: WorkshopTodoBrowserItem) => void;
  /** Show a saved session's turn in the tab that has it open; `otherwise` runs when none does. */
  revealAt: (item: WorkshopTodoBrowserItem, otherwise: () => void) => void;
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  handleTodoPage: (message: WorkshopTodoPageMessage) => void;
  handleTodoScreenResult: (message: WorkshopTodoScreenResultMessage) => void;
}

export interface WorkshopTodoBrowserPersistence {
  todoBrowserShow?: WorkshopTodoShow;
}

export type UseWorkshopTodoBrowserReturn = WorkshopTodoBrowserState &
  WorkshopTodoBrowserActions & {
    persistedState: WorkshopTodoBrowserPersistence;
  };

const SOURCE = 'webview.workshop.todoBrowser';
const SHOWS: readonly WorkshopTodoShow[] = ['open', 'completed', 'dismissed', 'all'];
const NO_TODOS: readonly WorkshopTodoItem[] = [];
const EMPTY_SAVED: WorkshopTodoBrowserSaved = {
  sessions: [],
  unreadableSessions: [],
  ambiguousSessionIds: new Set(),
  coverage: { read: 0, unreadable: 0, ambiguous: 0, remaining: 0, started: false },
  loading: false
};

type Pending =
  | { kind: 'change'; key: string; from: WorkshopTodoStatus; to: WorkshopTodoStatus }
  | { kind: 'undo'; key: string; landed: Extract<WorkshopTodoRowState, { phase: 'landed' }> }
  | { kind: 'reveal'; otherwise: () => void };

export function targetOfItem(item: WorkshopTodoBrowserItem): WorkshopTodoScreenTarget {
  return item.source.kind === 'live' ? { kind: 'current' } : { kind: 'saved', sessionId: item.source.sessionId };
}

export function useWorkshopTodoBrowser(): UseWorkshopTodoBrowserReturn {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<WorkshopTodoBrowserPersistence>>();
  const [show, setShowState] = React.useState<WorkshopTodoShow>(
    SHOWS.includes(persisted?.todoBrowserShow as WorkshopTodoShow) ? persisted!.todoBrowserShow! : 'open'
  );
  const [browserOpen, setBrowserOpen] = React.useState(false);
  const [liveTodos, setLiveTodos] = React.useState<readonly WorkshopTodoItem[]>(NO_TODOS);
  const [saved, setSaved] = React.useState<WorkshopTodoBrowserSaved>(EMPTY_SAVED);
  const [query, setQuery] = React.useState('');
  const [statuses, setStatuses] = React.useState<ReadonlyMap<string, WorkshopTodoStatus>>(new Map());
  const [rows, setRows] = React.useState<ReadonlyMap<string, WorkshopTodoRowState>>(new Map());
  const [kept, setKept] = React.useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = React.useState<WorkshopTodoBrowserState['announcement']>(null);
  const [roomRevision, setRoomRevision] = React.useState<number | undefined>(undefined);
  const roomRevisionRef = React.useRef<number | undefined>(undefined);
  const openRef = React.useRef(false);
  const pendingPageRef = React.useRef<string | undefined>(undefined);
  const pendingRef = React.useRef(new Map<string, Pending>());
  const ids = React.useRef({ prefix: `ws-todo-browser-${Math.random().toString(36).slice(2, 10)}`, count: 0 });
  const mintRequestId = React.useCallback((): string => {
    ids.current.count += 1;
    return `${ids.current.prefix}-${ids.current.count}`;
  }, []);

  const post = React.useCallback((type: MessageType, payload: object) => {
    vscode.postMessage({ type, source: SOURCE, payload, timestamp: Date.now() });
  }, [vscode]);

  const announce = React.useCallback((text: string, alert = false) => {
    setAnnouncement((current) => ({ id: (current?.id ?? 0) + 1, text, alert }));
  }, []);

  const setRow = React.useCallback((key: string, state: WorkshopTodoRowState | undefined) => {
    setRows((current) => {
      const next = new Map(current);
      if (state) {
        next.set(key, state);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, []);

  const cancelPage = React.useCallback(() => {
    const pending = pendingPageRef.current;
    if (pending !== undefined) {
      pendingPageRef.current = undefined;
      post(MessageType.WORKSHOP_CANCEL_TODO_PAGE, { requestId: pending });
    }
  }, [post]);

  const requestPage = React.useCallback((after?: string) => {
    const requestId = mintRequestId();
    pendingPageRef.current = requestId;
    setSaved((current) => ({ ...current, loading: true, error: undefined }));
    post(MessageType.WORKSHOP_REQUEST_TODO_PAGE, {
      requestId,
      roomRevision: roomRevisionRef.current ?? -1,
      ...(after !== undefined ? { after } : {})
    });
  }, [mintRequestId, post]);

  /** Forget what the screen did to rows, and read the saved sessions from the first page. */
  const readFromStart = React.useCallback(() => {
    cancelPage();
    pendingRef.current.clear();
    setSaved(EMPTY_SAVED);
    setStatuses(new Map());
    setRows(new Map());
    setKept(new Set());
    requestPage();
  }, [cancelPage, requestPage]);

  const openBrowser = React.useCallback(() => {
    openRef.current = true;
    setBrowserOpen(true);
    setQuery('');
    readFromStart();
  }, [readFromStart]);

  const closeBrowser = React.useCallback(() => {
    openRef.current = false;
    setBrowserOpen(false);
    cancelPage();
    setKept(new Set());
  }, [cancelPage]);

  const setShow = React.useCallback((next: WorkshopTodoShow) => {
    setShowState(next);
    // A new filter lets the rows changed under the old one go where they now belong.
    setKept(new Set());
  }, []);

  const loadMore = React.useCallback(() => {
    if (pendingPageRef.current !== undefined || saved.next === undefined) {
      return;
    }
    requestPage(saved.next);
  }, [requestPage, saved.next]);

  const sendChange = React.useCallback((item: WorkshopTodoBrowserItem, from: WorkshopTodoStatus, to: WorkshopTodoStatus) => {
    const requestId = mintRequestId();
    pendingRef.current.set(requestId, { kind: 'change', key: item.key, from, to });
    setRow(item.key, { phase: 'saving', to });
    setKept((current) => new Set(current).add(item.key));
    post(MessageType.WORKSHOP_TODO_SCREEN_CHANGE, {
      requestId,
      roomRevision: roomRevisionRef.current ?? -1,
      target: targetOfItem(item),
      todoId: item.todo.id,
      from,
      to
    });
  }, [mintRequestId, post, setRow]);

  const change = React.useCallback((item: WorkshopTodoBrowserItem, to: WorkshopTodoStatus) => {
    if (rows.get(item.key)?.phase === 'saving' || item.todo.status === to) {
      return;
    }
    sendChange(item, item.todo.status, to);
  }, [rows, sendChange]);

  const retry = React.useCallback((item: WorkshopTodoBrowserItem) => {
    const state = rows.get(item.key);
    if (state?.phase === 'refused' && state.retry) {
      sendChange(item, state.retry.from, state.retry.to);
    }
  }, [rows, sendChange]);

  const undo = React.useCallback((item: WorkshopTodoBrowserItem) => {
    const state = rows.get(item.key);
    if (state?.phase !== 'landed') {
      return;
    }
    const requestId = mintRequestId();
    pendingRef.current.set(requestId, { kind: 'undo', key: item.key, landed: state });
    setRow(item.key, { phase: 'saving', to: state.from });
    post(MessageType.WORKSHOP_TODO_SCREEN_UNDO, {
      requestId,
      roomRevision: roomRevisionRef.current ?? -1,
      changeRequestId: state.changeRequestId
    });
  }, [mintRequestId, post, rows, setRow]);

  const revealAt = React.useCallback((item: WorkshopTodoBrowserItem, otherwise: () => void) => {
    if (item.source.kind !== 'saved') {
      return;
    }
    const requestId = mintRequestId();
    pendingRef.current.set(requestId, { kind: 'reveal', otherwise });
    post(MessageType.WORKSHOP_TODO_SCREEN_REVEAL_AT, { requestId, sessionId: item.source.sessionId, turnId: item.todo.source.turnId });
  }, [mintRequestId, post]);

  const handleSessionState = React.useCallback((message: WorkshopSessionStateMessage) => {
    const { roomRevision: next, todos } = message.payload.session;
    const previous = roomRevisionRef.current;
    roomRevisionRef.current = next;
    setRoomRevision(next);
    setLiveTodos(todos);
    // The host's list now says what this room's rows hold: the screen's own statuses give way.
    setStatuses((current) => {
      const live = [...current.keys()].filter((key) => key.startsWith('live/'));
      if (live.length === 0) {
        return current;
      }
      const remaining = new Map(current);
      live.forEach((key) => remaining.delete(key));
      return remaining;
    });
    if (openRef.current && previous !== undefined && previous !== next) {
      readFromStart();
    }
  }, [readFromStart]);

  const handleTodoPage = React.useCallback((message: WorkshopTodoPageMessage) => {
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

  const handleTodoScreenResult = React.useCallback((message: WorkshopTodoScreenResultMessage) => {
    const { requestId, outcome, message: words, status } = message.payload;
    const pending = pendingRef.current.get(requestId);
    if (!pending) {
      return;
    }
    pendingRef.current.delete(requestId);
    if (pending.kind === 'reveal') {
      if (outcome !== 'revealed') {
        pending.otherwise();
      }
      return;
    }
    const setStatus = (value: WorkshopTodoStatus) =>
      setStatuses((current) => new Map(current).set(pending.key, value));
    if (pending.kind === 'change') {
      if (outcome === 'changed' && status) {
        setStatus(status);
        const landedWords = WORKSHOP_TODO_SCREEN_LANDED_WORDS[status];
        setRow(pending.key, { phase: 'landed', changeRequestId: requestId, from: pending.from, to: status, message: landedWords });
        announce(landedWords);
        return;
      }
      setRow(pending.key, {
        phase: 'refused',
        outcome,
        message: words,
        ...(outcome === 'changed-elsewhere' || outcome === 'room-busy' ? { retry: { from: pending.from, to: pending.to } } : {})
      });
      announce(words, true);
      return;
    }
    if (outcome === 'undone' && status) {
      setStatus(status);
      setRow(pending.key, undefined);
      announce(words);
      return;
    }
    // An Undo that couldn't land leaves the change standing, and says why.
    setRow(pending.key, { phase: 'refused', outcome, message: words });
    announce(words, true);
  }, [announce, setRow]);

  return {
    browserOpen,
    liveTodos,
    saved,
    query,
    show,
    statuses,
    rows,
    kept,
    announcement,
    roomRevision,
    openBrowser,
    closeBrowser,
    setQuery,
    setShow,
    loadMore,
    change,
    undo,
    retry,
    revealAt,
    handleSessionState,
    handleTodoPage,
    handleTodoScreenResult,
    persistedState: { todoBrowserShow: show }
  };
}
