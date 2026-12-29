/**
 * The Reports tab's transport (ADR 2026-12-15, addendum R2–R7): whether it is
 * open, the files the host's walk has sent, page by page, the open report,
 * and the two filters. The host keeps the walk; this hook holds only its key,
 * file keys and the rows' ids and revisions.
 *
 * Correlation follows the other tabs' rule: every request carries an id this
 * hook mints, and only the pending request's answer is taken.
 * - **Pages** are asked one at a time. Closing the tab cancels the page in
 *   flight and drops any late answer. A file read across pages (`partial`)
 *   comes again under the same key; its rows merge by id.
 * - **A refresh push** that ends the walk (`workspace`) reads from the start;
 *   one that leaves it (`saved`, `deleted-elsewhere`) offers Refresh.
 * - **Open** has one request at a time; Delete and Open file one per row or
 *   file.
 * - **Report text** is searched on the host after a pause in typing, once a
 *   walk stands: one search at a time, only the newest answer taken, and a
 *   cleared box, a closed tab or a new walk drops the wait. A hit in a file
 *   no page has read brings its row, merged like a page's. Nothing of the
 *   search persists.
 *
 * Persisted: Show and Version (`reportBrowserShow`, `reportBrowserVersion`),
 * per window. Never a query, a row, a key or a report's text.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopReportBrowserAction,
  type WorkshopReportBrowserReplyMessage,
  type WorkshopReportCoverage,
  type WorkshopReportFile,
  type WorkshopReportRow,
  type WorkshopReportSearchCoverage,
  type WorkshopReportSessionReason,
  type WorkshopReportSnippet
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import {
  WORKSHOP_REPORT_SHOWS,
  WORKSHOP_REPORT_VERSIONS,
  mergeReportFiles,
  type WorkshopReportShow,
  type WorkshopReportVersion
} from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';
import { workshopToolLabel } from '@shared/constants/workshopTools';

export interface WorkshopReportSheet {
  row: WorkshopReportRow;
  displayPath: string;
  fileUnavailable?: WorkshopReportFile['unavailable'];
  markdown?: string;
  currentId?: string;
  loading: boolean;
  error?: string;
}

/** The host's report-text search for the query on screen (addendum R8). */
export interface WorkshopReportTextSearch {
  /** The query this answers, as typed. */
  query: string;
  matches: ReadonlyMap<string, readonly WorkshopReportSnippet[]>;
  coverage?: WorkshopReportSearchCoverage;
  /** Present when it stopped short: Search further. */
  continueFrom?: string;
  loading: boolean;
  error?: string;
}

export interface WorkshopReportBrowserState {
  browserOpen: boolean;
  files: readonly WorkshopReportFile[];
  coverage?: WorkshopReportCoverage;
  durability?: 'project' | 'session';
  sessionReason?: WorkshopReportSessionReason;
  /** Automatic saving is off: finished analyses aren't adding reports. */
  savingOff: boolean;
  loading: boolean;
  error?: string;
  /** A report was saved or deleted elsewhere since the walk began: Refresh reads again. */
  refreshOffered: boolean;
  /** Per row: what became of an Open or Delete the host refused. */
  rowNotes: Readonly<Record<string, string>>;
  /** Row ids whose earlier versions are open beneath them. */
  expanded: ReadonlySet<string>;
  query: string;
  show: WorkshopReportShow;
  version: WorkshopReportVersion;
  sheet: WorkshopReportSheet | null;
  /** Undefined while the box is empty. */
  textSearch?: WorkshopReportTextSearch;
}

export interface WorkshopReportBrowserActions {
  openBrowser: () => void;
  openSavingSetting: () => void;
  closeBrowser: () => void;
  loadMore: () => void;
  refresh: () => void;
  setQuery: (query: string) => void;
  setShow: (show: WorkshopReportShow) => void;
  setVersion: (version: WorkshopReportVersion) => void;
  toggleEarlier: (rowId: string) => void;
  openReport: (rowId: string) => void;
  closeSheet: () => void;
  deleteReport: (rowId: string) => void;
  openFile: (fileKey: string) => void;
  copyReport: () => void;
  /** Carry the text search on from where it stopped. */
  searchFurther: () => void;
  handleReply: (message: WorkshopReportBrowserReplyMessage) => void;
}

export interface WorkshopReportBrowserPersistence {
  reportBrowserShow?: WorkshopReportShow;
  reportBrowserVersion?: WorkshopReportVersion;
}

export type UseWorkshopReportBrowserReturn = WorkshopReportBrowserState & WorkshopReportBrowserActions & {
  persistedState: WorkshopReportBrowserPersistence;
};

const SOURCE = 'webview.workshop.reportBrowser';
const PAGE_FAILED = 'Saved reports couldn’t be read just now.';
/** After one fresh start that ends at once, the tab stops and says so: it never restarts on its own again (PR #503 P2-1). */
export const WORKSHOP_REPORT_RESTART_FAILED = 'Saved reports kept changing while they were read. Refresh to try again.';
const OPEN_FAILED = 'This report couldn’t be opened just now.';
export const WORKSHOP_REPORT_CHANGED_NOTE = 'This report changed or was deleted elsewhere. Refresh to see the list as it is now.';
export const WORKSHOP_REPORT_DELETE_FAILED = 'This report couldn’t be deleted. Refresh and try again.';
const NO_FILES: readonly WorkshopReportFile[] = [];
const SEARCH_FAILED = 'Report text couldn’t be searched just now.';
/** The pause in typing before the host searches report text. */
export const WORKSHOP_REPORT_SEARCH_DELAY_MS = 300;

type Pending = { kind: 'search'; query: string; further: boolean } | { kind: 'page' } | { kind: 'open'; rowId: string } | { kind: 'delete'; rowId: string } | { kind: 'open-file'; fileKey: string };

export function useWorkshopReportBrowser(): UseWorkshopReportBrowserReturn {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<WorkshopReportBrowserPersistence>>();
  const [show, setShow] = React.useState<WorkshopReportShow>(
    WORKSHOP_REPORT_SHOWS.some((entry) => entry.key === persisted?.reportBrowserShow) ? persisted!.reportBrowserShow! : 'newest'
  );
  const [version, setVersion] = React.useState<WorkshopReportVersion>(
    WORKSHOP_REPORT_VERSIONS.some((entry) => entry.key === persisted?.reportBrowserVersion) ? persisted!.reportBrowserVersion! : 'any'
  );
  const [browserOpen, setBrowserOpen] = React.useState(false);
  const [files, setFiles] = React.useState<readonly WorkshopReportFile[]>(NO_FILES);
  const [coverage, setCoverage] = React.useState<WorkshopReportCoverage | undefined>(undefined);
  const [durability, setDurability] = React.useState<'project' | 'session' | undefined>(undefined);
  const [sessionReason, setSessionReason] = React.useState<WorkshopReportSessionReason | undefined>(undefined);
  const [savingOff, setSavingOff] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [refreshOffered, setRefreshOffered] = React.useState(false);
  const [rowNotes, setRowNotes] = React.useState<Readonly<Record<string, string>>>({});
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = React.useState('');
  const [sheet, setSheet] = React.useState<WorkshopReportSheet | null>(null);
  const [textSearch, setTextSearch] = React.useState<WorkshopReportTextSearch | undefined>(undefined);
  const [walkKey, setWalkKey] = React.useState<string | null>(null);
  const walkKeyRef = React.useRef<string | null>(null);
  const filesRef = React.useRef<readonly WorkshopReportFile[]>(NO_FILES);
  filesRef.current = files;
  const openRef = React.useRef(false);
  const pending = React.useRef(new Map<string, Pending>());
  /** Fresh starts since the last page landed. */
  const restarts = React.useRef(0);
  const ids = React.useRef({ prefix: `ws-report-browser-${Math.random().toString(36).slice(2, 10)}`, count: 0 });

  const send = React.useCallback((action: WorkshopReportBrowserAction): string => {
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-${ids.current.count}`;
    vscode.postMessage({
      type: MessageType.WORKSHOP_REPORT_BROWSER_REQUEST, source: SOURCE, payload: { ...action, requestId }, timestamp: Date.now()
    });
    return requestId;
  }, [vscode]);

  /** Drop what waits of one kind; true when anything did. */
  const drop = React.useCallback((kind: 'page' | 'search'): boolean => {
    let had = false;
    for (const [id, entry] of pending.current) {
      if (entry.kind === kind) {
        pending.current.delete(id);
        had = true;
      }
    }
    return had;
  }, []);

  /** Drop every page and search waiting, and stop the host's. */
  const cancelAll = React.useCallback(() => {
    const pages = drop('page');
    if (drop('search') || pages) {
      send({ action: 'cancel' });
    }
  }, [drop, send]);

  /**
   * Only the newest search is waited for; an older answer is dropped. A new
   * search stops the host's older one itself, so nothing is sent here.
   */
  const dropSearches = React.useCallback(() => { drop('search'); }, [drop]);

  const requestTextSearch = React.useCallback((searched: string, continueFrom?: string) => {
    const key = walkKeyRef.current;
    if (!key || !searched.trim()) {
      return;
    }
    dropSearches();
    setTextSearch((current) => continueFrom && current?.query === searched
      ? { ...current, loading: true, error: undefined }
      : { query: searched, matches: new Map(), loading: true });
    pending.current.set(
      send({ action: 'search', walkKey: key, query: searched, ...(continueFrom && { continueFrom }) }),
      { kind: 'search', query: searched, further: continueFrom !== undefined }
    );
  }, [dropSearches, send]);

  // A page stops the host's older page itself, and leaves a search running (PR #504 review).
  const requestPage = React.useCallback((walkKey: string | null) => {
    drop('page');
    setLoading(true);
    setError(undefined);
    pending.current.set(send({ action: 'page', walkKey }), { kind: 'page' });
  }, [drop, send]);

  const readFromStart = React.useCallback(() => {
    pending.current.clear();
    walkKeyRef.current = null;
    setWalkKey(null);
    setTextSearch(undefined);
    setFiles(NO_FILES);
    setCoverage(undefined);
    setRefreshOffered(false);
    setRowNotes({});
    setExpanded(new Set());
    setSheet(null);
    requestPage(null);
  }, [requestPage]);

  const openBrowser = React.useCallback(() => {
    openRef.current = true;
    restarts.current = 0;
    setBrowserOpen(true);
    setQuery('');
    readFromStart();
  }, [readFromStart]);

  const closeBrowser = React.useCallback(() => {
    openRef.current = false;
    setBrowserOpen(false);
    cancelAll();
    pending.current.clear();
    setSheet(null);
  }, [cancelAll]);

  const loadMore = React.useCallback(() => {
    const walkKey = walkKeyRef.current;
    if (!walkKey || [...pending.current.values()].some((entry) => entry.kind === 'page') || coverage?.done !== false) {
      return;
    }
    requestPage(walkKey);
  }, [coverage?.done, requestPage]);

  const rowOf = React.useCallback((rowId: string) => {
    for (const file of filesRef.current) {
      const row = file.rows.find((candidate) => candidate.id === rowId);
      if (row) {
        return { row, file };
      }
    }
    return undefined;
  }, []);

  const openReport = React.useCallback((rowId: string) => {
    const found = rowOf(rowId);
    const walkKey = walkKeyRef.current;
    if (!found || !walkKey) {
      return;
    }
    for (const [id, entry] of pending.current) {
      if (entry.kind === 'open') {
        pending.current.delete(id);
      }
    }
    setSheet({
      row: found.row, displayPath: found.file.displayPath, loading: true,
      ...(found.file.unavailable && { fileUnavailable: found.file.unavailable })
    });
    pending.current.set(send({ action: 'open', walkKey, id: found.row.id, revision: found.row.revision }), { kind: 'open', rowId });
  }, [rowOf, send]);

  const closeSheet = React.useCallback(() => {
    for (const [id, entry] of pending.current) {
      if (entry.kind === 'open') {
        pending.current.delete(id);
      }
    }
    setSheet(null);
  }, []);

  const deleteReport = React.useCallback((rowId: string) => {
    const found = rowOf(rowId);
    const walkKey = walkKeyRef.current;
    if (!found || !walkKey || [...pending.current.values()].some((entry) => entry.kind === 'delete' && entry.rowId === rowId)) {
      return;
    }
    pending.current.set(send({ action: 'delete', walkKey, id: found.row.id, revision: found.row.revision }), { kind: 'delete', rowId });
  }, [rowOf, send]);

  const openFile = React.useCallback((fileKey: string) => {
    const walkKey = walkKeyRef.current;
    if (!walkKey) {
      return;
    }
    pending.current.set(send({ action: 'open-file', walkKey, fileKey }), { kind: 'open-file', fileKey });
  }, [send]);

  const copyReport = React.useCallback(() => {
    if (!sheet?.markdown) {
      return;
    }
    vscode.postMessage({
      type: MessageType.COPY_RESULT, source: SOURCE,
      payload: { toolName: workshopToolLabel(sheet.row.toolId), content: sheet.markdown }, timestamp: Date.now()
    });
  }, [sheet, vscode]);

  // After a pause in typing, and once a walk stands, the host searches report text for the query on screen.
  const syncTextSearch = React.useCallback(() => {
    if (!browserOpen || !walkKey || !query.trim()) {
      // A cleared box stops the host's scan, so no page waits behind it (ADR R8).
      if (drop('search')) {
        send({ action: 'cancel', only: 'search' });
      }
      setTextSearch(undefined);
      return undefined;
    }
    const timer = window.setTimeout(() => requestTextSearch(query), WORKSHOP_REPORT_SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [browserOpen, drop, query, requestTextSearch, send, walkKey]);
  React.useEffect(syncTextSearch, [syncTextSearch]);

  const searchFurther = React.useCallback(() => {
    if (textSearch?.continueFrom && !textSearch.loading) {
      requestTextSearch(textSearch.query, textSearch.continueFrom);
    }
  }, [requestTextSearch, textSearch]);

  const toggleEarlier = React.useCallback((rowId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(rowId)) {
        next.add(rowId);
      }
      return next;
    });
  }, []);

  const note = React.useCallback((rowId: string, words: string) => {
    setRowNotes((current) => ({ ...current, [rowId]: words }));
  }, []);

  const dropRow = React.useCallback((rowId: string) => {
    setFiles((current) => current
      .map((file) => ({ ...file, rows: file.rows.filter((row) => row.id !== rowId) }))
      .filter((file) => file.rows.length > 0 || file.partial));
  }, []);

  const handleReply = React.useCallback((message: WorkshopReportBrowserReplyMessage) => {
    const reply = message.payload;
    if (!openRef.current) {
      return;
    }
    if (reply.kind === 'refresh') {
      if (reply.reason === 'workspace') {
        readFromStart();
      } else {
        setRefreshOffered(true);
      }
      return;
    }
    if (reply.kind === 'saving') {
      setSavingOff(reply.off);
      return;
    }
    const entry = pending.current.get(reply.requestId);
    if (!entry) {
      return;
    }
    pending.current.delete(reply.requestId);
    if (reply.kind === 'expired') {
      if (restarts.current >= 1) {
        pending.current.clear();
        setLoading(false);
        setError(WORKSHOP_REPORT_RESTART_FAILED);
        return;
      }
      restarts.current += 1;
      readFromStart();
      return;
    }
    switch (entry.kind) {
      case 'search':
        if (reply.kind !== 'search') {
          setTextSearch((current) => current && { ...current, loading: false, error: SEARCH_FAILED });
          return;
        }
        setFiles((current) => mergeReportFiles(current, reply.files));
        setTextSearch((current) => {
          const matches = new Map(entry.further && current?.query === entry.query ? current.matches : []);
          for (const match of reply.matches) {
            matches.set(match.id, match.snippets);
          }
          return {
            query: entry.query, matches, coverage: reply.coverage, loading: false,
            ...(reply.continueFrom ? { continueFrom: reply.continueFrom } : {})
          };
        });
        return;
      case 'page':
        if (reply.kind !== 'page') {
          setLoading(false);
          setError(PAGE_FAILED);
          return;
        }
        walkKeyRef.current = reply.walkKey;
        setWalkKey(reply.walkKey);
        restarts.current = 0;
        setFiles((current) => mergeReportFiles(current, reply.files));
        setCoverage(reply.coverage);
        setDurability(reply.durability);
        setSessionReason(reply.sessionReason);
        setSavingOff(!!reply.savingOff);
        setLoading(false);
        return;
      case 'open':
        if (reply.kind === 'open') {
          setSheet((current) => current && current.row.id === entry.rowId ? {
            ...current, row: reply.row, markdown: reply.markdown, loading: false,
            ...(reply.currentId ? { currentId: reply.currentId } : {})
          } : current);
          return;
        }
        setSheet((current) => current && current.row.id === entry.rowId
          ? { ...current, loading: false, error: reply.kind === 'record-changed' ? WORKSHOP_REPORT_CHANGED_NOTE : OPEN_FAILED }
          : current);
        return;
      case 'delete':
        if (reply.kind === 'deleted') {
          dropRow(entry.rowId);
          setSheet((current) => (current?.row.id === entry.rowId ? null : current));
          return;
        }
        note(entry.rowId, reply.kind === 'record-changed' ? WORKSHOP_REPORT_CHANGED_NOTE : WORKSHOP_REPORT_DELETE_FAILED);
        if (reply.kind === 'record-changed') {
          setRefreshOffered(true);
        }
        return;
      case 'open-file':
        if (reply.kind === 'file-unavailable') {
          setFiles((current) => current.map((file) => (file.fileKey === entry.fileKey ? { ...file, unavailable: reply.reason } : file)));
          setSheet((current) => (current && current.row.fileKey === entry.fileKey ? { ...current, fileUnavailable: reply.reason } : current));
        }
        return;
      default: {
        const unreachable: never = entry;
        return unreachable;
      }
    }
  }, [dropRow, note, readFromStart]);

  return {
    browserOpen,
    files,
    ...(coverage ? { coverage } : {}),
    ...(durability ? { durability } : {}),
    ...(sessionReason ? { sessionReason } : {}),
    savingOff,
    loading,
    ...(error ? { error } : {}),
    refreshOffered,
    rowNotes,
    expanded,
    query,
    show,
    version,
    sheet,
    ...(textSearch ? { textSearch } : {}),
    openBrowser,
    openSavingSetting: () => { send({ action: 'open-setting' }); },
    closeBrowser,
    loadMore,
    refresh: () => { restarts.current = 0; readFromStart(); },
    setQuery,
    setShow,
    setVersion,
    toggleEarlier,
    openReport,
    closeSheet,
    deleteReport,
    openFile,
    copyReport,
    searchFurther,
    handleReply,
    persistedState: { reportBrowserShow: show, reportBrowserVersion: version }
  };
}
