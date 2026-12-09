/**
 * The keyset every paged saved-session read shares (ADR 2026-10-05,
 * amendments 2026-12-07 and 2026-12-09): `transcript.todos`,
 * `transcript.search` and `transcript.catalog`. Stateless: a page reads a
 * fresh listing, takes the sessions strictly after the last one the previous
 * page covered, and counts the sessions saved since the walk began instead of
 * walking them. The checksum is unkeyed: it detects copy and filter edits,
 * not a forgery, and a forged cursor reads nothing a fresh call couldn't
 * (#418 P3-1). Pure.
 */
import { createHash } from 'crypto';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopRecallSessionCursor, WorkshopRecallSessionKey, WorkshopTodoCursor } from '@shared/types/workshopCapabilities';
import { WORKSHOP_RECALL_SESSION_ID } from './WorkshopRecallBookmarkRef';
import type { WorkshopRecallSessionSummary } from './WorkshopRecallPorts';

/** A call's admitted fields in the order its next call writes them; signed by the checksum. */
export type WorkshopRecallCursorFields = ReadonlyArray<readonly [string, string | number]>;

export function recallSessionKey(session: WorkshopRecallSessionSummary): WorkshopRecallSessionKey {
  const id = session.sessionId;
  // Older files may hold arbitrary strings, including ids too large to put in a call.
  const bounded = id.length <= PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters && WORKSHOP_RECALL_SESSION_ID.test(id);
  return { time: Date.parse(session.updatedAt), id: bounded ? id : '~' + createHash('sha256').update(id).digest('hex') };
}

/** Newest first, then id: the order every page walks. */
export function compareRecallSessionKeys(a: WorkshopRecallSessionKey, b: WorkshopRecallSessionKey): number {
  return b.time - a.time || a.id.localeCompare(b.id);
}

export interface WorkshopRecallWalkRow {
  readonly summary: WorkshopRecallSessionSummary;
  readonly key: WorkshopRecallSessionKey;
  /** 1-based, in the fresh listing's newest-first order: for display only. */
  readonly position: number;
}

export interface WorkshopRecallWalk {
  /** Every admitted session, newest first. */
  readonly ordered: readonly WorkshopRecallWalkRow[];
  /** The sessions a page may still cover: not newer than the walk's start, and after the cursor. */
  readonly tail: readonly WorkshopRecallWalkRow[];
  readonly start: number;
  /** Admitted sessions saved after the walk began: disclosed, never walked. */
  readonly savedSince: number;
}

/**
 * One page's place in a walk. `listing` is the whole recallable listing,
 * newest first, so a walk's start is the newest save it holds whatever the
 * filters admit; `candidates` are the sessions the filters admitted.
 * `admit` narrows the tail further (to-dos' recent boundary and partial session).
 */
export function walkRecallSessions(
  listing: readonly WorkshopRecallSessionSummary[],
  candidates: readonly WorkshopRecallSessionSummary[],
  cursor: WorkshopRecallSessionCursor | undefined,
  admit: (row: WorkshopRecallWalkRow) => boolean = () => true
): WorkshopRecallWalk {
  const ordered = candidates.map(summary => ({ summary, key: recallSessionKey(summary) }))
    .sort((a, b) => compareRecallSessionKeys(a.key, b.key))
    .map((row, index) => ({ ...row, position: index + 1 }));
  const start = cursor?.start ?? (listing.length ? Math.max(...listing.map(session => Date.parse(session.updatedAt)).filter(Number.isFinite), 0) : 0);
  const tail = ordered.filter(row => row.key.time <= start &&
    (!cursor || compareRecallSessionKeys(row.key, cursor.after) > 0) && admit(row));
  return { ordered, tail, start, savedSince: ordered.filter(({ key }) => key.time > start).length };
}

function checksum(body: string, signed: WorkshopRecallCursorFields): string {
  return createHash('sha256').update(JSON.stringify([body, signed])).digest('hex').slice(0, 16);
}

/** `start/time/id/endTime/endId/version/offset/matchMode/checksum`; empty fields keep their separators. */
export function encodeWorkshopRecallCursor(cursor: WorkshopTodoCursor, signed: WorkshopRecallCursorFields): string {
  const body = [cursor.start, cursor.after.time, cursor.after.id, cursor.end?.time, cursor.end?.id,
    cursor.partial?.version, cursor.partial?.offset, cursor.matchMode].join('/');
  return body + '/' + checksum(body, signed);
}

/**
 * The cursor a token names, or undefined for anything the host did not
 * write for exactly these fields. `end` says whether the call has an end
 * key (to-dos' `<recent>`), `match` whether it has `<match>`, and `partial`
 * whether a resume within one session is allowed at all.
 */
export function decodeWorkshopRecallCursor(
  token: string, signed: WorkshopRecallCursorFields, shape: { readonly end: boolean; readonly match: boolean; readonly partial: boolean }
): WorkshopTodoCursor | undefined {
  const maxId = PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters;
  // Two keys plus four timestamps, an offset, match mode, separators and checksum.
  if (token.length > 2 * Math.max(maxId, 65) + 120) { return undefined; }
  const parts = token.split('/');
  if (parts.length !== 9) { return undefined; }
  const [start, after, id, end, endId, version, offset, mode] = parts;
  const isDate = (v: string) => /^-?\d{1,16}$/.test(v) && Number.isFinite(new Date(Number(v)).getTime());
  const isKey = (key: string) => (key.length <= maxId && WORKSHOP_RECALL_SESSION_ID.test(key)) || /^~[a-f0-9]{64}$/.test(key);
  if (mode !== '' && mode !== 'all-terms' && mode !== 'any-term') { return undefined; }
  if (Boolean(mode) !== shape.match) { return undefined; }
  if (!shape.partial && (version || offset)) { return undefined; }
  if (!isDate(start) || !isDate(after) || Number(after) > Number(start) || !isKey(id) ||
      Boolean(end) !== shape.end || Boolean(end) !== Boolean(endId) ||
      (end && (!isDate(end) || !isKey(endId))) || Boolean(offset) !== Boolean(version) ||
      (offset && (!isDate(version) || !/^[1-9]\d*$/.test(offset) || !Number.isSafeInteger(Number(offset))))) {
    return undefined;
  }
  const cursor: WorkshopTodoCursor = {
    ...(mode && { matchMode: mode }),
    start: Number(start), after: { time: Number(after), id },
    ...(end && { end: { time: Number(end), id: endId } }),
    ...(offset && { partial: { version: Number(version), offset: Number(offset) } })
  };
  return encodeWorkshopRecallCursor(cursor, signed) === token ? cursor : undefined;
}

/** The whole next call: every admitted field, escaped, then the cursor. */
export function workshopRecallNextCall(operation: string, fields: WorkshopRecallCursorFields, token: string): string {
  const xml = fields.map(([name, value]) => {
    const text = String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
    return `<${name}>${text}</${name}>`;
  });
  return `<prose-minion-tool-call name="${operation}">${xml.join('')}<cursor>${token}</cursor></prose-minion-tool-call>`;
}
