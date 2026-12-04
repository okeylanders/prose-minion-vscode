/**
 * The saved-item screens' pager (ADR 2026-12-04 D3, D10): one page of saved
 * sessions a call, through the store's read-only paged walk, never the
 * 200-file listing and never `WORKSHOP_LIST_SESSIONS`. One per room, shared
 * by the To-dos and Reactions tabs; each call names its tab's rows.
 *
 * - **Walks** are the Bookmarks screen's (`WorkshopRecallBookmarkWalks`): the
 *   cursor a tab echoes names the walk, an id an earlier page met is
 *   reported ambiguous, and a forgotten walk is refused (`walk-expired`).
 * - **Scope:** the coordinator's `recallScope()` must hold before the page
 *   is listed and again once it is read; otherwise the page is refused with
 *   its reason, and nothing it read is sent.
 * - **Read-only:** the store and coordinator are known as types; it never
 *   initializes, writes or flushes.
 *
 * Built per room in `extension.ts`, in `CoreServices`; no handler constructs it.
 */

import type { LogSink } from '@/platform';
import { WORKSHOP_BOOKMARK_BROWSER_LIMITS } from '@shared/constants/workshopBookmarkBrowser';
import { WorkshopRecallBookmarkWalks } from '@/application/services/workshop/recall/WorkshopRecallBookmarkWalks';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionRecallScope } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { WorkshopSessionPage, WorkshopSessionPageRequest } from '@/infrastructure/storage/WorkshopSessionStorePage';
import {
  readWorkshopSavedScreenPage,
  workshopSavedScreenPageLogLine,
  type WorkshopSavedScreenSession
} from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPage';

/** The store's two read-only calls this pager makes. */
export interface WorkshopSavedScreenCorpus {
  listPage(request: WorkshopSessionPageRequest, signal?: AbortSignal): Promise<WorkshopSessionPage>;
  readPagedSession(cursor: string, sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined>;
}

/** The coordinator's part: which room is open, whether the workspace holds, and who owns a named session. */
export interface WorkshopSavedScreenRoom {
  recallScope(): WorkshopSessionRecallScope;
  openRoomIdentity(): { sessionId: string; namedSessionId?: string };
  isNamedSessionOwnedElsewhere(sessionId: string): boolean;
}

export type WorkshopSavedScreenUnavailableReason = Extract<WorkshopSessionRecallScope, { available: false }>['reason'];

/** One page, as a tab's handler receives it. */
export interface WorkshopSavedScreenPageOf<T> {
  sessions: WorkshopSavedScreenSession<T>[];
  read: number;
  unreadable: number;
  unreadableSessions: Array<{ sessionId: string; title: string }>;
  ambiguous: number;
  ambiguousSessionIds: string[];
  remaining: number;
  next?: string;
}

export type WorkshopSavedScreenPageResult<T> =
  | { readonly kind: 'page'; readonly page: WorkshopSavedScreenPageOf<T> }
  | { readonly kind: 'walk-expired' }
  | { readonly kind: 'unavailable'; readonly reason: WorkshopSavedScreenUnavailableReason };

/** What a tab names when it asks for a page: its log word and its rows. */
export interface WorkshopSavedScreenRows<T> {
  readonly screen: string;
  readonly rowsOf: (session: WorkshopPersistedSessionV2) => T[];
}

const LOG = '[WorkshopSavedScreens]';

export class WorkshopSavedScreenPager {
  private readonly walks = new WorkshopRecallBookmarkWalks();

  constructor(
    private readonly corpus: WorkshopSavedScreenCorpus,
    private readonly room: WorkshopSavedScreenRoom,
    private readonly outputChannel: LogSink
  ) {}

  async page<T>(request: { after?: string }, rows: WorkshopSavedScreenRows<T>, signal?: AbortSignal): Promise<WorkshopSavedScreenPageResult<T>> {
    const opened = this.walks.open(request.after);
    if (opened.kind === 'expired') {
      return { kind: 'walk-expired' };
    }
    const { walk } = opened;
    const before = this.room.recallScope();
    if (!before.available) {
      return { kind: 'unavailable', reason: before.reason };
    }
    const throwIfAborted = () => {
      if (signal?.aborted) {
        const error = new Error('The page was cancelled.');
        error.name = 'AbortError';
        throw error;
      }
    };
    const listed = await this.corpus.listPage({
      ...(walk.storeCursor !== undefined ? { after: walk.storeCursor } : {}),
      limit: WORKSHOP_BOOKMARK_BROWSER_LIMITS.bookmarkBrowserSessions
    }, signal);
    throwIfAborted();
    const identity = this.room.openRoomIdentity();
    const openRoomIds = new Set([before.liveSessionId, identity.sessionId, ...(identity.namedSessionId ? [identity.namedSessionId] : [])]);
    const read = await readWorkshopSavedScreenPage({
      page: listed,
      openRoomIds,
      priorIds: walk.seen,
      openInTab: (sessionId) => this.room.isNamedSessionOwnedElsewhere(sessionId),
      read: (cursor, sessionId) => this.corpus.readPagedSession(cursor, sessionId),
      rowsOf: rows.rowsOf,
      throwIfAborted
    });
    throwIfAborted();
    const after = this.room.recallScope();
    if (!after.available || after.liveSessionId !== before.liveSessionId) {
      this.outputChannel.appendLine(`${LOG} ${rows.screen}-page discarded: the recall scope changed`);
      return { kind: 'unavailable', reason: after.available ? 'not-ready' : after.reason };
    }
    this.walks.remember(walk.walkId, read.metSessionIds);
    this.outputChannel.appendLine(`${LOG} ${workshopSavedScreenPageLogLine(rows.screen, read)}`);
    const { metSessionIds: _met, ...page } = read;
    return {
      kind: 'page',
      page: page.next === undefined ? page : { ...page, next: WorkshopRecallBookmarkWalks.cursor(walk.walkId, page.next) }
    };
  }
}
