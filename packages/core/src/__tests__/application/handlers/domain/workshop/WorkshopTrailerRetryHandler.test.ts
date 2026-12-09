/**
 * Try again (ADR 2026-12-04 D5) at the handler, with the room's message
 * path faked: ids only, every check before anything is awaited and again
 * after the host's aid, one attempt per press, and the run's payload built
 * from the ledger. The session fields it leaves are optional, exact and
 * forward-only: the session saved before this epic reads unchanged.
 */

import { MessageType, type WorkshopTrailerRetryMessage, type WorkshopTurn } from '@messages';
import { WorkshopTrailerRetryHandler, type WorkshopTrailerRetryAid } from '@handlers/domain/workshop/WorkshopTrailerRetryHandler';
import type { WorkshopDirectedRun, WorkshopDirectedRunResult } from '@handlers/domain/workshop/WorkshopRouteContracts';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';

const DROPPED = '<prose-minion-passage-search>\n<question>Where does the White Rabbit run?</question>\n<excerpt/>\n</prose-minion-passage-search>';

function setUp(options: { aid?: WorkshopTrailerRetryAid; ran?: WorkshopDirectedRunResult } = {}) {
  const scripted = new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister on the bank.');
  const reply = scripted.hostMessage('Find the rabbit.', { reply: DROPPED });
  const session = scripted.session;
  const state = { running: false, sessionOperation: false };
  const runs: WorkshopDirectedRun[] = [];
  const posted: Array<{ type: MessageType; payload: Record<string, unknown> }> = [];
  const log = { appendLine: jest.fn() };
  const replaced = new Set<() => void>();
  const replaceRoom = () => replaced.forEach((listener) => listener());
  const handler = new WorkshopTrailerRetryHandler(session, {
    activeRunLabel: () => (state.running ? 'response' : undefined),
    sessionOperationPending: () => state.sessionOperation,
    onRoomReplaced: (listener) => {
      replaced.add(listener as () => void);
      return () => replaced.delete(listener as () => void);
    },
    warningRoom: () => ({ ledger: () => session.readRoomLedger(), authorPresent: () => true }),
    runDirected: async (_target, run) => { runs.push(run); return options.ran ?? { committed: false, cancelled: true }; }
  }, options.aid ?? { prepare: async (turn) => turn.droppedTrailerFrames ?? [] }, (message) => {
    posted.push(message as never);
    return Promise.resolve(true);
  }, log as never);
  return { scripted, session, reply, state, runs, posted, handler, log, replaced, replaceRoom };
}

const press = (payload: Record<string, unknown>): WorkshopTrailerRetryMessage =>
  ({ type: MessageType.WORKSHOP_TRAILER_RETRY, source: 'webview.workshop', payload, timestamp: 1 } as unknown as WorkshopTrailerRetryMessage);
const results = (posted: Array<{ type: MessageType; payload: Record<string, unknown> }>) =>
  posted.filter((message) => message.type === MessageType.WORKSHOP_TRAILER_RETRY_RESULT).map((message) => message.payload);

describe('Try again at the handler (D5)', () => {
  it('runs the reply\'s author with the host\'s line and a frame built from the ledger', async () => {
    const { session, reply, runs, handler } = setUp();
    await handler.handleRetry(press({ requestId: 'r-1', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    expect(runs).toHaveLength(1);
    expect(runs[0].trailerRetry).toEqual({ sourceTurnId: reply.id });
    expect(runs[0].displayText).toBe('Asked Jill to send the passage search again.');
    expect(runs[0].frame).toContain('<workshop-trailer-retry');
    expect(runs[0].frame).toContain('Where does the White Rabbit run?');
    expect(runs[0].frame).not.toContain('<workshop-trailer-outcomes');
  });

  it('answers a stopped run as failed, with nothing recorded', async () => {
    const { session, reply, posted, handler } = setUp({ ran: { committed: false, cancelled: true } });
    const before = session.readRoomLedger().length;
    await handler.handleRetry(press({ requestId: 'r-1', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    expect(results(posted)).toEqual([expect.objectContaining({ requestId: 'r-1', outcome: 'failed', reason: 'stopped' })]);
    expect(session.readRoomLedger()).toHaveLength(before);
  });

  it('refuses before anything is awaited: another room, a run going, no such turn, not the latest', async () => {
    const aid = jest.fn(async () => []);
    const { scripted, session, reply, state, runs, posted, handler } = setUp({ aid: { prepare: aid } });
    await handler.handleRetry(press({ requestId: 'a', roomRevision: session.readRoomRevision() + 1, turnId: reply.id }));
    state.running = true;
    await handler.handleRetry(press({ requestId: 'b', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    state.running = false;
    await handler.handleRetry(press({ requestId: 'c', roomRevision: session.readRoomRevision(), turnId: 'turn-404' }));
    scripted.hostMessage('Never mind.', { reply: 'Of course.' });
    await handler.handleRetry(press({ requestId: 'd', roomRevision: session.readRoomRevision(), turnId: reply.id }));
    expect(results(posted).map(({ requestId, reason }) => [requestId, reason])).toEqual([
      ['a', 'room-changed'], ['b', 'run-active'], ['c', 'no-turn'], ['d', 'not-offered']
    ]);
    expect(runs).toHaveLength(0);
    expect(aid).not.toHaveBeenCalled();
  });

  it('checks again after the host\'s aid, and a room that moved refuses with nothing run', async () => {
    let state: { running: boolean } | undefined;
    const set = setUp({ aid: { prepare: async () => { state!.running = true; return []; } } });
    state = set.state;
    await set.handler.handleRetry(press({ requestId: 'r-1', roomRevision: set.session.readRoomRevision(), turnId: set.reply.id }));
    expect(results(set.posted)).toEqual([expect.objectContaining({ outcome: 'refused', reason: 'run-active' })]);
    expect(set.runs).toHaveLength(0);
  });

  it('refuses a press while a session operation is pending, before the aid and again after it (PR #417 P2-2)', async () => {
    const aid = jest.fn(async () => []);
    const before = setUp({ aid: { prepare: aid } });
    before.state.sessionOperation = true;
    await before.handler.handleRetry(press({ requestId: 'r-0', roomRevision: before.session.readRoomRevision(), turnId: before.reply.id }));
    expect(results(before.posted)).toEqual([expect.objectContaining({ outcome: 'refused', reason: 'session-operation' })]);
    expect(aid).not.toHaveBeenCalled();

    // Save, rename or Open pressed while the helper works: the revision has not moved yet, but nothing is recorded or run.
    let state: { sessionOperation: boolean } | undefined;
    const during = setUp({ aid: { prepare: async () => { state!.sessionOperation = true; return []; } } });
    state = during.state;
    const turns = during.session.readRoomLedger().length;
    await during.handler.handleRetry(press({ requestId: 'r-1', roomRevision: during.session.readRoomRevision(), turnId: during.reply.id }));
    expect(results(during.posted)).toEqual([expect.objectContaining({ outcome: 'refused', reason: 'session-operation' })]);
    expect(during.runs).toHaveLength(0);
    expect(during.session.readRoomLedger()).toHaveLength(turns);
  });

  it('aborts the aid when the room is replaced, and refuses the press with nothing run (PR #417 P3-3)', async () => {
    let signal: AbortSignal | undefined;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const set = setUp({ aid: { prepare: async (_turn, aborted) => { signal = aborted; await gate; return []; } } });
    const pressed = set.handler.handleRetry(press({ requestId: 'r-1', roomRevision: set.session.readRoomRevision(), turnId: set.reply.id }));
    await Promise.resolve();
    expect(signal?.aborted).toBe(false);

    set.replaceRoom();
    expect(signal?.aborted).toBe(true);
    release();
    await pressed;
    expect(results(set.posted)).toEqual([expect.objectContaining({ outcome: 'refused', reason: 'room-changed' })]);
    expect(set.runs).toHaveLength(0);
  });

  it('aborts the aid when the panel closes, answers nothing and runs nothing, and stops listening (PR #417 P3-3)', async () => {
    let signal: AbortSignal | undefined;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const set = setUp({ aid: { prepare: async (_turn, aborted) => { signal = aborted; await gate; return []; } } });
    const pressed = set.handler.handleRetry(press({ requestId: 'r-1', roomRevision: set.session.readRoomRevision(), turnId: set.reply.id }));
    await Promise.resolve();

    set.handler.dispose();
    expect(signal?.aborted).toBe(true);
    expect(set.replaced.size).toBe(0);
    release();
    await pressed;
    expect(results(set.posted)).toEqual([]);
    expect(set.runs).toHaveLength(0);
  });

  it('takes one attempt per press: a second press while the first is prepared is refused', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const { session, reply, runs, posted, handler } = setUp({ aid: { prepare: async () => { await gate; return []; } } });
    const ids = { roomRevision: session.readRoomRevision(), turnId: reply.id };
    const first = handler.handleRetry(press({ requestId: 'r-1', ...ids }));
    await handler.handleRetry(press({ requestId: 'r-2', ...ids }));
    release();
    await first;
    expect(results(posted).map(({ requestId, reason }) => [requestId, reason ?? 'ran'])).toEqual([['r-2', 'already-asked'], ['r-1', 'stopped']]);
    expect(runs).toHaveLength(1);
  });

  it('posts nothing for a malformed press, and logs no text', async () => {
    const { posted, handler, log } = setUp();
    await handler.handleRetry(press({ requestId: 'r-1', turnId: 7 }));
    expect(results(posted)).toEqual([]);
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/Rabbit|Alice/);
  });
});

describe('the retry fields\' persistence (ADR 2026-07-30)', () => {
  const prior = () => JSON.parse(JSON.stringify(require('../../../../fixtures/workshop-session-v2-before-trailer-repair.json')));
  const turnsOf = (saved: { workshop: { turns: WorkshopTurn[] } }) => ({
    reply: saved.workshop.turns.find((turn) => turn.role === 'assistant' && turn.participant === 'host') as unknown as Record<string, unknown>,
    writer: saved.workshop.turns.find((turn) => turn.role === 'user') as unknown as Record<string, unknown>
  });

  it('reads the session saved before this epic, which holds none of them', () => {
    const old = prior();
    expect(JSON.stringify(old)).not.toMatch(/droppedTrailerFrames|trailerRetry/);
    expect(parseWorkshopPersistedSession(old)).toEqual(old);
  });

  it('round-trips each field where it belongs, exactly, and refuses anything else', () => {
    const saved = prior();
    const { reply, writer } = turnsOf(saved);
    reply.droppedTrailerFrames = [{ kind: 'passage-search', text: DROPPED }, { kind: 'memory', text: '<prose-minion-memory-proposal>', cut: true }];
    reply.trailerRetryAnswer = { sourceTurnId: 'turn-1', trailersOnly: true };
    writer.trailerRetryRequest = { sourceTurnId: 'turn-1' };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const [turn, key, value] of [
      [reply, 'droppedTrailerFrames', [{ kind: 'reaction', text: 'x' }]],
      [reply, 'droppedTrailerFrames', [{ kind: 'memory', text: 'x', cut: false }]],
      [reply, 'droppedTrailerFrames', [{ kind: 'memory', text: 'x', extra: 1 }]],
      [reply, 'trailerRetryAnswer', { sourceTurnId: 'turn-1' }],
      [writer, 'trailerRetryRequest', { sourceTurnId: '' }],
      [writer, 'trailerRetryAnswer', { sourceTurnId: 'turn-1', trailersOnly: false }],
      [reply, 'trailerRetryRequest', { sourceTurnId: 'turn-1' }]
    ] as const) {
      const was = (turn as Record<string, unknown>)[key];
      (turn as Record<string, unknown>)[key] = value;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
      if (was === undefined) {
        delete (turn as Record<string, unknown>)[key];
      } else {
        (turn as Record<string, unknown>)[key] = was;
      }
    }
  });
});
