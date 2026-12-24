import { MODEL_REASONING_EFFORTS, isModelReasoningEffort, type ModelReasoningEffort } from '@messages';
import { OpenRouterModels } from './OpenRouterModels';

/** What the live catalog says of one model's thinking (ADR 2026-07-10, addendum 2026-12-22 T3). */
export interface ModelReasoningFacts {
  /** False only when the catalog says the model has no reasoning at all. */
  readonly supported: boolean;
  readonly mandatory: boolean;
  /** Lowest first; `none` never appears for a model that always reasons. Empty when the catalog lists none. */
  readonly efforts: readonly ModelReasoningEffort[];
  /** The provider's own effort when a request names none. */
  readonly defaultEffort?: ModelReasoningEffort;
  /** Whether the model thinks when a request names nothing. Absent when the catalog doesn't say, which is not "off". */
  readonly defaultEnabled?: boolean;
  /** The catalog says a token budget is honored. Absent means it isn't said, and the Claude 5.5 models ignore one. */
  readonly takesBudget: boolean;
}

/** Undefined when the catalog can't say: not read yet, offline, or a model it doesn't list. */
export function getCachedReasoningFacts(modelId: string): ModelReasoningFacts | undefined {
  const row = OpenRouterModels.getCachedReasoning(modelId);
  const supported = OpenRouterModels.getCachedSupportsReasoning(modelId);
  if (row === undefined) {
    return supported === false ? { supported: false, mandatory: false, efforts: [], takesBudget: false } : undefined;
  }
  const mandatory = row.mandatory === true;
  const listed = Array.isArray(row.supported_efforts) ? row.supported_efforts : [];
  return {
    supported: true,
    mandatory,
    efforts: MODEL_REASONING_EFFORTS.filter(effort => listed.includes(effort) && !(effort === 'none' && mandatory)),
    ...(isModelReasoningEffort(row.default_effort) && { defaultEffort: row.default_effort }),
    ...(typeof row.default_enabled === 'boolean' && { defaultEnabled: row.default_enabled }),
    takesBudget: row.supports_max_tokens === true
  };
}
