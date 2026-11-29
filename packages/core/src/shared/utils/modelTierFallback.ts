import type { InferenceServiceTiers } from '../types/messages/inferenceContext';

/** Host-authored receipt used by the thread and every transcript format. */
export function modelTierFallbackNotice(tiers?: InferenceServiceTiers): string | undefined {
  if (!tiers) return undefined;
  if (tiers.standardFallback === 'capacity') return 'Economy was busy; sent at the standard price.';
  if (tiers.standardFallback === 'unsupported') return 'The selected tier was unavailable; sent at the standard price.';
  if (tiers.requested !== 'standard' && tiers.served.includes('standard')) {
    return 'OpenRouter served the request at the standard price.';
  }
  return undefined;
}
