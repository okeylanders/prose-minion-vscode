/**
 * `transcript.search`'s and `transcript.catalog`'s next calls (ADR
 * 2026-10-05, amendment 2026-12-09): the shared session cursor, signed with
 * the call's name and every admitted filter, so a cursor copied into another
 * operation or beside an edited filter is refused. Neither has a recent
 * boundary or resumes within a session.
 */
import type { WorkshopPersonaId } from '@messages';
import type { WorkshopRecallSessionCursor } from '@shared/types/workshopCapabilities';
import {
  decodeWorkshopRecallCursor, encodeWorkshopRecallCursor, workshopRecallNextCall, type WorkshopRecallCursorFields
} from './WorkshopRecallSessionCursor';

export interface WorkshopRecallSearchCursorFields {
  readonly query: string;
  readonly sessionId?: string;
  readonly personaId?: WorkshopPersonaId;
  readonly match?: string;
}

export interface WorkshopRecallCatalogCursorFields {
  /** Accepted so a validated request passes as is; never signed beyond the operation's own name. */
  readonly capability?: string;
  readonly personaId?: WorkshopPersonaId;
  readonly match?: string;
}

type Operation = 'transcript.search' | 'transcript.catalog';

function present(entries: Record<string, string | undefined>): WorkshopRecallCursorFields {
  return Object.entries(entries).filter((entry): entry is [string, string] => entry[1] !== undefined);
}

function searchFields(request: WorkshopRecallSearchCursorFields): WorkshopRecallCursorFields {
  return present({ query: request.query, session: request.sessionId, persona: request.personaId, match: request.match });
}

function catalogFields(request: WorkshopRecallCatalogCursorFields): WorkshopRecallCursorFields {
  return present({ persona: request.personaId, match: request.match });
}

function decode(operation: Operation, token: string, fields: WorkshopRecallCursorFields, match: boolean): WorkshopRecallSessionCursor | undefined {
  const cursor = decodeWorkshopRecallCursor(token, [['call', operation], ...fields], { end: false, match, partial: false });
  return cursor && { ...(cursor.matchMode && { matchMode: cursor.matchMode }), start: cursor.start, after: cursor.after };
}

function next(operation: Operation, cursor: WorkshopRecallSessionCursor, fields: WorkshopRecallCursorFields): string {
  return workshopRecallNextCall(operation, fields, encodeWorkshopRecallCursor(cursor, [['call', operation], ...fields]));
}

export function decodeWorkshopSearchCursor(token: string, request: WorkshopRecallSearchCursorFields): WorkshopRecallSessionCursor | undefined {
  return decode('transcript.search', token, searchFields(request), request.match !== undefined);
}

export function workshopSearchNextCall(cursor: WorkshopRecallSessionCursor, request: WorkshopRecallSearchCursorFields): string {
  return next('transcript.search', cursor, searchFields(request));
}

export function decodeWorkshopCatalogCursor(token: string, request: WorkshopRecallCatalogCursorFields): WorkshopRecallSessionCursor | undefined {
  return decode('transcript.catalog', token, catalogFields(request), request.match !== undefined);
}

export function workshopCatalogNextCall(cursor: WorkshopRecallSessionCursor, request: WorkshopRecallCatalogCursorFields): string {
  return next('transcript.catalog', cursor, catalogFields(request));
}
