/**
 * Where a user message's parts become wire blocks (ADR 2026-12-09 D7): the
 * one place an image part becomes an `image_url` block. Pure but for the
 * resolver it is handed.
 *
 * The cache policy has already prepared the messages (`prepareOpenRouterPromptCacheRequest`);
 * this runs after it, message by message, on the user messages a resolver
 * answers for. Text parts become text blocks and image parts `data:` URLs;
 * an empty text part is dropped, since providers refuse empty text blocks.
 * A message the policy marked keeps its mark on its last text block. A
 * message the resolver does not answer for is sent exactly as prepared, so
 * a request with no images is byte for byte what it was.
 */

import type {
  OpenRouterCacheControl,
  OpenRouterContentPart,
  OpenRouterMessage,
  OpenRouterRequestMessage,
  OpenRouterUserContentParts,
  OpenRouterWireContentBlock,
  OpenRouterWireMessage
} from '@providers/OpenRouterChatContracts';

/** The prepared messages with each answered user message sent as its parts. */
export async function withOpenRouterUserContentParts(
  prepared: readonly OpenRouterWireMessage[],
  retained: readonly OpenRouterMessage[],
  resolver: OpenRouterUserContentParts | undefined
): Promise<readonly OpenRouterRequestMessage[]> {
  if (!resolver || prepared.length !== retained.length) {
    return prepared;
  }
  let changed = false;
  const messages: OpenRouterRequestMessage[] = [];
  for (let index = 0; index < prepared.length; index += 1) {
    const message = prepared[index];
    const parts = retained[index].role === 'user' ? await resolver.parts(retained[index].content) : undefined;
    if (!parts) {
      messages.push(message);
      continue;
    }
    changed = true;
    messages.push({ role: message.role, content: openRouterContentBlocks(parts, cacheMarkOf(message)) });
  }
  return changed ? messages : prepared;
}

function cacheMarkOf(message: OpenRouterWireMessage): OpenRouterCacheControl | undefined {
  if (typeof message.content === 'string') {
    return undefined;
  }
  for (const block of message.content) {
    if (block.type === 'text' && block.cache_control) {
      return block.cache_control;
    }
  }
  return undefined;
}

/** Parts as wire blocks; a cache mark goes on the last text block. */
export function openRouterContentBlocks(
  parts: readonly OpenRouterContentPart[],
  cacheMark?: OpenRouterCacheControl
): OpenRouterWireContentBlock[] {
  const blocks: OpenRouterWireContentBlock[] = [];
  for (const part of parts) {
    if (part.type === 'text') {
      if (part.text.length > 0) {
        blocks.push({ type: 'text', text: part.text });
      }
      continue;
    }
    // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire name.
    blocks.push({ type: 'image_url', image_url: { url: `data:${part.mediaType};base64,${part.base64}` } });
  }
  if (cacheMark) {
    for (let index = blocks.length - 1; index >= 0; index -= 1) {
      const block = blocks[index];
      if (block.type === 'text') {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire name.
        blocks[index] = { ...block, cache_control: { ...cacheMark } };
        break;
      }
    }
  }
  return blocks;
}
