import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { MessageType, type ExtensionToWebviewMessage, type WorkshopTurn } from '@messages';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { SearchHandler } from '@handlers/domain/SearchHandler';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { ProjectWorkshopCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
import { TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
import { CategorySearchService } from '@services/search/CategorySearchService';
import { WordSearchService } from '@services/search/WordSearchService';
import type { InitialRunRequest } from '@orchestration/AgentRunContracts';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { createFakeEditorContext, createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { message } from './WorkshopRouteTestHarness';
import { passageSearchRouteDriver } from './passageSearchRouteDriver';
import { fakePassageSearch } from './passageSearchRouteFixtures';

const SIDEBAR = { category: 'private-sidebar-category', text: 'Blackberries fell near the path.' };
const STOPPED = { category: 'private-stopped-category', text: 'Fireflies glittered above the river.' };
const COMPLETED = { category: 'private-completed-category', text: 'Kingfishers crossed the water. Kingfishers flew home.' };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((accept, refuse) => { resolve = accept; reject = refuse; });
  return { promise, resolve, reject };
}

async function room(input: typeof STOPPED, port: ProjectWorkshopCategorySearch) {
  const scripted = new ScriptedWorkshopRoom().start(input.text);
  const card = scripted.hostMessage('Can we search this category?');
  const saved = scriptedCheckpoint('room', scripted);
  const turn = (saved.workshop.turns as WorkshopTurn[]).find(entry => entry.id === card.id)!;
  turn.categorySearchRequest = {
    category: input.category, scopes: [{ kind: 'excerpt' }], relevance: 'focused', ngramMode: 'words', wordLimit: 50
  };
  const real = setupCoordinator();
  await real.store.saveNamed(saved);
  await real.coordinator.initialize();
  await real.coordinator.openNamed('room');

  const driver = await passageSearchRouteDriver({
    session: real.session,
    persistence: {
      openRoomInstance: real.coordinator.openRoomInstance,
      onRoomReplaced: real.coordinator.onRoomReplaced,
      isSessionOperationPending: () => real.coordinator.isSessionOperationPending()
    },
    passageSearch: { ...fakePassageSearch().ports, category: port }
  }, card.id);
  const view = async () => {
    await driver.route(MessageType.WORKSHOP_REQUEST_SESSION, {});
    return driver.harness.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns
      .find((entry: WorkshopTurn) => entry.id === card.id)?.categorySearchRequest?.view;
  };
  return { driver, view, card };
}

it('isolates simultaneous sidebar and Workshop category runs, outcomes, progress and logs', async () => {
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };
  const prompts = Object.fromEntries(['00-role', '01-instructions', '02-constraints']
    .map(name => [`/ext/resources/system-prompts/category-search/${name}.md`, 'Category instructions']));
  const fileSystem = createFakeFileSystem({}, prompts);
  const workspace = createFakeWorkspace();
  const editor = createFakeEditorContext({
    getActiveSelection: () => ({ text: SIDEBAR.text, isEmpty: false, uriString: 'file:///private-source-path',
      fsPath: '/private-source-path', relativePath: 'private-source-path' })
  });
  const hits = new Map([
    [SIDEBAR.category, deferred<{ content: string; cancelled?: true }>()],
    [STOPPED.category, deferred<{ content: string; cancelled?: true }>()],
    [COMPLETED.category, deferred<{ content: string; cancelled?: true }>()]
  ]);
  const allAdmitted = deferred<void>();
  const signals = new Map<string, AbortSignal>();
  const engine = {
    runInitial: jest.fn(async ({ userMessage, options }: InitialRunRequest) => {
      const category = userMessage.split('\n')[0].slice('Category: '.length);
      const gate = hits.get(category);
      const signal = options?.signal;
      if (!gate || !signal) {
        throw new Error('Unexpected category inference');
      }
      signals.set(category, signal);
      signal.addEventListener('abort', () => gate.resolve({ content: '', cancelled: true }), { once: true });
      if (signals.size === hits.size) {
        allAdmitted.resolve();
      }
      return gate.promise;
    })
  };
  const resources = {
    getEngine: () => engine, getResolvedModel: () => 'fixture/category', getGeneration: () => 1,
    captureRunPreferences: async () => ({ serviceTier: 'standard' })
  } as unknown as AIResourceManager;
  const words = new WordSearchService(new ToolOptionsProvider(createFakeSettings()), fileSystem, workspace, log);
  const category = new CategorySearchService(resources, words, fileSystem, '/ext', log,
    async () => ({ promptUsdPerToken: 0.000001, completionUsdPerToken: 0.000002 }));
  const files = new ProjectScopeFiles({
    limits: PROMPT_BUDGETS.passageSearch,
    listing: { listGroupFiles: jest.fn(), listPatternFiles: jest.fn(), matchPatterns: jest.fn() },
    fileSystem, workspace, editor
  });
  const port = new ProjectWorkshopCategorySearch(files, category, { openCategory: jest.fn() });
  const stopped = await room(STOPPED, port);
  const completed = await room(COMPLETED, port);
  const sidebar = new MessageRouter();
  const sidebarMessages: ExtensionToWebviewMessage[] = [];
  const sidebarHandler = new SearchHandler(words, async outgoing => { sidebarMessages.push(outgoing); }, log,
    new TextSourceResolver(fileSystem, workspace, createFakeSettings(), editor, log), category);
  sidebarHandler.registerRoutes(sidebar);

  const stoppedPlan = (await stopped.driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE))[0].estimate;
  const completedPlan = (await completed.driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE))[0].estimate;
  expect(stoppedPlan.planKey).not.toBe(completedPlan.planKey);
  expect(engine.runInitial).not.toHaveBeenCalled();

  const inSidebar = sidebar.route(message(MessageType.CATEGORY_SEARCH_REQUEST,
    { query: SIDEBAR.category, source: { mode: 'selection' } }) as never);
  const inStopped = await stopped.driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: stoppedPlan.planKey });
  const inCompleted = await completed.driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: completedPlan.planKey });
  await allAdmitted.promise;
  expect(engine.runInitial).toHaveBeenCalledTimes(3);
  expect(new Set(signals.values()).size).toBe(3);

  expect((await stopped.driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP))[0].outcome).toBe('done');
  await inStopped.running;
  expect(signals.get(STOPPED.category)?.aborted).toBe(true);
  expect(signals.get(SIDEBAR.category)?.aborted).toBe(false);
  expect(signals.get(COMPLETED.category)?.aborted).toBe(false);
  expect(await stopped.view()).toMatchObject({ status: 'ready', partial: true,
    counts: { ended: 'stopped', words: 0, calls: { cancelled: 1, failed: 0 } } });
  expect(await completed.view()).toMatchObject({ status: 'running' });
  expect(completed.driver.harness.posted(MessageType.WORKSHOP_PASSAGE_SEARCH_PROGRESS)).toHaveLength(0);
  expect(sidebarMessages.some(entry => entry.type === MessageType.CATEGORY_SEARCH_RESULT)).toBe(false);

  hits.get(SIDEBAR.category)!.reject(new Error('private-provider-exception private-source-path'));
  await inSidebar;
  expect(await completed.view()).toMatchObject({ status: 'running' });
  hits.get(COMPLETED.category)!.resolve({ content: '["kingfishers","private-invented-word"]' });
  await inCompleted.running;
  expect(await completed.view()).toMatchObject({ status: 'delivered', shown: 1,
    counts: { ended: 'complete', words: 1, occurrences: 2 } });
  expect(completed.driver.ledger().filter(turn => turn.categorySearchDelivery)).toEqual([
    expect.objectContaining({ categorySearchDelivery: expect.objectContaining({ cardTurnId: completed.card.id, shown: 1 }) })
  ]);
  expect(stopped.driver.ledger().some(turn => turn.categorySearchDelivery)).toBe(false);
  expect(completed.driver.harness.service.continueConversation).toHaveBeenCalledTimes(1);

  const sidebarResults = sidebarMessages.filter(entry => entry.type === MessageType.CATEGORY_SEARCH_RESULT);
  expect(sidebarResults).toEqual([expect.objectContaining({ payload: { toolName: 'category_search', result: expect.objectContaining({
    query: SIDEBAR.category, matchedWords: [], ended: 'provider-failed', calls: expect.objectContaining({ failed: 1 })
  }) } })]);
  expect(sidebarMessages.filter(entry => entry.type === MessageType.STATUS)
    .map(entry => entry.payload.message)).toEqual(['Total unique words: 4', 'Batch 1/1: 0 total found']);
  expect(stopped.driver.harness.posted(MessageType.WORKSHOP_PASSAGE_SEARCH_PROGRESS).map(entry => entry.payload)).toEqual([
    { requestId: inStopped.requestId, turnId: stopped.card.id, done: 1, planned: 1, found: 0 }
  ]);
  expect(completed.driver.harness.posted(MessageType.WORKSHOP_PASSAGE_SEARCH_PROGRESS).map(entry => entry.payload)).toEqual([
    { requestId: inCompleted.requestId, turnId: completed.card.id, done: 1, planned: 1, found: 1 }
  ]);
  expect(stopped.driver.answersOf(inStopped.requestId).map(answer => answer.outcome)).toEqual(['started', 'finished']);
  expect(completed.driver.answersOf(inCompleted.requestId).map(answer => answer.outcome)).toEqual(['started', 'finished']);
  const logs = [log.appendLine.mock.calls.flat().join(' '), stopped.driver.logs(), completed.driver.logs()].join(' ');
  expect(logs).toContain('filtered=1');
  expect(logs).not.toMatch(/private-|blackberries|fireflies|kingfishers/i);
});
