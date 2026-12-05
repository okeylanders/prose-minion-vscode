/**
 * Reactions as recall sees them (ADR 2026-12-04 D11): one row per reacted
 * message or part, positions from the ledger, reactors by kind and persona id
 * (the host as the room's host persona), the writer's first; and the
 * live-room reader, which shows a persona only turns it could see and says
 * whether the whole room could. *Alice*-style text, made-up ids.
 */

import type { WorkshopTurn, WorkshopTurnReaction } from '@messages';
import { workshopRecallReactedMessages } from '@/application/services/workshop/recall/WorkshopRecallReactions';
import { WorkshopLiveRoomReactionReader } from '@/application/services/workshop/WorkshopLiveRoomReactionReader';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';

const FIRST = 'The Mock Turtle’s song can stay.';
const SECOND = 'Cut the Gryphon’s second verse.';

function room() {
  const scripted = new ScriptedWorkshopRoom().start();
  const reply = scripted.hostMessage('What about the lobster quadrille?', { reply: `${FIRST}\n<prose-minion-split/>\n${SECOND}` });
  return { scripted, reply, turns: scripted.session.readRoomLedger() };
}

describe('workshopRecallReactedMessages', () => {
  it('draws a row per part with its ledger position, reactors by id, the writer first', () => {
    const { reply, turns } = room();
    const ask = turns.find((turn) => turn.role === 'user' && turn.content === 'What about the lobster quadrille?')!;
    const reactions: WorkshopTurnReaction[] = [
      { turnId: reply.id, part: 1, reaction: 'eyes', author: { kind: 'personaGuest', personaId: 'cliff' }, viaTurnId: 'turn-x', createdAt: 9 },
      { turnId: reply.id, part: 1, reaction: 'heart', author: { kind: 'writer' }, createdAt: 12 },
      { turnId: ask.id, reaction: 'fire', author: { kind: 'host' }, viaTurnId: reply.id, createdAt: 5 }
    ];
    const rows = workshopRecallReactedMessages(turns, reactions, 'jill');
    expect(rows.map((row) => [row.turnId, row.part, row.position])).toEqual([
      [ask.id, undefined, turns.indexOf(ask) + 1],
      [reply.id, 1, turns.findIndex((turn) => turn.id === reply.id) + 1]
    ]);
    expect(rows[0].reactions).toEqual([{ reaction: 'fire', by: { kind: 'persona', personaId: 'jill' }, createdAt: 5 }]);
    expect(rows[0].speaker.id).toBe('writer');
    expect(rows[1]).toMatchObject({ partCount: 2, text: SECOND, newestAt: 12 });
    expect(rows[1].reactions.map((reaction) => reaction.by)).toEqual([{ kind: 'writer' }, { kind: 'persona', personaId: 'cliff' }]);
    expect(rows[1].entry.kind).toBe('reply');
  });

  it('calls a split reply’s part-less reaction a whole-reply row, and skips a turn the room no longer holds', () => {
    const { reply, turns } = room();
    const rows = workshopRecallReactedMessages(turns, [
      { turnId: reply.id, reaction: 'heart', author: { kind: 'writer' }, createdAt: 1 },
      { turnId: 'turn-gone', reaction: 'heart', author: { kind: 'writer' }, createdAt: 2 }
    ], 'jill');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ wholeReply: true, partCount: 2, text: reply.content });
  });
});

describe('WorkshopLiveRoomReactionReader', () => {
  const visible = { id: 'turn-1', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', content: 'The Duchess sneezes.', timestamp: 1 } as WorkshopTurn;
  const privateCard = {
    id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'capability_result', personaId: 'jill', content: 'Read alice-ch6.md.', timestamp: 2,
    capability: { operation: 'resource.read', invokedBy: { kind: 'host' }, requestedByPersonaId: 'jill', status: 'ok', summary: 'Read alice-ch6.md.' }
  } as unknown as WorkshopTurn;
  const reader = new WorkshopLiveRoomReactionReader({
    readRoomLedger: () => [visible, privateCard],
    readRoomReactions: () => [
      { turnId: 'turn-1', reaction: 'heart', author: { kind: 'writer' }, createdAt: 3 },
      { turnId: 'turn-2', reaction: 'eyes', author: { kind: 'writer' }, createdAt: 4 }
    ],
    getSelectedPersonaId: () => 'jill'
  }, () => 'Europe/London');

  it('shows a reader only turns it could see, each saying whether the whole room could', () => {
    const host = reader.readLiveRoomReactions({ kind: 'host' });
    expect(host).toMatchObject({ timezone: 'Europe/London', turnCount: 2 });
    expect(host.messages.map((row) => [row.turnId, row.roomVisible])).toEqual([['turn-1', true], ['turn-2', false]]);
    const guest = reader.readLiveRoomReactions({ kind: 'personaGuest', personaId: 'cliff' });
    expect(guest.messages.map((row) => row.turnId)).toEqual(['turn-1']);
    expect(reader.readLiveRoomReactions(undefined).messages.map((row) => row.turnId)).toEqual(['turn-1']);
  });
});
