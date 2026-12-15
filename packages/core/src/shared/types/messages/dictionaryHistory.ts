/**
 * Dictionary lookup history messages (ADR 2026-10-14).
 *
 * The host owns the history (`DictionaryHistoryStore`) and the webview holds
 * only lightweight summaries plus a cursor. Result bodies are large and are
 * fetched one entry at a time, so the list message never carries them.
 */

import { MessageEnvelope, MessageType } from './base';

/** Standard is the streaming lookup; fast is the parallel ⚡ generation. */
export type DictionaryLookupMode = 'standard' | 'fast';

/** What the writer asked for: everything needed to reproduce the lookup. */
export interface DictionaryLookupRequest {
  /** As submitted (the tab has already normalized it to ≤ 6 words). */
  word: string;
  /** Trimmed extra context; `''` when none. */
  context: string;
  /** Resolved entry option, never undefined. */
  includeEncyclopedia: boolean;
  /** Resolved entry option, never undefined. */
  includePalettes: boolean;
  mode: DictionaryLookupMode;
  sourceUri?: string;
  relativePath?: string;
}

export interface DictionaryHistoryEntry {
  /** Absent on tab lookups, including entries written before 2.20. */
  origin?: 'workshop';
  id: string;
  /** ISO-8601. */
  createdAt: string;
  request: DictionaryLookupRequest;
  /**
   * The models that generated the result, as the provider reported them
   * (`ExecutionResult.modelId`), in first-use order. Empty when unreported.
   * More than one only when a fast lookup's blocks straddled a model swap.
   */
  modelIds: string[];
  /** `dictionary_lookup` or `dictionary_fast_generate`. */
  toolName: string;
  /** The Markdown exactly as the tab rendered it. */
  result: string;
}

/** One row of the history list: an entry without its result body. */
export interface DictionaryHistorySummary {
  origin?: 'workshop';
  id: string;
  createdAt: string;
  word: string;
  /** Whitespace-collapsed, at most 140 characters plus `…`; `''` when none. */
  contextPreview: string;
  includeEncyclopedia: boolean;
  includePalettes: boolean;
  mode: DictionaryLookupMode;
  modelIds: string[];
  relativePath?: string;
}

/** Why the history lasts only for this session (ADR D7). */
export type DictionaryHistorySessionReason = 'no-workspace' | 'multi-root' | 'provider' | 'write-failed';

/** Where the history is kept, so the popup can say whether it survives a restart. */
export type DictionaryHistoryDurability =
  | { kind: 'project'; displayPath: string }
  | { kind: 'session'; reason: DictionaryHistorySessionReason };

// Webview → host

export type RequestDictionaryHistoryPayload = Record<string, never>;

export interface RequestDictionaryHistoryMessage
  extends MessageEnvelope<RequestDictionaryHistoryPayload> {
  type: MessageType.REQUEST_DICTIONARY_HISTORY;
}

export interface RequestDictionaryHistoryEntryPayload {
  id: string;
}

export interface RequestDictionaryHistoryEntryMessage
  extends MessageEnvelope<RequestDictionaryHistoryEntryPayload> {
  type: MessageType.REQUEST_DICTIONARY_HISTORY_ENTRY;
}

export interface DeleteDictionaryHistoryEntryPayload {
  id: string;
  workspaceVersion: number;
}

export interface DeleteDictionaryHistoryEntryMessage
  extends MessageEnvelope<DeleteDictionaryHistoryEntryPayload> {
  type: MessageType.DELETE_DICTIONARY_HISTORY_ENTRY;
}

export interface ClearDictionaryHistoryPayload {
  workspaceVersion: number;
}

export interface ClearDictionaryHistoryMessage
  extends MessageEnvelope<ClearDictionaryHistoryPayload> {
  type: MessageType.CLEAR_DICTIONARY_HISTORY;
}

// Host → webview

export interface DictionaryHistoryPayload {
  /** Clear and Delete apply only to the workspace that supplied this list. */
  workspaceVersion: number;
  /** Newest first. */
  entries: DictionaryHistorySummary[];
  durability: DictionaryHistoryDurability;
  /** The cap the store enforces; older entries are evicted beyond it. */
  limit: number;
}

export interface DictionaryHistoryMessage extends MessageEnvelope<DictionaryHistoryPayload> {
  type: MessageType.DICTIONARY_HISTORY;
}

export type DictionaryHistoryEntryPayload =
  | { status: 'found'; entry: DictionaryHistoryEntry }
  | { status: 'missing'; id: string };

export interface DictionaryHistoryEntryMessage
  extends MessageEnvelope<DictionaryHistoryEntryPayload> {
  type: MessageType.DICTIONARY_HISTORY_ENTRY;
}

// History search: definitions, on the host (the ADR's 2026-11-14 amendment)

export interface SearchDictionaryHistoryPayload {
  /** Minted by the webview and echoed by the host; the popup takes only the answer it still waits for. */
  requestId: string;
  /** As typed. The host reads at most `DICTIONARY_HISTORY_SEARCH_QUERY_CHARS` of it. */
  query: string;
}

export interface SearchDictionaryHistoryMessage
  extends MessageEnvelope<SearchDictionaryHistoryPayload> {
  type: MessageType.SEARCH_DICTIONARY_HISTORY;
}

/**
 * The first hit in one result body, with a little of the text around it.
 * Whitespace is collapsed, and `before` and `after` carry an `…` where they
 * were cut. Each part is bounded; no body ever crosses to the webview here.
 */
export interface DictionaryHistorySearchSnippet {
  before: string;
  hit: string;
  after: string;
}

export interface DictionaryHistoryDefinitionMatch {
  id: string;
  snippet: DictionaryHistorySearchSnippet;
}

export type DictionaryHistorySearchResultPayload =
  | {
    requestId: string;
    status: 'found';
    /** Newest first, one per entry whose result holds the query. */
    matches: DictionaryHistoryDefinitionMatch[];
  }
  | { requestId: string; status: 'failed' };

export interface DictionaryHistorySearchResultMessage
  extends MessageEnvelope<DictionaryHistorySearchResultPayload> {
  type: MessageType.DICTIONARY_HISTORY_SEARCH_RESULT;
}
