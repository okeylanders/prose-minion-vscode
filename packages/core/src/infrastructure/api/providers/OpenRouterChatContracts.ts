/** Plain transcript content owned by conversation storage. */
export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterCacheControl {
  type: 'ephemeral';
  ttl?: '5m' | '1h';
}

export interface OpenRouterTextContentBlock {
  type: 'text';
  text: string;
  cache_control?: OpenRouterCacheControl;
}

/** An image sent inline as a `data:` URL (ADR 2026-12-09 D7). Built only by the wire builder; never retained. */
export interface OpenRouterImageContentBlock {
  type: 'image_url';
  image_url: { url: string };
}

export type OpenRouterWireContentBlock = OpenRouterTextContentBlock | OpenRouterImageContentBlock;

/** Provider wire content as a cache policy prepares it; cache metadata never enters the retained transcript. */
export interface OpenRouterWireMessage {
  role: OpenRouterMessage['role'];
  content: string | OpenRouterTextContentBlock[];
}

/** A message as the request finally sends it: a prepared message, or a user message sent as its parts (ADR 2026-12-09 D7). */
export interface OpenRouterRequestMessage {
  role: OpenRouterMessage['role'];
  content: string | OpenRouterWireContentBlock[];
}

/**
 * One part of a user message as the request sends it (ADR 2026-12-09 D7):
 * text, or an image's bytes in base64. Base64 exists only in the outgoing
 * request; the retained message stays a string.
 */
export type OpenRouterContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: string; base64: string };

/**
 * The parts one retained user message is sent as, decided at each request.
 * Undefined sends the message's text as it is. The client asks it once per
 * user message, while it builds the request; it names no feature.
 */
export interface OpenRouterUserContentParts {
  parts(content: string): Promise<readonly OpenRouterContentPart[] | undefined>;
}

/**
 * A function call the model returned as structure instead of text
 * (`message.tool_calls`). `arguments` is the provider's raw JSON text,
 * unparsed: whoever reads it decides what it may mean. Never retained in a
 * transcript, which holds `OpenRouterMessage` roles only.
 *
 * `fault` marks a call the wire did not carry soundly: a name or arguments
 * that were not text (`malformed`), or longer than the boundary keeps
 * (`oversized`). Such a call is reported, never repaired: its `arguments`
 * are empty, not a prefix of what was sent, and no reader may run it.
 */
export interface OpenRouterToolCall {
  readonly id?: string;
  readonly name: string;
  readonly arguments: string;
  readonly fault?: OpenRouterToolCallFault;
}

export type OpenRouterToolCallFault = 'malformed' | 'oversized';
