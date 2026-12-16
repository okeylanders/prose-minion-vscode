/**
 * Every word a cost is shown in (#88; ADR 2026-11-29 addendum D6c, D6d).
 * The helper in `shared/utils/inferenceCost.ts` is the only reader, so the
 * turn summary, receipts, reports and the token widget say a charge alike.
 */
export const INFERENCE_COST_WORDS = {
  /**
   * Whose key a part was billed to: "billed to your Anthropic key". The neutral
   * key, which names no provider, is "your provider key" alone and "your other
   * provider keys" beside named ones: never a provider it may not have used.
   */
  billedToKey(provider: string | undefined, besideNamed: boolean): string {
    if (provider !== undefined) {
      return `billed to your ${provider} key`;
    }
    return besideNamed ? 'billed to your other provider keys' : 'billed to your provider key';
  },
  billedByOpenRouter: 'billed by OpenRouter',
  /** Who paid, short, beside a figure where room is tight: "your Anthropic key", "your keys + OpenRouter". */
  payerShort(keys: ReadonlyArray<string | undefined>, openRouterToo: boolean): string {
    const mine = keys.length > 1 ? 'your keys'
      : keys[0] !== undefined ? `your ${keys[0]} key` : 'your provider key';
    return openRouterToo ? `${mine} + OpenRouter` : mine;
  },
  openRouter: 'OpenRouter',
  openRouterFee: 'OpenRouter fee',
  estimated: 'estimated',
  /** No figure for a part: a missing rate, an unknown count or an unreported charge. Never a guess. */
  unavailable: 'unavailable',
  costUnavailable: 'Cost unavailable',
  /** The short figure when there is no total. */
  unavailableFigure: 'unavailable',
  /** The explainer under a table of calls. */
  explainer: 'Cost is what was billed for each call: by OpenRouter, or to your own provider key when you bring one. '
    + 'A charge your provider did not report is estimated from its tokens at the model’s listed rates, marked ≈. '
    + 'Totals need a figure for every call.'
} as const;
