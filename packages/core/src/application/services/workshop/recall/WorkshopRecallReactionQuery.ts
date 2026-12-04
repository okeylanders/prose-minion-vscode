/**
 * `transcript.reactions` over one opened corpus (ADR 2026-12-04 D11): the
 * service opens the scope and hands over its listing and reads; this module
 * decides what the call shows.
 *
 * - **Sources.** `<scope>` picks the open room, saved sessions, or both, the
 *   open room first. The open room comes only through its read-only port,
 *   filtered there by what the reader could see; saved sessions are the
 *   newest `reactionSessions`, read within `readSourceBytes`.
 * - **Filters act on one reaction:** a message shows when one of its
 *   reactions is a `<reaction>` named (or any, when none is) by whom `<by>`
 *   asks (or anyone).
 * - **Pages** by the shared rule, `reactionRows` a page, the open room's rows
 *   first, then each saved session's, newest session first, thread order
 *   within each.
 * - **Publication.** A page holding an open-room row the whole room could not
 *   see is stamped withheld, with the turn ids; rows are never filtered to
 *   make it publishable.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import type {
  WorkshopCapabilityPrincipal,
  WorkshopRecallBookmarkScope,
  WorkshopRecallReactorFilter,
  WorkshopTranscriptReactionsRequest
} from '@shared/types/workshopCapabilities';
import { workshopCapabilityPageOf } from '@/application/services/workshop/WorkshopCapabilityPaging';
import type { WorkshopRecallHeader } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import type { WorkshopRecallLoadedDocuments } from '@/application/services/workshop/recall/WorkshopRecallDocumentLoader';
import type { WorkshopLiveRoomReactions } from '@/application/services/workshop/recall/WorkshopLiveRoomReactions';
import type { WorkshopRecallReactedMessage } from '@/application/services/workshop/recall/WorkshopRecallReactions';
import type { WorkshopRecallSessionSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';

/** What the service hands over: one opened scope's listing, reads, and the open room. */
export interface WorkshopRecallReactionCorpus {
  readonly liveSessionId: string;
  /** Recallable saved sessions, newest first, the open room excluded. */
  readonly sessions: readonly WorkshopRecallSessionSummary[];
  readonly listingTruncated: boolean;
  load(sessions: readonly WorkshopRecallSessionSummary[]): Promise<WorkshopRecallLoadedDocuments>;
  /** Absent where the host wired no open room. */
  readonly liveRoom?: WorkshopLiveRoomReactions;
  readonly reader?: WorkshopCapabilityPrincipal;
}

export type WorkshopRecallReactionSource =
  | { readonly kind: 'current'; readonly liveSessionId: string; readonly timezone: string }
  | { readonly kind: 'saved'; readonly header: WorkshopRecallHeader };

export interface WorkshopRecallReactionRow {
  readonly source: WorkshopRecallReactionSource;
  readonly message: WorkshopRecallReactedMessage;
  /** `current@{liveSessionId}/{turnId}` or `{sessionId}/{turnId}`: the turn, never a part. */
  readonly ref: string;
  /** The open room's rows only: whether every participant could see the turn. */
  readonly roomVisible?: boolean;
}

export interface WorkshopRecallReactionsListed {
  readonly available: true;
  readonly outcome: 'reactions';
  readonly scope: WorkshopRecallBookmarkScope;
  readonly reactions?: readonly WorkshopReactionId[];
  readonly by?: WorkshopRecallReactorFilter;
  readonly page: number;
  readonly pages: number;
  readonly pastEnd: boolean;
  /** Present exactly when a later page exists. */
  readonly nextPage?: number;
  /** This page's rows, in order. */
  readonly rows: readonly WorkshopRecallReactionRow[];
  /** Every matching row across pages. */
  readonly total: number;
  readonly bounds: {
    readonly openRoom: 'read' | 'not-asked' | 'unavailable';
    readonly corpusSessions: number;
    readonly sessionsScanned: number;
    readonly notScannedBySessionLimit: number;
    readonly notScannedByByteBudget: number;
    readonly listingTruncated: boolean;
    /** Reacted messages read before the filters. */
    readonly seen: number;
  };
  readonly withheld?: { readonly reason: 'open-room-private-turn'; readonly turnIds: readonly string[] };
}

export async function listWorkshopRecallReactions(
  corpus: WorkshopRecallReactionCorpus,
  request: Omit<WorkshopTranscriptReactionsRequest, 'capability'>
): Promise<WorkshopRecallReactionsListed> {
  const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
  const scope = request.scope ?? 'all';
  const all: WorkshopRecallReactionRow[] = [];
  let openRoom: WorkshopRecallReactionsListed['bounds']['openRoom'] = 'not-asked';
  if (scope !== 'saved') {
    const live = corpus.liveRoom?.readLiveRoomReactions(corpus.reader);
    openRoom = live ? 'read' : 'unavailable';
    for (const row of live?.messages ?? []) {
      const { roomVisible, ...message } = row;
      all.push({ source: { kind: 'current', liveSessionId: corpus.liveSessionId, timezone: live!.timezone }, message, ref: `current@${corpus.liveSessionId}/${row.turnId}`, roomVisible });
    }
  }
  const candidates = scope === 'current' ? [] : corpus.sessions;
  const scanned = candidates.slice(0, budgets.reactionSessions);
  const loaded = scanned.length > 0 ? await corpus.load(scanned) : undefined;
  for (const document of loaded?.documents ?? []) {
    for (const message of document.reactions) {
      all.push({ source: { kind: 'saved', header: document.header }, message, ref: `${document.header.sessionId}/${message.turnId}` });
    }
  }
  const matching = all.filter((row) => matchesWorkshopRecallReactions(row.message, request.reactions, request.by));
  const page = request.page ?? 1;
  const slice = workshopCapabilityPageOf(matching.length, budgets.reactionRows, page);
  const rows = matching.slice(slice.start, slice.end);
  const hidden = rows.filter((row) => row.roomVisible === false).map((row) => row.message.turnId);
  return {
    available: true,
    outcome: 'reactions',
    scope,
    ...(request.reactions ? { reactions: request.reactions } : {}),
    ...(request.by ? { by: request.by } : {}),
    page,
    pages: slice.pages,
    pastEnd: slice.pastEnd,
    ...(slice.next !== undefined ? { nextPage: slice.next } : {}),
    rows,
    total: matching.length,
    bounds: {
      openRoom,
      corpusSessions: candidates.length,
      sessionsScanned: loaded?.documents.length ?? 0,
      notScannedBySessionLimit: candidates.length - scanned.length,
      notScannedByByteBudget: loaded?.notReadByByteBudget ?? 0,
      listingTruncated: scope !== 'current' && corpus.listingTruncated,
      seen: all.length
    },
    ...(hidden.length > 0 ? { withheld: { reason: 'open-room-private-turn' as const, turnIds: [...new Set(hidden)] } } : {})
  };
}

/** One reaction both named (or any) and by whom asked (or anyone). */
export function matchesWorkshopRecallReactions(
  message: WorkshopRecallReactedMessage,
  reactions: readonly WorkshopReactionId[] | undefined,
  by: WorkshopRecallReactorFilter | undefined
): boolean {
  return message.reactions.some((reaction) =>
    (reactions === undefined || reactions.includes(reaction.reaction)) &&
    (by === undefined || (by === 'writer') === (reaction.by.kind === 'writer')));
}

/** Counts and ids only, never a message's text or a title. */
export function workshopRecallReactionsLogLine(result: WorkshopRecallReactionsListed): string {
  const { bounds } = result;
  return `reactions scope=${result.scope} page=${result.page}/${result.pages} shown=${result.rows.length} total=${result.total} ` +
    `seen=${bounds.seen} openRoom=${bounds.openRoom} sessions=${bounds.sessionsScanned}/${bounds.corpusSessions}` +
    (result.withheld ? ` withheld=${result.withheld.turnIds.length}` : '');
}
