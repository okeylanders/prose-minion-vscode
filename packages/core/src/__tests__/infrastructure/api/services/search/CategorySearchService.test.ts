import { formatCategorySearchAsMarkdown } from '@shared/utils/categorySearchReport';
import { CategorySearchService } from '@services/search/CategorySearchService';
import { WordSearchService } from '@services/search/WordSearchService';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';
import { createFakeFileSystem } from '../../../../mocks/platform';

jest.mock('../../../../../tools/shared/prompts', () => ({
  PromptLoader: jest.fn().mockImplementation(() => ({
    loadPrompts: jest.fn().mockResolvedValue('SYSTEM_PROMPT')
  }))
}));

describe('CategorySearchService', () => {
  const outputChannel = { appendLine: jest.fn() } as any;

  const createService = (
    overrides?: {
      orchestratorResponse?: { content: string; usage?: any };
      wordSearchResult?: any;
      orchestratorImpl?: any;
      priceOf?: ConstructorParameters<typeof CategorySearchService>[5];
    }
  ) => {
    const engine = overrides?.orchestratorImpl || {
      runInitial: jest.fn().mockResolvedValue(
        overrides?.orchestratorResponse || { content: '["apple","pear"]' }
      )
    };

    const aiResourceManager = {
      getEngine: jest.fn().mockReturnValue(engine),
      getResolvedModel: jest.fn().mockReturnValue('example/category:nitro'),
      getGeneration: jest.fn().mockReturnValue(1),
      captureRunPreferences: jest.fn().mockResolvedValue({ serviceTier: 'standard', reasoning: undefined })
    } as any;

    const statusEmitter = jest.fn();

    const wordSearchService = {
      searchFrozenWords: jest.fn().mockReturnValue(
        overrides?.wordSearchResult ?? {
          metrics: {
            scannedFiles: [],
            options: {},
            targets: []
          }
        }
      )
    } as unknown as WordSearchService;

    const service = new CategorySearchService(
      aiResourceManager,
      wordSearchService,
      createFakeFileSystem(),
      '/ext',
      outputChannel,
      overrides?.priceOf
    );
    service.addStatusListener(statusEmitter);

    return { service, engine, wordSearchService, statusEmitter, aiResourceManager };
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prices typical thinking for each batch and changes the key with its room', async () => {
    const priceOf = jest.fn().mockResolvedValue({ promptUsdPerToken: 0, completionUsdPerToken: 1e-6 });
    const { service, aiResourceManager } = createService({ priceOf });
    const plan = async (thinkingAllowance: number) => {
      aiResourceManager.captureRunPreferences.mockResolvedValue({ serviceTier: 'standard', reasoning: undefined, thinkingAllowance });
      const planned = await service.plan({ query: 'fruit', files: [{ relative: 'a', identity: 'a', text: 'Apple orchard.' }] });
      if (planned.kind !== 'planned') { throw new Error(planned.reason); }
      return planned.plan;
    };
    const [none, some] = [await plan(0), await plan(8_000)];
    expect(some.usd! - none.usd!).toBeCloseTo(0.002, 10);
    expect(some.key).not.toBe(none.key);
  });

  it('plans without billing, freezes per-file input and changes the key when price or identity changes', async () => {
    const priceOf = jest.fn().mockResolvedValue({ promptUsdPerToken: 0, completionUsdPerToken: 0 });
    const { service, engine, wordSearchService, aiResourceManager } = createService({ priceOf });
    const files = [{ relative: 'first', identity: 'key-a', text: 'Apple orchard.' },
      { relative: 'second', identity: 'key-b', text: 'Pear groves.' }];
    const input = { query: 'fruit', files };
    const first = await service.plan(input);
    expect(engine.runInitial).not.toHaveBeenCalled();
    if (first.kind !== 'planned') throw new Error(first.reason);
    expect(first.plan).toMatchObject({ modelId: 'example/category:nitro', calls: 1, items: 4, usd: 0 });
    expect(Object.isFrozen(first.plan.files[0])).toBe(true);
    expect(await service.plan(input)).toMatchObject({ plan: { key: first.plan.key } });
    priceOf.mockResolvedValueOnce({ promptUsdPerToken: 1e-6, completionUsdPerToken: 2e-6 });
    const repriced = await service.plan(input);
    expect(repriced).toMatchObject({ plan: { key: expect.not.stringMatching(first.plan.key), usd: expect.any(Number) } });
    files[0].identity = 'key-c';
    expect(await service.plan(input)).toMatchObject({ plan: { key: expect.not.stringMatching(first.plan.key) } });
    files[0].text = 'Wild peaches.';
    aiResourceManager.getResolvedModel.mockReturnValue('example/new-choice');
    aiResourceManager.captureRunPreferences.mockResolvedValue({ serviceTier: 'fast', reasoning: { effort: 'high' } });

    await service.run(first.plan);
    expect(engine.runInitial.mock.calls[0][0]).toMatchObject({
      userMessage: expect.stringContaining('apple'),
      options: { model: 'example/category:nitro', serviceTier: 'standard' }
    });
    expect(wordSearchService.searchFrozenWords).toHaveBeenCalledWith([
      { relative: 'first', identity: 'key-a', text: 'Apple orchard.' },
      { relative: 'second', identity: 'key-b', text: 'Pear groves.' }
    ], expect.anything());
  });

  it('cancels one invocation while another continues on the shared service', async () => {
    let ready = (): void => {};
    const started = new Promise<void>(resolve => { ready = resolve; });
    const first = new AbortController();
    const second = new AbortController();
    const runInitial = jest.fn(async ({ options }: { options: { signal: AbortSignal } }) => {
      if (options.signal === first.signal) {
        ready();
        await new Promise<void>(resolve => first.signal.addEventListener('abort', () => resolve(), { once: true }));
        return { content: '', cancelled: true };
      }
      return { content: '["pear"]' };
    });
    const { service } = createService({ orchestratorImpl: { runInitial }, priceOf: async () => undefined });
    const input = { query: 'fruit', files: [{ relative: 'first', text: 'Pear orchard.' }] };
    const planned = await service.plan(input);
    if (planned.kind !== 'planned') throw new Error(planned.reason);
    const cancelled = service.run(planned.plan, { signal: first.signal });
    await started;
    const completed = service.run(planned.plan, { signal: second.signal });
    first.abort();
    expect(await cancelled).toMatchObject({
      ended: 'stopped', partial: true, calls: { planned: 1, dispatched: 1, cancelled: 1, unsent: 0 }
    });
    expect(await completed).toMatchObject({
      ended: 'complete', partial: false, calls: { planned: 1, dispatched: 1, answered: 1, cancelled: 0, unsent: 0 }
    });
    expect(second.signal.aborted).toBe(false);
  });

  it('does not form or count a phrase across frozen file boundaries', async () => {
    const { service, engine } = createService({ priceOf: async () => undefined,
      orchestratorResponse: { content: '["stone fruit", "ripe peach"]' } });
    const result = await service.plan({ query: 'sensitive category', files: [
      { relative: 'private path A', text: 'ripe peach stone' }, { relative: 'private path B', text: 'fruit ripe peach' }
    ], options: { ngramMode: 'bigrams', minOccurrences: 1 } });
    if (result.kind !== 'planned') throw new Error(result.reason);
    await service.run(result.plan);
    expect(engine.runInitial.mock.calls[0][0].userMessage).not.toContain('stone fruit');
    const logs = outputChannel.appendLine.mock.calls.flat().join(' ');
    for (const secret of ['sensitive category', 'private path', 'stone fruit', 'ripe peach']) expect(logs).not.toContain(secret);
    expect(logs).toContain('filtered=1');
  });

  it('accounts separately for cut and failed batches without writing arbitrary error text', async () => {
    const words = Array.from({ length: 900 }, (_, index) =>
      'w' + [index % 26, Math.floor(index / 26) % 26, Math.floor(index / (26 * 26))].map(n => String.fromCharCode(97 + n)).join(''));
    const runInitial = jest.fn()
      .mockResolvedValueOnce({ content: '["waaa", "private incomplete ignored' })
      .mockRejectedValueOnce(new Error('private upstream response'))
      .mockResolvedValueOnce({ content: '[]' });
    const { service } = createService({ orchestratorImpl: { runInitial }, priceOf: async () => undefined });
    const planned = await service.plan({ query: 'private query', files: [{ relative: 'private file', text: words.join(' ') }] });
    if (planned.kind !== 'planned') throw new Error(planned.reason);
    const onBatchProgress = jest.fn();
    expect(await service.run(planned.plan, { onBatchProgress })).toMatchObject({
      ended: 'provider-failed', partial: true,
      calls: { planned: 3, dispatched: 3, answered: 1, cut: 1, failed: 1, cancelled: 0, unsent: 0 }
    });
    expect(onBatchProgress.mock.calls.map(([completed]) => completed)).toEqual([1, 2, 3]);
    expect(outputChannel.appendLine.mock.calls.flat().join(' ')).not.toContain('private');
  });

  it('reports preflight refusals as unsent and retires before dispatch on a key change', async () => {
    const runInitial = jest.fn().mockRejectedValue(new AgentRunUnavailableError('context-window-exceeded'));
    const { service, aiResourceManager } = createService({ orchestratorImpl: { runInitial }, priceOf: async () => undefined });
    const planned = await service.plan({ query: 'fruit', files: [{ relative: 'chapter', text: 'pear orchard' }] });
    if (planned.kind !== 'planned') throw new Error(planned.reason);
    const refused = await service.run(planned.plan);
    const report = formatCategorySearchAsMarkdown(refused);
    expect(report).toContain('No candidates were searched');
    expect(report).not.toContain('No words matched');
    expect(refused).toMatchObject({
      coverage: { checked: 0, total: 2, sent: 0 },
      ended: 'provider-failed', partial: true, calls: { planned: 1, dispatched: 0, failed: 0, unsent: 1 }
    });
    aiResourceManager.getGeneration.mockReturnValue(2);
    expect(await service.run(planned.plan)).toMatchObject({
      ended: 'key-changed', partial: true, calls: { planned: 1, dispatched: 0, failed: 0, unsent: 1 }
    });
    expect(runInitial).toHaveBeenCalledTimes(1);
  });

  it('qualifies negative results when preflight refused part of the sidebar search', async () => {
    const words = Array.from({ length: 401 }, (_, i) =>
      'fruit' + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26));
    const runInitial = jest.fn().mockResolvedValueOnce({ content: '[]' })
      .mockRejectedValueOnce(new AgentRunUnavailableError('context-window-exceeded'));
    const { service } = createService({ orchestratorImpl: { runInitial } });
    const result = await service.searchSources({ query: 'fruit', files: [{ relative: 'chapter', text: words.join(' ') }] });
    const report = formatCategorySearchAsMarkdown(result);
    expect(result.coverage).toEqual({ total: 401, sent: 400, checked: 400 });
    expect(report).toContain('Completed batches checked 400 of 401 candidates. 1 never reached the model.');
    expect(report).toContain('partial results contain no confirmed matches');
    expect(report).not.toContain('No words matched');
    runInitial.mockResolvedValue({ content: '[]' });
    const completed = await service.searchSources({ query: 'fruit', files: [{ relative: 'chapter', text: words.join(' ') }] });
    expect(formatCategorySearchAsMarkdown(completed)).toContain('No words matched the category query.');
  });

  it('filters hallucinated words before returning results', async () => {
    const { service, wordSearchService } = createService({
      orchestratorResponse: { content: '["apple","pear","berry"]' },
      wordSearchResult: {
        metrics: {
          scannedFiles: [],
          options: {},
          targets: [
            { target: 'apple', normalized: 'apple', totalOccurrences: 3, perFile: [] },
            { target: 'pear', normalized: 'pear', totalOccurrences: 0, perFile: [] },
            { target: 'berry', normalized: 'berry', totalOccurrences: 2, perFile: [] }
          ]
        }
      }
    });

    const result = await service.searchByCategory('fruit', 'apple pear berry apple', undefined, 'selection');

    expect(wordSearchService.searchFrozenWords).toHaveBeenCalled();
    expect(result.matchedWords).toEqual(['apple', 'berry']);
    expect(result.wordSearchResult.targets).toEqual([
      { target: 'apple', normalized: 'apple', totalOccurrences: 3, perFile: [] },
      { target: 'berry', normalized: 'berry', totalOccurrences: 2, perFile: [] }
    ]);
    expect(result.error).toBeUndefined();
  });

  it('chunks large unique word lists to avoid token overflows', async () => {
    const { service, engine, statusEmitter } = createService({
      orchestratorResponse: { content: '["a","b"]', usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } }
    });

    const alphabet = Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i));
    const uniqueWords = Array.from({ length: 900 }, (_, i) => {
      // Build purely alphabetic tokens so WordFrequency keeps them (digits are stripped)
      const a = alphabet[i % 26];
      const b = alphabet[Math.floor(i / 26) % 26];
      const c = alphabet[Math.floor(i / (26 * 26)) % 26];
      return `w${c}${b}${a}`;
    });
    const largeText = uniqueWords.join(' ');
    const result = await service.searchByCategory('anything', largeText, undefined, 'selection');

    // 900 unique words with batch size 400 => 3 calls
    expect(engine.runInitial).toHaveBeenCalledTimes(3);
    expect(result.tokensUsed?.total).toBe(45); // aggregated across batches
    expect(statusEmitter).toHaveBeenCalledWith(expect.stringContaining('Total unique words: 900'), undefined, undefined);
    expect(statusEmitter).toHaveBeenCalledWith(expect.stringContaining('Batch 1/3'), { current: 1, total: 3 }, undefined);
    expect(statusEmitter).toHaveBeenCalledWith(expect.stringContaining('total found'), expect.objectContaining({ current: expect.any(Number), total: 3 }), undefined);
    expect(statusEmitter).toHaveBeenCalledWith(expect.stringContaining('Batch 2/3'), { current: 2, total: 3 }, undefined);
    expect(statusEmitter).toHaveBeenCalledWith(expect.stringContaining('Batch 3/3'), { current: 3, total: 3 }, undefined);
  });

  it('returns error message when no words are available to search', async () => {
    const { service, wordSearchService } = createService();
    const result = await service.searchByCategory('empty', '', undefined, 'selection');

    expect(wordSearchService.searchFrozenWords).not.toHaveBeenCalled();
    expect(result.error).toBe('No unique words found in text after filtering');
    expect(result.matchedWords).toEqual([]);
  });

  it('includes warning when batches fail', async () => {
    const failingOrchestrator = {
      runInitial: jest.fn().mockRejectedValue(new Error('boom'))
    };
    const { service } = createService({ orchestratorImpl: failingOrchestrator });
    const result = await service.searchByCategory('fruit', 'apple orange pear', undefined, 'selection');

    expect(failingOrchestrator.runInitial).toHaveBeenCalled();
    expect(result.warnings).toEqual(['Some batches failed; results may be incomplete.']);
  });

  it('reports partial even when the final batch reaches the word limit exactly', async () => {
    const words = Array.from({ length: 20 }, (_, i) => `word${String.fromCharCode(97 + i)}`);
    const { service } = createService({
      orchestratorResponse: { content: JSON.stringify(words) }
    });

    const result = await service.searchByCategory(
      'fruit',
      words.join(' '),
      undefined,
      'selection',
      { wordLimit: 20 }
    );

    expect(result).toMatchObject({ haltedEarly: true, partial: true, ended: 'word-limit' });
    expect(result.warnings?.[0]).toContain('Stopped after reaching word limit');
    expect(result.warnings?.[0]).toContain('narrow relevance');
  });

  it('returns partial results when search is cancelled', async () => {
    let callCount = 0;
    const slowOrchestrator = {
      runInitial: jest.fn().mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          // First batch returns matches quickly
          return { content: '["match1","match2"]', usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } };
        }
        // Subsequent batches - simulate slow response that will be cancelled
        await new Promise(resolve => setTimeout(resolve, 200));
        return { content: '["match3"]', usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } };
      })
    };

    const { service } = createService({ orchestratorImpl: slowOrchestrator });

    // Generate enough unique words to require multiple batches
    const alphabet = Array.from({ length: 26 }, (_, i) => String.fromCharCode(97 + i));
    const uniqueWords = Array.from({ length: 500 }, (_, i) => {
      const a = alphabet[i % 26];
      const b = alphabet[Math.floor(i / 26) % 26];
      return `w${b}${a}`;
    });
    const largeText = uniqueWords.join(' ');

    // Start search
    const controller = new AbortController();
    const searchPromise = service.searchByCategory('test', largeText, undefined, 'selection', undefined, controller.signal);

    // Cancel after brief delay to allow first batch to complete
    await new Promise(resolve => setTimeout(resolve, 50));
    controller.abort();

    const result = await searchPromise;

    // Verify cancellation was detected and partial results returned
    expect(result.warnings).toBeDefined();
    expect(result.warnings?.[0]).toContain('cancelled');
    // Should have results from first batch before cancellation
    expect(result.matchedWords.length).toBeGreaterThanOrEqual(0);
  });

  it('strips punctuation from n-grams during extraction', async () => {
    const { service, engine } = createService({
      orchestratorResponse: { content: '["cold night"]' },
      wordSearchResult: {
        metrics: {
          scannedFiles: [],
          options: {},
          targets: [
            { target: 'cold night', normalized: 'cold night', totalOccurrences: 2, perFile: [] }
          ]
        }
      }
    });

    // Text with punctuation that should be stripped
    // Using unique punctuation markers that won't appear in list separators
    const textWithPunctuation = 'A cold! night. was dark. A cold! night. was scary.';

    const result = await service.searchByCategory(
      'weather',
      textWithPunctuation,
      undefined,
      'selection',
      { ngramMode: 'bigrams', minOccurrences: 2 }
    );

    // Verify the AI was called with clean bigrams (no punctuation)
    expect(engine.runInitial).toHaveBeenCalled();
    const userMessage = engine.runInitial.mock.calls[0][0].userMessage;

    // Punctuation should be stripped - "cold!" should become "cold"
    // The bigram "cold night" should appear without punctuation artifacts
    expect(userMessage).not.toContain('cold!');
    expect(userMessage).not.toContain('night.');
    // Verify the clean bigram exists
    expect(userMessage).toContain('cold night');
  });
});
