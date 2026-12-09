/**
 * Dismiss (ADR 2026-12-04 D2): ids only, behind the session-operation gate,
 * kept on the turn as `trailerWarningDismissed`, answered by request id, and
 * never told to the persona. The field is optional, exact and forward-only:
 * a session saved before this epic reads unchanged.
 */

import { MessageType, type WorkshopDismissTrailerWarningMessage, type WorkshopTurn } from '@messages';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopTrailerWarningHandler } from '@handlers/domain/workshop/WorkshopTrailerWarningHandler';
import { workshopTrailerOutcomeFrames } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerOutcomesFrame';
import { decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';

const DROPPED_SEARCH = '<prose-minion-passage-search>\n<question>Where does the light come from?</question>\n<excerpt/>\n</prose-minion-passage-search>';

function roomWithDroppedSearch() {
  const scripted = new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister on the bank.');
  const reply = scripted.hostMessage('Find the light.', { reply: DROPPED_SEARCH });
  return { scripted, session: scripted.session, reply };
}

function handlerFor(session: WorkshopSessionService) {
  const posted: unknown[] = [];
  const effects = { postSessionState: jest.fn(), markDirty: jest.fn(), reportError: jest.fn() };
  const log = { appendLine: jest.fn() };
  const handler = new WorkshopTrailerWarningHandler(session, effects, (message) => { posted.push(message); return Promise.resolve(true); }, log as never);
  return { handler, effects, posted, log };
}

const dismiss = (payload: Record<string, unknown>): WorkshopDismissTrailerWarningMessage =>
  ({ type: MessageType.WORKSHOP_DISMISS_TRAILER_WARNING, source: 'webview.workshop', payload, timestamp: 1 } as unknown as WorkshopDismissTrailerWarningMessage);

describe('Dismiss (D2)', () => {
  it('keeps the dismissal on the turn, saves, posts the room and answers by request id', async () => {
    const { session, reply } = roomWithDroppedSearch();
    const { handler, effects, posted, log } = handlerFor(session);
    await handler.handleDismiss(dismiss({ requestId: 'r-1', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    expect(session.readRoomTurn(reply.id)?.trailerWarningDismissed).toBe(true);
    expect(effects.markDirty).toHaveBeenCalledWith('trailer warning dismissed');
    expect(effects.postSessionState).toHaveBeenCalled();
    expect(posted).toEqual([expect.objectContaining({
      type: MessageType.WORKSHOP_TRAILER_WARNING_RESULT,
      payload: { requestId: 'r-1', roomRevision: session.readRoomRevision(), turnId: reply.id, outcome: 'dismissed', message: '' }
    })]);
    expect(log.appendLine).toHaveBeenCalledWith(`[WorkshopTrailerWarningHandler] Dismiss kept turn=${reply.id}`);
  });

  it.each([
    ['another room', (revision: number, id: string) => ({ roomRevision: revision + 1, turnId: id }), 'room-changed'],
    ['a turn the room does not hold', (revision: number) => ({ roomRevision: revision, turnId: 'turn-404' }), 'no-turn']
  ])('refuses %s, with the writer\'s words, and changes nothing', async (_case, ids, reason) => {
    const { session, reply } = roomWithDroppedSearch();
    const { handler, effects, posted } = handlerFor(session);
    await handler.handleDismiss(dismiss({ requestId: 'r-2', ...ids(session.readRoomRevision(), reply.id) }));
    expect(session.readRoomTurn(reply.id)?.trailerWarningDismissed).toBeUndefined();
    expect(effects.markDirty).not.toHaveBeenCalled();
    expect(posted).toEqual([expect.objectContaining({ payload: expect.objectContaining({ outcome: 'refused', reason }) })]);
  });

  it('refuses a reply with no warning, and a second Dismiss', async () => {
    const { session, reply, scripted } = roomWithDroppedSearch();
    const { handler, posted } = handlerFor(session);
    const plain = scripted.hostMessage('Thank you.', { reply: 'Alice nodded.' });
    await handler.handleDismiss(dismiss({ requestId: 'r-3', roomRevision: session.readRoomRevision(), turnId: plain.id }));
    await handler.handleDismiss(dismiss({ requestId: 'r-4', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    await handler.handleDismiss(dismiss({ requestId: 'r-5', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    expect(posted.map((message) => (message as { payload: { outcome: string; reason?: string } }).payload))
      .toEqual([
        expect.objectContaining({ outcome: 'refused', reason: 'no-warning' }),
        expect.objectContaining({ outcome: 'dismissed' }),
        expect.objectContaining({ outcome: 'refused', reason: 'no-warning' })
      ]);
  });

  it('reports a Dismiss that names no request, room or turn', async () => {
    const { session } = roomWithDroppedSearch();
    const { handler, effects, posted } = handlerFor(session);
    await handler.handleDismiss(dismiss({ turnId: 'turn-1' }));
    expect(effects.reportError).toHaveBeenCalledWith("That warning couldn't be dismissed.");
    expect(posted).toEqual([]);
  });

  it('answers session-operation when the gate blocks it', () => {
    const { session, reply } = roomWithDroppedSearch();
    const { handler, posted } = handlerFor(session);
    let blocked: ((reason: string, message: never) => void) | undefined;
    handler.registerRoutes((_type, _handler, _action, onBlocked) => { blocked = onBlocked; });
    blocked?.('saving', dismiss({ requestId: 'r-6', roomRevision: 1, turnId: reply.id }) as never);
    expect(posted).toEqual([expect.objectContaining({ payload: expect.objectContaining({ outcome: 'refused', reason: 'session-operation' }) })]);
  });

  it('is never told to the persona: the outcomes line is the same dismissed or not', () => {
    const { session, reply } = roomWithDroppedSearch();
    const before = workshopTrailerOutcomeFrames({ kind: 'host' }, () => session.readRoomLedger(), () => undefined);
    session.dismissTrailerWarning(session.readRoomRevision(), reply.id);
    expect(workshopTrailerOutcomeFrames({ kind: 'host' }, () => session.readRoomLedger(), () => undefined)).toEqual(before);
    expect(before).toHaveLength(1);
  });
});

describe('trailerWarningDismissed persistence (ADR 2026-07-30)', () => {
  // A copy of the authentic v2 session captured before category search (so before this epic), whose reply holds trailerOutcomes.
  const prior = () => JSON.parse(JSON.stringify(require('../../../../fixtures/workshop-session-v2-before-trailer-repair.json')));

  it('reads and reserializes the session saved before this epic with no new field', () => {
    const old = prior();
    expect(JSON.stringify(old)).not.toContain('trailerWarning');
    expect(parseWorkshopPersistedSession(old)).toEqual(old);
    expect(decodeWorkshopPersistedSessionCheckpoint(old).session.workshop.turns).toEqual(old.workshop.turns);
  });

  it('round-trips true on a persona reply with outcomes, and refuses anything else', () => {
    const saved = prior();
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    reply.trailerWarningDismissed = true;
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const value of [false, 'yes', 1, {}]) {
      reply.trailerWarningDismissed = value;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    }
    reply.trailerWarningDismissed = true;
    const outcomes = reply.trailerOutcomes;
    delete reply.trailerOutcomes;
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    reply.trailerOutcomes = outcomes;
    const writer = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'user');
    writer.trailerWarningDismissed = true;
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });

  it('never persists the webview\'s view', () => {
    const saved = prior();
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    reply.trailerWarning = { rows: [], retry: 'offered' };
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });
});
