import { readFileSync } from 'fs';
import { join } from 'path';
import { MessageType } from '@messages';
import { parseWorkshopReplyParts, workshopReplyParts } from '@/utils/workshopReplyParts';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { renderWorkshopTranscriptHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import { renderWorkshopTranscriptMarkdown } from '@/application/services/workshop/export/WorkshopTranscriptMarkdown';
import { renderWorkshopTranscriptJson } from '@/application/services/workshop/export/WorkshopTranscriptJson';
import { parseWorkshopPersistedSession, decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';
import { planWorkshopReactionDelivery } from '@/application/services/workshop/reactions/WorkshopReactionDelivery';
import { createWorkshopRouteTestHarness, message } from '../../../handlers/domain/workshop/WorkshopRouteTestHarness';
import { ScriptedWorkshopRoom } from './ScriptedWorkshopRoom';
import { HARNESS_ROOT, scriptedCheckpoint, setupCoordinator } from './WorkshopCoordinatorHarness';

const FIRST = 'The desk still faces the window.';
const SECOND = 'The pencil points toward the corridor.';
function splitRoom() {
  const room = new ScriptedWorkshopRoom().start();
  const reply = room.hostMessage('Check the office scene.', { reply: FIRST + '\n<prose-minion-split/>\n' + SECOND });
  expect(reply.replyPartStarts).toEqual([FIRST.length + 2]);
  return { room, reply };
}

describe('part-level reactions across Workshop session operations', () => {
  it('keeps indented Markdown and a literal indented marker through streaming, settlement, save, reopen and exports', async () => {
    const first = '    const left = 1;\n    <prose-minion-split/>\n    const right = 2;';
    const second = '    <prose-minion-split/>\n    const next = 3;\nA deliberate hard break  \ncontinues here.';
    const raw = `${first}\n\n<prose-minion-split/>\n\n${second}`;
    const expected = `${first}\n\n${second}`;
    const streamed = parseWorkshopReplyParts(raw, true);
    expect(workshopReplyParts(streamed.content, streamed.replyPartStarts)).toEqual([first, second]);
    const room = new ScriptedWorkshopRoom().start();
    const reply = room.hostMessage('Check the office scene.', { reply: raw });
    expect(reply.content).toBe(expected);
    expect(reply.replyPartStarts).toEqual([first.length + 2]);
    const checkpoint = scriptedCheckpoint('split-code', room);
    expect(parseWorkshopPersistedSession(checkpoint)).toEqual(checkpoint);
    const { coordinator, store, session } = setupCoordinator();
    await store.saveNamed(checkpoint);
    await coordinator.initialize();
    await coordinator.openNamed('split-code');
    await coordinator.saveNamed(checkpoint.title, checkpoint.sessionId);
    for (const restored of [await store.readNamed('split-code'), await store.readCurrent()]) {
      expect(restored?.workshop.turns.at(-1)?.content).toBe(expected);
      expect(restored?.workshop.turns.at(-1)?.replyPartStarts).toEqual(reply.replyPartStarts);
    }
    const transcript = projectWorkshopTranscript(session.readRoomLedger(), { title: 'Office', exportedAt: 1 });
    const html = renderWorkshopTranscriptHtml(transcript, { replyPartStartsByTurn: new Map([[reply.id, reply.replyPartStarts!]]) });
    expect(html).toContain('&lt;prose-minion-split/&gt;');
    expect(html).toContain('<pre><code>');
    expect(renderWorkshopTranscriptMarkdown(transcript)).toContain(expected);
    expect(renderWorkshopTranscriptJson(transcript)).toContain('    const left = 1;');
  });

  it('reopens and saves pre-split named and rolling files with their whole-turn heart and billed reply intact', async () => {
    // Produced from Sprint 05 (e24f1675) by completeWorkshopRun, a real
    // setWriterReaction and the coordinator's named and rolling file writers.
    const bytes = (suffix = '') => readFileSync(join(__dirname,
      '../../../../fixtures/workshop-session-v2-before-split-replies' + suffix + '.json'));
    const named = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const { fs, store, coordinator, session } = setupCoordinator();
    const summary = await store.saveNamed(named);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + summary.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(session.readRoomReactions()).toEqual(named.workshop.reactions);
    await coordinator.openNamed(named.sessionId);
    expect(session.getSnapshot().reactions[0]).not.toHaveProperty('part');
    await coordinator.saveNamed(named.title, named.sessionId);
    for (const reopened of [await store.readNamed(named.sessionId), await store.readCurrent()]) {
      expect(reopened?.schemaVersion).toBe(2);
      expect(reopened?.workshop.reactions).toEqual(named.workshop.reactions);
      expect(reopened?.workshop.reactions?.[0]).toMatchObject({ reaction: 'heart', author: { kind: 'writer' } });
      expect(reopened?.workshop.turns.at(-1)).toEqual(named.workshop.turns.at(-1));
      expect(reopened?.workshop.turns.at(-1)).not.toHaveProperty('replyPartStarts');
      expect(reopened?.workshop.turns.at(-1)?.inferenceCalls?.[0].billedCostUsd).toBe(0.00079);
    }
  });

  it('keeps the same emoji distinct on each part and the whole; duplicates and removals are idempotent', async () => {
    const { room, reply } = splitRoom();
    const harness = createWorkshopRouteTestHarness({ session: room.session });
    const set = (reacted: boolean, part?: unknown, turnId = reply.id) => harness.router.route(
      message(MessageType.WORKSHOP_SET_TURN_REACTION, { turnId, part, reaction: 'heart', reacted }) as never);
    for (const part of [undefined, 0, 1, 0]) {
      await set(true, part);
    }
    expect(room.session.getSnapshot().reactions.map(row => row.part)).toEqual([undefined, 0, 1]);
    await set(false, 0);
    await set(false, 0);
    const plain = room.hostMessage('What about the shelves?');
    for (const part of [-1, 0.5, 2, '1', null]) {
      await set(true, part);
    }
    await set(true, 0, plain.id);
    await set(false, 1, plain.id);
    await harness.router.route(message(MessageType.WORKSHOP_HIDE_TURN_REACTION, {
      turnId: plain.id, part: 0, author: { kind: 'host' }, reaction: 'heart'
    }) as never);
    expect(harness.posted(MessageType.ERROR)).toHaveLength(8);
    expect(room.session.readRoomReactions().map(row => row.part)).toEqual([undefined, 1]);
  });

  it('round-trips two parts with the same emoji in one delivery and does not repeat a removed and re-added part', () => {
    const { room, reply } = splitRoom();
    for (const part of [0, 1]) {
      room.session.setWriterReaction(reply.id, 'fire', true, part);
    }
    const delivery = room.hostMessage('Where next?');
    expect(delivery.reactionDelivery?.[0].reactions.map(row => row.part)).toEqual([1, 0]);
    const saved = scriptedCheckpoint('two-parts', room);
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    room.session.setWriterReaction(reply.id, 'fire', false, 1);
    room.session.setWriterReaction(reply.id, 'fire', true, 1);
    expect(room.hostMessage('And then?').reactionDelivery).toBeUndefined();
    const duplicate = JSON.parse(JSON.stringify(saved));
    duplicate.workshop.turns.at(-1).reactionDelivery[0].reactions[0].part = 0;
    expect(() => parseWorkshopPersistedSession(duplicate)).toThrow(/each reaction once/);
  });

  it('delivers the selected text once and restores the right debts across a Branch and Rewind', async () => {
    const { room, reply } = splitRoom();
    room.session.setWriterReaction(reply.id, 'heart', true, 1);
    const second = room.hostMessage('What makes that work?');
    const quoted = room.conversations.getMessages(room.session.getHostConversationId()!).at(-2)!.content;
    expect(quoted).toContain('your second message that began "' + SECOND + '"');
    expect(quoted).not.toContain(FIRST);
    expect(second.reactionDelivery?.[0].reactions.map(row => row.part)).toEqual([1]);
    room.session.setWriterReaction(reply.id, 'heart', true, 0);
    const third = room.hostMessage('And the desk?');
    expect(third.reactionDelivery?.[0].reactions.map(row => row.part)).toEqual([0]);
    expect(room.log.join('\n')).not.toContain(SECOND);

    const { coordinator, store, session } = setupCoordinator();
    const original = scriptedCheckpoint('split', room);
    await store.saveNamed(original);
    await coordinator.initialize();
    await coordinator.openNamed('split');
    const branch = await coordinator.branchFrom({ kind: 'afterTurn', turnId: second.id });
    const branchState = (await store.readNamed(branch.branch.sessionId))!.workshop;
    const outstanding = (turns: typeof branchState.turns, reactions = branchState.reactions ?? []) =>
      planWorkshopReactionDelivery({ turns, reactions, reader: { kind: 'host' }, hostPersonaId: 'jill', kind: 'update', holds: () => true });
    expect(outstanding(branchState.turns).record?.reactions.map(row => row.part)).toEqual([0]);
    expect((await store.readNamed('split'))!.workshop).toEqual(original.workshop);
    await coordinator.rewindTo({ kind: 'afterTurn', turnId: reply.id }, { origin: 'writer' });
    expect(outstanding(session.readRoomLedger(), session.readRoomReactions()).record?.reactions.map(row => row.part)).toEqual([0, 1]);
    const writer = room.session.readRoomLedger().find(turn => turn.role === 'user')!;
    await coordinator.rewindTo({ kind: 'beforeTurn', turnId: writer.id }, { origin: 'writer' });
    expect(session.readRoomReactions()).toEqual([]);
  });

  it('validates stored reaction parts against the target even when a delivered reaction has since been removed', () => {
    const { room, reply } = splitRoom();
    room.reactionsOpen = true;
    room.session.setWriterReaction(reply.id, 'fire', true, 1);
    room.hostMessage('Thank you!', { reply: 'Glad to help.\n<prose-minion-reaction>thanks</prose-minion-reaction>' });
    const original = scriptedCheckpoint('split-validate', room);
    expect(parseWorkshopPersistedSession(original)).toEqual(original);
    for (const invalid of [-1, 1.5, 2, 100, null, '0']) {
      for (const field of ['standing', 'delivered']) {
        const raw = JSON.parse(JSON.stringify(original));
        if (field === 'standing') {
          raw.workshop.reactions[0].part = invalid;
        } else {
          delete raw.workshop.reactions;
          raw.workshop.turns.at(-1).reactionDelivery[0].reactions[0].part = invalid;
        }
        expect(() => parseWorkshopPersistedSession(raw)).toThrow(/part/);
        expect(() => decodeWorkshopPersistedSessionCheckpoint(raw)).toThrow(/part/);
      }
    }
    const raw = JSON.parse(JSON.stringify(original));
    raw.workshop.reactions.find((row: { author: { kind: string } }) => row.author.kind === 'host').part = 0;
    expect(() => parseWorkshopPersistedSession(raw)).toThrow(/writer reaction/);
    const other = JSON.parse(JSON.stringify(original));
    other.workshop.turns.at(-1).reactionDelivery[0].reactions[0].author = { kind: 'personaGuest', personaId: 'felix' };
    expect(() => parseWorkshopPersistedSession(other)).toThrow(/writer reaction/);

    // A delivery is historical. With its target expired it can no longer
    // match a standing reaction, and decoding retains the delivered identity.
    const expired = JSON.parse(JSON.stringify(original));
    expired.workshop.turns.at(-1).reactionDelivery[0].reactions[0].turnId = 'expired-reply';
    expect(parseWorkshopPersistedSession(expired)).toEqual(expired);
  });
});
