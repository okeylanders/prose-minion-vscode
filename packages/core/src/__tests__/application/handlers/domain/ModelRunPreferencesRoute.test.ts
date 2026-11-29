import { OpenRouterModels } from '@providers/OpenRouterModels';
import { ModelRunPreferencesRoute } from '@handlers/domain/ModelRunPreferencesRoute';
import { MessageType, type RequestModelRunPreferencesMessage } from '@messages';
import { createFakeSettings } from '@/__tests__/mocks/platform';

const id = 'reader/model';
const original = global.fetch;
beforeEach(() => OpenRouterModels.clearCache());
afterEach(() => { global.fetch = original; OpenRouterModels.clearCache(); });

it('allows the picker to retry an offline catalog and sends the current choice with its request id', async () => {
  const values: Record<string, unknown> = { assistantModel: id };
  const settings = createFakeSettings(values);
  settings.update = async (_section, key, value) => { values[key] = value; };
  const posted = jest.fn().mockResolvedValue(undefined);
  const route = new ModelRunPreferencesRoute(settings, posted, () => true);
  const address = { scope: 'assistant' as const, modelId: id, requestId: 'preferences-1' };
  const request: RequestModelRunPreferencesMessage = { type: MessageType.REQUEST_MODEL_RUN_PREFERENCES, payload: address,
    source: 'webview.settings' as const, timestamp: 123 };
  global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as never;
  await route.handle(request);
  expect(posted).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({
    ...address, status: 'unavailable', effective: { serviceTier: 'standard' }
  }) }));
  global.fetch = jest.fn(async (url: string) => ({
    ok: true, json: async () => url.endsWith('/endpoints')
      ? { data: { endpoints: [{ service_tier: null }, { service_tier: 'flex' }] } }
      : { data: [{ id, reasoning: { mandatory: true, supported_efforts: ['low'] } }] }
  })) as unknown as typeof fetch;
  await route.handle(request);
  expect(posted).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({
    ...address, status: 'ready', hasWorkshopConversation: true, effective: { serviceTier: 'standard', reasoningEffort: 'low' }
  }) }));
  await route.handle({ ...request, payload: { ...address, scope: 'proofread' } });
  expect(posted.mock.calls.at(-1)?.[0].payload).not.toHaveProperty('hasWorkshopConversation');
  values.assistantModel = 'another/model';
  await route.handle({ ...request, type: MessageType.SET_MODEL_RUN_PREFERENCES,
    payload: { ...address, preferences: { serviceTier: 'economy' } } });
  expect(posted).toHaveBeenLastCalledWith(expect.objectContaining({ payload: expect.objectContaining({
    ...address, status: 'stale', preferences: {}
  }) }));
});

it.each(['proofread', 'craft', 'helper'] as const)('refuses %s reasoning writes while accepting speed', async scope => {
  const values: Record<string, unknown> = { proofreadModel: id, craftModel: id, helperModel: id };
  const settings = createFakeSettings(values);
  settings.update = async (_section, key, value) => { values[key] = value; };
  const posted = jest.fn().mockResolvedValue(undefined);
  const route = new ModelRunPreferencesRoute(settings, posted);
  const address = { scope, modelId: id, requestId: 'preferences-1' };
  global.fetch = jest.fn(async (url: string) => ({
    ok: true, json: async () => url.endsWith('/endpoints')
      ? { data: { endpoints: [{ service_tier: 'default' }, { service_tier: 'flex' }] } }
      : { data: [{ id, reasoning: { mandatory: true, supported_efforts: ['low', 'high'] } }] }
  })) as unknown as typeof fetch;
  await route.handle({ type: MessageType.SET_MODEL_RUN_PREFERENCES, source: 'webview.settings', timestamp: 1,
    payload: { ...address, preferences: { reasoningEffort: 'high' } } });
  expect(posted.mock.calls.at(-1)?.[0].payload).toMatchObject({ status: 'stale', preferences: {}, effective: { serviceTier: 'standard' } });
  expect(values.modelRunPreferences).toBeUndefined();
  await route.handle({ type: MessageType.SET_MODEL_RUN_PREFERENCES, source: 'webview.settings', timestamp: 2,
    payload: { ...address, preferences: { serviceTier: 'economy' } } });
  expect(posted.mock.calls.at(-1)?.[0].payload).toMatchObject({ status: 'ready', effective: { serviceTier: 'economy' } });
  expect(posted.mock.calls.at(-1)?.[0].payload.effective).not.toHaveProperty('reasoningEffort');
});
