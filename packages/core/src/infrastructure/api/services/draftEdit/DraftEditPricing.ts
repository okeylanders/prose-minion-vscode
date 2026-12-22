/** The rate pair and route behind a Draft Edit card's price (ADR 2026-10-21, 2026-12-15 addendum). */
import type { ModelServiceTier } from '@messages';
import type { LogSink } from '@/platform';
import type { AgentRunOptions } from '@orchestration/AgentRunContracts';
import type { ReasoningRequest } from '@orchestration/ReasoningRequest';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import { readModelRunPreferences } from '@orchestration/ModelRunPreferences';
import { resolveModelScopeSelections, type ModelSettingsReader } from '@orchestration/ModelScopeSelections';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { getModelRunPricing } from '@providers/ModelRunCapabilities';

export interface DraftEditRates {
  readonly promptUsdPerToken: number;
  readonly completionUsdPerToken: number;
}

export interface DraftEditPriceSource {
  pricing(model: string, tier: ModelServiceTier | undefined): Promise<DraftEditRates | undefined>;
}

export function liveCatalogPrices(log: LogSink): DraftEditPriceSource {
  return {
    async pricing(model, tier) {
      await OpenRouterModels.fetchModels(log);
      return getModelRunPricing(model, tier);
    }
  };
}

export type DraftEditRoute = Pick<AgentRunOptions, 'serviceTier' | 'requestedServiceTier'> & {
  readonly model: string;
  /** The request the price counted: an approved run sends exactly this, whatever the catalog says by then. */
  readonly ask?: ReasoningRequest;
};

export interface DraftEditModelEstimate extends DraftEditRoute {
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly reasoningBudgeted: boolean;
  readonly rates?: DraftEditRates;
  readonly usd?: number;
}

/** A model change can reach settings before the engine. Both must still agree, even at an equal price. */
export function draftEditPriceCurrent(
  manager: Pick<AIResourceManager, 'getEngine' | 'cachedRunPreferences'>,
  settings: ModelSettingsReader,
  scope: 'proofread' | 'craft',
  quote: DraftEditModelEstimate
): boolean {
  const { model, serviceTier, requestedServiceTier, rates } = quote;
  if (!model || resolveModelScopeSelections(settings)[scope] !== model || manager.getEngine(scope)?.getModel() !== model) {
    return false;
  }
  // An unavailable endpoint listing can collapse Fast and Economy to Standard
  // without recording the requested tier. A catalog price alone cannot authorize that route.
  const saved = readModelRunPreferences(settings, scope, model).serviceTier;
  if (saved !== undefined && saved !== (requestedServiceTier ?? serviceTier)) {
    return false;
  }
  const speed = manager.cachedRunPreferences(scope, model);
  const current = getModelRunPricing(model, serviceTier);
  return speed.serviceTier === serviceTier && speed.requestedServiceTier === requestedServiceTier
    && !!rates && !!current && rates.promptUsdPerToken === current.promptUsdPerToken
    && rates.completionUsdPerToken === current.completionUsdPerToken
    && (scope === 'craft'
      ? (OpenRouterModels.getCachedSupportsReasoning(model) !== false) === quote.reasoningBudgeted
      : quote.reasoningBudgeted || OpenRouterModels.getCachedAlwaysReasons(model) !== true);
}

/** A priced card authorizes one request per chunk or category on its selected route. */
export function approvedDraftEditCall(
  tier: ModelServiceTier | undefined,
  request: { readonly stillCurrent?: () => boolean; readonly signal?: AbortSignal }
): NonNullable<AgentRunOptions['admitProviderRequest']> {
  let sent = false;
  return actual => {
    if (sent || tier !== actual || request.signal?.aborted || request.stillCurrent?.() === false) {
      return false;
    }
    sent = true;
    return true;
  };
}
