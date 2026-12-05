/**
 * The saved refs a recall result delivered (ADR 2026-12-04 D12, O4): what a
 * go-to link may cite of saved sessions. Pure, read from the result's own
 * persisted metadata, so the in-turn record and the ledger's later reading
 * agree.
 *
 * - **A message** (`{sessionId}/{turnId}`): each saved hit a search showed
 *   with its turn (`savedHits`), each saved bookmark a list showed
 *   (`shown`), a saved bookmark read, and each saved row a reactions list
 *   showed (`shown`, by its ref; this conversation's `current@` rows are no
 *   saved ref).
 * - **A session alone** (`{sessionId}`): any session one of those named,
 *   and each session a catalog listed, a read delivered turns from, or a
 *   to-do list showed.
 *
 * Only a result that succeeded, in whole or in part, delivers anything. A
 * guessed id, however well formed, is in no result.
 */

import type { WorkshopCapabilityResult } from '@shared/types/workshopCapabilities';
import { parseWorkshopSavedTurnRef, workshopSavedMessageRef } from '@shared/utils/workshopSavedTurnRef';

export interface WorkshopDeliveredSavedRefs {
  /** `{sessionId}/{turnId}`, as recall prints a message ref. */
  readonly messages: readonly string[];
  readonly sessions: readonly string[];
}

const NONE: WorkshopDeliveredSavedRefs = Object.freeze({ messages: [], sessions: [] });

export function workshopDeliveredSavedRefs(
  operation: WorkshopCapabilityResult['capability'],
  result: Pick<WorkshopCapabilityResult, 'status' | 'metadata'>
): WorkshopDeliveredSavedRefs {
  if ((result.status !== 'success' && result.status !== 'partial') || !result.metadata) {
    return NONE;
  }
  const metadata = result.metadata;
  const messages: string[] = [];
  const sessions: string[] = [];
  const add = (sessionId: unknown, turnId?: unknown): void => {
    // A session id must read back as a session alone: one holding a slash is no session id.
    if (typeof sessionId !== 'string' || parseWorkshopSavedTurnRef(sessionId)?.turnId !== undefined || !parseWorkshopSavedTurnRef(sessionId)) {
      return;
    }
    sessions.push(sessionId);
    if (typeof turnId === 'string') {
      const ref = workshopSavedMessageRef(sessionId, turnId);
      if (parseWorkshopSavedTurnRef(ref)?.turnId === turnId) {
        messages.push(ref);
      }
    }
  };
  switch (operation) {
    case 'transcript.search':
      records(metadata.savedHits).forEach((hit) => add(hit.sessionId, hit.turnId));
      break;
    case 'transcript.bookmarks':
      // A list's rows name a saved session; the open room's carry none.
      records(metadata.shown).forEach((row) => add(row.sessionId, row.turnId));
      if (metadata.outcome === 'bookmark') {
        add(metadata.sessionId, metadata.turnId);
      }
      break;
    case 'transcript.catalog':
      (Array.isArray(metadata.sessionIds) ? metadata.sessionIds : []).forEach((id) => add(id));
      break;
    case 'transcript.read':
      records(metadata.sessions)
        .filter((session) => Array.isArray(session.delivered) && session.delivered.length > 0)
        .forEach((session) => add(session.sessionId));
      break;
    case 'transcript.todos':
      records(metadata.shown).forEach((row) => add(row.sessionId));
      break;
    case 'transcript.reactions':
      // A saved row's ref is `{sessionId}/{turnId}`; a `current@` row parses as none.
      records(metadata.shown).forEach((row) => {
        const saved = typeof row.ref === 'string' ? parseWorkshopSavedTurnRef(row.ref) : undefined;
        if (saved?.turnId !== undefined) {
          add(saved.sessionId, saved.turnId);
        }
      });
      break;
    default:
      return NONE;
  }
  return { messages, sessions };
}

/** Whether a saved ref is one of those delivered: a message by its exact ref, a session alone by its id. */
export function workshopSavedRefDelivered(ref: string, delivered: WorkshopDeliveredSavedRefs): boolean {
  const parsed = parseWorkshopSavedTurnRef(ref);
  return parsed !== undefined && (parsed.turnId === undefined ? delivered.sessions.includes(ref) : delivered.messages.includes(ref));
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null && !Array.isArray(entry))
    : [];
}
