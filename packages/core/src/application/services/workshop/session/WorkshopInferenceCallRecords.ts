import { INFERENCE_CACHE_WRITE_TTLS, INFERENCE_CALL_PURPOSES, MODEL_SERVICE_TIERS, type WorkshopTurn } from '@messages';
import { servedProviderName } from '@shared/utils/servedProviderName';
import { arrayOf, enumAt, exactObject, isNonNegativeInteger, shapeError } from '../persistedValidation';

const tokenFields = ['promptTokens', 'cachedPromptTokens', 'cacheWriteTokens', 'outputTokens', 'reasoningTokens'] as const;

function isUsdAmount(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Only provider evidence lives on the reply. Absence and an observed zero survive independently. */
export function assertWorkshopInferenceCalls(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.length === 0) shapeError(path, 'a non-empty list of completed inference calls');
  arrayOf(value, path, (value, itemPath) => {
    const row = exactObject(value, itemPath, ['purpose'], [
      'requestedModelId', 'servedModelId', 'calledServiceTier', 'reportedServiceTier',
      'standardFallback', 'billedCostUsd', ...tokenFields,
      // BYOK evidence (ADR 2026-11-29, addendum 2026-12-16, D6b): optional, exact, forward-only.
      'byok', 'upstreamCostUsd', 'servedProvider', 'cacheWriteTtl'
    ]);
    enumAt(row.purpose, itemPath + '.purpose', INFERENCE_CALL_PURPOSES);
    if (row.purpose !== 'capability' && row.requestedModelId === undefined) {
      shapeError(itemPath, 'a direct inference with its requested model');
    }
    for (const key of ['requestedModelId', 'servedModelId'] as const) {
      const id = row[key];
      if (id !== undefined && (typeof id !== 'string' || !id.trim())) shapeError(itemPath + '.' + key, 'a non-empty model id');
    }
    for (const key of ['calledServiceTier', 'reportedServiceTier'] as const) {
      if (row[key] !== undefined) enumAt(row[key], itemPath + '.' + key, MODEL_SERVICE_TIERS);
    }
    if (row.standardFallback !== undefined) enumAt(row.standardFallback, itemPath + '.standardFallback', ['capacity', 'unsupported']);
    if (row.billedCostUsd !== undefined && !isUsdAmount(row.billedCostUsd)) {
      shapeError(itemPath + '.billedCostUsd', 'a finite nonnegative billed cost');
    }
    if (row.byok !== undefined && typeof row.byok !== 'boolean') shapeError(itemPath + '.byok', 'a boolean BYOK flag');
    if (row.upstreamCostUsd !== undefined) {
      if (!isUsdAmount(row.upstreamCostUsd)) shapeError(itemPath + '.upstreamCostUsd', 'a finite nonnegative provider cost');
      if (row.byok !== true) shapeError(itemPath + '.upstreamCostUsd', 'a provider cost only on a BYOK call');
    }
    if (row.servedProvider !== undefined && servedProviderName(row.servedProvider) !== row.servedProvider) {
      shapeError(itemPath + '.servedProvider', 'a trimmed provider name of at most 64 characters');
    }
    if (row.cacheWriteTtl !== undefined) {
      enumAt(row.cacheWriteTtl, itemPath + '.cacheWriteTtl', INFERENCE_CACHE_WRITE_TTLS);
      if (row.cacheWriteTokens === undefined) shapeError(itemPath + '.cacheWriteTtl', 'a cache lifetime only beside cache writes');
    }
    for (const key of tokenFields) {
      if (row[key] !== undefined && !isNonNegativeInteger(row[key])) shapeError(itemPath + '.' + key, 'a nonnegative token count');
    }
  });
}

/** Both the persona reply and a writer-requested tool report own their completion evidence. */
export function workshopTurnBilling(
  serviceTiers: WorkshopTurn['serviceTiers'], inferenceCalls: WorkshopTurn['inferenceCalls']
): Pick<WorkshopTurn, 'serviceTiers' | 'inferenceCalls'> {
  return {
    ...(serviceTiers && { serviceTiers: { ...serviceTiers, served: [...serviceTiers.served] } }),
    ...(inferenceCalls?.length && { inferenceCalls: inferenceCalls.map(row => ({ ...row })) })
  };
}
