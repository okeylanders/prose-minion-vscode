import { isWorkshopToolId } from '@shared/constants/workshopTools';
import { WORKSHOP_RECALL_TODO_STATUS_FILTERS, type WorkshopRecallTodoSourceId, type WorkshopRecallTodoStatusFilter, type WorkshopTranscriptTodosRequest } from '@shared/types/workshopCapabilities';
import { personaId, Refusal, type TranscriptFields } from '../WorkshopTranscriptRecallFields';
import type { WorkshopTranscriptRecallInspection } from '../WorkshopTranscriptRecallXmlCodec';
import { decodeWorkshopTodoCursor } from './WorkshopRecallTodoCursor';

export function inspectWorkshopTranscriptTodosCall(fields: TranscriptFields): WorkshopTranscriptRecallInspection {
  return fields.validated(['status', 'recent', 'session', 'match', 'source', 'persona', 'cursor'], [], () => {
    const session = fields.call.fields.get('session');
    const recent = fields.call.fields.get('recent');
    if (session !== undefined && recent !== undefined) {
      throw new Refusal('conflicting-session-selection', 'recent');
    }
    const filters = {
      capability: 'transcript.todos' as const,
      ...fields.optional('status', (value) => ({ status: todoStatus(value) })),
      ...fields.optional('match', (value) => ({ match: fields.bounded(value, 'match', fields.budgets.todoMatchCharacters) })),
      ...fields.optional('source', (value) => ({ source: todoSource(value) })),
      ...fields.optional('persona', (value) => ({ personaId: personaId(value) }))
    };
    const request: WorkshopTranscriptTodosRequest = session !== undefined
      ? { ...filters, sessionId: fields.sessionId(session) }
      : { ...filters, ...(recent !== undefined ? { recent: fields.recent(recent) } : {}) };
    const token = fields.call.fields.get('cursor');
    if (token === undefined) { return request; }
    const cursor = decodeWorkshopTodoCursor(token, request);
    if (!cursor) { throw new Refusal('invalid-continuation', 'cursor'); }
    return { ...request, cursor };
  });
}

/** A tool id, as the to-do list shows it, or a persona by id or label. */
function todoSource(value: string): WorkshopRecallTodoSourceId {
  const wanted = value.trim().toLowerCase();
  if (isWorkshopToolId(wanted)) {
    return wanted;
  }
  try {
    return personaId(value);
  } catch {
    throw new Refusal('unknown-source', 'source');
  }
}

function todoStatus(value: string): WorkshopRecallTodoStatusFilter {
  const status = WORKSHOP_RECALL_TODO_STATUS_FILTERS.find((candidate) => candidate === value.toLowerCase());
  if (!status) {
    throw new Refusal('invalid-status', 'status');
  }
  return status;
}
