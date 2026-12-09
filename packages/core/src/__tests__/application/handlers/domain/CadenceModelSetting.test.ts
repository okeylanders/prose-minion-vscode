import { OpenRouterModels } from '@providers/OpenRouterModels';
import { createModelSettingsHosts, disposeModelSettingsHosts, stubModelCatalog } from './modelSettingsHarness';

describe('Listen model selection', () => {
  const workshop = 'placeholder/workshop';
  const listen = 'placeholder/listen';
  const next = 'placeholder/new-workshop';

  afterEach(() => {
    disposeModelSettingsHosts();
    jest.restoreAllMocks();
    OpenRouterModels.clearCache();
  });

  it('keeps one dedicated engine through Workshop changes, a Listen pick and a reset', async () => {
    stubModelCatalog([workshop, listen, next]);
    const host = await createModelSettingsHosts({ assistantModel: workshop });
    const engine = host.manager.getEngine('cadence');
    expect(engine?.getModel()).toBe(workshop);
    expect(engine).not.toBe(host.manager.getEngine('assistant'));
    expect(engine).not.toBe(host.manager.getEngine('craft'));

    await host.editSettingsExternally('assistantModel', next);
    expect(engine?.getModel()).toBe(next);
    expect(host.latestModelData('sidebar')?.following).toContain('cadence');

    await host.select('sidebar', { scope: 'cadence', modelId: listen });
    expect(host.values.cadenceModel).toBe(listen);
    expect(host.values.assistantModel).toBe(next);
    expect(engine?.getModel()).toBe(listen);
    expect(host.latestModelData('sidebar')?.following).not.toContain('cadence');

    await host.editSettingsExternally('assistantModel', workshop);
    expect(engine?.getModel()).toBe(listen);
    await host.select('sidebar', { scope: 'cadence', modelId: null });
    expect(host.values.cadenceModel).toBeUndefined();
    expect(host.manager.getEngine('cadence')).toBe(engine);
    expect(engine?.getModel()).toBe(workshop);
    expect(host.latestModelData('sidebar')).toMatchObject({ selections: { cadence: workshop, assistant: workshop } });
    expect(host.latestModelData('sidebar')?.following).toContain('cadence');
  });
});
