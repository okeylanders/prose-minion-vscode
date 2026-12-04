/**
 * The To-dos screen's pager (ADR 2026-12-04 D3): one page of saved sessions
 * a call, through the store's read-only paged walk, never the 200-file
 * listing and never `WORKSHOP_LIST_SESSIONS`.
 *
 * - **Walks** are the Bookmarks screen's (`WorkshopRecallBookmarkWalks`): the
 *   cursor the screen echoes names the walk, an id an earlier page met is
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
  readWorkshopTodoBrowserPage,
  workshopTodoBrowserPageLogLine
} from '@/application/services/workshop/todoBrowser/WorkshopTodoBrowserPage';
import type { WorkshopTodoPage } from '@messages';

/** The store's two read-only calls this pager makes. */
export interface WorkshopTodoBrowserCorpus {
  listPage(request: WorkshopSessionPageRequest, signal?: AbortSignal): Promise<WorkshopSessionPage>;
  readPagedSession(cursor: string, sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined>;
}

/** The coordinator's part: which room is open, whether the workspace holds, and who owns a named session. */
export interface WorkshopTodoBrowserRoom {
  recallScope(): WorkshopSessionRecallScope;
  openRoomIdentity(): { sessionId: string; namedSessionId?: string };
  isNamedSessionOwnedElsewhere(sessionId: string): boolean;
}

export type WorkshopTodoBrowserUnavailableReason = Extract<WorkshopSessionRecallScope, { available: false }>['reason'];

export type WorkshopTodoBrowserPageResult =
  | { readonly kind: 'page'; readonly page: WorkshopTodoPage }
  | { readonly kind: 'walk-expired' }
  | { readonly kind: 'unavailable'; readonly reason: WorkshopTodoBrowserUnavailableReason };

const LOG = '[WorkshopTodoBrowser]';

export class WorkshopTodoBrowserPager {
  private readonly walks = new WorkshopRecallBookmarkWalks();

  constructor(
    private readonly corpus: WorkshopTodoBrowserCorpus,
    private readonly room: WorkshopTodoBrowserRoom,
    private readonly outputChannel: LogSink
  ) {}

  async page(request: { after?: string }, signal?: AbortSignal): Promise<WorkshopTodoBrowserPageResult> {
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
        const error = new Error('The to-dos page was cancelled.');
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
    const read = await readWorkshopTodoBrowserPage({
      page: listed,
      openRoomIds,
      priorIds: walk.seen,
      openInTab: (sessionId) => this.room.isNamedSessionOwnedElsewhere(sessionId),
      read: (cursor, sessionId) => this.corpus.readPagedSession(cursor, sessionId),
      throwIfAborted
    });
    throwIfAborted();
    const after = this.room.recallScope();
    if (!after.available || after.liveSessionId !== before.liveSessionId) {
      this.outputChannel.appendLine(`${LOG} todo-page discarded: the recall scope changed`);
      return { kind: 'unavailable', reason: after.available ? 'not-ready' : after.reason };
    }
    this.walks.remember(walk.walkId, read.metSessionIds);
    this.outputChannel.appendLine(`${LOG} ${workshopTodoBrowserPageLogLine(read)}`);
    const { metSessionIds: _met, ...page } = read;
    return {
      kind: 'page',
      page: page.next === undefined ? page : { ...page, next: WorkshopRecallBookmarkWalks.cursor(walk.walkId, page.next) }
    };
  }
}
