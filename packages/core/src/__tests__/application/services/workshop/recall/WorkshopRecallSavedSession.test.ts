/**
 * A go-to link's saved session, read by id (ADR 2026-12-04 D12, D13): found
 * with its turn found, gone or not named; the open room's own; and each
 * reason a read can fail, a locked file's two apart.
 */

import { workshopRecallSavedSession } from '@/application/services/workshop/recall/WorkshopRecallSavedSession';
import { buildWorkshopRecallDocument } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import { decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';

const document = buildWorkshopRecallDocument(
  decodeWorkshopPersistedSessionCheckpoint(require('../../../../fixtures/workshop-session-v2-wayfinding-bookmarks.json')).session
);
const SESSION = document.header.sessionId;
const TURN = document.entries[0].turnId;
const found = async () => ({ document, parsedBytes: 10 });

describe('workshopRecallSavedSession', () => {
  it('finds the session, and says whether its turn is there', async () => {
    await expect(workshopRecallSavedSession(SESSION, TURN, 'room-1', found)).resolves.toEqual({ kind: 'found', sessionId: SESSION, turn: 'found' });
    await expect(workshopRecallSavedSession(SESSION, 'turn-404', 'room-1', found)).resolves.toEqual({ kind: 'found', sessionId: SESSION, turn: 'gone' });
    await expect(workshopRecallSavedSession(SESSION, undefined, 'room-1', found)).resolves.toEqual({ kind: 'found', sessionId: SESSION, turn: 'none' });
  });

  it('never reads the open room\'s own session', async () => {
    const read = jest.fn(found);
    await expect(workshopRecallSavedSession(SESSION, TURN, SESSION, read)).resolves.toEqual({ kind: 'live-session' });
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', 'unknown-session'],
    ['conflict', 'ambiguous-session'],
    ['busy', 'busy'],
    ['recovery-required', 'recovery-required'],
    ['unreadable', 'unreadable']
  ] as const)('answers a read that found %s as %s', async (reason, kind) => {
    await expect(workshopRecallSavedSession(SESSION, TURN, 'room-1', async () => ({ reason }))).resolves.toEqual({ kind });
  });
});
