/**
 * How a session-recall request reads before it runs: the live status line
 * and ticker, the log line's input, the summary a refused or failed call
 * records in the thread, and the advice a refused read ends with. A request
 * has passed the codec, so every field is bounded; titles are known only
 * after a read and are never here.
 */

import { isWorkshopOpenTabId } from '@shared/utils/workshopOpenTabRef';
import { workshopReaction } from '@shared/constants/workshopReactions';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import {
  formatWorkshopRecallBookmarkRef,
  type WorkshopTranscriptRecallRequest
} from '@shared/types/workshopCapabilities';
import { formatWorkshopRecallTurnRanges } from '@/application/services/workshop/recall/WorkshopRecallReadWindow';
import { recallCount, recallQuoted } from '@/application/services/workshop/recall/WorkshopRecallCopy';

/** "Jill is reading 3 saved sessions…" */
export function workshopTranscriptRecallStatusMessage(request: WorkshopTranscriptRecallRequest, speaker: string): string {
  switch (request.capability) {
    case 'transcript.catalog':
      return `${speaker} is listing saved Workshop sessions…`;
    case 'transcript.search':
      return `${speaker} is searching ${request.scope === 'all' ? 'this conversation and saved Workshop sessions' :
        request.scope === 'current' ? 'this conversation' : 'saved Workshop sessions'} for ${recallQuoted(request.query)}…`;
    case 'transcript.read':
      return `${speaker} is reading ${workshopRecallNamedSessions(request.sessions)}…`;
    case 'transcript.todos':
      return `${speaker} is checking to-dos in saved Workshop sessions…`;
    case 'transcript.bookmarks':
      return request.bookmark
        ? `${speaker} is reading a bookmarked message…`
        : `${speaker} is checking the writer's bookmarks…`;
    case 'transcript.reactions':
      return `${speaker} is checking reactions…`;
    case 'transcript.tabs':
      return `${speaker} is checking the open Workshop tabs…`;
    default:
      return assertNever(request);
  }
}

export function workshopTranscriptRecallStatusTicker(request: WorkshopTranscriptRecallRequest): string {
  switch (request.capability) {
    case 'transcript.catalog':
      return 'Recall · catalog';
    case 'transcript.search':
      return 'Recall · search';
    case 'transcript.read':
      return `Recall · ${recallCount(request.sessions.length, request.sessions.every(isTab) ? 'open tab' : 'session')}`;
    case 'transcript.todos':
      return `Recall · ${request.status ?? 'open'} to-dos`;
    case 'transcript.bookmarks':
      return request.bookmark ? 'Recall · one bookmark' : `Recall · bookmarks (${request.scope ?? 'all'})`;
    case 'transcript.reactions':
      return `Recall · reactions (${request.scope ?? 'all'})`;
    case 'transcript.tabs':
      return 'Recall · open tabs';
    default:
      return assertNever(request);
  }
}

/** Diagnostics count search input. The query and snippets can contain the writer’s words. */
export function workshopTranscriptRecallRequestLogSummary(request: WorkshopTranscriptRecallRequest): string {
  switch (request.capability) {
    case 'transcript.catalog':
      return `persona=${request.personaId ?? 'any'}; matchChars=${request.match?.length ?? 0}`;
    case 'transcript.search':
      return `scope=${request.scope ?? 'saved'}; page=${request.page ?? 1}; queryChars=${request.query.length}; matchChars=${request.match?.length ?? 0}; session=${request.sessionId ?? 'any'}; persona=${request.personaId ?? 'any'}`;
    case 'transcript.read':
      // Ids as the persona wrote them, so a live pass can tell a garbled id from a shortened one (U2).
      return `sessions=${request.sessions.length}; ids=${request.sessions.map(({ sessionId }) => sessionId).join(',')}; ` +
        `ranges=${request.sessions.reduce((total, session) => total + (session.turns?.length ?? 0), 0)}; ` +
        `${request.last === undefined ? '' : `last=${request.last}; `}detail=${request.detail ?? 'default'}`;
    case 'transcript.todos':
      return `status=${request.status ?? 'open'}; recent=${request.recent ?? 'default'}; ` +
        `namedSessions=${request.sessionId ? 1 : 0}; source=${request.source ?? 'any'}; ` +
        `persona=${request.personaId ?? 'any'}; matchChars=${request.match?.length ?? 0}`;
    case 'transcript.bookmarks':
      // A ref is ids only; a query is counted, never quoted: it may echo the writer's words.
      return request.bookmark
        ? `bookmark=${formatWorkshopRecallBookmarkRef(request.bookmark)}; from=${request.from ?? 0}`
        : `scope=${request.scope ?? 'all'}; recent=${request.recent ?? 'default'}; ` +
          `sessions=${request.sessionIds?.length ?? 0}; persona=${request.personaId ?? 'any'}; ` +
          `matchChars=${request.match?.length ?? 0}; queryChars=${request.query?.length ?? 0}; ` +
          `speaker=${request.speaker ?? 'any'}; since=${request.since ?? 'any'}; until=${request.until ?? 'any'}`;
    case 'transcript.reactions':
      // Registry ids only: a model's words never reach the log.
      return `scope=${request.scope ?? 'all'}; reactions=${request.reactions?.join(',') ?? 'any'}; ` +
        `by=${request.by ?? 'anyone'}; start=${request.start ?? 1}`;
    case 'transcript.tabs':
      return 'tabs';
    default:
      return assertNever(request);
  }
}

/**
 * What the thread names the call by when it has nothing better: a refusal,
 * a failure, or a cancellation. A completed call names what it found.
 */
export function workshopTranscriptRecallRequestSummary(request: WorkshopTranscriptRecallRequest): string {
  switch (request.capability) {
    case 'transcript.catalog':
      return [
        request.match ? `sessions matching ${recallQuoted(request.match)}` : 'saved-session catalog',
        ...(request.personaId ? [`with ${workshopPersonaLabel(request.personaId)}`] : [])
      ].join(' ');
    case 'transcript.search':
      if (request.scope === 'current' || request.scope === 'all') {
        return `${recallQuoted(request.query)} in ${request.scope === 'current' ? 'this conversation' : 'this conversation and saved sessions'}`;
      }
      return `${recallQuoted(request.query)}${request.sessionId ? ' in one session' : ''}`;
    case 'transcript.read': {
      const [first] = request.sessions;
      return request.sessions.length === 1
        ? `${workshopRecallNamedSessions(request.sessions)}${workshopRecallAskedTurns(first.turns, request.last)}`
        : `${workshopRecallNamedSessions(request.sessions)}${workshopRecallAskedTurns(undefined, request.last)}`;
    }
    case 'transcript.todos':
      return [
        `${request.status ?? 'open'} to-dos`,
        ...(request.match ? [`in sessions matching ${recallQuoted(request.match)}`] : []),
        ...(request.recent !== undefined ? [`from the ${recallCount(request.recent, 'latest session')}`] : []),
        ...(request.sessionId ? ['from one session'] : [])
      ].join(' ');
    case 'transcript.bookmarks':
      if (request.bookmark) {
        return `a bookmarked message${request.bookmark.source === 'current' ? ' in this conversation' : ''}` +
          `${request.from ? ` · from character ${request.from.toLocaleString('en-US')}` : ''}`;
      }
      return [
        request.scope === 'current' ? 'bookmarks in this conversation' : request.scope === 'saved' ? 'bookmarks in saved sessions' : 'bookmarks',
        ...(request.query !== undefined ? [`matching ${recallQuoted(request.query)}`] : []),
        ...(request.match ? [`in sessions matching ${recallQuoted(request.match)}`] : []),
        ...(request.recent !== undefined ? [`from the ${recallCount(request.recent, 'latest session')}`] : []),
        ...(request.sessionIds ? [`from ${recallCount(request.sessionIds.length, 'named session')}`] : [])
      ].join(' ');
    case 'transcript.reactions':
      return [
        request.scope === 'current' ? 'reactions in this conversation' : request.scope === 'saved' ? 'reactions in saved sessions' : 'reactions',
        ...(request.reactions ? [`(${request.reactions.map((id) => workshopReaction(id).label).join(', ')})`] : []),
        ...(request.by === 'writer' ? ['by the writer'] : request.by === 'persona' ? ['by personas'] : []),
        ...(request.start !== undefined && request.start > 1 ? [`· from message ${request.start}`] : [])
      ].join(' ');
    case 'transcript.tabs':
      return 'open Workshop tabs';
    default:
      return assertNever(request);
  }
}

const isTab = ({ sessionId }: { readonly sessionId: string }): boolean => isWorkshopOpenTabId(sessionId);

/** "saved session", "open tab", or "conversation" for a mix. */
export function workshopRecallReadUnit(sessions: readonly { readonly sessionId: string }[]): string {
  const tabs = sessions.filter(isTab).length;
  return tabs === 0 ? 'saved session' : tabs === sessions.length ? 'open tab' : 'conversation';
}

/** What a read names, before any title is known: "a saved session", "2 open tabs". */
export function workshopRecallNamedSessions(sessions: readonly { readonly sessionId: string }[]): string {
  const unit = workshopRecallReadUnit(sessions);
  return sessions.length === 1 ? `${unit === 'open tab' ? 'an' : 'a'} ${unit}` : recallCount(sessions.length, unit);
}

/** " · turns 38-46", " · last 6 messages", or nothing for a whole session. */
export function workshopRecallAskedTurns(
  turns: readonly { readonly from: number; readonly to: number }[] | undefined, last: number | undefined
): string {
  return turns ? ` · turns ${formatWorkshopRecallTurnRanges(turns)}` : last === undefined ? '' : ` · last ${recallCount(last, 'message')}`;
}

/**
 * How a refused read ends: answer from what the turn holds, then tell the
 * writer what is left, so a bounded answer never passes for a complete one.
 * Only a turn's total promises room next turn; the window may not.
 */
export function workshopTranscriptRecallRefusedReadAdvice(named: number, left: 'next-turn' | 'unread'): string {
  const tell = left === 'next-turn'
    ? 'tell the writer which sessions and turns are left for your next turn'
    : 'tell the writer which sessions and turns you could not read';
  return named > 1
    ? `Read fewer sessions at once, or answer from what you have and ${tell}.`
    : `Answer from what you have, and ${tell}.`;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled session-recall request: ${JSON.stringify(value)}`);
}
