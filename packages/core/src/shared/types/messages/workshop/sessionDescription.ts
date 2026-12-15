/**
 * A Workshop session's summary (ADR 2026-12-04; #18): what it was about
 * (topics, with who wrote them) and what it changed (derived counts). The
 * code calls it `description`; "Summary" is the on-screen word, since the
 * session file's metadata block and the browser row type already own
 * `summary`.
 */

/** Who wrote the topics (D2). A machine never writes over the writer. */
export const WORKSHOP_SESSION_TOPICS_AUTHORS = ['writer', 'helper', 'compaction'] as const;
export type WorkshopSessionTopicsAuthor = (typeof WORKSHOP_SESSION_TOPICS_AUTHORS)[number];

export function isWorkshopSessionTopicsAuthor(value: unknown): value is WorkshopSessionTopicsAuthor {
  return typeof value === 'string' && (WORKSHOP_SESSION_TOPICS_AUTHORS as readonly string[]).includes(value);
}

/** Topics discussed: trimmed text within its bound, and its provenance. */
export interface WorkshopSessionTopics {
  text: string;
  by: WorkshopSessionTopicsAuthor;
  /** The room's turns when it was written: a named room's line says how many have passed since. */
  turnCount: number;
  /** ISO timestamp. */
  writtenAt: string;
}

/** The session file's optional `description` (D1). Changes are derived, never stored. */
export interface WorkshopSessionDescription {
  topics: WorkshopSessionTopics;
}

/**
 * Changes performed (D3): the host's own counts from the session's records,
 * never a model's. File names are workspace-relative, at most three; the
 * rest are counted.
 */
export interface WorkshopSessionChanges {
  fileEdits: { count: number; files: string[]; moreFiles: number };
  todos: { added: number; completed: number; dismissed: number };
  memory: { saved: number; updated: number };
  searches: { passage: number; category: number };
}

export type WorkshopSessionDraftReason = 'empty' | 'private-only' | 'runs-only' | 'needs-writer' | 'needs-reply';
export type WorkshopSessionDraftStatus = 'ready' | WorkshopSessionDraftReason;

/** A row's or a sheet's summary as the webview draws it: display-safe, no paths beyond the three names. */
export interface WorkshopSessionDescriptionView {
  topics?: WorkshopSessionTopics;
  changes: WorkshopSessionChanges;
  /** Open room only. Derived from all turns, even when the thread shows only the latest ones. */
  draftStatus?: WorkshopSessionDraftStatus;
}
