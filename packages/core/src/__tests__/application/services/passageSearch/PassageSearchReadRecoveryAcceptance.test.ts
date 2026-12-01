/** Run an incomplete search and two priced recoveries through the same host paths the callers use. */
import { passageSearchResultView } from '@/application/handlers/domain/PassageSearchViews';
import { ProjectPassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { PASSAGE_MODEL, QUESTION, fillerParagraph, replyOf } from '@/__tests__/infrastructure/api/services/search/passage/passageSearchFixtures';
import type { PassageSearchPlanOutcome } from '@services/search/passage/PassageSearchContracts';
import { PassageSearchService } from '@services/search/passage/PassageSearchService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatPassageSearchReport } from '@shared/utils/passageSearchReport';

// The production limiter is ESM. All four reads fit the normal concurrency in this scenario.
jest.mock('p-limit', () => () => (read: () => Promise<void>) => read());

function planned(outcome: PassageSearchPlanOutcome) {
  if (outcome.kind === 'refused') {
    throw new Error(outcome.refusal.message);
  }
  return outcome.plan;
}

const request = { scopes: [{ kind: 'group', group: 'chapters' }] as const, question: QUESTION, organize: false };
const overlap = 'The silver watch chimed.';
const later = 'The second watch rang.';
const changedFileQuote = 'The red watch ticked.';
const fullFileQuote = 'The brass watch stopped.';

function recoveryHost() {
  const half = Math.ceil(PROMPT_BUDGETS.passageSearch.chunkWords * 0.6);
  const chapters = new Map([
    ['/book/chapters/1.md', `${fillerParagraph('First', half)} ${overlap}\n\n${later} ${fillerParagraph('Second', half)}`],
    ['/book/chapters/2.md', changedFileQuote],
    ['/book/chapters/3.md', fullFileQuote]
  ]);
  const readFile = jest.fn(async (absolutePath: string) => new TextEncoder().encode(chapters.get(absolutePath)!));
  const files = new ProjectScopeFiles({
    limits: PROMPT_BUDGETS.passageSearch,
    listing: {
      listGroupFiles: async () => [...chapters].map(([absolutePath, text]) => ({
        group: 'chapters', absolutePath, relativePath: absolutePath.slice('/book/'.length),
        workspaceFolderPath: '/book', sizeBytes: Buffer.byteLength(text)
      })),
      listPatternFiles: jest.fn(), matchPatterns: jest.fn()
    },
    fileSystem: { readFile, stat: jest.fn() },
    workspace: { workspaceFolders: () => [{ name: 'book', path: '/book' }] },
    editor: { currentSelection: () => undefined }
  });

  let recovering = false;
  const runInitial = jest.fn(async ({ userMessage }: { userMessage: string }) => {
    const quotes = [overlap, later, changedFileQuote, fullFileQuote].filter(quote => userMessage.includes(quote));
    const unreadable = !recovering && (quotes.includes(later) || quotes.includes(changedFileQuote));
    return {
      content: unreadable ? 'unreadable' : replyOf(...quotes.map(quote => ({ quote }))),
      usage: { promptTokens: 10, completionTokens: 2, totalTokens: 12, costUsd: 0.01 },
      usedGuides: [], requestedResources: [], artifacts: [], finishReason: 'stop', cancelled: false
    };
  });
  const modelEngine = { getModel: () => PASSAGE_MODEL, isProviderAvailable: () => true, runInitial };
  const pricing = { promptUsdPerToken: 0.000001, completionUsdPerToken: 0.000004 };
  const log = { appendLine: jest.fn() };
  const service = new PassageSearchService(
    { ensureInitialized: async () => undefined, getEngine: () => modelEngine } as never,
    { loadPrompts: async () => 'Search the passage.' } as never,
    { facts: async () => ({ pricing }) }, log as never
  );
  return { engine: new ProjectPassageSearchEngine(files, service, log as never), chapters, readFile, runInitial, pricing, log,
    beginRecovery: () => { recovering = true; } };
}

it('reprices only missing reads, keeps changed files partial, and merges overlapping quotes and usage across recoveries', async () => {
  jest.useFakeTimers();
  try {
    const { engine, chapters, readFile, runInitial, pricing, log, beginRecovery } = recoveryHost();
    const original = planned(await engine.plan(request));
    expect(original.estimate.calls).toBe(4);
    const initialRun = engine.run(original);
    await jest.runAllTimersAsync();
    const partial = await initialRun;
    expect(partial.calls).toMatchObject({ planned: 4, answered: 2, failed: 2, dispatched: 6 });
    const view = passageSearchResultView(partial, 'held', false);
    // eslint-disable-next-line @typescript-eslint/naming-convention -- the closed reason's wire spelling.
    const unreadable = { 'unreadable-reply': 1 };
    expect(view.files.unsearched).toMatchObject([
      { label: 'chapters/1.md', searched: 'partial', chunks: { planned: 2, answered: 1 }, reasons: unreadable },
      { label: 'chapters/2.md', searched: 'none', reasons: unreadable }
    ]);
    const report = formatPassageSearchReport(view);
    expect(report).toMatch(/chapters\/2\.md[^\n]*unreadable reply/i);
    expect(report).not.toContain('/book/');

    beginRecovery();
    const firstPrice = planned(await engine.planRetry(partial, request));
    expect(firstPrice.estimate.calls).toBe(2);
    pricing.promptUsdPerToken *= 2;
    const reprice = planned(await engine.planRetry(partial, request));
    expect(reprice.planKey).not.toBe(firstPrice.planKey);
    expect(reprice.estimate.usd).toBeGreaterThan(firstPrice.estimate.usd!);

    chapters.set('/book/chapters/2.md', 'A different scene.');
    readFile.mockClear();
    const eligible = planned(await engine.planRetry(partial, request));
    expect(eligible.planKey).not.toBe(reprice.planKey);
    expect(eligible.estimate).toMatchObject({ calls: 1, changedFiles: ['chapters/2.md'] });
    expect(readFile.mock.calls.map(([file]) => file).sort()).toEqual(['/book/chapters/1.md', '/book/chapters/2.md']);
    expect(runInitial).toHaveBeenCalledTimes(6);
    const recovered = await engine.run(eligible);
    expect(runInitial).toHaveBeenCalledTimes(7);
    expect(runInitial.mock.calls[6][0].userMessage).toContain(later);
    expect(recovered.calls).toMatchObject({ planned: 4, answered: 3, failed: 1, dispatched: 7 });
    expect(recovered.dropped.duplicate).toBe(1);
    expect(recovered.instances.map(instance => instance.quote)).toEqual([overlap, later, fullFileQuote]);

    // Restoring the original text makes just the last file eligible again.
    chapters.set('/book/chapters/2.md', changedFileQuote);
    const last = planned(await engine.planRetry(recovered, request));
    expect(last.estimate.calls).toBe(1);
    const complete = await engine.run(last);
    expect(runInitial).toHaveBeenCalledTimes(8);
    expect(complete.calls).toMatchObject({ planned: 4, answered: 4, failed: 0, dispatched: 8 });
    expect(complete.requests).toBe(8);
    expect(complete.usage).toMatchObject({ requestCount: 8, totalTokens: 96 });
    expect(complete.usage?.costUsd).toBeCloseTo(0.08);
    expect(complete.files.searched).toEqual({ full: 3, partial: 0, none: 0 });
    expect(complete.instances.map(instance => [instance.number, instance.quote])).toEqual([
      [1, overlap], [2, later], [3, changedFileQuote], [4, fullFileQuote]
    ]);
    expect(log.appendLine.mock.calls.flat().join('\n')).not.toMatch(/\.md|silver watch|White Rabbit/i);
  } finally {
    jest.useRealTimers();
  }
});
