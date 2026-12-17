/**
 * Whether a persona reply was cut off at its output ceiling (ADR 2026-11-05,
 * amendment 2026-12-17b), for the trailer reader's `cutOff`. Decided from
 * the run's finish reason alone, never from the text or its length: only a
 * reply the provider stopped at `max_tokens` (`length`) is cut off. A
 * provider that interrupted a stream is not: raising the limit would not
 * help it.
 */
export function workshopReplyCutOff(finishReason: string | undefined): boolean {
  return finishReason === 'length';
}
