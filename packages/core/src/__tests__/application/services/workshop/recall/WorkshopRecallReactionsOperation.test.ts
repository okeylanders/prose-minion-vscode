/**
 * `transcript.reactions` (ADR 2026-12-04 D11) through the real store,
 * coordinator, recall service, capability and codec:
 * - a saved session's reacted messages, by ref, reactions by id and who;
 * - the open room's rows from its port, first, and the page withheld from
 *   publication when one holds a turn the room could not see;
 * - both filters on one reaction; a list continues from the first message it
 *   did not show, each next call decoding as written, and a tight window still
 *   reaches every message once; a start past the end in words;
 * - publication withheld when any match, shown or not, is private to the room;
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
import { renderWorkshopRecallReactions, WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS, workshopRecallReactionsCall } from '@/application/services/workshop/recall/WorkshopRecallReactionList';
import { listWorkshopRecallReactions } from '@/application/services/workshop/recall/WorkshopRecallReactionQuery';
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
    expect(result).toMatchObject({ capability: 'transcript.reactions', status: 'success', metadata: { outcome: 'reactions', total: 1, start: 1 } });
    expect(result.metadata).not.toHaveProperty('next');
    expect(result.content).toContain(`- ${saved.savedSessionId}/${replyId}`);
    expect(result.content).toContain('reactions: heart (writer), mind-blown (writer)');
    expect(result.content).toContain(REPLY);
    expect(result.content).toContain('Saved session “Lobster quadrille”');
    expect(result.content).not.toMatch(/❤️|🤯/);
    expect(result.content).not.toContain('Next:');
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

  it('withholds publication when a private match counts in the total, though no private row is shown (PR #411 P2-1)', async () => {
    const rows = [liveRow('turn-1', 1, true), ...Array.from({ length: PROMPT_BUDGETS.workshopTranscriptRecall.reactionRows }, (_, index) => liveRow(`turn-${index + 2}`, index + 2, true)), liveRow('turn-99', 99, false, 'fire')];
    const { ask } = await setup(rows);
    const first = await ask({ scope: 'current' });
    expect(first.content).not.toMatch(/turn-99/);
    expect(first.metadata).toMatchObject({ [WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD]: 'open-room-private-turn', withheldTurns: ['turn-99'], total: rows.length });
    // Past the private row too, the list is still withheld: its position counts it.
    const tail = await ask({ scope: 'current', start: rows.length });
    expect(tail.metadata).toMatchObject({ [WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD]: 'open-room-private-turn' });
    // Filtered so the private turn no longer matches, the list publishes.
    const visibleOnly = await ask({ scope: 'current', reactions: ['heart'] });
    expect(visibleOnly.metadata).toMatchObject({ total: rows.length - 1 });
    expect(visibleOnly.metadata).not.toHaveProperty(WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD);
  });

  it('applies both filters to one reaction', async () => {
    const { ask } = await setup([liveRow('turn-2', 2, true, 'fire')]);
    expect((await ask({ reactions: ['fire'] })).metadata).toMatchObject({ total: 1 });
    expect((await ask({ reactions: ['heart', 'fire'] })).metadata).toMatchObject({ total: 2 });
    expect((await ask({ reactions: ['heart'], by: 'persona' })).metadata).toMatchObject({ total: 0 });
    expect((await ask({ by: 'writer', scope: 'current' })).metadata).toMatchObject({ total: 1 });
  });

  it('continues from the first message not shown, each next call decoding as written, and answers a start past the end in words', async () => {
    const rows = Array.from({ length: PROMPT_BUDGETS.workshopTranscriptRecall.reactionRows + 3 }, (_, index) => liveRow(`turn-${index + 1}`, index + 1, true));
    const { ask } = await setup(rows);
    const first = await ask({ scope: 'current', reactions: ['heart'], by: 'writer' });
    const startAt = PROMPT_BUDGETS.workshopTranscriptRecall.reactionRows + 1;
    expect(first.metadata).toMatchObject({ start: 1, next: startAt });
    const next = /Next: (<prose-minion-tool-call[^\n]*<\/prose-minion-tool-call>)/.exec(first.content!)?.[1];
    expect(next).toBe(workshopRecallReactionsCall({ scope: 'current', reactions: ['heart'], by: 'writer' }, startAt));
    expect(codec.inspect(next!)).toEqual({
      kind: 'request', request: { capability: 'transcript.reactions', scope: 'current', reactions: ['heart'], by: 'writer', start: startAt }
    });
    const second = await ask({ scope: 'current', reactions: ['heart'], by: 'writer', start: startAt });
    expect(second.metadata).toMatchObject({ start: startAt, shown: expect.arrayContaining([expect.objectContaining({ ref: expect.stringMatching(/turn-28$/) })]) });
    expect(second.metadata).not.toHaveProperty('next');
    expect(second.content).not.toContain('Next:');
    const past = await ask({ scope: 'current', start: 99 });
    expect(past.content).toContain('there are 28 messages, so none starts at 99');
  });

  it('reaches every message exactly once when the window cuts each list short (PR #411 P2-2)', async () => {
    const rows = Array.from({ length: 40 }, (_, index) => liveRow(`turn-${index + 1}`, index + 1, true));
    const { saved } = await setup();
    const corpus = {
      liveSessionId: 'live-1', sessions: [], listingTruncated: false,
      load: async () => ({ documents: [], notReadByByteBudget: 0 }),
      liveRoom: { readLiveRoomReactions: () => ({ timezone: 'UTC', turnCount: 40, messages: rows }) }
    } as never;
    const seen: string[] = [];
    let start: number | undefined = 1;
    let calls = 0;
    while (start !== undefined && calls < 40) {
      calls += 1;
      const listed = await listWorkshopRecallReactions(corpus, { scope: 'current', start });
      const rendered = renderWorkshopRecallReactions(listed, { now: NOW, characters: 2_600 });
      expect(rendered.content.length).toBeLessThanOrEqual(2_600);
      expect(rendered.shown.length).toBeGreaterThan(0);
      seen.push(...rendered.shown.map((row) => row.ref));
      start = rendered.next;
    }
    expect(calls).toBeGreaterThan(2);
    expect(seen).toEqual(rows.map((row) => `current@live-1/${row.turnId}`));
    void saved;
  });

  it('never names a next call at the same position when no row fits, and refuses at the minimum budget (PR #411 re-review)', async () => {
    // One message with many persona reactions: its row outgrows the minimum list.
    const crowded: WorkshopLiveRoomReactionRow = {
      ...liveRow('turn-1', 1, true),
      reactions: Array.from({ length: 60 }, (_, index) => ({ reaction: 'heart' as const, by: { kind: 'persona' as const, personaId: 'jill' }, createdAt: NOW - index }))
    };
    const rows = [crowded, liveRow('turn-2', 2, true)];
    const corpus = {
      liveSessionId: 'live-1', sessions: [], listingTruncated: false,
      load: async () => ({ documents: [], notReadByByteBudget: 0 }),
      liveRoom: { readLiveRoomReactions: () => ({ timezone: 'UTC', turnCount: 2, messages: rows }) }
    } as never;
    const listed = await listWorkshopRecallReactions(corpus, { scope: 'current' });
    const rendered = renderWorkshopRecallReactions(listed, { now: NOW, characters: WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS });
    expect(rendered.shown).toEqual([]);
    expect(rendered.next).toBeUndefined();
    expect(rendered.content).not.toContain('Next:');

    const { ask, capability } = await setup(rows);
    const half = Math.ceil(WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS / PROMPT_BUDGETS.inferenceContext.bytesPerToken);
    const window = { contextLength: 100_000, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens: half * 2 };
    const refused = await capability.fulfill({ capability: 'transcript.reactions', scope: 'current' }, window);
    expect(refused).toMatchObject({ status: 'rejected', metadata: { rejectionReason: 'recall-context-window' } });
    expect(refused.error).toContain('could not fit its first message');
    expect(refused.content ?? '').not.toContain('Next:');
    // With room, the same call shows both messages.
    const roomy = await ask({ scope: 'current' });
    expect(roomy.metadata).toMatchObject({ start: 1, shown: [expect.objectContaining({}), expect.objectContaining({})] });
  });

  it('delivers each saved row’s ref for a go-to link, and no live row’s (ADR 2026-12-04 D12)', async () => {
    const { saved, replyId, ask, capability } = await setup([liveRow('turn-live-1', 1, true)]);
    const result = await ask({ scope: 'all' });
    expect(result.status).toBe('success');
    expect(capability.wasSavedRefDelivered(`${saved.savedSessionId}/${replyId}`)).toBe(true);
    expect(capability.wasSavedRefDelivered(saved.savedSessionId)).toBe(true);
    expect(capability.wasSavedRefDelivered(`${saved.savedSessionId}/turn-404`)).toBe(false);
    expect(capability.wasSavedRefDelivered('current@room-live/turn-live-1')).toBe(false);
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
    expect(call('<start>0</start>')).toMatchObject({ kind: 'invalid', reason: 'invalid-start', field: 'start' });
    expect(call('<page>2</page>')).toMatchObject({ kind: 'invalid', reason: 'unexpected-field', field: 'page' });
    expect(call('<query>tea</query>')).toMatchObject({ kind: 'invalid', reason: 'unexpected-field', field: 'query' });
    expect(call('<by>persona</by><start>3</start>')).toEqual({ kind: 'request', request: { capability: 'transcript.reactions', by: 'persona', start: 3 } });
  });
});
