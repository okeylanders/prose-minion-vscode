/**
 * A saved session, and its turn when one is named, for a go-to link (ADR
 * 2026-12-04 D12, D13): read when the reply commits, and again when the
 * writer opens it. The session is read by id through the store's exact
 * read, as the Bookmarks screen's preview reads it; the turn is found in
 * the recall document, so it is one the transcript projection shows.
 *
 * `live-session`: the id is the open room's own, so the room's ledger
 * decides. A store that found the file locked says so (`busy`, or
 * `recovery-required` for a lock past its lease): nothing here waits or
 * takes a lock over. `newer-version`: the file holds something this build doesn't
 * know, so trying again can't help.
 */

import type { WorkshopRecallLoadedDocument } from '@/application/services/workshop/recall/WorkshopRecallDocumentLoader';

export type WorkshopRecallSavedSession =
  | {
      readonly kind: 'found';
      readonly sessionId: string;
      /** Whether the named turn is in the session: `none` when no turn was named. */
      readonly turn: 'found' | 'gone' | 'none';
    }
  | { readonly kind: 'live-session' | 'unknown-session' | 'ambiguous-session' | 'busy' | 'recovery-required' | 'newer-version' | 'unreadable' };

export async function workshopRecallSavedSession(
  sessionId: string,
  turnId: string | undefined,
  liveSessionId: string,
  read: (sessionId: string) => Promise<WorkshopRecallLoadedDocument>
): Promise<WorkshopRecallSavedSession> {
  if (sessionId === liveSessionId) {
    return { kind: 'live-session' };
  }
  const loaded = await read(sessionId);
  if (!loaded.document) {
    switch (loaded.reason) {
      case 'missing':
        return { kind: 'unknown-session' };
      case 'conflict':
        return { kind: 'ambiguous-session' };
      case 'busy':
      case 'recovery-required':
      case 'newer-version':
      case 'unreadable':
        return { kind: loaded.reason };
      default:
        return assertNever(loaded.reason);
    }
  }
  const turn = turnId === undefined ? 'none' : loaded.document.entries.some((entry) => entry.turnId === turnId) ? 'found' : 'gone';
  return { kind: 'found', sessionId, turn };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled saved-session read: ${JSON.stringify(value)}`);
}
