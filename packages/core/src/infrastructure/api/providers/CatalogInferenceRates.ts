import { OpenRouterModels } from '@providers/OpenRouterModels';
import type { InferenceRatesOf } from '@shared/utils/inferenceCost';

/**
 * Today's live catalog rates, the one source a cost estimate prices tokens
 * from (#88; ADR 2026-11-29 addendum D6c). An estimate moves when a price
 * does: the stated limit (B6).
 */
export const catalogInferenceRates: InferenceRatesOf = (modelId) => OpenRouterModels.getCachedTokenRates(modelId);
