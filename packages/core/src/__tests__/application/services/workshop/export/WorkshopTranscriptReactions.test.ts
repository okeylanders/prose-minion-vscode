/** @jest-environment jsdom */
import '@/__tests__/presentation/webview/support/jsdomTextEncoding';
import { MessageType, type WorkshopTranscriptExportFormat } from '@messages';
import { WORKSHOP_SNAPSHOT_TURN_WINDOW } from '@/application/services/workshop/WorkshopSessionService';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';
import { scriptedCheckpoint } from '../session/WorkshopCoordinatorHarness';
import { buildWorkshopRecallDocument } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import { createWorkshopRouteTestHarness, message } from '../../../handlers/domain/workshop/WorkshopRouteTestHarness';

function reactedRoom() {
  const room = new ScriptedWorkshopRoom().start();
  room.reactionsOpen = true;
  const reply = room.hostMessage('Look at the pencil.', {
    reply: 'It points toward the door.\n\n<prose-minion-reaction>laughing</prose-minion-reaction>'
  });
  room.hostMessage('And the desk?', { reply: 'It can stay.' });
  expect(room.session.setWriterReaction(reply.id, 'heart', true)).toBe('added');
  const harness = createWorkshopRouteTestHarness({ session: room.session });
  const write = async (format: WorkshopTranscriptExportFormat) => {
    await harness.router.route(message(MessageType.WORKSHOP_EXPORT_SESSION, { title: 'Office', format }) as never);
    return harness.transcriptFiles.writeNew.mock.calls.at(-1)![2];
  };
  return { room, harness, write };
}

describe('export-only Workshop reactions and writer labels', () => {
  it('joins visible reactions to the right messages in all three formats and keeps undecorated entries sparse', async () => {
    const { room, write } = reactedRoom();
    for (let i = 0; i < WORKSHOP_SNAPSHOT_TURN_WINDOW; i++) {
      room.session.recordSessionMarker('resume', 'Session resumed');
    }
    expect(room.session.getSnapshot().reactions).toHaveLength(0);
    const markdown = await write('markdown');
    expect(markdown).toContain('Look at the pencil.\n\nReactions: 😂 Jill');
    expect(markdown).toContain('It points toward the door.\n\nReactions: ❤️ you');
    expect(markdown.match(/Reactions:/g)).toHaveLength(2);

    const json = JSON.parse(await write('json'));
    expect(json.formatVersion).toBe(2);
    const byContent = (text: string) => json.entries.find((entry: { content?: string }) => entry.content === text);
    expect(byContent('Look at the pencil.').reactions).toEqual([{ reaction: 'laughing', glyph: '😂', author: 'Jill' }]);
    expect(byContent('It points toward the door.').reactions).toEqual([{ reaction: 'heart', glyph: '❤️', author: 'you' }]);
    expect(byContent('It can stay.')).not.toHaveProperty('reactions');
    expect(JSON.stringify(json)).not.toMatch(/viaTurnId|createdAt|reactionDelivery/);

    const html = new DOMParser().parseFromString(await write('html'), 'text/html');
    const tapback = html.querySelector('.pm-ws-turn-user .pm-ws-turn-message-frame-tapback > .pm-ws-reaction-corner');
    expect(tapback?.textContent).toContain('😂');
    expect(tapback?.textContent).toContain('Jill');
    const replyReaction = html.querySelector('.pm-ws-turn-assistant .pm-ws-reaction-corner .pm-ws-reaction-item');
    expect(replyReaction?.textContent).toContain('❤️');
    expect(html.querySelectorAll('.pm-ws-reaction-item')).toHaveLength(2);
    expect(html.querySelector('button')).toBeNull();
  });

  it('uses the current display name for earlier turns, escapes it, and omits a hidden persona reaction', async () => {
    const { room, harness, write } = reactedRoom();
    const before = room.session.exportCommittedState();
    const profile = (preferredAddress: string) => harness.writerProfileService.commit({
      enabled: false, preferredAddress, bio: 'PRIVATE-BIO'
    });
    profile('Original\r\nName');
    const firstExport = await write('markdown');
    expect(firstExport).toContain('### Original Name');
    expect(firstExport).toContain('Reactions: ❤️ Original Name');
    const name = 'Robin_<em> & Co';
    profile(name);
    const renamed = await write('html');
    expect(renamed).not.toContain('Original Name');
    const html = new DOMParser().parseFromString(renamed, 'text/html');
    for (const article of html.querySelectorAll('.pm-ws-turn-user')) {
      expect(article.textContent).toContain(name);
      expect(article.querySelector('em')).toBeNull();
    }
    const heart = html.querySelector('.pm-ws-turn-assistant .pm-ws-reaction-item');
    expect([heart?.getAttribute('aria-label'), heart?.getAttribute('title'), heart?.textContent].join(' ')).toContain(name);
    expect(await write('markdown')).toContain('### Robin\\_\\<em\\> & Co');
    expect(room.session.exportCommittedState()).toEqual(before);

    const persona = room.session.readRoomReactions().find(record => record.author.kind === 'host')!;
    await harness.router.route(message(MessageType.WORKSHOP_HIDE_TURN_REACTION, {
      turnId: persona.turnId, reaction: persona.reaction, author: persona.author
    }) as never);
    for (const format of ['markdown', 'html', 'json'] as const) {
      const content = await write(format);
      expect(content).not.toContain('😂');
      expect(content).not.toContain('PRIVATE-BIO');
      expect(content).toContain('❤️');
      if (format === 'json') {
        const entries = JSON.parse(content).entries;
        expect(entries.filter((entry: { kind: string }) => entry.kind === 'writer').map((entry: { speaker: string }) => entry.speaker)).toEqual([name, name]);
        expect(entries.find((entry: { content?: string }) => entry.content === 'It points toward the door.').reactions[0].author).toBe(name);
      }
    }
  });

  it('produces identical saved-session recall entries with and without the reaction ledger; reactions reach recall only as rows', () => {
    const { room } = reactedRoom();
    const saved = scriptedCheckpoint('reacted-room', room);
    const recalled = buildWorkshopRecallDocument(saved);
    expect(saved.workshop.reactions).toHaveLength(2);
    // ADR 2026-12-04 D11: the shared projection still leaves reactions out; `transcript.reactions` reads the rows.
    expect(recalled.reactions.length).toBeGreaterThan(0);
    delete saved.workshop.reactions;
    const without = buildWorkshopRecallDocument(saved);
    expect(without.reactions).toEqual([]);
    expect(without.entries).toEqual(recalled.entries);
    expect({ ...without, reactions: undefined, characters: undefined }).toEqual({ ...recalled, reactions: undefined, characters: undefined });
    expect(JSON.stringify(recalled)).not.toMatch(/❤️|😂|<prose-minion-reaction>|"reactionDelivery"/);
  });
});
