import type { WorkshopEffectiveModel, WorkshopPinnedModel, WorkshopModelPick, ModelRunPreferences } from '@messages';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { ensureModelRunCapabilities, getCachedModelRunCapabilities } from '@providers/ModelRunCapabilities';
import { effectiveModelRunPreferences, reasoningChoice } from '@orchestration/ModelRunPreferences';
import { getCachedReasoningFacts } from '@providers/ModelReasoningFacts';
import { untilAborted } from '@/utils/untilAborted';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';
import type { AgentRunOptions, AgentUserContentResolver, RunCompletionChoice } from '@orchestration/AgentRunContracts';

export type WorkshopPersonaRunChoice = RunCompletionChoice & Pick<AgentRunOptions, 'userContent'> & {
  model: string;
};

export interface WorkshopPersonaAdmission {
  model: string;
  pinned: boolean;
  options: WorkshopPersonaRunChoice | Promise<WorkshopPersonaRunChoice>;
}

/** Capture the choice now, including a model's saved preference during an endpoint read. */
export function workshopPersonaAdmission(
  model: string, pinned: boolean, saved: ModelRunPreferences, pending?: Promise<void>,
  /**
   * What the run's user messages are sent as, for the admitted model (ADR
   * 2026-12-09 D7): every run over a persona's conversation spreads this
   * choice, so every one of them carries it.
   */
  userContent?: (model: string) => AgentUserContentResolver
): WorkshopPersonaAdmission {
  const choose = (): WorkshopPersonaRunChoice => {
    const capabilities = getCachedModelRunCapabilities(model);
    const effective = effectiveModelRunPreferences(saved, capabilities, getCachedReasoningFacts(model));
    const requested = saved.serviceTier ?? 'standard';
    const serviceTier = effective.serviceTier ?? 'standard';
    return {
      model, serviceTier,
      ...(capabilities && requested !== serviceTier && { requestedServiceTier: requested }),
      ...reasoningChoice(model, effective.reasoningEffort),
      ...(userContent && { userContent: userContent(model) })
    };
  };
  return { model, pinned, options: pending ? pending.then(choose) : choose() };
}

/** A pending admitted choice. A Stop during the catalog wait ends it at once, with nothing sent. */
export async function workshopAdmittedChoice(
  pending: Promise<WorkshopPersonaRunChoice>, signal: AbortSignal
): Promise<WorkshopPersonaRunChoice> {
  const choice = await untilAborted(pending, signal);
  if (choice === 'aborted') {
    throw new DOMException('Workshop run cancelled.', 'AbortError');
  }
  return choice;
}

/** The endpoint lookup can be the window's first successful live catalog read. */
export function assertWorkshopDispatchAvailable(admission: WorkshopPersonaAdmission | undefined, signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException('Workshop run cancelled.', 'AbortError');
  if (admission?.pinned && OpenRouterModels.getCachedAvailability(admission.model) === false) {
    const label = OpenRouterModels.getDisplayName(admission.model) ?? admission.model;
    const reason = new AgentRunUnavailableError('provider-unavailable');
    reason.message = `This session's pinned model, ${label}, is no longer available. Unpin above to continue.`;
    throw reason;
  }
}

export type WorkshopModelPickReader = (pick: WorkshopModelPick, pin: WorkshopPinnedModel) => WorkshopPinnedModel | undefined;

/** Resolve a picker action from current host metadata and the stored pin. */
export function workshopPickedModel(
  pick: WorkshopModelPick,
  pin: WorkshopPinnedModel,
  readSaved: (modelId: string) => ModelRunPreferences
): WorkshopPinnedModel | undefined {
  const { modelId, preferences } = pick;
  if (preferences === undefined && modelId === pin.modelId) {
    return pin;
  }
  if (OpenRouterModels.getCachedAvailability(modelId) === false) {
    return undefined;
  }
  const capabilities = getCachedModelRunCapabilities(modelId);
  if (preferences === undefined) {
    return { modelId, ...effectiveModelRunPreferences(readSaved(modelId), capabilities) };
  }
  if (modelId !== pin.modelId || !preferences || Object.keys(preferences).length !== 1) {
    return undefined;
  }
  const { serviceTier, reasoningEffort } = preferences;
  if (serviceTier && capabilities?.tiers.includes(serviceTier)) {
    return { ...pin, serviceTier };
  }
  if (reasoningEffort && capabilities?.reasoningEfforts.includes(reasoningEffort)) {
    return { ...pin, reasoningEffort };
  }
  return undefined;
}

/** One read of the pin and setting produces both the display and the transport choice. */
export function resolveWorkshopEffectiveModel(
  pin: WorkshopPinnedModel | undefined,
  settingModelId: string,
  saved: ModelRunPreferences = {}
): WorkshopEffectiveModel {
  const modelId = pin?.modelId ?? settingModelId;
  const settingLabel = OpenRouterModels.getDisplayName(settingModelId) ?? settingModelId;
  const setting = effectiveModelRunPreferences(saved, getCachedModelRunCapabilities(settingModelId), getCachedReasoningFacts(settingModelId));
  const effective = pin ? effectiveModelRunPreferences(pin, getCachedModelRunCapabilities(modelId), getCachedReasoningFacts(modelId)) : setting;
  // Whether the catalog says the model sees images (ADR 2026-12-09 D9): absent when it can't tell.
  const seesImages = OpenRouterModels.getCachedSeesImages(modelId);
  return {
    modelId,
    label: modelId === settingModelId ? settingLabel : OpenRouterModels.getDisplayName(modelId) ?? modelId,
    pinned: pin !== undefined,
    settingModelId,
    settingLabel,
    ...effective,
    settingServiceTier: setting.serviceTier,
    settingReasoningEffort: setting.reasoningEffort,
    available: OpenRouterModels.getCachedAvailability(modelId),
    ...(seesImages === undefined ? {} : { seesImages })
  };
}

// A room snapshot can be posted many times per turn. Try an endpoint read once per
// catalog generation and share that same wait with a Send immediately after Open.
const preparations = new Map<string, Promise<void> | undefined>();
let generation = -1;

export function prepareWorkshopModelCapabilities(id: string): Promise<void> | undefined {
  const next = OpenRouterModels.getCatalogGeneration();
  if (generation !== next) {
    preparations.clear();
    generation = next;
  }
  if (!id || OpenRouterModels.getCachedAvailability(id) === false || getCachedModelRunCapabilities(id)) return;
  if (preparations.has(id)) return preparations.get(id);
  const read = ensureModelRunCapabilities(id).then(() => {
    if (OpenRouterModels.getCatalogGeneration() !== next) return prepareWorkshopModelCapabilities(id);
    preparations.set(id, undefined);
  });
  preparations.set(id, read);
  return read;
}
