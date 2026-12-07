/** A stateless keyset in the original walk. The checksum detects copy and filter edits. */
import { createHash } from 'crypto';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopTodoCursor, WorkshopTodoSessionKey } from '@shared/types/workshopCapabilities';
import { WORKSHOP_RECALL_SESSION_ID } from './WorkshopRecallBookmarkRef';
import type { WorkshopRecallSessionSummary } from './WorkshopRecallPorts';
import type { WorkshopRecallTodosRequest } from './WorkshopTranscriptRecallResults';

export function todoSessionKey(session: WorkshopRecallSessionSummary): WorkshopTodoSessionKey {
  const id = session.sessionId;
  // Older files may hold arbitrary strings, including ids too large to put in a call.
  const bounded = id.length <= PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters && WORKSHOP_RECALL_SESSION_ID.test(id);
  return { time: Date.parse(session.updatedAt), id: bounded ? id : '~' + createHash('sha256').update(id).digest('hex') };
}

export function compareTodoKeys(a: WorkshopTodoSessionKey, b: WorkshopTodoSessionKey): number {
  return b.time - a.time || a.id.localeCompare(b.id);
}

function fields(request: WorkshopRecallTodosRequest) {
  return Object.entries({
    status: request.status, recent: request.recent, session: request.sessionId,
    match: request.match, source: request.source, persona: request.personaId
  }).filter((entry): entry is [string, string | number] => entry[1] !== undefined);
}

function checksum(body: string, request: WorkshopRecallTodosRequest): string {
  return createHash('sha256').update(JSON.stringify([body, fields(request)])).digest('hex').slice(0, 16);
}

function encode(cursor: WorkshopTodoCursor, request: WorkshopRecallTodosRequest): string {
  const body = [cursor.start, cursor.after.time, cursor.after.id, cursor.end?.time, cursor.end?.id,
    cursor.partial?.version, cursor.partial?.offset, cursor.matchMode].join('/');
  return body + '/' + checksum(body, request);
}

export function decodeWorkshopTodoCursor(token: string, request: WorkshopRecallTodosRequest): WorkshopTodoCursor | undefined {
  const maxId = PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters;
  // Two keys plus four timestamps, an offset, match mode, separators and checksum.
  if (token.length > 2 * Math.max(maxId, 65) + 120) { return undefined; }
  const parts = token.split('/');
  if (parts.length !== 9) { return undefined; }
  const [start, after, id, end, endId, version, offset, mode] = parts;
  const isDate = (v: string) => /^-?\d{1,16}$/.test(v) && Number.isFinite(new Date(Number(v)).getTime());
  const isKey = (key: string) => (key.length <= maxId && WORKSHOP_RECALL_SESSION_ID.test(key)) || /^~[a-f0-9]{64}$/.test(key);
  if (mode !== '' && mode !== 'all-terms' && mode !== 'any-term') { return undefined; }
  if (Boolean(mode) !== Boolean(request.match)) { return undefined; }
  if (!isDate(start) || !isDate(after) || Number(after) > Number(start) || !isKey(id) ||
      Boolean(end) !== (request.recent !== undefined) || Boolean(end) !== Boolean(endId) ||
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
  return encode(cursor, request) === token ? cursor : undefined;
}

export function workshopTodoNextCall(cursor: WorkshopTodoCursor, request: WorkshopRecallTodosRequest): string {
  const xml = fields(request).map(([name, value]) => {
    const text = String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
    return `<${name}>${text}</${name}>`;
  });
  return `<prose-minion-tool-call name="transcript.todos">${xml.join('')}<cursor>${encode(cursor, request)}</cursor></prose-minion-tool-call>`;
}
