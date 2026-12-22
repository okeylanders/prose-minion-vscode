import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createFakeFileSystem, createFakeSettings } from '@/__tests__/mocks/platform';
import { WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION } from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';
import { PromptLoader } from '@/tools/shared/prompts';
import type { ModelServiceTier, WorkshopToolId } from '@messages';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import { ConversationManager } from '@orchestration/ConversationManager';
import { estimateRequestTokens } from '@orchestration/RequestContextPreflight';
import type { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import * as capabilities from '@providers/ModelRunCapabilities';
import type { OpenRouterClient } from '@providers/OpenRouterClient';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { PreparedReportBatchCall } from '@services/analysis/ReportBatchCall';
import { ScansionReports, SCANSION_REVISIONS_HEADING } from '@services/analysis/scansion/ScansionReports';
import { SCANSION_MEASURED_HEADING } from '@services/analysis/scansion/scansionRows';
import { CadenceService } from '@services/measurement/CadenceService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';

const model = 'alice/assistant';
const rates = { promptUsdPerToken: 0.000003, completionUsdPerToken: 0.000011 };
const text = 'Alice poured tea.\nThe Hare nodded.';
const label = 'chapters/tea.md';
const reply = '### Quick diagnostic\n\nThe Hare pauses.\n\n~~~markdown\nTea cooled.\n~~~';
const usage = { promptTokens: 135, completionTokens: 40, totalTokens: 175, costUsd: 0.000845 };
const inferenceUsage = { billedCostUsd: usage.costUsd };
const prompts = new PromptLoader(resolve(__dirname, '../../../../../..'), createFakeFileSystem({ readFile: file => readFile(file) }));

function focusPath(id: WorkshopToolId): string {
  if (id === 'dialogue') { return 'dialog-microbeat-assistant/focus/both.md'; }
  if (id === 'prose') { return 'prose-assistant/00-prose-assistant.md'; }
  return `writing-tools-assistant/focus/${id}.md`;
}

async function fixture() {
  // Stay offline even when preparation refreshes the catalog. Exercise the real engine up to its transport.
  jest.spyOn(OpenRouterModels, 'fetchModels').mockResolvedValue([]);
  const context = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(100_000);
  const pricing = jest.spyOn(capabilities, 'getModelRunPricing').mockReturnValue(rates);
  const complete = jest.fn<ReturnType<OpenRouterClient['createChatCompletion']>, Parameters<OpenRouterClient['createChatCompletion']>>()
    .mockResolvedValue({ content: reply, finishReason: 'stop', servedModelId: model, usage, inferenceUsage });
  const provider = { getModel: () => model, setModel: jest.fn(), createChatCompletion: complete };
  const engine = new AgentRunEngine(provider as unknown as OpenRouterClient, new ConversationManager());
  const start = jest.spyOn(engine, 'runInitial');
  const preferences: { serviceTier: ModelServiceTier; thinkingAllowance?: number } = { serviceTier: 'economy' };
  const manager = {
    ensureInitialized: async () => undefined, setStatusCallback: jest.fn(),
    getGeneration: jest.fn(() => 1), getResolvedModel: jest.fn(() => model),
    getEngine: jest.fn((): AgentRunEngine | undefined => engine),
    captureRunPreferences: jest.fn(async () => ({ ...preferences })),
    cachedRunPreferences: jest.fn(() => ({ ...preferences }))
  };
  const options = { maxTokens: 1234, temperature: 0.35, includeCraftGuides: true };
  const service = new AssistantToolService(
    manager as unknown as AIResourceManager, { getPromptLoader: () => prompts } as unknown as ResourceLoaderService,
    new ToolOptionsProvider(createFakeSettings(options)), WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION
  );
  const cadence = new CadenceService(async () => gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n'), () => ({}));
  service.setScansionReports(new ScansionReports(cadence));
  await service.refreshConfiguration();
  const controller = new AbortController();
  const prepare = async (id: WorkshopToolId = 'prose', source = text): Promise<PreparedReportBatchCall> => {
    const call = await service.prepareReportBatchCall(id, source, label, controller.signal);
    if (typeof call === 'string') { throw new Error(`Unable to prepare ${id} with outcome ${call}`); }
    return call;
  };
  return { service, engine, start, complete, manager, preferences, options, pricing, context, controller, prepare };
}

let batch: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => { batch = await fixture(); });
afterEach(() => {
  batch.engine.dispose();
  jest.restoreAllMocks();
});

it.each(WORKSHOP_TOOL_CATALOG)('prices the complete $id prompt and sends it once without resource rounds', async ({ id }) => {
  const { start, prepare, complete, pricing, manager, options, controller } = batch;
  const call = await prepare(id);
  expect(call.model).toBe(model);
  expect(call.current()).toBe(true);
  expect(start).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
  expect(manager.captureRunPreferences).toHaveBeenCalledWith('assistant', model);
  expect(pricing).toHaveBeenCalledWith(model, 'economy');
  const admit = jest.fn(() => true);
  const outcome = await call.send(controller.signal, admit);
  expect(outcome).toMatchObject({ status: 'success', costUsd: usage.costUsd });
  expect(start).toHaveBeenCalledTimes(1);
  expect(start.mock.calls[0][0].policy).toBe(AGENT_RUN_POLICIES.assistantWithoutResources);
  expect(start.mock.calls[0][0].capability).toBeUndefined();
  expect(admit).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledTimes(1);
  const [messages, sent] = complete.mock.calls[0];
  expect(messages.map(message => message.role)).toEqual(['system', 'user']);
  expect(messages[0].content).toContain(await prompts.loadPrompt(focusPath(id)));
  expect(messages[1].content).toContain(text);
  expect(messages[1].content).toContain(label);
  expect(sent).toMatchObject({ model, serviceTier: 'economy', temperature: options.temperature, maxTokens: options.maxTokens });
  expect(sent?.tools).toBeUndefined();
  expect(call.usd).toBeCloseTo(estimateRequestTokens(messages) * rates.promptUsdPerToken +
    options.maxTokens * rates.completionUsdPerToken, 10);
  if (id === 'scansion') {
    expect(messages[1].content).toContain('### Host Measurements');
    expect(outcome.result?.finalizedScansion).toBe(true);
    expect(outcome.result?.content).toContain(reply);
    expect(outcome.result?.content).toContain(SCANSION_REVISIONS_HEADING);
    expect(outcome.result?.content).toContain(SCANSION_MEASURED_HEADING);
  } else {
    expect(messages[1].content).not.toContain('### Host Measurements');
    expect(outcome.result?.content).toBe(reply);
    expect(outcome.result?.finalizedScansion).toBeUndefined();
  }
});

it('prices typical thinking beside the whole reply, sends all its room, and needs a new press when it changes', async () => {
  const { prepare, preferences, complete, options, controller } = batch;
  const without = await prepare();
  preferences.thinkingAllowance = 40_000;
  expect(without.current()).toBe(false);
  const call = await prepare();
  expect(call.usd! - without.usd!).toBeCloseTo(10_000 * rates.completionUsdPerToken, 10);
  expect(call.fingerprint).not.toBe(without.fingerprint);
  await call.send(controller.signal, () => true);
  expect(complete.mock.calls[0][1]).toMatchObject({ maxTokens: options.maxTokens + 40_000 });
});

it('binds consent to tool, source and price even if two plans have the same charge', async () => {
  const { prepare, pricing, complete } = batch;
  const first = await prepare();
  expect((await prepare()).fingerprint).toBe(first.fingerprint);
  expect((await prepare('editor')).fingerprint).not.toBe(first.fingerprint);
  const changed = await prepare('prose', text.replace('Hare', 'Duck'));
  expect(changed.usd).toBe(first.usd);
  expect(changed.fingerprint).not.toBe(first.fingerprint);
  pricing.mockReturnValue({ ...rates, completionUsdPerToken: 0.000021 });
  expect((await prepare()).fingerprint).not.toBe(first.fingerprint);
  expect(complete).not.toHaveBeenCalled();
});

const staleInputs = ['model', 'selection', 'engine', 'generation', 'provider', 'tier', 'rates', 'settings', 'window'] as const;
it.each(staleInputs)('rejects stale %s consent at dispatch', async change => {
  const { prepare, engine, manager, preferences, pricing, controller, complete, options, context } = batch;
  const call = await prepare();
  if (change === 'model') { engine.setModel('alice/other'); }
  if (change === 'selection') { manager.getResolvedModel.mockReturnValue('alice/other'); }
  if (change === 'generation') { manager.getGeneration.mockReturnValue(2); }
  if (change === 'provider') { engine.detachProvider(); }
  if (change === 'settings') { options.maxTokens++; }
  if (change === 'window') { context.mockReturnValue(50_000); }
  if (change === 'engine') { manager.getEngine.mockReturnValue(undefined); }
  if (change === 'tier') { preferences.serviceTier = 'fast'; }
  if (change === 'rates') { pricing.mockReturnValue({ ...rates, promptUsdPerToken: 0.000004 }); }
  expect(call.current()).toBe(false);
  const outcome = await call.send(controller.signal, () => true);
  expect(outcome.status).not.toBe('success');
  expect(complete).not.toHaveBeenCalled();
});

it.each(['price', 'window'])('keeps the provider idle when its %s is unknown', async missing => {
  const { pricing, context, prepare, controller, complete } = batch;
  if (missing === 'price') { pricing.mockReturnValue(undefined); }
  else { context.mockReturnValue(undefined); }
  const call = await prepare();
  expect(call.usd).toBeUndefined();
  expect(call.current()).toBe(false);
  await call.send(controller.signal, () => true);
  expect(complete).not.toHaveBeenCalled();
});

it('refuses an oversized input before asking for consent', async () => {
  const { context, service, controller, complete } = batch;
  context.mockReturnValue(2000);
  expect(await service.prepareReportBatchCall('prose', 'Alice '.repeat(2000), label, controller.signal)).toBe('too-large');
  expect(complete).not.toHaveBeenCalled();
});

it('rechecks admission immediately before sending', async () => {
  const { prepare, start, controller, complete } = batch;
  const call = await prepare();
  const outcome = await call.send(controller.signal, () => start.mock.calls.length === 0);
  expect(outcome.status).not.toBe('success');
  expect(complete).not.toHaveBeenCalled();
});

it('honors Stop after preparation and before dispatch', async () => {
  const { prepare, controller, complete } = batch;
  const call = await prepare();
  controller.abort();
  expect((await call.send(controller.signal, () => true)).status).toBe('stopped');
  expect(complete).not.toHaveBeenCalled();
});

it('signals an in-flight Stop, preserves the charge and withholds the result', async () => {
  const stop = new AbortController();
  const { complete, prepare } = batch;
  complete.mockImplementationOnce(async () => {
    stop.abort();
    return { content: reply, finishReason: 'stop', usage, inferenceUsage };
  });
  const outcome = await (await prepare()).send(stop.signal, () => true);
  expect(complete.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(outcome).toMatchObject({ status: 'stopped', costUsd: usage.costUsd });
  expect(outcome.result).toBeUndefined();
});

it('admits only one simultaneous send and keeps an unknown charge distinct from zero', async () => {
  const { complete, prepare, controller } = batch;
  complete.mockResolvedValue({ content: reply, finishReason: 'stop' });
  const call = await prepare();
  const send = () => call.send(controller.signal, () => true);
  const outcomes = await Promise.all([send(), send()]);
  expect(outcomes.map(outcome => outcome.status)).toEqual(['success', 'stopped']);
  expect(outcomes[0].costUsd).toBeUndefined();
  expect(complete).toHaveBeenCalledTimes(1);
});

it('keeps a billed interruption out of the reports and makes no continuation call', async () => {
  const { prepare, controller, complete } = batch;
  complete.mockResolvedValue({ content: 'Unfinished', finishReason: 'length', usage, inferenceUsage });
  const outcome = await (await prepare()).send(controller.signal, () => true);
  expect(outcome).toMatchObject({ status: 'failed', costUsd: usage.costUsd });
  expect(outcome.result).toBeUndefined();
  expect(complete).toHaveBeenCalledTimes(1);
});

it.each(['context', 'output'])('respects the selected route’s %s limit even when the catalog fits', async limit => {
  const { service, context, controller, options, complete } = batch;
  context.mockReturnValue(128_000);
  const source = limit === 'context' ? 'Alice '.repeat(12_000) : text;
  if (limit === 'output') { options.maxTokens = 4097; }
  const route = jest.spyOn(capabilities, 'getModelRunTokenLimits').mockReturnValue({ context: 128_000, output: 8000 });
  const estimate = () => service.prepareReportBatchCall('prose', source, label, controller.signal);
  expect(await estimate()).toMatchObject({ usd: expect.any(Number) });
  route.mockReturnValue({ context: 16_384, output: 4096 });
  expect(await estimate()).toBe('too-large');
  expect(route).toHaveBeenCalledWith(model, 'economy');
  expect(complete).not.toHaveBeenCalled();
});

it.each(['context', 'output'] as const)('requires fresh consent when a route’s %s limit changes at the same price', async limit => {
  const { prepare, controller, complete } = batch;
  const initial = { context: 16_384, output: 4096 };
  const route = jest.spyOn(capabilities, 'getModelRunTokenLimits').mockReturnValue(initial);
  const original = await prepare();
  expect(original.current()).toBe(true);
  route.mockReturnValue({ ...initial, [limit]: initial[limit] * 2 });
  const next = await prepare();
  expect(next.usd).toBe(original.usd);
  expect(next.fingerprint).not.toBe(original.fingerprint);
  expect(original.current()).toBe(false);
  await original.send(controller.signal, () => true);
  expect(complete).not.toHaveBeenCalled();
});

it('rejects a tier change between starting the engine and admitting the provider request', async () => {
  const { prepare, controller, preferences, start, complete } = batch;
  const call = await prepare();
  const pending = call.send(controller.signal, () => true);
  expect(start).toHaveBeenCalledTimes(1);
  preferences.serviceTier = 'fast';
  expect((await pending).status).not.toBe('success');
  expect(complete).not.toHaveBeenCalled();
});

it('runs without AbortSignal.any on older hosts and releases cancellation listeners on completion', async () => {
  const { prepare, controller, complete, engine } = batch;
  const stop = new AbortController();
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, 'any');
  try {
    Reflect.deleteProperty(AbortSignal, 'any');
    const call = await prepare();
    expect((await call.send(stop.signal, () => true)).status).toBe('success');
    const signal = complete.mock.calls[0][1]?.signal;
    controller.abort();
    stop.abort();
    engine.detachProvider();
    expect(signal?.aborted).toBe(false);
  } finally {
    if (descriptor) { Object.defineProperty(AbortSignal, 'any', descriptor); }
  }
});

it('keeps prompt bytes frozen across a large plan without reloading prompts at dispatch', async () => {
  const { service, controller, complete } = batch;
  const system = new Map<string, string>();
  const source = 'The firelight fell across the stones. '.repeat(300) + 'The last word.';
  const calls = await Promise.all(['one', 'two'].map(name =>
    service.prepareReportBatchCall('fresh', source, name + '.md', controller.signal, system)));
  expect(system.size).toBe(1);
  const [first, second] = calls;
  if (typeof first === 'string' || typeof second === 'string') { throw new Error('expected priced calls'); }
  expect(first.fingerprint).not.toEqual(second.fingerprint);
  const load = jest.spyOn(prompts, 'loadPrompt').mockRejectedValue(new Error('late prompt update'));
  system.clear();
  await first.send(controller.signal, () => true);
  await second.send(controller.signal, () => true);
  expect(load).not.toHaveBeenCalled();
  const callsSent = complete.mock.calls.map(([messages]) => messages);
  expect(callsSent).toHaveLength(2);
  for (const [index, messages] of callsSent.entries()) {
    expect(messages[1].content).toContain(source);
    expect(messages[1].content).toContain(index === 0 ? 'one.md' : 'two.md');
  }
  expect(callsSent[0][0].content).toEqual(callsSent[1][0].content);
});
