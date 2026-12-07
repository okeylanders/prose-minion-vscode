import type { WorkshopPersonaId } from '@messages';
import { isWorkshopToolId } from '@shared/constants/workshopTools';
import { WORKSHOP_RECALL_TODO_STATUS_FILTERS, type WorkshopTranscriptTodosRequest } from '@shared/types/workshopCapabilities';
import type { WorkshopCapabilityRejectionReason } from '../WorkshopCapabilityXmlCodec';
import { decodeWorkshopTodoCursor } from './WorkshopRecallTodoCursor';

export function decodeWorkshopTodoFields(fields: ReadonlyMap<string, string>, validators: {
  personaId(value: string): WorkshopPersonaId;
  sessionId(value: string): string;
  recent(value: string): number;
  match(value: string): string;
  refuse(reason: WorkshopCapabilityRejectionReason, field: string): never;
}): WorkshopTranscriptTodosRequest {
  const session = fields.get('session');
  const recent = fields.get('recent');
  if (session !== undefined && recent !== undefined) {
    validators.refuse('conflicting-session-selection', 'recent');
  }
  const match = fields.get('match');
  const persona = fields.get('persona');
  const sourceText = fields.get('source');
  const statusText = fields.get('status');
  const page = fields.get('page');
  const status = WORKSHOP_RECALL_TODO_STATUS_FILTERS.find((candidate) => candidate === statusText?.toLowerCase());
  if (statusText !== undefined && status === undefined) {
    validators.refuse('invalid-status', 'status');
  }
  const filters = {
    capability: 'transcript.todos' as const,
    ...(status !== undefined && { status }),
    ...(match !== undefined && { match: validators.match(match) }),
    ...(persona !== undefined && { personaId: validators.personaId(persona) }),
    ...(sourceText !== undefined && { source: todoSource(sourceText, validators) }),
    ...(page !== undefined && { page })
  };
  const request: WorkshopTranscriptTodosRequest = session !== undefined
    ? { ...filters, sessionId: validators.sessionId(session) }
    : { ...filters, ...(recent !== undefined && { recent: validators.recent(recent) }) };
  if (page !== undefined && !decodeWorkshopTodoCursor(page, request)) {
    validators.refuse('invalid-continuation', 'page');
  }
  return request;
}

function todoSource(value: string, validators: {
  personaId(value: string): WorkshopPersonaId;
  refuse(reason: WorkshopCapabilityRejectionReason, field: string): never;
}) {
  const wanted = value.trim().toLowerCase();
  if (isWorkshopToolId(wanted)) {
    return wanted;
  }
  try {
    return validators.personaId(value);
  } catch {
    return validators.refuse('unknown-source', 'source');
  }
}
