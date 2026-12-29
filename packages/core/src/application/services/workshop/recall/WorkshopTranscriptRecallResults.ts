/**
 * What session recall returns (ADR 2026-10-05 §4): plain data for any
 * consumer — the persona capability's renderer today, a writer-facing panel
 * or a memory feature later. Nothing here is prose.
 */

import type {
  WorkshopPersonaId,
  WorkshopSessionScope
} from '@messages';
import type {
  WorkshopRecallSessionCursor,
  WorkshopRecallSessionKey,
  WorkshopTodoCursor,
  WorkshopLiveSearchHit,
  WorkshopRecallReadDetail,
  WorkshopRecallTodoSourceId,
  WorkshopRecallTodoStatusFilter
} from '@shared/types/workshopCapabilities';
import type {
  WorkshopRecallEntry,
  WorkshopRecallHeader,
  WorkshopRecallTodo
} from '@/application/services/workshop/recall/WorkshopRecallDocument';
import type { WorkshopRecallBookmark } from '@/application/services/workshop/recall/WorkshopRecallBookmarks';
import type {
  WorkshopRecallHit,
  WorkshopRecallMatchMode,
  WorkshopRecallQuery,
  WorkshopRecallSearchOutcome
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallSearch';

/**
 * Why recall read nothing it could return. `not-ready` means the live room
 * has no settled identity yet (still hydrating), or it changed identity
 * while a call ran; `workspace-changed` holds until the host reloads.
 */
export type WorkshopRecallUnavailableReason =
  | 'no-workspace'
  | 'multi-root'
  | 'workspace-changed'
  | 'not-ready';

/** Inclusive, 1-based ledger positions. */
export interface WorkshopRecallTurnRange {
  readonly from: number;
  readonly to: number;
}

export interface WorkshopRecallUnavailable {
  readonly available: false;
  readonly reason: WorkshopRecallUnavailableReason;
}

/** A session id outside the corpus. Ids are checked against the listing, never resolved as paths. */
export interface WorkshopRecallUnknownSession {
  readonly available: true;
  readonly outcome: 'unknown-session';
  readonly sessionId: string;
  /** The id names the live room, which recall never reads. */
  readonly liveSession: boolean;
  /** A bounded listing could not establish whether this id exists. */
  readonly incompleteListing?: true;
}

export interface WorkshopRecallCatalogSession {
  readonly sessionId: string;
  readonly title: string;
  /** `savedAt`, else the last activity. */
  readonly savedAt: string;
  readonly timezone: string;
  readonly hostPersonaId: WorkshopPersonaId;
  readonly host: string;
  readonly participantPersonaIds: readonly WorkshopPersonaId[];
  readonly participants: readonly string[];
  readonly scope?: WorkshopSessionScope;
  readonly excerptLabel?: string;
  /** The last position "turn N" can name. */
  readonly lastTurn: number;
  /** Topics discussed, when the session has them (ADR 2026-12-04 D6). */
  readonly topics?: string;
}

export type WorkshopRecallCatalogResult =
  | WorkshopRecallUnavailable
  | {
      readonly available: true;
      readonly outcome: 'catalog';
      readonly personaId?: WorkshopPersonaId;
      /** `<match>` on title and excerpt label (D8), and how sessions matched. */
      readonly match?: WorkshopRecallSessionMatchResult;
      /** Newest first, at most `sessionWindow`, from the cursor on. */
      readonly sessions: readonly WorkshopRecallCatalogSession[];
      /** Recallable sessions matching every filter, shown or not. */
      readonly matchingSessions: number;
      /** This page's place in the walk; `keys` pairs with `sessions` (amendment 2026-12-09). */
      readonly walk: WorkshopRecallCatalogWalk;
      /** The store's directory listing stopped at its own file bound. */
      readonly listingTruncated: boolean;
    };

/** Where a catalog page stands, so the operation can write the next call after the rows it fits. */
export interface WorkshopRecallCatalogWalk {
  readonly start: number;
  readonly matchMode?: WorkshopRecallSessionCursor['matchMode'];
  readonly keys: readonly WorkshopRecallSessionKey[];
  /** The first row's position in the fresh listing; 0 with no row. */
  readonly from: number;
  /** Sessions from this page's first row to the end of the walk. */
  readonly remaining: number;
  readonly savedSince: number;
  /** The open room, when it is a session this walk would still have covered (#418 P3-3). */
  readonly openRoom: 0 | 1;
}

/** A paged saved-session search's coverage (amendment 2026-12-09); positions are the fresh listing's. */
export interface WorkshopRecallSearchPageInfo {
  readonly from: number;
  readonly through: number;
  readonly stop: 'end' | 'bytes' | 'window';
  readonly savedSince: number;
  /** The open room, when it is a session this walk would still have covered (#418 P3-3). */
  readonly openRoom: 0 | 1;
  readonly next?: WorkshopRecallSessionCursor;
}

/** What reading many sessions cost a call, and what it could not read. */
export interface WorkshopRecallScanBounds {
  readonly unreadableSessions: number;
  readonly listingTruncated: boolean;
  /**
   * Source bytes this call parsed into documents, estimated from each
   * decoded session for ordinary recall. To-dos count exact bytes, including legacy discovery.
   */
  readonly parsedBytes: number;
  /**
   * Charged for cold reads that produced no document. A failed read reports
   * no size in ordinary recall, so it is charged the most it can have cost. To-dos use their bounded store charge. Together with
   * `parsedBytes` it spends the call's cold-read budget.
   */
  readonly unreadableBytesCharged: number;
  readonly cacheHits: number;
}

export interface WorkshopRecallSearchBounds extends WorkshopRecallScanBounds {
  /** Recallable sessions the filters admitted. */
  readonly corpusSessions: number;
  readonly sessionsSearched: number;
  /** Older sessions past this page's window: the next page's. */
  readonly notSearchedBySessionLimit: number;
  /** Sessions in this page's window its reading budget did not open: the next page's. */
  readonly notSearchedByByteBudget: number;
}

export interface WorkshopRecallRoomSearchPage {
  readonly scope: 'current' | 'all';
  readonly page: number;
  readonly pages: number;
  readonly pastEnd: boolean;
  readonly next?: number;
  readonly total: number;
  readonly continuation?: string;
  /** On the last room page, the saved-only call for older saved sessions. */
  readonly olderSaved?: string;
  readonly liveTotal: number;
  readonly liveAvailable: boolean;
  readonly liveHits: readonly WorkshopLiveSearchHit[];
  readonly savedRows: readonly { header: WorkshopRecallHeader; hit: WorkshopRecallHit }[];
  readonly savedUnavailable?: WorkshopRecallUnavailable | WorkshopRecallUnknownSession;
}

export type WorkshopRecallSearchResult =
  | WorkshopRecallUnavailable
  | WorkshopRecallUnknownSession
  | {
      readonly available: true;
      readonly outcome: 'searched';
      /** The query as the persona wrote it. */
      readonly queryText: string;
      readonly query: WorkshopRecallQuery;
      readonly personaId?: WorkshopPersonaId;
      readonly sessionId?: string;
      readonly search: WorkshopRecallSearchOutcome;
      readonly roomPage?: WorkshopRecallRoomSearchPage;
      readonly page: WorkshopRecallSearchPageInfo;
      readonly match?: string;
      readonly bounds: WorkshopRecallSearchBounds;
    };

/** One requested range, resolved against the document. */
export interface WorkshopRecallReadRange extends WorkshopRecallTurnRange {
  /** Visible entries in the range, in ledger order; positions skip omitted turns. */
  readonly entries: readonly WorkshopRecallEntry[];
  /** First and last turn id of the range's entries, for provenance. */
  readonly firstTurnId?: string;
  readonly lastTurnId?: string;
}

/** One session a read names, with the ranges it asks for; none means from turn 1. */
export interface WorkshopRecallReadSessionRequest {
  readonly sessionId: string;
  readonly turns?: readonly WorkshopRecallTurnRange[];
}

/**
 * `transcript.read` (D9): one to `readSessions` distinct sessions, read in
 * the order asked; one session is a one-item list.
 */
export interface WorkshopRecallReadRequest {
  readonly sessions: readonly WorkshopRecallReadSessionRequest[];
  /** Defaults to `discussion` when the read names several sessions, else `full` (D10). */
  readonly detail?: WorkshopRecallReadDetail;
  /** The last N messages of each session named (amendment 2026-12-29 T4). */
  readonly last?: number;
}

/** Why saved sessions alone cannot be read: the window has no single folder. Its open tabs still can. */
export type WorkshopRecallNoFolderReason = Extract<WorkshopRecallUnavailableReason, 'no-workspace' | 'multi-root'>;

/** Why an open tab's id read nothing: the asker's own tab, one still opening, or no tab that answers to it. */
export type WorkshopRecallOpenTabUnread = 'this-tab' | 'opening' | 'not-open';

/** One session a read named: what was read, or why nothing was. */
export type WorkshopRecallSessionRead =
  | Omit<WorkshopRecallUnknownSession, 'available'>
  /** An open tab's id that nothing was read from (amendment 2026-12-29 T2). */
  | { readonly outcome: 'tab-unavailable'; readonly sessionId: string; readonly reason: WorkshopRecallOpenTabUnread }
  /** A saved session named beside an open tab that was read, in a window whose saved sessions cannot be. */
  | { readonly outcome: 'saved-unavailable'; readonly sessionId: string; readonly reason: WorkshopRecallNoFolderReason }
  | { readonly outcome: 'unreadable'; readonly sessionId: string; readonly title: string }
  /** Earlier cold reads in this call spent `readSourceBytes`. */
  | { readonly outcome: 'not-read-by-byte-budget'; readonly sessionId: string; readonly title: string }
  | {
      readonly outcome: 'read';
      readonly header: WorkshopRecallHeader;
      /** The request named no turns: the window starts at turn 1. */
      readonly fromStart: boolean;
      /** The request asked for the last messages: how many, and how many there were to show. */
      readonly last?: { readonly asked: number; readonly held: number };
      /** Ascending and non-overlapping. */
      readonly ranges: readonly WorkshopRecallReadRange[];
      /** The session's bookmarks: what marks a bookmarked turn's entry (ADR 2026-11-05 D5). */
      readonly bookmarks: readonly WorkshopRecallBookmark[];
      readonly cacheHit: boolean;
    };

export interface WorkshopRecallReadBounds extends WorkshopRecallScanBounds {
  /** Named sessions left unread because earlier cold reads spent `readSourceBytes`. */
  readonly notReadByByteBudget: number;
}

export type WorkshopRecallReadResult =
  | WorkshopRecallUnavailable
  | {
      readonly available: true;
      readonly outcome: 'read';
      /** As asked, else the default for how many sessions the read names. */
      readonly detail: WorkshopRecallReadDetail;
      /** One per session named, in the order asked. */
      readonly sessions: readonly WorkshopRecallSessionRead[];
      readonly bounds: WorkshopRecallReadBounds;
    };

interface WorkshopRecallTodoFilters {
  readonly cursor?: WorkshopTodoCursor;
  /** Defaults to `open`. */
  readonly status?: WorkshopRecallTodoStatusFilter;
  /** Sessions whose title or excerpt label match (D8). */
  readonly match?: string;
  readonly source?: WorkshopRecallTodoSourceId;
  /** Sessions this persona took part in. */
  readonly personaId?: WorkshopPersonaId;
}

/**
 * `transcript.todos` (D6). `<recent>` (the newest N sessions, at most
 * `sessionWindow`) and `<session>` are exclusive; with neither, the newest
 * `sessionWindow` sessions are scanned.
 */
export type WorkshopRecallTodosRequest = WorkshopRecallTodoFilters & (
  | { readonly recent?: number; readonly sessionId?: undefined }
  | { readonly sessionId: string; readonly recent?: undefined }
);

/** `<match>` as written, its terms, and how sessions matched (`mode` is absent when none did). */
export interface WorkshopRecallSessionMatchResult {
  readonly text: string;
  readonly query: WorkshopRecallQuery;
  readonly mode?: WorkshopRecallMatchMode;
}

export interface WorkshopRecallTodoCounts {
  readonly open: number;
  readonly completed: number;
  readonly dismissed: number;
}

/** One session's to-dos that the filters admitted, in the session's own order. */
export interface WorkshopRecallTodoSession {
  readonly header: WorkshopRecallHeader;
  /** Never empty: a scanned session with nothing to show is left out. */
  readonly todos: readonly WorkshopRecallTodo[];
}

export interface WorkshopRecallTodosBounds extends WorkshopRecallScanBounds {
  /** Files without usable metadata, omitted before their id or filters could be checked. */
  readonly unidentifiedByBudget?: number;
  readonly unidentifiedUnreadable?: number;
  /** Files past the listing without a trusted index, never decoded (amendment 2026-12-09 B6). */
  readonly unindexedBeyondListing?: number;
  /** What the index backfill is doing about them (B3): still indexing, or only unreadable files left. */
  readonly indexing?: 'continuing' | 'unreadable';
  /** Recallable sessions the session filters admitted: persona, match, or the one named. */
  readonly corpusSessions: number;
  /** The most sessions this call scans: `recent`, else `sessionWindow`. */
  readonly sessionLimit: number;
  readonly sessionsScanned: number;
  /** Older admitted sessions past `sessionLimit`. */
  readonly notScannedBySessionLimit: number;
  readonly notScannedByByteBudget: number;
  /** To-dos the filters admitted past `todoItems`, newest session first. */
  readonly omittedByItemLimit: number;
  /** To-dos in scanned sessions the status filter left out, by their status. */
  readonly notShownByStatus: WorkshopRecallTodoCounts;
  /** To-dos in scanned sessions from another source than `<source>`. */
  readonly notShownBySource: number;
  /**
   * Scanned sessions none of whose to-dos the source and status filters
   * admitted. Counted before `todoItems`, so a session the item limit
   * emptied is not one of them (PR 127 review F-02).
   */
  readonly sessionsWithoutMatchingTodos: number;
}

export type WorkshopRecallTodosResult =
  | WorkshopRecallUnavailable
  | WorkshopRecallUnknownSession
  | {
      readonly available: true;
      readonly outcome: 'todos';
      readonly page: {
        readonly from: number;
        readonly through: number;
        readonly stop: 'end' | 'bytes' | 'window' | 'items' | 'space' | 'discovery' | 'resaved';
        readonly omittedForSpace: number;
        readonly savedSince: number;
        /** The open room, when it is a session this walk would still have covered (#418 P3-3). */
        readonly openRoom: 0 | 1;
        readonly restarted: boolean;
        readonly next?: WorkshopTodoCursor;
      };
      readonly status: WorkshopRecallTodoStatusFilter;
      readonly recent?: number;
      readonly sessionId?: string;
      readonly match?: WorkshopRecallSessionMatchResult;
      readonly source?: WorkshopRecallTodoSourceId;
      readonly personaId?: WorkshopPersonaId;
      /** Newest first; only sessions with a to-do to show. */
      readonly sessions: readonly WorkshopRecallTodoSession[];
      readonly bounds: WorkshopRecallTodosBounds;
    };

/**
 * Where a saved session's turns stand now, by id (ADR 2026-11-04 D3): project
 * memory's provenance question. Positions are per-read addresses, ascending;
 * an id the record no longer projects is left out, never guessed.
 */
export type WorkshopRecallPositions =
  | { readonly kind: 'positions'; readonly sessionId: string; readonly title: string; readonly positions: readonly number[] }
  /** The id names the live room, which recall never reads. */
  | { readonly kind: 'live-session' }
  /** No saved session holds the id. */
  | { readonly kind: 'unknown-session' }
  /** Saved, but its file could not be read now. */
  | { readonly kind: 'unreadable' }
  | ({ readonly kind: 'unavailable' } & WorkshopRecallUnavailable);
