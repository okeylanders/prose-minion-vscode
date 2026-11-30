import type { MessageEnvelope, MessageType } from './base';
import type { ModelScope } from './configuration';

export const MODEL_SERVICE_TIERS = ['economy', 'standard', 'fast'] as const;
export type ModelServiceTier = typeof MODEL_SERVICE_TIERS[number];
export const MODEL_REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ModelReasoningEffort = typeof MODEL_REASONING_EFFORTS[number];

export function isModelServiceTier(value: unknown): value is ModelServiceTier {
  return MODEL_SERVICE_TIERS.some(tier => tier === value);
}

export function isModelReasoningEffort(value: unknown): value is ModelReasoningEffort {
  return MODEL_REASONING_EFFORTS.some(effort => effort === value);
}

/** These scopes' callers supply their own pass- or task-owned reasoning. */
export function usesModelReasoningPreference(scope: ModelScope): boolean {
  return scope !== 'proofread' && scope !== 'craft' && scope !== 'helper';
}

export interface ModelRunPreferences {
  serviceTier?: ModelServiceTier;
  reasoningEffort?: ModelReasoningEffort;
}

export interface ModelRunCapabilities {
  tiers: ModelServiceTier[];
  percentChange: Partial<Record<ModelServiceTier, number>>;
  reducedPrecisionEconomy: boolean;
  reasoningEfforts: ModelReasoningEffort[];
  mandatoryReasoning: boolean;
  supportsReasoning?: boolean;
}

export interface ModelRunPreferencesRequest {
  requestId: string;
  scope: ModelScope;
  modelId: string;
}

export interface RequestModelRunPreferencesMessage extends MessageEnvelope<ModelRunPreferencesRequest> {
  type: MessageType.REQUEST_MODEL_RUN_PREFERENCES;
}

export interface SetModelRunPreferencesMessage extends MessageEnvelope<ModelRunPreferencesRequest & {
  preferences: ModelRunPreferences;
}> {
  type: MessageType.SET_MODEL_RUN_PREFERENCES;
}

export interface ModelRunPreferencesPayload extends ModelRunPreferencesRequest {
  hasWorkshopConversation?: boolean;
  status: 'ready' | 'unavailable' | 'stale';
  capabilities?: ModelRunCapabilities;
  preferences: ModelRunPreferences;
  effective: ModelRunPreferences;
}

export interface ModelRunPreferencesMessage extends MessageEnvelope<ModelRunPreferencesPayload> {
  type: MessageType.MODEL_RUN_PREFERENCES;
}
