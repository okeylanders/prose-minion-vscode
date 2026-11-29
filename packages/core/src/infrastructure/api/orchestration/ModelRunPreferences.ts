import type { SettingsStore } from '@/platform';
import {
  isModelReasoningEffort, isModelServiceTier, usesModelReasoningPreference, type ModelRunCapabilities,
  type ModelRunPreferences, type ModelScope
} from '@messages';
import { getCachedModelRunCapabilities } from '@providers/ModelRunCapabilities';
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

export function effectiveModelRunPreferences(saved: ModelRunPreferences, capabilities?: ModelRunCapabilities): ModelRunPreferences {
  const serviceTier = saved.serviceTier && capabilities?.tiers.includes(saved.serviceTier) ? saved.serviceTier : 'standard';
  const reasoningEffort = saved.reasoningEffort && capabilities?.reasoningEfforts.includes(saved.reasoningEffort)
    ? saved.reasoningEffort : capabilities?.mandatoryReasoning ? capabilities.reasoningEfforts[0] : undefined;
  return { serviceTier, ...(reasoningEffort && { reasoningEffort }) };
}

/** Scope pickers default to Standard; an unedited routed alias keeps its curated tier admission. */
export function effectiveScopedModelRunPreferences(
  scope: ModelScope, modelId: string, saved: ModelRunPreferences, capabilities?: ModelRunCapabilities
): ModelRunPreferences {
  const { serviceTier, reasoningEffort } = effectiveModelRunPreferences(saved, capabilities);
  const automatic = scope !== 'assistant' && saved.serviceTier === undefined && /:(?:floor|nitro)$/.test(modelId.trim());
  return {
    ...(!automatic && { serviceTier }),
    ...(usesModelReasoningPreference(scope) && reasoningEffort && { reasoningEffort })
  };
}

export function resolveModelRunPreferences(settings: Pick<SettingsStore, 'get'>, scope: ModelScope, modelId: string): ModelRunPreferences {
  return effectiveScopedModelRunPreferences(scope, modelId, readModelRunPreferences(settings, scope, modelId), getCachedModelRunCapabilities(modelId));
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
