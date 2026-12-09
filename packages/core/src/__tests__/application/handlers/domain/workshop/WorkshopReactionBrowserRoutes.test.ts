/**
 * The Reactions tab's routes (ADR 2026-12-04 D10) through the real router,
 * slice composition and session:
 * - the open room's reacted messages come from its full ledger, by request id,
 *   and a room that changed is refused;
 * - a saved-sessions page is echoed by request id, its rows renamed to
 *   messages, superseded by a newer page, cancelled, and refused once the room
 *   is another;
 * - logs carry ids and counts, never a message's text.
 * *Alice*-style text, made-up ids.
 */

import { MessageType } from '@messages';
import { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';
import type { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import { roomWithTodos } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

const REPLY_SENTINEL = 'ZZQ-CHESHIRE-REPLY';

function pagerStub() {
  const pending: Array<{ request: { after?: string }; rows: { screen: string }; signal?: AbortSignal; resolve: (value: unknown) => void }> = [];
  const pager = {
    page: jest.fn((request: { after?: string }, rows: { screen: string }, signal?: AbortSignal) =>
      new Promise((resolve) => pending.push({ request, rows, signal, resolve })))
  } as unknown as WorkshopSavedScreenPager;
  return { pager, pending };
}

function reactionRoom() {
  const { session } = roomWithTodos(1);
  const reply = session.readRoomLedger().find((turn) => turn.participant === 'host')!;
  session.setWriterReaction(reply.id, 'heart', true);
  const { pager, pending } = pagerStub();
  const harness = createWorkshopRouteTestHarness({ session, savedScreens: { roomId: 'room-a', pager, openRooms: new WorkshopOpenRoomTodos() } });
  harness.postMessage.mockClear();
  return { ...harness, reply, pending };
}

const emptyPage = { read: 1, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0 };

describe('the Reactions tab’s routes', () => {
  it('answers the open room’s reacted messages by request id, and refuses a room that changed', async () => {
    const room = reactionRoom();
    const roomRevision = room.session.readRoomRevision();
    await room.router.route(message(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS, { requestId: 'l-1', roomRevision }) as never);
    const [answer] = room.posted(MessageType.WORKSHOP_LIVE_REACTIONS).map((entry) => entry.payload);
    expect(answer).toMatchObject({ requestId: 'l-1', roomRevision });
    expect(answer.messages).toEqual([expect.objectContaining({ turnId: room.reply.id, reactions: [expect.objectContaining({ reaction: 'heart', label: 'You' })] })]);

    await room.router.route(message(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS, { requestId: 'l-2', roomRevision: roomRevision - 1 }) as never);
    expect(room.posted(MessageType.WORKSHOP_LIVE_REACTIONS).at(-1).payload).toEqual({
      requestId: 'l-2', roomRevision: roomRevision - 1, error: 'The room changed before the reactions could be shown.'
    });
  });

  it('pages saved sessions by request id with the reaction rows, superseding and cancelling', async () => {
    const room = reactionRoom();
    const roomRevision = room.session.readRoomRevision();
    const first = room.router.route(message(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, { requestId: 'p-1', roomRevision }) as never);
    await Promise.resolve();
    const second = room.router.route(message(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, { requestId: 'p-2', roomRevision, after: 'walk-1|x' }) as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(room.pending).toHaveLength(2);
    expect(room.pending[0].signal?.aborted).toBe(true);
    expect(room.pending[1].rows.screen).toBe('reaction');
    expect(room.pending[1].request).toEqual({ after: 'walk-1|x' });
    const row = { turnId: 'turn-9', speaker: 'Jill', text: REPLY_SENTINEL, message: { kind: 'reply', speaker: 'Jill', content: REPLY_SENTINEL, timestamp: 1 }, reactions: [], newestAt: 1 };
    room.pending[0].resolve({ kind: 'page', page: { ...emptyPage, sessions: [] } });
    room.pending[1].resolve({ kind: 'page', page: { ...emptyPage, sessions: [{ sessionId: 'alice-1', title: 'Tea', savedAt: 'x', items: [row] }] } });
    await Promise.all([first, second]);
    const pages = room.posted(MessageType.WORKSHOP_REACTION_PAGE).map((entry) => entry.payload);
    expect(pages).toEqual([{ requestId: 'p-2', roomRevision, page: { ...emptyPage, sessions: [{ sessionId: 'alice-1', title: 'Tea', savedAt: 'x', messages: [row] }] } }]);

    const reading = room.router.route(message(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, { requestId: 'p-3', roomRevision }) as never);
    await Promise.resolve();
    await Promise.resolve();
    await room.router.route(message(MessageType.WORKSHOP_CANCEL_REACTION_PAGE, { requestId: 'p-3' }) as never);
    expect(room.pending[2].signal?.aborted).toBe(true);
    room.pending[2].resolve({ kind: 'walk-expired' });
    await reading;
    expect(room.posted(MessageType.WORKSHOP_REACTION_PAGE)).toHaveLength(1);

    const lines = (room.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line)).join('\n');
    expect(lines).toContain('reaction page sent (requestId=p-2');
    expect(lines).not.toContain(REPLY_SENTINEL);
  });

  it('refuses a page for a room that is no longer on screen, and a page with no pager', async () => {
    const room = reactionRoom();
    await room.router.route(message(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, { requestId: 'p-1', roomRevision: -5 }) as never);
    expect(room.posted(MessageType.WORKSHOP_REACTION_PAGE).at(-1).payload).toEqual({
      requestId: 'p-1', roomRevision: -5, error: 'The room changed before the reactions could be shown.'
    });
    const { session } = roomWithTodos(1);
    const bare = createWorkshopRouteTestHarness({ session });
    await bare.router.route(message(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, { requestId: 'p-2', roomRevision: session.readRoomRevision() }) as never);
    expect(bare.posted(MessageType.WORKSHOP_REACTION_PAGE).at(-1).payload).toMatchObject({ requestId: 'p-2', error: 'The saved sessions couldn’t be read just now.' });
  });
});
