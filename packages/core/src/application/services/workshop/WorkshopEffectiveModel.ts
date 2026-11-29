import type { WorkshopEffectiveModel, WorkshopPinnedModel } from '@messages';
import { OpenRouterModels } from '@providers/OpenRouterModels';

/** A projection reads only current state. No send, catalog fetch, or checkpoint is needed. */
export function resolveWorkshopEffectiveModel(
  pin: WorkshopPinnedModel | undefined,
  settingModelId: string
): WorkshopEffectiveModel {
  const modelId = pin?.modelId ?? settingModelId;
  const settingLabel = OpenRouterModels.getDisplayName(settingModelId) ?? settingModelId;
  return {
    modelId,
    label: modelId === settingModelId ? settingLabel : OpenRouterModels.getDisplayName(modelId) ?? modelId,
    pinned: pin !== undefined,
    settingModelId,
    settingLabel,
    available: OpenRouterModels.getCachedAvailability(modelId)
  };
}
