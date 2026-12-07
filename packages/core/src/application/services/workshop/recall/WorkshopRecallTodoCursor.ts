import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_RECALL_SESSION_ID } from './WorkshopRecallBookmarkRef';
import type { WorkshopRecallTodosRequest } from './WorkshopTranscriptRecallResults';
import type { WorkshopRecallSessionSummary } from './WorkshopRecallPorts';

export type WorkshopTodoSessionKey = { at: number; id: string };
export interface WorkshopTodoCursor {
  start: number;
  anchor: WorkshopTodoSessionKey;
  /** Upper age bound of the initial <recent> selection. */
  floor?: WorkshopTodoSessionKey;
  /** With an offset the anchor is inclusive, even at offset zero. */
  offset?: number;
  /** Stamp of the snapshot used for the item offset, if the anchor moved. */
  version?: number;
  matchMode?: 'all-terms' | 'any-term';
}

const CURSOR_CHARACTERS = 1_024;
const signingKey = randomBytes(32);

export function workshopTodoSessionKey(session: WorkshopRecallSessionSummary): WorkshopTodoSessionKey {
  // Old snapshots admit arbitrary nonempty ids. Bound their key without changing ordinary ids.
  const id = WORKSHOP_RECALL_SESSION_ID.test(session.sessionId) &&
    session.sessionId.length <= PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters
    ? session.sessionId
    : '~' + createHash('sha256').update(session.sessionId).digest('base64url');
  return { at: Date.parse(session.updatedAt), id };
}

export function compareWorkshopTodoKeys(left: WorkshopTodoSessionKey, right: WorkshopTodoSessionKey): number {
  return right.at - left.at || left.id.localeCompare(right.id) ||
    (left.id < right.id ? -1 : Number(left.id > right.id));
}

function filterFields(request: WorkshopRecallTodosRequest) {
  return [
    ['status', request.status], ['recent', request.recent], ['session', request.sessionId],
    ['match', request.match], ['source', request.source], ['persona', request.personaId]
  ] as const;
}

function signature(body: string, request: WorkshopRecallTodosRequest): string {
  return createHmac('sha256', signingKey).update(body).update(JSON.stringify(filterFields(request))).digest('base64url');
}

function isSessionKey(value: unknown): value is WorkshopTodoSessionKey {
  if (!value || typeof value !== 'object' || !('at' in value) || !('id' in value)) {
    return false;
  }
  return Number.isSafeInteger(value.at) && typeof value.id === 'string' && (WORKSHOP_RECALL_SESSION_ID.test(value.id) || /^~[A-Za-z0-9_-]{43}$/.test(value.id)) &&
    value.id.length <= PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters;
}

export function decodeWorkshopTodoCursor(page: string, request: WorkshopRecallTodosRequest): WorkshopTodoCursor | undefined {
  if (page.length > CURSOR_CHARACTERS || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(page)) {
    return undefined;
  }
  const [body, mac] = page.split('.');
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(body, request)))) {
    return undefined;
  }
  const cursor = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as WorkshopTodoCursor;
  return Number.isSafeInteger(cursor.start) && isSessionKey(cursor.anchor) && cursor.anchor.at <= cursor.start &&
    (cursor.floor === undefined || (isSessionKey(cursor.floor) && cursor.floor.at <= cursor.start)) &&
    (cursor.version === undefined || (cursor.offset !== undefined && Number.isSafeInteger(cursor.version))) &&
    (cursor.matchMode === undefined || cursor.matchMode === 'all-terms' || cursor.matchMode === 'any-term') &&
    (cursor.offset === undefined || (Number.isSafeInteger(cursor.offset) && cursor.offset >= 0)) ? cursor : undefined;
}

const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function call(request: WorkshopRecallTodosRequest, page: string): string {
  const fields = filterFields(request).flatMap(([field, value]) => value === undefined ? [] : [`<${field}>${xml(String(value))}</${field}>`]);
  return `<prose-minion-tool-call name="transcript.todos">${fields.join('')}<page>${page}</page></prose-minion-tool-call>`;
}

export function workshopTodoContinuation(request: WorkshopRecallTodosRequest, cursor: WorkshopTodoCursor): string {
  const body = Buffer.from(JSON.stringify(cursor)).toString('base64url');
  return call(request, `${body}.${signature(body, request)}`);
}

export function workshopTodoContinuationCharacters(request: WorkshopRecallTodosRequest): number {
  return call(request, '').length + CURSOR_CHARACTERS;
}
