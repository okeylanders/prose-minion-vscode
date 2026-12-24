import type { SettingsStore } from '@/platform';
import {
  isModelReasoningEffort, isModelServiceTier, usesModelReasoningPreference, type ModelRunCapabilities,
  type ModelRunPreferences, type ModelScope
} from '@messages';
import { getCachedModelRunCapabilities } from '@providers/ModelRunCapabilities';
import { getCachedReasoningFacts, type ModelReasoningFacts } from '@providers/ModelReasoningFacts';
import type { RunCompletionChoice } from './AgentRunContracts';
import { thinkingAllowanceFor } from './ReasoningRequest';
import { resolveModelScopeSelections } from './ModelScopeSelections';

export const MODEL_RUN_PREFERENCES_KEY = 'modelRunPreferences';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function settingsMap(settings: Pick<SettingsStore, 'get'>): Record<string, unknown> {
  return record(settings.get<unknown>('proseMinion', MODEL_RUN_PREFERENCES_KEY));
}

export function readModelRunPreferences(
  settings: Pick<SettingsStore, 'get'>, scope: ModelScope, modelId: string
): ModelRunPreferences {
  const id = modelId.trim();
  const models = record(settingsMap(settings)[scope]);
  const row = record(Object.prototype.hasOwnProperty.call(models, id) ? models[id] : undefined);
  return {
    ...(isModelServiceTier(row.serviceTier) && { serviceTier: row.serviceTier }),
    ...(usesModelReasoningPreference(scope) && isModelReasoningEffort(row.reasoningEffort) && { reasoningEffort: row.reasoningEffort })
  };
}

/**
 * The tier comes from the endpoint listing alone. The effort comes from the
 * catalog (`facts`) when that listing couldn't be read, so a failed read never
 * drops it (ADR 2026-07-10, addendum 2026-12-22 T3).
 */
export function effectiveModelRunPreferences(
  saved: ModelRunPreferences, capabilities?: ModelRunCapabilities, facts?: ModelReasoningFacts
): ModelRunPreferences {
  const serviceTier = saved.serviceTier && capabilities?.tiers.includes(saved.serviceTier) ? saved.serviceTier : 'standard';
  const efforts = capabilities?.reasoningEfforts ?? facts?.efforts;
  // The picker offers only efforts the model listed, so with nothing to check it against the writer's choice stands:
  // dropping it would let a model they turned down think at its own default.
  const reasoningEffort = saved.reasoningEffort && (!efforts || efforts.includes(saved.reasoningEffort))
    ? saved.reasoningEffort : capabilities?.mandatoryReasoning ?? facts?.mandatory ? efforts?.[0] : undefined;
  return { serviceTier, ...(reasoningEffort && { reasoningEffort }) };
}

/** Scope pickers default to Standard; an unedited routed alias keeps its curated tier admission. */
export function effectiveScopedModelRunPreferences(
  scope: ModelScope, modelId: string, saved: ModelRunPreferences, capabilities?: ModelRunCapabilities,
  facts?: ModelReasoningFacts
): ModelRunPreferences {
  const { serviceTier, reasoningEffort } = effectiveModelRunPreferences(saved, capabilities, facts);
  const automatic = scope !== 'assistant' && saved.serviceTier === undefined && /:(?:floor|nitro)$/.test(modelId.trim());
  return {
    ...(!automatic && { serviceTier }),
    ...(usesModelReasoningPreference(scope) && reasoningEffort && { reasoningEffort })
  };
}

/** An effort as a run sends it, with the thinking room it needs: every scope's and a persona's one way to build the pair. */
export function reasoningChoice(modelId: string, effort: ModelRunPreferences['reasoningEffort']): Pick<RunCompletionChoice, 'reasoning' | 'thinkingAllowance'> {
  const reasoning = effort ? { effort } : undefined;
  return { reasoning, thinkingAllowance: thinkingAllowanceFor(reasoning, getCachedReasoningFacts(modelId)) };
}

// Every panel has its own configuration handler. Their writes read/merge the same global map.
const writes = new WeakMap<SettingsStore, Promise<void>>();
export function serializeModelSettingWrite<T>(settings: SettingsStore, write: () => PromiseLike<T>): Promise<T> {
  const result = (writes.get(settings) ?? Promise.resolve()).then(write);
  writes.set(settings, result.then(() => undefined, () => undefined));
  return result;
}

export function writeModelRunPreferences(
  settings: SettingsStore, scope: ModelScope, modelId: string, patch: ModelRunPreferences, capabilities: ModelRunCapabilities
): Promise<boolean> {
  return serializeModelSettingWrite(settings, async () => {
    if (resolveModelScopeSelections(settings)[scope]?.trim() !== modelId ||
      getCachedModelRunCapabilities(modelId) !== capabilities) return false;
    const keys = Object.keys(record(patch));
    if (!keys.length || keys.some(key => key !== 'serviceTier' && key !== 'reasoningEffort')) return false;
    if ('serviceTier' in patch && (!isModelServiceTier(patch.serviceTier) || !capabilities.tiers.includes(patch.serviceTier))) return false;
    if ('reasoningEffort' in patch && (!usesModelReasoningPreference(scope)
      || !isModelReasoningEffort(patch.reasoningEffort) || !capabilities.reasoningEfforts.includes(patch.reasoningEffort))) return false;
    const map = settingsMap(settings);
    const saved = { ...readModelRunPreferences(settings, scope, modelId), ...patch };
    await settings.update('proseMinion', MODEL_RUN_PREFERENCES_KEY, {
      ...map, [scope]: { ...record(map[scope]), [modelId]: saved }
    });
    return true;
  });
}
