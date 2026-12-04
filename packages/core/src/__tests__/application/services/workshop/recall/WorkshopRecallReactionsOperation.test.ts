/**
 * `transcript.reactions` (ADR 2026-12-04 D11) through the real store,
 * coordinator, recall service, capability and codec:
 * - a saved session's reacted messages, by ref, reactions by id and who;
 * - the open room's rows from its port, first, and the page withheld from
 *   publication when one holds a turn the room could not see;
 * - both filters on one reaction; pages by the shared rule, each next call
 *   decoding through the codec as written; a page past the end in words;
 * - rows ids and labels only, never a glyph; logs counts, never text.
 * *Alice*-style text, made-up ids.
 */

import type { WorkshopTranscriptEntry } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import { WorkshopTranscriptRecallCapability } from '@/application/services/workshop/recall/WorkshopTranscriptRecallCapability';
import type {
  WorkshopLiveRoomReactionRow,
  WorkshopLiveRoomReactions
} from '@/application/services/workshop/recall/WorkshopLiveRoomReactions';
import { workshopRecallReactionsCall } from '@/application/services/workshop/recall/WorkshopRecallReactionList';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD, type WorkshopTranscriptReactionsRequest } from '@shared/types/workshopCapabilities';
import { saveRecallRoom } from './workshopRecallFixtures';

const NOW = Date.parse('2026-10-05T12:00:00.000Z');
const REPLY = 'The Mock Turtle should sob between verses, not after them.';
const LIVE_TEXT = 'ZZQ-LIVE-REACTED-TEXT the Gryphon dances alone.';
const codec = new WorkshopCapabilityXmlCodec();

function liveRow(turnId: string, position: number, roomVisible: boolean, reaction: 'heart' | 'fire' = 'heart'): WorkshopLiveRoomReactionRow {
  return {
    turnId,
    position,
    speaker: { id: 'jill', label: 'Jill' },
    text: `${LIVE_TEXT} ${position}`,
    entry: { kind: 'reply', speaker: 'Jill', content: LIVE_TEXT, timestamp: NOW } as unknown as WorkshopTranscriptEntry,
    reactions: [{ reaction, by: { kind: 'writer' }, createdAt: NOW - 60_000 }],
    newestAt: NOW - 60_000,
    roomVisible
  };
}

async function setup(liveRows: WorkshopLiveRoomReactionRow[] = []) {
  let replyId = '';
  const saved = await saveRecallRoom('Lobster quadrille', (session, advance) => {
    session.setSessionScope('open');
    session.beginPersonaMessage('run-1', 'Read the quadrille.');
    advance(60_000);
    replyId = session.completeRun('run-1', REPLY, undefined, false, 'runtime-host')!.id;
    session.setWriterReaction(replyId, 'heart', true);
    session.setWriterReaction(replyId, 'mind-blown', true);
  });
  const live: WorkshopLiveRoomReactions = {
    readLiveRoomReactions: jest.fn(() => ({ timezone: 'America/Chicago', turnCount: 99, messages: liveRows }))
  };
  const service = new WorkshopTranscriptRecallService(saved.store, saved.coordinator, saved.log, { liveReactions: live });
  const capability = new WorkshopTranscriptRecallCapability(
    service, saved.log, { requestId: 'host-request', personaId: 'jill', owner: { kind: 'host' }, signal: new AbortController().signal }, () => NOW
  );
  const ask = (request: Omit<WorkshopTranscriptReactionsRequest, 'capability'>) =>
    capability.fulfill({ capability: 'transcript.reactions', ...request });
  return { saved, replyId, live, ask, capability };
}

describe('transcript.reactions', () => {
  it('lists a saved session’s reacted message by ref, each reaction by id and who, with a manifest row', async () => {
    const { saved, replyId, ask, capability } = await setup();
    const result = await ask({ scope: 'saved' });
    expect(result).toMatchObject({ capability: 'transcript.reactions', status: 'success', metadata: { outcome: 'reactions', total: 1, page: 1, pages: 1 } });
    expect(result.content).toContain(`- ${saved.savedSessionId}/${replyId}`);
    expect(result.content).toContain('reactions: heart (writer), mind-blown (writer)');
    expect(result.content).toContain(REPLY);
    expect(result.content).toContain('Saved session “Lobster quadrille”');
    expect(result.content).not.toMatch(/❤️|🤯/);
    expect(result.content).not.toContain('Next page:');
    expect(result.metadata).not.toHaveProperty(WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD);
    expect(capability.deliveredSources(result)).toEqual([{ kind: 'transcript', label: 'Reactions', sizeChars: result.content!.length }]);
  });

  it('puts the open room first and withholds a page holding a turn the room could not see', async () => {
    const { ask, live, saved } = await setup([liveRow('turn-2', 2, true), liveRow('turn-4', 4, false, 'fire')]);
    const result = await ask({});
    expect(live.readLiveRoomReactions).toHaveBeenCalledWith({ kind: 'host' });
    const content = result.content!;
    expect(content.indexOf('\nThis conversation\n')).toBeGreaterThan(-1);
    expect(content.indexOf('\nThis conversation\n')).toBeLessThan(content.indexOf('\nSaved session “'));
    expect(content).toMatch(/- current@[^/\s]+\/turn-2 · turn 2/);
    expect(result.metadata).toMatchObject({ [WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD]: 'open-room-private-turn', withheldTurns: ['turn-4'], total: 3 });
    const logs = saved.log.appendLine.mock.calls.map(([line]: [string]) => line).join('\n');
    expect(logs).toContain('reactions scope=all');
    expect(logs).not.toContain('ZZQ-LIVE-REACTED-TEXT');
    expect(logs).not.toContain(REPLY);
  });

  it('applies both filters to one reaction', async () => {
    const { ask } = await setup([liveRow('turn-2', 2, true, 'fire')]);
    expect((await ask({ reactions: ['fire'] })).metadata).toMatchObject({ total: 1 });
    expect((await ask({ reactions: ['heart', 'fire'] })).metadata).toMatchObject({ total: 2 });
    expect((await ask({ reactions: ['heart'], by: 'persona' })).metadata).toMatchObject({ total: 0 });
    expect((await ask({ by: 'writer', scope: 'current' })).metadata).toMatchObject({ total: 1 });
  });

  it('pages by the shared rule, each next call decoding as written, and answers a page past the end in words', async () => {
    const rows = Array.from({ length: PROMPT_BUDGETS.workshopTranscriptRecall.reactionRows + 3 }, (_, index) => liveRow(`turn-${index + 1}`, index + 1, true));
    const { ask } = await setup(rows);
    const first = await ask({ scope: 'current', reactions: ['heart'], by: 'writer' });
    expect(first.metadata).toMatchObject({ page: 1, pages: 2 });
    const next = /Next page: (<prose-minion-tool-call[^\n]*<\/prose-minion-tool-call>)/.exec(first.content!)?.[1];
    expect(next).toBe(workshopRecallReactionsCall({ scope: 'current', reactions: ['heart'], by: 'writer' }, 2));
    expect(codec.inspect(next!)).toEqual({
      kind: 'request', request: { capability: 'transcript.reactions', scope: 'current', reactions: ['heart'], by: 'writer', page: 2 }
    });
    const second = await ask({ scope: 'current', reactions: ['heart'], by: 'writer', page: 2 });
    expect(second.metadata).toMatchObject({ page: 2, pages: 2, shown: expect.arrayContaining([expect.objectContaining({ ref: expect.stringMatching(/turn-28$/) })]) });
    expect(second.content).not.toContain('Next page:');
    const past = await ask({ scope: 'current', page: 9 });
    expect(past.content).toContain('page 9 is past the last page');
  });

  it('decodes the codec’s forms and refusals', () => {
    const call = (body: string) => codec.inspect(`<prose-minion-tool-call name="transcript.reactions">${body}</prose-minion-tool-call>`);
    expect(call('')).toEqual({ kind: 'request', request: { capability: 'transcript.reactions' } });
    expect(call('<reaction>Thumbs Up</reaction>')).toEqual({ kind: 'request', request: { capability: 'transcript.reactions', reactions: ['thumbs-up'] } });
    expect(call('<reaction>❤️</reaction>')).toMatchObject({ kind: 'invalid', reason: 'unknown-reaction', field: 'reaction' });
    expect(call('<reaction>heart</reaction><reaction>HEART</reaction>')).toMatchObject({ kind: 'invalid', reason: 'duplicate-reaction' });
    expect(call(['heart', 'fire', 'eyes', 'grimace', 'sparkles', 'thumbs-up'].map((id) => `<reaction>${id}</reaction>`).join('')))
      .toMatchObject({ kind: 'invalid', reason: 'too-many-reactions' });
    expect(call('<by>someone</by>')).toMatchObject({ kind: 'invalid', reason: 'invalid-reactor', field: 'by' });
    expect(call('<scope>everywhere</scope>')).toMatchObject({ kind: 'invalid', reason: 'invalid-scope' });
    expect(call('<page>0</page>')).toMatchObject({ kind: 'invalid', reason: 'invalid-page' });
    expect(call('<query>tea</query>')).toMatchObject({ kind: 'invalid', reason: 'unexpected-field', field: 'query' });
    expect(call('<by>persona</by><page>3</page>')).toEqual({ kind: 'request', request: { capability: 'transcript.reactions', by: 'persona', page: 3 } });
  });
});
