import { draftEditPriceCurrent, type DraftEditModelEstimate } from '@services/draftEdit/DraftEditPricing';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import * as capabilities from '@providers/ModelRunCapabilities';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';

const model = 'alice/model';
const rates = { promptUsdPerToken: 0.001, completionUsdPerToken: 0.002 };
const quote: DraftEditModelEstimate = {
  model, serviceTier: 'economy', requestedServiceTier: 'fast', reasoningBudgeted: true,
  rates, calls: 1, inputTokens: 100, outputTokens: 100, usd: 0.3
};

afterEach(() => jest.restoreAllMocks());

it.each(['proofread', 'craft'] as const)('checks the engine, model setting, route and both rates at %s dispatch', scope => {
  const prices = jest.spyOn(capabilities, 'getModelRunPricing').mockReturnValue(rates);
  const reasoning = jest.spyOn(OpenRouterModels, 'getCachedSupportsReasoning').mockReturnValue(true);
  const values: Record<string, string> = { assistantModel: model, proofreadModel: model };
  const settings = { get: <T>(_section: string, key: string, fallback?: T) => (values[key] ? values[key] as T : fallback) };
  const manager = {
    getEngine: jest.fn((): AgentRunEngine | undefined => ({ getModel: () => model } as AgentRunEngine)),
    cachedRunPreferences: jest.fn(() => ({ serviceTier: 'economy', requestedServiceTier: 'fast' } as const))
  };
  const current = () => draftEditPriceCurrent(manager, settings, scope, quote);
  expect(current()).toBe(true);
  expect(prices).toHaveBeenCalledWith(model, 'economy');
  prices.mockReturnValueOnce({ promptUsdPerToken: 0.002, completionUsdPerToken: 0.001 });
  expect(current()).toBe(false);
  manager.getEngine.mockReturnValueOnce(undefined);
  expect(current()).toBe(false);
  expect(draftEditPriceCurrent(manager, settings, scope, { ...quote, requestedServiceTier: undefined })).toBe(false);
  expect(draftEditPriceCurrent(manager, settings, scope, { ...quote, serviceTier: 'standard' })).toBe(false);
  if (scope === 'craft') {
    reasoning.mockReturnValueOnce(false);
    expect(current()).toBe(false);
  } else {
    jest.spyOn(OpenRouterModels, 'getCachedAlwaysReasons').mockReturnValueOnce(true);
    expect(draftEditPriceCurrent(manager, settings, scope, { ...quote, reasoningBudgeted: false })).toBe(false);
  }
  values[scope === 'craft' ? 'assistantModel' : 'proofreadModel'] = 'alice/new-model';
  expect(current()).toBe(false);
});

it.each(['proofread', 'craft'] as const)('withholds a %s approval when the endpoint lookup lost the requested tier', scope => {
  // A base model still has both catalog rates. With no endpoint reading the manager gives
  // Standard for Fast, Economy and Standard alike, without a requestedServiceTier.
  jest.spyOn(capabilities, 'getCachedModelRunCapabilities').mockReturnValue(undefined);
  jest.spyOn(OpenRouterModels, 'getCachedPricing').mockReturnValue(rates);
  jest.spyOn(OpenRouterModels, 'getCachedSupportsReasoning').mockReturnValue(true);
  const row = { serviceTier: 'fast' };
  const values: Record<string, unknown> = {
    proofreadModel: model, assistantModel: model, modelRunPreferences: { [scope]: { [model]: row } }
  };
  const settings = { get: <T>(_section: string, key: string, fallback?: T) => (values[key] ? values[key] as T : fallback) };
  const manager = {
    getEngine: () => ({ getModel: () => model } as AgentRunEngine),
    cachedRunPreferences: () => ({ serviceTier: 'standard' as const })
  };
  const standard = { ...quote, serviceTier: 'standard' as const, requestedServiceTier: undefined };
  const current = () => draftEditPriceCurrent(manager, settings, scope, standard);
  expect(capabilities.getModelRunPricing(model, 'standard')).toEqual(rates);
  expect(current()).toBe(false);
  row.serviceTier = 'economy';
  expect(current()).toBe(false);
  row.serviceTier = 'standard';
  expect(current()).toBe(true);
  row.serviceTier = 'fast';
  expect(current()).toBe(false);
});
