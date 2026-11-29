import { INFERENCE_CALL_PURPOSES, MODEL_SERVICE_TIERS, type WorkshopTurn } from '@messages';
import { arrayOf, enumAt, exactObject, isNonNegativeInteger, shapeError } from '../persistedValidation';

const tokenFields = ['promptTokens', 'cachedPromptTokens', 'outputTokens', 'reasoningTokens'] as const;

/** Only provider evidence lives on the reply. Absence and an observed zero survive independently. */
export function assertWorkshopInferenceCalls(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.length === 0) shapeError(path, 'a non-empty list of completed inference calls');
  arrayOf(value, path, (value, itemPath) => {
    const row = exactObject(value, itemPath, ['purpose'], [
      'requestedModelId', 'servedModelId', 'calledServiceTier', 'reportedServiceTier',
      'standardFallback', 'billedCostUsd', ...tokenFields
    ]);
    enumAt(row.purpose, itemPath + '.purpose', INFERENCE_CALL_PURPOSES);
    if (row.purpose !== 'capability' && (row.requestedModelId === undefined || row.calledServiceTier === undefined)) {
      shapeError(itemPath, 'a direct inference with its request model and tier');
    }
    for (const key of ['requestedModelId', 'servedModelId'] as const) {
      const id = row[key];
      if (id !== undefined && (typeof id !== 'string' || !id.trim())) shapeError(itemPath + '.' + key, 'a non-empty model id');
    }
    for (const key of ['calledServiceTier', 'reportedServiceTier'] as const) {
      if (row[key] !== undefined) enumAt(row[key], itemPath + '.' + key, MODEL_SERVICE_TIERS);
    }
    if (row.standardFallback !== undefined) enumAt(row.standardFallback, itemPath + '.standardFallback', ['capacity', 'unsupported']);
    if (row.billedCostUsd !== undefined && (typeof row.billedCostUsd !== 'number' || !Number.isFinite(row.billedCostUsd) || row.billedCostUsd < 0)) {
      shapeError(itemPath + '.billedCostUsd', 'a finite nonnegative billed cost');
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
