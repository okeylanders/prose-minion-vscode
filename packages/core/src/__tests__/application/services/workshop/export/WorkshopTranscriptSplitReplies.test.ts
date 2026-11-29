/** @jest-environment jsdom */
import '@/__tests__/presentation/webview/support/jsdomTextEncoding';
import { MessageType, type WorkshopTranscriptExportFormat } from '@messages';
import { WORKSHOP_REPLY_SPLIT_MARKER } from '@/utils/workshopReplyParts';
import { buildWorkshopRecallDocument } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import { createWorkshopRouteTestHarness, message } from '../../../handlers/domain/workshop/WorkshopRouteTestHarness';
import { scriptedCheckpoint } from '../session/WorkshopCoordinatorHarness';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';

it('exports one grouped reply, preserving both part and whole-reply reactions while recall reads only the prose', async () => {
  const room = new ScriptedWorkshopRoom().start();
  const parts = [
    'The coat establishes who used to live here.',
    'Leave the envelope unopened until she asks.',
    'The last line can carry the whole scene.'
  ];
  const turn = room.hostMessage('What should I keep?', { reply: parts.join(`\n${WORKSHOP_REPLY_SPLIT_MARKER}\n`) });
  expect(room.session.setWriterReaction(turn.id, 'heart', true, 0)).toBe('added');
  expect(room.session.setWriterReaction(turn.id, 'heart', true, 1)).toBe('added');
  expect(room.session.setWriterReaction(turn.id, 'eyes', true)).toBe('added');
  const harness = createWorkshopRouteTestHarness({ session: room.session });
  const write = async (format: WorkshopTranscriptExportFormat) => {
    await harness.router.route(message(MessageType.WORKSHOP_EXPORT_SESSION, { title: 'Revision', format }) as never);
    const content = harness.transcriptFiles.writeNew.mock.calls.at(-1)![2];
    expect(content).not.toContain(WORKSHOP_REPLY_SPLIT_MARKER);
    return content;
  };

  const json = JSON.parse(await write('json'));
  expect(json.messageCount).toBe(2);
  expect(json.entries.filter((entry: {kind: string}) => entry.kind === 'reply')).toEqual([
    expect.objectContaining({
      content: parts.join('\n\n'), parts,
      reactions: [
        { reaction: 'heart', glyph: '❤️', author: 'you', part: 0 },
        { reaction: 'heart', glyph: '❤️', author: 'you', part: 1 },
        { reaction: 'eyes', glyph: '👀', author: 'you' }
      ]
    })
  ]);

  const markdown = await write('markdown');
  expect(markdown.match(/^### Jill/gm)).toHaveLength(1);
  expect(markdown).toContain(`_Part 1 of 3_\n\n${parts[0]}\n\nReactions: ❤️ you`);
  expect(markdown).toContain(`_Part 2 of 3_\n\n${parts[1]}\n\nReactions: ❤️ you`);
  expect(markdown).toContain(`_Part 3 of 3_\n\n${parts[2]}\n\nReactions to the whole reply: 👀 you`);

  const html = new DOMParser().parseFromString(await write('html'), 'text/html');
  const group = html.querySelector('article.pm-ws-turn-reply-group');
  const bubbles = Array.from(group!.querySelectorAll('.pm-ws-turn-reply-part'));
  expect(group!.getAttribute('aria-label')).toBe('Jill reply in 3 parts');
  expect(bubbles.map(bubble => bubble.querySelector('.pm-ws-turn-body')?.textContent?.trim())).toEqual(parts);
  expect(bubbles.map(bubble => Boolean(bubble.querySelector('.pm-ws-turn-head')))).toEqual([true, false, false]);
  expect(bubbles.map(bubble => bubble.querySelector('.pm-ws-reaction-item-glyph')?.textContent)).toEqual(['❤️', '❤️', '👀']);
  expect(bubbles[2].querySelector('.pm-ws-reaction-whole-label')?.textContent).toBe('Whole reply');

  const recall = buildWorkshopRecallDocument(scriptedCheckpoint('split', room));
  const recalled = recall.entries.filter(entry => entry.turnId === turn.id);
  expect(recalled).toHaveLength(1);
  expect(recalled[0].entry).toMatchObject({ kind: 'reply', content: parts.join('\n\n') });
  expect(recalled[0].entry).not.toHaveProperty('parts');
  expect(recalled[0].entry).not.toHaveProperty('reactions');
});
