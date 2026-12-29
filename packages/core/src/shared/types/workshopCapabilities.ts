import { type WorkshopResultSection } from '@shared/constants/workshopResultSections';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { InferenceCallEvidence } from './messages/inferenceContext';
import type { TokenUsage } from './messages/tokenUsage';
import type {
  ConfiguredResourceRef,
  WorkshopPersonaId,
  WorkshopTodoStatus,
  WorkshopToolId
} from '@messages';
import type { ContextPathGroup } from './context';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { ProjectMemoryKind } from './projectMemory';
import type { WorkshopCadenceView } from './workshopCadence';
export { workshopCadenceSentenceSelectionFault, type WorkshopCadenceView } from './workshopCadence';

export const WORKSHOP_MEASURE_OPERATIONS = [
  'measure.stats', 'measure.flags', 'measure.frequency', 'measure.search', 'measure.cadence'
] as const;

export type WorkshopMeasureOperation = typeof WORKSHOP_MEASURE_OPERATIONS[number];

/**
 * The closed operation list. The union, the persisted codec's allowlist, and
 * every exhaustive switch derive from it, so adding an operation here is the
 * one edit that widens all of them (and forgetting a switch case fails to
 * compile instead of failing a writer's save).
 */
export const WORKSHOP_CAPABILITY_OPERATIONS = [
  'dictionary.lookup',
  'dictionary.full-entry',
  'dictionary.history',
  'dictionary.entry',
  'reports.catalog',
  'reports.read',
  'analysis.run',
  'resource.catalog',
  'resource.search',
  'resource.read',
  'transcript.catalog',
  'transcript.search',
  'transcript.read',
  'transcript.todos',
  'transcript.bookmarks',
  // ADR 2026-12-04 D11: reacted messages, the one door to reactions.
  'transcript.reactions',
  // ADR 2026-10-05, amendment 2026-12-29: this window's open Workshop tabs.
  'transcript.tabs',
  'memory.catalog',
  'memory.search',
  'memory.read',
  // ADR 2026-11-17 D16: the writer's lens library, read-only.
  'lens.catalog',
  'lens.read',
  'help.search',
  'help.read',
  // ADR 2026-11-19 D11: a file's git history, read-only.
  'history.log',
  'history.diff',
  // ADR 2026-11-19 D26: the project's context paths, read-only.
  'locations.current',
  'locations.folders',
  'locations.check',
  'problems.read',
  ...WORKSHOP_MEASURE_OPERATIONS
] as const;

export type WorkshopCapabilityOperation = typeof WORKSHOP_CAPABILITY_OPERATIONS[number];

export const isWorkshopCapabilityOperation = (value: unknown): value is WorkshopCapabilityOperation =>
  typeof value === 'string' &&
  (WORKSHOP_CAPABILITY_OPERATIONS as readonly string[]).includes(value);

/**
 * A capability family owns its operations' writer-facing name, evidence
 * framing, and rejected-request handling. Every consumer switches on the
 * family exhaustively, so an operation without one fails to compile instead
 * of borrowing another family's name through an implicit "otherwise".
 */
export type WorkshopCapabilityFamily =
  | 'dictionary' | 'saved' | 'analysis' | 'resource' | 'transcript' | 'memory' | 'lens' | 'help' | 'history'
  | 'locations' | 'problems' | 'measure';

export function workshopCapabilityFamily(
  operation: WorkshopCapabilityOperation
): WorkshopCapabilityFamily {
  switch (operation) {
    case 'dictionary.lookup':
    case 'dictionary.full-entry':
      return 'dictionary';
    case 'reports.catalog':
    case 'reports.read':
    case 'dictionary.history':
    case 'dictionary.entry':
      return 'saved';
    case 'analysis.run':
      return 'analysis';
    case 'resource.catalog':
    case 'resource.search':
    case 'resource.read':
      return 'resource';
    case 'transcript.catalog':
    case 'transcript.search':
    case 'transcript.read':
    case 'transcript.todos':
    case 'transcript.bookmarks':
    case 'transcript.reactions':
    case 'transcript.tabs':
      return 'transcript';
    case 'memory.catalog':
    case 'memory.search':
    case 'memory.read':
      return 'memory';
    case 'lens.catalog':
    case 'lens.read':
      return 'lens';
    case 'help.search':
    case 'help.read':
      return 'help';
    case 'history.log':
    case 'history.diff':
      return 'history';
    case 'locations.current':
    case 'locations.folders':
    case 'locations.check':
      return 'locations';
    case 'problems.read':
      return 'problems';
    case 'measure.stats':
    case 'measure.flags':
    case 'measure.frequency':
    case 'measure.search':
    case 'measure.cadence':
      return 'measure';
    default: {
      const unhandled: never = operation;
      throw new Error(`Unhandled Workshop capability operation: ${String(unhandled)}`);
    }
  }
}

/**
 * How much of each turn a session-recall read shows (ADR 2026-10-05 D10).
 * `discussion` collapses each tool report to one line and keeps everything
 * else whole; `full` shows it all.
 */
export const WORKSHOP_RECALL_READ_DETAILS = ['full', 'discussion'] as const;
export type WorkshopRecallReadDetail = (typeof WORKSHOP_RECALL_READ_DETAILS)[number];

/** `<status>` on `transcript.todos` (D7). `open` includes stale to-dos, each marked. */
export type WorkshopRecallTodoStatusFilter = WorkshopTodoStatus | 'all';
export const WORKSHOP_RECALL_TODO_STATUS_FILTERS =
  ['open', 'completed', 'dismissed', 'all'] as const satisfies readonly WorkshopRecallTodoStatusFilter[];

/** `<source>` on `transcript.todos`: a tool id or a persona id. The two closed lists share no id. */
export type WorkshopRecallTodoSourceId = WorkshopToolId | WorkshopPersonaId;

/**
 * `<scope>` on transcript search and bookmark recall: the open room
 * only, saved sessions only, or both, the open room first.
 */
export const WORKSHOP_RECALL_BOOKMARK_SCOPES = ['current', 'saved', 'all'] as const;
export type WorkshopRecallBookmarkScope = (typeof WORKSHOP_RECALL_BOOKMARK_SCOPES)[number];

/**
 * `<speaker>` on `transcript.bookmarks`: who said the bookmarked turn. Tool
 * ids, persona ids and `writer` share no word.
 */
export type WorkshopRecallBookmarkSpeakerId = WorkshopToolId | WorkshopPersonaId | 'writer';

/**
 * A bookmark named with the session that holds it (ADR 2026-11-05 D2, PR
 * #214 F-07): bookmark ids are unique only within one session.
 * `current@{liveSessionId}/{bookmarkId}` names the open room, and only
 * while that room is open; `{sessionId}/{bookmarkId}` names a saved one.
 */
export type WorkshopRecallBookmarkRef =
  | { source: 'current'; liveSessionId: string; bookmarkId: string }
  | { source: 'saved'; sessionId: string; bookmarkId: string };

/** The ref as rows show it and `<bookmark>` takes it. */
export function formatWorkshopRecallBookmarkRef(ref: WorkshopRecallBookmarkRef): string {
  return ref.source === 'current'
    ? `current@${ref.liveSessionId}/${ref.bookmarkId}`
    : `${ref.sessionId}/${ref.bookmarkId}`;
}

/**
 * The metadata key a capability result carries when its body must never
 * be published to the room (ADR 2026-11-05 D7, PR #214 F-05). Its value is
 * the reason, by id; the room's audience policy reads it.
 */
export const WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD = 'publicationWithheld';

/** One visible open-room message actually shown in a transcript search result. */
export interface WorkshopLiveSearchHit {
  readonly ref: string;
  readonly turnId: string;
  readonly speaker: string;
  readonly timestamp: number;
  readonly snippet: string;
}

export function isWorkshopLiveSearchHit(value: unknown): value is WorkshopLiveSearchHit {
  if (!value || typeof value !== 'object') { return false; }
  const hit = value as Partial<WorkshopLiveSearchHit>;
  return typeof hit.ref === 'string' && typeof hit.turnId === 'string'
    && parseWorkshopCurrentTurnRef(hit.ref)?.turnId === hit.turnId
    && typeof hit.timestamp === 'number' && Number.isFinite(new Date(hit.timestamp).getTime())
    && typeof hit.speaker === 'string' && hit.speaker.length > 0 && hit.speaker.length <= 200
    && typeof hit.snippet === 'string' && hit.snippet.length > 0
    && hit.snippet.length <= PROMPT_BUDGETS.workshopTranscriptRecall.snippetCharacters;
}


export type WorkshopAnalysisInputMode = 'inherit' | 'prepend' | 'replace' | 'omit';

export interface WorkshopAnalysisInputSelection {
  mode: WorkshopAnalysisInputMode;
  text?: string;
}

export interface WorkshopAnalysisInputProvenance {
  mode: WorkshopAnalysisInputMode;
  material: string;
  chosenBy: string;
  words: number;
  truncation?: string;
}

/** One file a `resource.read` names: a configured group and a path in it (ADR 2026-11-14 D4). */
export interface WorkshopResourceReadFile {
  group: ContextPathGroup;
  path: string;
}

export type WorkshopSavedRequest =
  | { capability: 'reports.catalog'; group: ContextPathGroup; path?: string; versions?: 'all'; page?: number }
  | { capability: 'reports.read'; ids: string[] }
  | { capability: 'dictionary.history'; query?: string; file?: string; page?: number }
  | { capability: 'dictionary.entry'; ids: string[] };

export type WorkshopCapabilityRequest =
  | WorkshopSavedRequest
  | {
      capability: 'dictionary.lookup';
      word: string;
      context: string;
      purpose: string;
    }
  | {
      capability: 'dictionary.full-entry';
      word: string;
      context: string;
      purpose: string;
    }
  | {
      capability: 'analysis.run';
      toolId: WorkshopToolId;
      /** Any analysis tool may read this one configured file in place of the room's excerpt. */
      path?: ConfiguredResourceRef;
      excerpt: WorkshopAnalysisInputSelection;
      context: WorkshopAnalysisInputSelection;
    }
  | {
      capability: 'resource.catalog';
      group?: ContextPathGroup;
      /** From 1; absent means the first (ADR 2026-11-20 S46). */
      page?: number;
      /** Only beside `group`: the narrowing's patterns as split, every `<match>` joined (S46). */
      match?: string[];
    }
  | {
      capability: 'resource.search';
      page?: number;
      query: string;
      group?: ContextPathGroup;
    }
  | {
      capability: 'resource.read';
      /** One to `readPaths`, distinct by group and case-folded path, in the order asked. */
      files: WorkshopResourceReadFile[];
      /** Only beside exactly one file. */
      startLine?: number;
      endLine?: number;
      /** When present, prefix the delivered lines in every file with their source numbers. */
      lineNumbers?: true;
    }
  | WorkshopTranscriptRecallRequest
  | WorkshopProjectMemoryRequest
  | WorkshopLensRequest
  | WorkshopHelpRequest
  | WorkshopHistoryRequest
  | WorkshopLocationsRequest
  | WorkshopProblemsRequest
  | WorkshopMeasureRequest;

/** The only source references a persona can supply. The host owns their text. */
export type WorkshopMeasureScope =
  | { kind: 'excerpt' }
  | { kind: 'selectedText' }
  | { kind: 'group'; group: ContextPathGroup; match?: string[] }
  | { kind: 'file'; file: ConfiguredResourceRef };

export type WorkshopMeasureFirstRequest = { scopes: WorkshopMeasureScope[] } & (
  | { capability: 'measure.stats'; view?: 'summary' | 'sentences' }
  | { capability: 'measure.flags' | 'measure.frequency' }
  | { capability: 'measure.cadence'; view?: WorkshopCadenceView; sentences?: string[] }
  | { capability: 'measure.search'; targets: string[]; sections?: WorkshopResultSection[] }
);

export type WorkshopMeasureRequest =
  | WorkshopMeasureFirstRequest
  | { capability: WorkshopMeasureOperation; cursor: string };

/** One `<pattern group="…">` of `locations.check`, as the codec read it. */
export interface WorkshopLocationsCheckPattern {
  group: ContextPathGroup;
  pattern: string;
}

/**
 * The project's context paths, read-only (ADR 2026-11-19 D26): each group's
 * patterns now, the names-only folder scan a page at a time, and what
 * proposed patterns would match. None writes a setting.
 */
export type WorkshopLocationsRequest =
  | { capability: 'locations.current' }
  | { capability: 'locations.folders'; page?: number }
  | { capability: 'locations.check'; patterns: WorkshopLocationsCheckPattern[] };

/**
 * The file a `history.*` or `problems.read` call names: the room's excerpt
 * file (`<group>excerpt</group>` alone), or a configured file by group and
 * path, as `resource.read` names one. Never a free path.
 */
export type WorkshopCapabilityFileTarget =
  | { kind: 'excerpt' }
  | { kind: 'configured'; group: ContextPathGroup; path: string };

export type WorkshopHistoryFile = WorkshopCapabilityFileTarget;

export interface WorkshopProblemsRequest {
  capability: 'problems.read';
  file: WorkshopCapabilityFileTarget;
  /** First diagnostic to show, in snapshot order from 1. */
  start?: number;
}

/** `<to>` on `history.diff`: a commit, or the file as saved on disk. */
export type WorkshopHistoryDiffTarget =
  | { kind: 'commit'; commit: string }
  /** `fingerprint`: the saved text's mark when an earlier part was read (D13). */
  | { kind: 'current'; fingerprint?: string };

/**
 * A file's git history, read-only (ADR 2026-11-19 D11–D14), as the codec
 * validated it: commit ids have the form (7 to 40 hex, lower case), which
 * is all the codec can know. Whether one is in this file's history is the
 * host's question, asked of the log before anything reaches git.
 */
export type WorkshopHistoryRequest =
  | { capability: 'history.log'; file: WorkshopHistoryFile; page?: number }
  | {
      capability: 'history.diff';
      file: WorkshopHistoryFile;
      from: string;
      to: WorkshopHistoryDiffTarget;
      /** The first change to show, from 1; absent means 1. */
      startChange?: number;
    };

export type WorkshopHelpRequest =
  | { capability: 'help.search'; query: string }
  | { capability: 'help.read'; sections: readonly string[] };

/**
 * `<section>` on `lens.read` (ADR 2026-11-17 D18): the closed list, in the
 * order a whole lens is read. A section is the unit a read is fitted by.
 */
export const WORKSHOP_LENS_SECTIONS =
  ['logic', 'degrees', 'gradient', 'cliches', 'substitutions', 'metaphor', 'sample'] as const;
export type WorkshopLensSection = (typeof WORKSHOP_LENS_SECTIONS)[number];

/**
 * The lens library's read-only requests (ADR 2026-11-17 D17,
 * D18), as the codec validated them. Whether a slug names a lens is the
 * library's question, asked of its listing, never of a path.
 */
export type WorkshopLensRequest =
  | { capability: 'lens.catalog'; page?: number }
  | {
      capability: 'lens.read';
      /** One slug, lower case, within the lens slug's own bound. */
      lens: string;
      /** One to `readSections`, distinct, in the order asked; absent means every section. */
      sections?: WorkshopLensSection[];
    };

/**
 * `<status>` on `memory.search` (ADR 2026-11-04 D1): `active` by default;
 * superseded is derived (D4), never stored.
 */
export const WORKSHOP_MEMORY_SEARCH_STATUSES = ['active', 'superseded', 'archived', 'all'] as const;
export type WorkshopMemorySearchStatus = (typeof WORKSHOP_MEMORY_SEARCH_STATUSES)[number];

/**
 * Project memory's read-only requests (ADR 2026-11-04 D1), as the codec
 * validated them: every id has the `mem-` shape and every bound holds.
 * Whether an id names a memory is the library's question, asked of its
 * listing, never of a path.
 */
export type WorkshopProjectMemoryRequest =
  | { capability: 'memory.catalog'; kind?: ProjectMemoryKind; page?: number }
  | { capability: 'memory.search'; query: string; status?: WorkshopMemorySearchStatus }
  | {
      capability: 'memory.read';
      /** One to `readMemories`, distinct, in the order asked. */
      memories: string[];
    };

/** Inclusive, 1-based positions in a saved session's turn ledger: "turn N". */
export interface WorkshopTranscriptTurnRange {
  from: number;
  to: number;
}

/** One session a `transcript.read` names, with its own ranges; none means from turn 1. */
export interface WorkshopTranscriptReadSession {
  /** A saved session's id, or an open tab's (`tab@{session id}`; amendment 2026-12-29 T2). */
  sessionId: string;
  turns?: WorkshopTranscriptTurnRange[];
}

/** A saved session's place in a recall walk: last save, then id (ADR 2026-10-05, 2026-12-07 and 2026-12-09 amendments). */
export interface WorkshopRecallSessionKey {
  readonly time: number;
  readonly id: string;
}

/** A host-written keyset in a newest-first walk of saved sessions: search, catalog and to-dos share it. */
export interface WorkshopRecallSessionCursor {
  /** Preserve the title matching rule selected by the first listing. */
  readonly matchMode?: 'all-terms' | 'any-term';
  /** The newest save the first listing saw; later saves are disclosed, never walked. */
  readonly start: number;
  /** The last session a page covered. */
  readonly after: WorkshopRecallSessionKey;
}

export interface WorkshopTodoCursor extends WorkshopRecallSessionCursor {
  /** Oldest session admitted by the original recent filter. */
  readonly end?: WorkshopRecallSessionKey;
  /** Version and matching-item offset when the boundary session is unfinished. */
  readonly partial?: { readonly version: number; readonly offset: number };
}

/**
 * `transcript.todos` (D6). `<recent>` and `<session>` are exclusive, so the
 * type cannot hold both.
 */
export type WorkshopTranscriptTodosRequest = {
  cursor?: WorkshopTodoCursor;
  capability: 'transcript.todos';
  status?: WorkshopRecallTodoStatusFilter;
  match?: string;
  source?: WorkshopRecallTodoSourceId;
  personaId?: WorkshopPersonaId;
} & (
  | { recent?: number; sessionId?: undefined }
  | { sessionId: string; recent?: undefined }
);

/**
 * `transcript.bookmarks` (ADR 2026-11-05 D2): a list, or one bookmark's
 * message in windows. `<recent>` and `<session>` are exclusive, and with
 * `current` scope neither, nor `<match>` or `<persona>`, is allowed; the
 * codec refuses each, and the type holds what is left. Dates are
 * `YYYY-MM-DD` calendar days, `since` at most `until`.
 */
export type WorkshopTranscriptBookmarksRequest =
  | {
      capability: 'transcript.bookmarks';
      bookmark: WorkshopRecallBookmarkRef;
      /** A character offset in the bookmarked message. */
      from?: number;
    }
  | ({
      capability: 'transcript.bookmarks';
      bookmark?: undefined;
      scope?: WorkshopRecallBookmarkScope;
      match?: string;
      personaId?: WorkshopPersonaId;
      query?: string;
      speaker?: WorkshopRecallBookmarkSpeakerId;
      since?: string;
      until?: string;
    } & (
      | { recent?: number; sessionIds?: undefined }
      | { sessionIds: string[]; recent?: undefined }
    ));

/** `<by>` on `transcript.reactions`: who reacted, the writer or any persona. */
export const WORKSHOP_RECALL_REACTORS = ['writer', 'persona'] as const;
export type WorkshopRecallReactorFilter = (typeof WORKSHOP_RECALL_REACTORS)[number];

/**
 * `transcript.reactions` (ADR 2026-12-04 D11): reacted messages from the open
 * room, saved sessions, or both. `<reaction>` ids pick several (a message
 * with any of them); `<by>` and `<reaction>` act on one reaction together.
 * `<page>` pages the rows by the shared rule.
 */
export interface WorkshopTranscriptReactionsRequest {
  capability: 'transcript.reactions';
  scope?: WorkshopRecallBookmarkScope;
  /** Registry ids, distinct, 1 to `reactionFilters`. */
  reactions?: WorkshopReactionId[];
  by?: WorkshopRecallReactorFilter;
  /**
   * The 1-based position of the first message to show (1 when absent). The
   * list's continuation names the message after the last one it showed, so a
   * list cut for space never skips a message (PR #411 review P2-2).
   */
  start?: number;
}

/**
 * Session recall's requests (ADR 2026-10-05 §1, D6, D8–D10), as the codec
 * validated them: every id has a safe shape, every persona is an id, and
 * every bound the prompt budgets set holds.
 */
export type WorkshopTranscriptRecallRequest =
  | {
      capability: 'transcript.catalog';
      personaId?: WorkshopPersonaId;
      match?: string;
      /** The next page's keyset (ADR 2026-10-05, amendment 2026-12-09). */
      cursor?: WorkshopRecallSessionCursor;
    }
  | {
      capability: 'transcript.search';
      query: string;
      scope?: WorkshopRecallBookmarkScope;
      match?: string;
      /** Open-room result pages. */
      page?: number;
      /** Saved-only search's next window of sessions (ADR 2026-10-05, amendment 2026-12-09). */
      cursor?: WorkshopRecallSessionCursor;
      sessionId?: string;
      personaId?: WorkshopPersonaId;
    }
  | {
      capability: 'transcript.read';
      /** One to `readSessions`, distinct, in the order asked. */
      sessions: WorkshopTranscriptReadSession[];
      detail?: WorkshopRecallReadDetail;
      /** The last N messages of each session named; never beside `turns` (amendment 2026-12-29 T4). */
      last?: number;
    }
  | WorkshopTranscriptTodosRequest
  | WorkshopTranscriptBookmarksRequest
  | WorkshopTranscriptReactionsRequest
  /** The Workshop tabs open in this window (amendment 2026-12-29 T1). It takes no field. */
  | { capability: 'transcript.tabs' };

export type WorkshopCapabilityStatus =
  | 'success'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'rejected';

export interface WorkshopCapabilityResult {
  capability: WorkshopCapabilityOperation;
  status: WorkshopCapabilityStatus;
  requestSummary: string;
  content?: string;
  metadata?: Record<string, unknown>;
  usage?: TokenUsage;
  /** Host-only provider reports, carried alongside the evidence shown to the persona. */
  inferenceCalls?: InferenceCallEvidence[];
  error?: string;
}

/**
 * The conversation owner on whose behalf a capability ran
 * (ADR 2026-07-24 §2). Persisted on the turn: who invoked a capability is a
 * historical fact, and once guests are invokers ownership is unrecoverable
 * from the record unless it is stored. Whether an owner implies privacy stays
 * a computed policy (13D's `audience()`), never a stored classification.
 */
export type WorkshopCapabilityPrincipal =
  | { kind: 'host' }
  | { kind: 'personaGuest'; personaId: WorkshopPersonaId };

/** Reload-safe provenance rendered with a completed capability artifact. */
export interface WorkshopCapabilityArtifactDetails {
  operation: WorkshopCapabilityOperation;
  status: WorkshopCapabilityStatus;
  requestSummary: string;
  requestedByPersonaId: WorkshopPersonaId;
  invokedBy: WorkshopCapabilityPrincipal;
  /**
   * Final participant reply that transactionally published this evidence to
   * the room. Absent means private, including all pre-13D artifacts.
   */
  publishedWithTurnId?: string;
  metadata?: Record<string, unknown>;
}
