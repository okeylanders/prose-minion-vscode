/** The longest provider name kept; OpenRouter's are short ("Anthropic", "Amazon Bedrock"). */
export const SERVED_PROVIDER_MAX_CHARACTERS = 64;

/**
 * A provider name fit to name the writer's key in words, read from
 * OpenRouter's response and held again by the session codec; anything else
 * is unknown (ADR 2026-11-29, addendum 2026-12-16, D6a).
 */
export function servedProviderName(value: unknown): string | undefined {
  if (typeof value !== 'string') {return undefined;}
  const name = value.trim();
  // eslint-disable-next-line no-control-regex -- control characters are exactly what this refuses.
  return name && name.length <= SERVED_PROVIDER_MAX_CHARACTERS && !/[\u0000-\u001f\u007f-\u009f]/.test(name)
    ? name : undefined;
}
