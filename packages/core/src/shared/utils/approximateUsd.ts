/**
 * The one way an estimated price is written (ADR 2026-11-20 D14): "≈ $0.42",
 * or "< $0.01" for a price that rounds to nothing. An estimate is
 * approximate, never a cap, so it is never worded "up to". Pure; shared by
 * the host and the webview.
 */
export function formatApproximateUsd(usd: number): string {
  return usd < 0.005 ? '< $0.01' : `≈ $${usd.toFixed(2)}`;
}

/**
 * What a price before a run leaves out, said wherever one asks for a go-ahead
 * (ADR 2026-07-10, addendum 2026-12-22 T6): it counts a typical share of
 * thinking, and a model can think for more.
 */
export const THINKING_PRICE_NOTE = 'Thinking can cost more than shown.';
