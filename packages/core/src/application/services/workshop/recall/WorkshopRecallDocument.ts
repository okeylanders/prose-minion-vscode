/**
 * A saved Workshop session as session recall sees it (ADR 2026-10-05 §3).
 *
 * The header is session metadata a reader may see: title, dates, host,
 * participants, scope, the excerpt LABEL, and context-attachment LABELS.
 * It never carries the summary `preview`, which can be a capability
 * artifact's evidence body (runway F6), nor `excerptIdentity`.
 *
 * Entries are the visible transcript projection, turn by turn, each tagged
 * with its 1-based ledger position ("turn N"). Positions skip where the
 * projection omits a turn, so they survive projection-rule changes. A
 * position is a per-read address; the turn id is the durable identity.
 *
 * To-dos are the writer's list (D5): what the sidebar shows, each with its
 * source turn's position and its staleness against the session's final
 * excerpt version. A finding's key and original text, and a writer edit's
 * original wording, are never copied in.
 *
 * Bookmarks are the writer's (ADR 2026-11-05 D5), copied field by field
 * with their turn's position, their label as the thread shows it, and who
 * said the turn (WorkshopRecallBookmarks). A read marks the turns they
 * name; `transcript.bookmarks` lists them.
 *
 * Pure: the caller supplies an already-decoded session.
 */

import { workshopRecallReactedMessages, type WorkshopRecallReactedMessage } from '@/application/services/workshop/recall/WorkshopRecallReactions';
import { normalizeWorkshopText as normalizeWorkshopRecallText } from '@/application/services/workshop/WorkshopTextSearch';
export { normalizeWorkshopText as normalizeWorkshopRecallText, workshopWords as workshopRecallWords, type WorkshopWord as WorkshopRecallWord } from '@/application/services/workshop/WorkshopTextSearch';
import { isWorkshopBookmarkableTurn } from '@shared/constants/workshopBookmarks';
import type {
  WorkshopPersonaId,
  WorkshopSessionScope,
  WorkshopTodoPriority,
  WorkshopTodoStatus,
  WorkshopToolId,
  WorkshopTurn
} from '@messages';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopStoredTodoItemV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  projectWorkshopTranscriptTurn,
  WorkshopTranscriptEntry
} from '@/application/services/workshop/transcript/WorkshopTranscript';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import {
  WorkshopRecallBookmark,
  workshopRecallBookmarks
} from '@/application/services/workshop/recall/WorkshopRecallBookmarks';

export interface WorkshopRecallHeader {
  readonly sessionId: string;
  readonly title: string;
  /** When the session was last saved: `savedAt`, else its last activity. */
  readonly savedAt: string;
  readonly startedAt: string;
  /** The session's own IANA timezone; day headers and times use it. */
  readonly timezone: string;
  readonly hostPersonaId: WorkshopPersonaId;
  readonly host: string;
  readonly participantPersonaIds: readonly WorkshopPersonaId[];
  readonly participants: readonly string[];
  /** Absent on sessions saved before scope existed. */
  readonly scope?: WorkshopSessionScope;
  readonly excerptLabel?: string;
  /** Labels only: attachment bodies never leave the session. */
  readonly contextLabels: readonly string[];
  /** Topics discussed (ADR 2026-12-04 D6), searched as a session label. */
  readonly topics?: string;
  /** Ledger length: the last position "turn N" can name. */
  readonly turnCount: number;
  /** The excerpt version the session ended on; a to-do promoted on another is stale. */
  readonly excerptVersion: number;
  /** Open to-dos, stale ones included (D7), unlike the sidebar's count. */
  readonly openTodos: number;
  readonly completedTodos: number;
  /** Set when the record is an open tab's, read from its room and never its file (amendment 2026-12-29 T3). */
  readonly openTab?: WorkshopRecallOpenTabFacts;
}

/** What only an open tab has to say. `sessionId` and `title` are then the tab's id and the name it shows. */
export interface WorkshopRecallOpenTabFacts {
  readonly saved: boolean;
  /** A reply is still being written there; none of its text is in the record. */
  readonly replying: boolean;
  /** Epoch ms of the last message; absent before the first. */
  readonly lastMessageAt?: number;
}

export interface WorkshopRecallEntry {
  /** 1-based ledger position. */
  readonly position: number;
  readonly turnId: string;
  readonly entry: WorkshopTranscriptEntry;
  /**
   * Whether the original turn is one a bookmark may mark
   * (`isWorkshopBookmarkableTurn`, the bubbles' rule), read from the turn,
   * never the projection: a capability card projects as an event and is
   * bookmarkable (PR #219 F-01).
   */
  readonly bookmarkable: boolean;
  /** Normalized words of the entry's visible text (and a tool reply's speaker), one space apart. */
  readonly searchText: string;
}

/** Where a to-do came from: the participant, never the finding itself (D5). */
export type WorkshopRecallTodoSource =
  | { readonly kind: 'tool_report'; readonly label: string; readonly toolId: WorkshopToolId }
  | {
      readonly kind: 'host_turn';
      readonly label: string;
      readonly personaId: WorkshopPersonaId;
      /** The host proposed it while synthesizing a tool report. */
      readonly reportDerived: boolean;
    }
  | { readonly kind: 'guest_turn'; readonly label: string; readonly personaId: WorkshopPersonaId };

/** One item of the writer's to-do list, as the sidebar holds it, plus what recall derives. */
export interface WorkshopRecallTodo {
  readonly id: string;
  /** The writer's current wording. */
  readonly text: string;
  readonly status: WorkshopTodoStatus;
  readonly priority?: WorkshopTodoPriority;
  readonly source: WorkshopRecallTodoSource;
  /** The turn it was promoted from. */
  readonly turnId: string;
  /**
   * That turn's 1-based ledger position ("turn N"). The codec refuses a
   * to-do whose turn is gone, so this is absent only for a session that
   * never passed it.
   */
  readonly position?: number;
  /** The excerpt version it was promoted on. */
  readonly excerptVersion: number;
  /** Promoted on another excerpt version than the session ended on (WorkshopTodoLedger's rule). */
  readonly stale: boolean;
  /** Epoch ms. */
  readonly createdAt: number;
  /** Who closed it, when a persona did (ADR 2026-11-19 D9): the persona and the room's name, never the note. */
  readonly closedBy?: { readonly personaLabel: string; readonly sessionTitle: string };
}

/** What a read needs of a record: a saved session's document, or an open tab's. */
export type WorkshopRecallReadable = Pick<WorkshopRecallDocument, 'header' | 'entries' | 'bookmarks'>;

export interface WorkshopRecallDocument {
  readonly header: WorkshopRecallHeader;
  /** The session version this document was built from (cache validation). */
  readonly updatedAt: string;
  readonly entries: readonly WorkshopRecallEntry[];
  /** The writer's to-do list, in the session's own order. */
  readonly todos: readonly WorkshopRecallTodo[];
  /** The writer's bookmarks, in thread order. */
  readonly bookmarks: readonly WorkshopRecallBookmark[];
  /** Reacted messages, one per message or part, in thread order (ADR 2026-12-04 D11). */
  readonly reactions: readonly WorkshopRecallReactedMessage[];
  /**
   * An upper bound on the text this document retains, in UTF-16 code units
   * (cache bounding): every string it holds, citation URLs and labels
   * included, not only the text search reads.
   */
  readonly characters: number;
}

export function buildWorkshopRecallDocument(
  session: WorkshopPersistedSessionV2
): WorkshopRecallDocument {
  const header = buildHeader(session);
  const entries = workshopRecallEntries(session.workshop.turns);
  const positions = new Map(session.workshop.turns.map((turn, index) => [turn.id, index + 1]));
  const todos = session.workshop.todos.map((todo) => recallTodo(todo, positions, header.excerptVersion));
  const bookmarks = workshopRecallBookmarks(session.workshop.turns, session.workshop.bookmarks ?? []);
  const reactions = workshopRecallReactedMessages(
    session.workshop.turns, session.workshop.reactions ?? [], session.workshop.participants.host.personaId
  );
  // Serializing counts every retained string, including fields added later;
  // its quotes and keys only make the bound more conservative.
  const characters = JSON.stringify({ header, entries, todos, bookmarks, reactions }).length;
  return { header, updatedAt: session.updatedAt, entries, todos, bookmarks, reactions, characters };
}

/** A ledger's visible entries, each at its 1-based position: a saved session's and an open tab's alike. */
export function workshopRecallEntries(turns: readonly WorkshopTurn[]): WorkshopRecallEntry[] {
  return turns.flatMap((turn, index) => {
    const entry = projectWorkshopTranscriptTurn(turn);
    return entry
      ? [{
          position: index + 1, turnId: turn.id, entry, bookmarkable: isWorkshopBookmarkableTurn(turn),
          searchText: normalizeWorkshopRecallText(searchableText(entry))
        }]
      : [];
  });
}

/** Copies only what the writer sees in the sidebar, field by field (D5). */
function recallTodo(
  todo: WorkshopStoredTodoItemV1,
  positions: ReadonlyMap<string, number>,
  finalExcerptVersion: number
): WorkshopRecallTodo {
  const position = positions.get(todo.source.turnId);
  return {
    id: todo.id,
    text: todo.text,
    status: todo.status,
    ...(todo.priority ? { priority: todo.priority } : {}),
    source: recallTodoSource(todo.source),
    turnId: todo.source.turnId,
    ...(position !== undefined ? { position } : {}),
    excerptVersion: todo.source.excerptVersion,
    stale: todo.source.excerptVersion !== finalExcerptVersion,
    createdAt: todo.createdAt,
    ...(todo.closedBy ? { closedBy: { personaLabel: todo.closedBy.personaLabel, sessionTitle: todo.closedBy.sessionTitle } } : {})
  };
}

function recallTodoSource(source: WorkshopStoredTodoItemV1['source']): WorkshopRecallTodoSource {
  switch (source.kind) {
    case 'tool_report':
      return { kind: source.kind, label: source.participantLabel, toolId: source.toolId };
    case 'host_turn':
      return {
        kind: source.kind,
        label: source.participantLabel,
        personaId: source.personaId,
        reportDerived: source.upstreamReportTurnId !== undefined
      };
    case 'guest_turn':
      return { kind: source.kind, label: source.participantLabel, personaId: source.personaId };
    default:
      return assertNever(source);
  }
}

/**
 * The visible text search covers: what the thread shows, labels included,
 * without rendering chrome. Snippets are cut from this same string.
 */
export function workshopRecallEntryText(entry: WorkshopTranscriptEntry): string {
  switch (entry.kind) {
    case 'writer':
      return [
        entry.content,
        ...entry.attachmentLabels,
        ...(entry.widget ? [`${entry.widget.label} ${entry.widget.detail}`] : [])
      ].filter((part) => part.trim().length > 0).join('\n');
    case 'reply':
      return [entry.content, ...entry.sources.map((source) => source.label)].join('\n');
    case 'event':
      return entry.text;
    default:
      return assertNever(entry);
  }
}

/**
 * What search indexes: the visible text, plus a tool reply's speaker. A tool
 * report seldom names its own tool, so without it "cliche" finds only the
 * run's event line. Persona names stay out: they would match every reply a
 * persona wrote and flood any-term results. Snippets still come from the
 * visible text alone, so the speaker is never shown twice.
 */
function searchableText(entry: WorkshopTranscriptEntry): string {
  const text = workshopRecallEntryText(entry);
  return entry.kind === 'reply' && entry.participant === 'tool' ? `${entry.speaker}\n${text}` : text;
}

function buildHeader(session: WorkshopPersistedSessionV2): WorkshopRecallHeader {
  const { summary, workshop } = session;
  const scope = workshop.scope !== undefined ? workshop.scope : summary.scope;
  const participantPersonaIds = [...new Set(summary.participantPersonaIds)];
  return {
    sessionId: session.sessionId,
    title: session.title,
    savedAt: session.savedAt ?? session.updatedAt,
    startedAt: session.temporal.startedAt,
    timezone: session.temporal.timezone,
    hostPersonaId: summary.hostPersonaId,
    host: workshopPersonaLabel(summary.hostPersonaId),
    // A saved file may repeat a participant; the codec accepts that (PR 126 re-review F-01).
    participantPersonaIds,
    participants: participantPersonaIds.map(workshopPersonaLabel),
    ...(scope !== undefined ? { scope } : {}),
    ...(summary.excerptLabel ? { excerptLabel: summary.excerptLabel } : {}),
    contextLabels: workshop.contextAttachments.map((attachment) => attachment.label),
    ...(session.description ? { topics: session.description.topics.text } : {}),
    turnCount: workshop.turns.length,
    excerptVersion: workshop.revisions.excerpt,
    openTodos: workshop.todos.filter((todo) => todo.status === 'open').length,
    completedTodos: workshop.todos.filter((todo) => todo.status === 'completed').length
  };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled session-recall value: ${JSON.stringify(value)}`);
}
