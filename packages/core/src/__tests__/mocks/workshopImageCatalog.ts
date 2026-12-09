/**
 * A live model catalog for image tests (ADR 2026-12-09 D9): each listed
 * model takes images or not, as the catalog's `input_modalities` says. Model
 * ids are placeholders, but for the Workshop's default model, which the
 * route harness sends to.
 */
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { DEFAULT_MODEL_SELECTIONS } from '@shared/constants/defaultModelSelections';

export const WORKSHOP_TEST_MODEL = DEFAULT_MODEL_SELECTIONS.assistant;

/** Seeds the catalog; `false` lists a text-only model, `undefined` leaves the model unlisted. */
export async function seedImageCatalog(models: Record<string, boolean>): Promise<void> {
  /* eslint-disable @typescript-eslint/naming-convention -- OpenRouter's wire fields. */
  const data = Object.entries(models).map(([id, sees]) => ({
    id, name: id, pricing: { prompt: '0.000003', completion: '0.000015' }, context_length: 200_000,
    architecture: { input_modalities: sees ? ['text', 'image'] : ['text'] }
  }));
  /* eslint-enable @typescript-eslint/naming-convention */
  OpenRouterModels.clearCache();
  const previous = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data }) }) as never;
  try {
    await OpenRouterModels.fetchModels();
  } finally {
    global.fetch = previous;
  }
}
