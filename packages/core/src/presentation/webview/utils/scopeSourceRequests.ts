/**
 * Whose scope fill a reply is (PR #323 P2).
 *
 * `ScopeBox` asks the host for the active file or a group's patterns, and
 * the replies (`ACTIVE_FILE`, `MANUSCRIPT_GLOBS`, `CHAPTER_GLOBS`) and their
 * errors (`sources.*`) carry no id. Several scope boxes share those routes:
 * Word Search, Category Search and Metrics share one field, and Passage
 * Search keeps its own.
 *
 * The host answers each request once, a reply or an error, in the order the
 * requests arrived. So every request is noted here as it is posted, with
 * its owner and a ticket, and each answer settles the oldest request of its
 * kind: that is the request it answers. The owner then decides whether the
 * answer is still wanted; an answer its owner no longer wants changes
 * nothing, in any tab.
 *
 * One ledger per webview. An answer with no request noted has no owner
 * here, and goes where it went before the ledger (the shared field).
 */

import { MessageSource, MessageType } from '@messages';

export type ScopeSourceKind = 'activeFile' | 'manuscript' | 'chapters';

export interface ScopeSourceRequest {
  /** Minted here, rising: the owner compares it with the one it still waits for. */
  ticket: number;
  owner: MessageSource;
}

const REQUESTS: Readonly<Record<ScopeSourceKind, { request: MessageType; reply: MessageType; errorSource: string }>> = {
  activeFile: { request: MessageType.REQUEST_ACTIVE_FILE, reply: MessageType.ACTIVE_FILE, errorSource: 'sources.active_file' },
  manuscript: { request: MessageType.REQUEST_MANUSCRIPT_GLOBS, reply: MessageType.MANUSCRIPT_GLOBS, errorSource: 'sources.manuscript_globs' },
  chapters: { request: MessageType.REQUEST_CHAPTER_GLOBS, reply: MessageType.CHAPTER_GLOBS, errorSource: 'sources.chapter_globs' }
};

const KINDS = Object.keys(REQUESTS) as ScopeSourceKind[];

const pending: Record<ScopeSourceKind, ScopeSourceRequest[]> = { activeFile: [], manuscript: [], chapters: [] };
let minted = 0;

/** The message that asks the host for a kind's fill. */
export function scopeSourceRequestType(kind: ScopeSourceKind): MessageType {
  return REQUESTS[kind].request;
}

/** The kind a reply fills; undefined for any other message. */
export function scopeSourceKindOfReply(type: MessageType): ScopeSourceKind | undefined {
  return KINDS.find((kind) => REQUESTS[kind].reply === type);
}

/** The kind a host error failed; undefined for any other error source. */
export function scopeSourceKindOfError(errorSource: string): ScopeSourceKind | undefined {
  return KINDS.find((kind) => REQUESTS[kind].errorSource === errorSource);
}

/** Note a request as it is posted; returns its ticket. */
export function noteScopeSourceRequest(kind: ScopeSourceKind, owner: MessageSource): number {
  minted += 1;
  pending[kind].push({ ticket: minted, owner });
  return minted;
}

/** The request an answer of this kind answers: the oldest one noted. Each request is settled once. */
export function settleScopeSourceRequest(kind: ScopeSourceKind): ScopeSourceRequest | undefined {
  return pending[kind].shift();
}

/** Forget every request noted (tests; a webview starts with none). */
export function resetScopeSourceRequests(): void {
  KINDS.forEach((kind) => { pending[kind] = []; });
  minted = 0;
}
