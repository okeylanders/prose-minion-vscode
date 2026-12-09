/* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire names. */
import type { OpenRouterMessage, OpenRouterWireMessage } from '@providers/OpenRouterChatContracts';
import { openRouterContentBlocks, withOpenRouterUserContentParts } from '@providers/OpenRouterUserContentBlocks';
import { prepareOpenRouterPromptCacheRequest } from '@providers/OpenRouterPromptCachePolicy';

const retained: OpenRouterMessage[] = [
  { role: 'system', content: 'You are Jill.' },
  { role: 'user', content: 'Before [image] after' },
  { role: 'assistant', content: 'A reply.' },
  { role: 'user', content: 'No picture here.' }
];
const resolver = {
  parts: jest.fn(async (content: string) => content.includes('[image]')
    ? [{ type: 'text' as const, text: 'Before ' }, { type: 'image' as const, mediaType: 'image/png', base64: 'iVBOR' }, { type: 'text' as const, text: ' after' }]
    : undefined)
};

describe('withOpenRouterUserContentParts (ADR 2026-12-09 D7)', () => {
  it('sends an answered user message as text and image_url blocks, and every other message exactly as prepared', async () => {
    const prepared: OpenRouterWireMessage[] = retained.map((message) => ({ ...message }));
    const sent = await withOpenRouterUserContentParts(prepared, retained, resolver);
    expect(sent).toEqual([
      prepared[0],
      { role: 'user', content: [
        { type: 'text', text: 'Before ' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBOR' } },
        { type: 'text', text: ' after' }
      ] },
      prepared[2],
      prepared[3]
    ]);
    // Only user messages are asked about.
    expect(resolver.parts.mock.calls.map(([content]) => content)).toEqual(['Before [image] after', 'No picture here.']);
  });

  it('is the prepared list itself when there is no resolver or nothing to change', async () => {
    const prepared: OpenRouterWireMessage[] = [{ role: 'user', content: 'Plain.' }];
    await expect(withOpenRouterUserContentParts(prepared, [{ role: 'user', content: 'Plain.' }], undefined)).resolves.toBe(prepared);
    await expect(withOpenRouterUserContentParts(prepared, [{ role: 'user', content: 'Plain.' }], resolver)).resolves.toBe(prepared);
  });

  it('keeps a cache policy\'s mark on the message\'s last text block', async () => {
    const { messages } = prepareOpenRouterPromptCacheRequest('qwen/qwen-plus', retained, 'routing-key');
    const sent = await withOpenRouterUserContentParts(messages, retained, resolver);
    // The tail marker sits on the last user message; the image message keeps its blocks unmarked.
    expect(sent[1].content).toEqual([
      { type: 'text', text: 'Before ' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBOR' } },
      { type: 'text', text: ' after' }
    ]);
    // A conversation whose image message is its tail: the mark moves to that message's last text block.
    const tail = prepareOpenRouterPromptCacheRequest('qwen/qwen-plus', retained.slice(0, 2), 'routing-key').messages;
    const marked = await withOpenRouterUserContentParts(tail, retained.slice(0, 2), resolver);
    expect(marked[1].content).toEqual([
      { type: 'text', text: 'Before ' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBOR' } },
      { type: 'text', text: ' after', cache_control: { type: 'ephemeral' } }
    ]);
  });

  it('drops an empty text part, since providers refuse an empty text block', () => {
    expect(openRouterContentBlocks([{ type: 'text', text: '' }, { type: 'image', mediaType: 'image/gif', base64: 'R0lG' }]))
      .toEqual([{ type: 'image_url', image_url: { url: 'data:image/gif;base64,R0lG' } }]);
  });
});
