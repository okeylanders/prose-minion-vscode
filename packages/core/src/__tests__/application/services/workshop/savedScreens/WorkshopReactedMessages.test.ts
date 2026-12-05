/**
 * The Reactions tab's rows (ADR 2026-12-04 D10): one per reacted message, or
 * per part of a split reply (R3); personas' reactions count, named by who
 * made them (R2); the writer's own message shows when a persona reacted to it;
 * a split reply's part-less reaction is a whole-reply row; the message is the
 * preview's own copy; rows keep thread order. Made-up text, *Alice*-style.
 */

import type { WorkshopTurnReaction } from '@messages';
import { workshopReactedMessages, WORKSHOP_REACTION_SCREEN_ROWS } from '@/application/services/workshop/savedScreens/WorkshopReactedMessages';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';

const FIRST = 'The Dormouse doesn’t need a speech.';
const SECOND = 'Let the teapot carry the scene.';

function room() {
  const scripted = new ScriptedWorkshopRoom().start();
  const plain = scripted.hostMessage('Read the tea party.', { reply: 'The Hatter talks too much.' });
  const split = scripted.hostMessage('And the ending?', { reply: `${FIRST}\n<prose-minion-split/>\n${SECOND}` });
  const turns = scripted.session.readRoomLedger();
  const writerAsk = turns.find((turn) => turn.participant === 'writer' && turn.content === 'And the ending?')!;
  return { scripted, plain, split, turns, writerAsk };
}

const writer = { kind: 'writer' as const };

describe('workshopReactedMessages', () => {
  it('draws one row per message or part, writer reactions first, in thread order', () => {
    const { plain, split, turns, writerAsk } = room();
    const host = turns.find((turn) => turn.participant === 'host')!.personaId!;
    const reactions: WorkshopTurnReaction[] = [
      { turnId: split.id, part: 1, reaction: 'heart', author: writer, createdAt: 30 },
      { turnId: plain.id, reaction: 'fire', author: writer, createdAt: 10 },
      { turnId: split.id, part: 1, reaction: 'mind-blown', author: { kind: 'host' }, viaTurnId: split.id, createdAt: 40 },
      { turnId: split.id, part: 0, reaction: 'thumbs-up', author: writer, createdAt: 20 },
      { turnId: writerAsk.id, reaction: 'eyes', author: { kind: 'host' }, viaTurnId: split.id, createdAt: 50 }
    ];
    const rows = workshopReactedMessages(turns, reactions, host);

    expect(rows.map((row) => [row.turnId, row.part])).toEqual([
      [plain.id, undefined],
      [writerAsk.id, undefined],
      [split.id, 0],
      [split.id, 1]
    ]);
    const [plainRow, askRow, firstPart, secondPart] = rows;
    expect(plainRow).toMatchObject({ message: { content: 'The Hatter talks too much.' }, newestAt: 10 });
    // A row that is not a part sends its text once, in the preview (PR #405 review F7).
    expect(plainRow).not.toHaveProperty('text');
    expect(plainRow).not.toHaveProperty('partCount');
    expect(askRow).toMatchObject({ speaker: 'You', message: { content: 'And the ending?' } });
    expect(askRow).not.toHaveProperty('identity');
    expect(askRow.reactions).toEqual([expect.objectContaining({ reaction: 'eyes', author: { kind: 'host' } })]);
    expect(firstPart).toMatchObject({ part: 0, partCount: 2, text: FIRST });
    expect(secondPart).toMatchObject({ part: 1, partCount: 2, text: SECOND, newestAt: 40, identity: host });
    expect(secondPart.reactions.map((reaction) => [reaction.reaction, reaction.label])).toEqual([
      ['heart', 'You'],
      ['mind-blown', expect.not.stringMatching(/^You$/)]
    ]);
    // The message is the preview's: the whole reply, never a part.
    expect(secondPart.message.content).toBe(split.content);
  });

  it('calls a split reply’s part-less reaction a whole-reply row', () => {
    const { split, turns } = room();
    const [row] = workshopReactedMessages(turns, [{ turnId: split.id, reaction: 'heart', author: writer, createdAt: 1 }], 'jill');
    expect(row).toMatchObject({ wholeReply: true, partCount: 2, message: { content: split.content } });
    expect(row).not.toHaveProperty('text');
    expect(row).not.toHaveProperty('part');
  });

  it('draws nothing for a reaction on a turn the room no longer holds', () => {
    const { turns } = room();
    expect(workshopReactedMessages(turns, [{ turnId: 'turn-gone', reaction: 'heart', author: writer, createdAt: 1 }], 'jill')).toEqual([]);
    expect(workshopReactedMessages(turns, [], 'jill')).toEqual([]);
  });

  it('reads a saved session’s rows through the screen’s row port', () => {
    const { scripted, plain } = room();
    scripted.session.setWriterReaction(plain.id, 'fire', true);
    const turns = scripted.session.readRoomLedger();
    const session = {
      workshop: { turns, reactions: scripted.session.readRoomReactions(), participants: { host: { personaId: 'jill' } } }
    } as never;
    expect(WORKSHOP_REACTION_SCREEN_ROWS.screen).toBe('reaction');
    expect(WORKSHOP_REACTION_SCREEN_ROWS.rowsOf(session).map((row) => row.turnId)).toEqual([plain.id]);
  });
});
