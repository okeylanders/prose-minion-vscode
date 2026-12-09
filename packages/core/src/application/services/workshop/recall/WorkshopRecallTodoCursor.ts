/** `transcript.todos`' keyset: the shared session cursor, with its recent boundary and an unfinished session's offset. */
import type { WorkshopTodoCursor } from '@shared/types/workshopCapabilities';
import { decodeWorkshopRecallCursor, encodeWorkshopRecallCursor, workshopRecallNextCall, type WorkshopRecallCursorFields } from './WorkshopRecallSessionCursor';
import type { WorkshopRecallTodosRequest } from './WorkshopTranscriptRecallResults';

function fields(request: WorkshopRecallTodosRequest): WorkshopRecallCursorFields {
  return Object.entries({
    status: request.status, recent: request.recent, session: request.sessionId,
    match: request.match, source: request.source, persona: request.personaId
  }).filter((entry): entry is [string, string | number] => entry[1] !== undefined);
}

export function decodeWorkshopTodoCursor(token: string, request: WorkshopRecallTodosRequest): WorkshopTodoCursor | undefined {
  return decodeWorkshopRecallCursor(token, fields(request),
    { end: request.recent !== undefined, match: Boolean(request.match), partial: true });
}

export function workshopTodoNextCall(cursor: WorkshopTodoCursor, request: WorkshopRecallTodosRequest): string {
  return workshopRecallNextCall('transcript.todos', fields(request), encodeWorkshopRecallCursor(cursor, fields(request)));
}
