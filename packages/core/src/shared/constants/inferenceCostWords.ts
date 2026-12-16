/**
 * Every word a cost is shown in (#88; ADR 2026-11-29 addendum D6c, D6d).
 * The helper in `shared/utils/inferenceCost.ts` is the only reader, so the
 * turn summary, receipts, reports and the token widget say a charge alike.
 */
export const INFERENCE_COST_WORDS = {
  /** "billed to your Anthropic key", "… your Anthropic and OpenAI keys", "… your provider key". */
  billedToKeys(providers: readonly string[], otherProviders: boolean): string {
    if (providers.length === 0) {
      return 'billed to your provider key';
    }
    const named = otherProviders ? [...providers, 'other provider'] : [...providers];
    const list = named.length === 1 ? named[0]
      : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
    return `billed to your ${list} ${named.length === 1 ? 'key' : 'keys'}`;
  },
  billedByOpenRouter: 'billed by OpenRouter',
  /** Who paid, short, beside a figure where room is tight: "your Anthropic key", "your keys + OpenRouter". */
  payerShort(providers: readonly string[], otherProviders: boolean, openRouterToo: boolean): string {
    const keys = providers.length === 1 && !otherProviders ? `your ${providers[0]} key`
      : providers.length === 0 && !otherProviders ? 'your provider key' : 'your keys';
    return openRouterToo ? `${keys} + OpenRouter` : keys;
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
