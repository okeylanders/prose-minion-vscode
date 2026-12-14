/**
 * ADR 2026-12-09 D7: a request's user messages go out as their parts, and
 * base64 exists only in the outgoing request. The resolver is a stand-in.
 */
import { OpenRouterClient, type OpenRouterMessage } from '@providers/OpenRouterClient';

describe('a request whose user messages have parts (ADR 2026-12-09 D7)', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it.each([false, true])('sends image_url blocks built from the resolver, and leaves the retained messages strings (streaming=%s)', async streaming => {
    const bodies: Array<{ messages: unknown }> = [];
    global.fetch = jest.fn(async (_url, init) => {
      bodies.push(JSON.parse(init!.body as string));
      /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire names. */
      return streaming
        ? { ok: true, body: { getReader: () => {
          const chunks = [new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Seen."},"finish_reason":"stop"}]}\n\n'),
            new TextEncoder().encode('data: [DONE]\n\n')];
          return { read: jest.fn(async () => chunks.length ? { done: false, value: chunks.shift() } : { done: true, value: undefined }), releaseLock: jest.fn() };
        }, cancel: jest.fn() } } as unknown as Response
        : { ok: true, json: async () => ({ choices: [{ message: { content: 'Seen.' }, finish_reason: 'stop' }] }) } as Response;
      /* eslint-enable @typescript-eslint/naming-convention */
    }) as typeof fetch;
    const retained: OpenRouterMessage[] = [{ role: 'system', content: 'You are Jill.' }, { role: 'user', content: 'The map: [image]' }];
    const userContent = { parts: jest.fn(async () => [{ type: 'text' as const, text: 'The map: ' }, { type: 'image' as const, mediaType: 'image/webp', base64: 'UklGR' }]) };
    const client = new OpenRouterClient('key', 'placeholder/vision');
    if (streaming) {
      for await (const _chunk of client.createStreamingChatCompletion(retained, { userContent })) { /* drain */ }
    } else {
      await client.createChatCompletion(retained, { userContent });
    }
    expect(bodies[0].messages).toEqual([
      { role: 'system', content: 'You are Jill.' },
      { role: 'user', content: [
        { type: 'text', text: 'The map: ' },
        // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire name.
        { type: 'image_url', image_url: { url: 'data:image/webp;base64,UklGR' } }
      ] }
    ]);
    expect(retained[1]).toEqual({ role: 'user', content: 'The map: [image]' });
  });
});
