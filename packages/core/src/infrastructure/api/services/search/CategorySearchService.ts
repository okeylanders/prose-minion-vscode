/** Plans and runs paid semantic matching against frozen, per-file sources. */
import { createHash } from 'crypto';
import type { FileSystem, LogSink } from '@/platform';
import { ListenerSet } from '@/utils/ListenerSet';
import { WordSearchService, type FrozenWordSearchFile } from './WordSearchService';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { AgentRunUnavailableError } from '@orchestration/AgentRunEngine';
import { isAgentRunIncomplete, type AgentRunOptions, type RunCompletionChoice } from '@orchestration/AgentRunContracts';
import { estimateRequestTokens } from '@orchestration/RequestContextPreflight';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { getModelRunPricing } from '@providers/ModelRunCapabilities';
import { WordFrequency } from '@/tools/measure/wordFrequency';
import { PromptLoader } from '@/tools/shared/prompts';
import {
  CATEGORY_RELEVANCE_OPTIONS, CATEGORY_SEARCH_DEFAULTS, CATEGORY_WORD_LIMIT_OPTIONS, MIN_OCCURRENCES_OPTIONS, NGRAM_MODE_OPTIONS,
  type CategorySearchResult, type CategorySearchOptions, type WordSearchResult, type NGramMode
} from '@messages/search';
import type { StatusEmitter } from '@messages/status';
import { typicalThinkingTokens } from '@orchestration/ReasoningRequest';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const { itemsPerBatch, outputTokensPerBatch } = PROMPT_BUDGETS.categorySearch;
const ITEM_LABEL = { words: 'Words', bigrams: 'Phrases (bigrams)', trigrams: 'Phrases (trigrams)' } as const;
const CONCURRENCY = 5;
const RELEVANCE = {
  broad: 'Return loosely related category-adjacent words.',
  focused: 'Return closely related words that fit the category.',
  specific: 'Return exact semantic matches only.',
  synonym: 'Return strict synonyms only; no broader related terms.'
} as const;

export interface CategorySearchSource extends FrozenWordSearchFile {
  /** A caller's stable identity for a configured source, separate from its display path. */
  readonly identity?: string;
}

export interface CategorySearchPlanInput {
  query: string;
  files: readonly CategorySearchSource[];
  options?: CategorySearchOptions;
  modelId?: string;
}

export interface CategorySearchPlan {
  readonly key: string;
  readonly modelId: string;
  readonly calls: number;
  readonly files: readonly Readonly<CategorySearchSource>[];
  readonly items: number;
  readonly usd?: number;
  readonly ngramMode: NGramMode;
}

type CategorySearchRefusal = 'model-unavailable' | 'empty-source' | 'invalid-query' | 'prompt-unavailable';
export type CategorySearchPlanResult =
  | { kind: 'planned'; plan: CategorySearchPlan }
  | { kind: 'refused'; reason: CategorySearchRefusal };

export interface CategorySearchRunControl {
  signal?: AbortSignal;
  onProgress?: StatusEmitter;
  onBatchProgress?: (done: number, planned: number, found: number) => void;
}
export interface CategorySearchCallCounts {
  planned: number;
  dispatched: number;
  answered: number;
  failed: number;
  cut: number;
  cancelled: number;
  unsent: number;
}
export interface CategorySearchRunResult extends CategorySearchResult {
  calls: CategorySearchCallCounts;
  ended: 'complete' | 'stopped' | 'word-limit' | 'key-changed' | 'provider-failed';
  partial: boolean;
}

type Pricing = ReturnType<typeof OpenRouterModels.getCachedPricing>;
type CompletionOptions = RunCompletionChoice & Pick<AgentRunOptions, 'temperature' | 'maxTokens'>;
interface PlannedRequests {
  query: string;
  options: Required<CategorySearchOptions>;
  modelId: string;
  generation: number | undefined;
  engine: NonNullable<ReturnType<AIResourceManager['getEngine']>>;
  completion: CompletionOptions;
  systemPrompt: string;
  batches: readonly { message: string; count: number; offered: ReadonlySet<string> }[];
}

export class CategorySearchService {
  private readonly wordFrequency = new WordFrequency();
  private readonly promptLoader: PromptLoader;
  private readonly requests = new WeakMap<CategorySearchPlan, PlannedRequests>();
  private readonly statusListeners: ListenerSet<Parameters<StatusEmitter>>;

  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly wordSearchService: WordSearchService,
    fileSystem: FileSystem,
    extensionPath: string,
    private readonly outputChannel?: LogSink,
    private readonly priceOf: (model: string, tier: AgentRunOptions['serviceTier']) => Promise<Pricing> =
      async (model, tier) => {
        await OpenRouterModels.fetchModels(outputChannel);
        return getModelRunPricing(model, tier);
      }
  ) {
    this.promptLoader = new PromptLoader(extensionPath, fileSystem);
    this.statusListeners = new ListenerSet('[CategorySearchService] Status listener');
  }

  addStatusListener(listener: StatusEmitter): () => void {
    return this.statusListeners.add(listener);
  }

  async plan(input: CategorySearchPlanInput): Promise<CategorySearchPlanResult> {
    return this.prepare(input, true);
  }

  private async prepare(input: CategorySearchPlanInput, estimate: boolean): Promise<CategorySearchPlanResult> {
    const query = typeof input.query === 'string' ? input.query.trim() : '';
    if (!query) return { kind: 'refused', reason: 'invalid-query' };
    const files = Object.freeze(input.files.map(file => Object.freeze({ ...file })));
    const options = effectiveOptions(input.options);
    const items = options.ngramMode === 'words'
      ? [...new Set(files.flatMap(file => this.wordFrequency.extractUniqueWords(file.text, {
        minCharacterLength: 2, excludeStopwords: true
      })))]
      : extractUniqueNGrams(files, options.ngramMode === 'bigrams' ? 2 : 3, options.minOccurrences);
    if (!items.length) return { kind: 'refused', reason: 'empty-source' };
    const modelId = input.modelId ?? this.aiResourceManager.getResolvedModel('category');
    const engine = this.aiResourceManager.getEngine('category');
    const generation = this.aiResourceManager.getGeneration('category');
    if (!modelId || !engine) return { kind: 'refused', reason: 'model-unavailable' };

    let systemPrompt: string;
    let captured: Awaited<ReturnType<AIResourceManager['captureRunPreferences']>>;
    try {
      const [base, preferences] = await Promise.all([
        this.promptLoader.loadPrompts(['category-search/00-role.md', 'category-search/01-instructions.md', 'category-search/02-constraints.md']),
        this.aiResourceManager.captureRunPreferences('category', modelId)
      ]);
      systemPrompt = `${base}\n\n---\n**CONSTRAINTS**: RELEVANCE MODE SELECTED: ${options.relevance.toUpperCase()} — !!!IMPORTANT: ${RELEVANCE[options.relevance]} Limit to ${options.wordLimit} words.`;
      captured = preferences;
    } catch {
      this.outputChannel?.appendLine('[CategorySearchService] Plan refused: prompt-unavailable');
      return { kind: 'refused', reason: 'prompt-unavailable' };
    }
    const completion = Object.freeze({ ...captured, temperature: 0.3, maxTokens: outputTokensPerBatch });
    const batches: PlannedRequests['batches'][number][] = [];
    const size = itemsPerBatch[options.ngramMode];
    for (let start = 0; start < items.length; start += size) {
      const batch = items.slice(start, start + size);
      batches.push({ message: `Category: ${query}\n${ITEM_LABEL[options.ngramMode]}: ${batch.join(', ')}`,
        count: batch.length, offered: new Set(batch.map(word => word.toLowerCase())) });
    }
    const pricing = estimate ? await this.priceOf(modelId, completion.serviceTier).catch(() => undefined) : undefined;
    const promptTokens = batches.reduce((sum, { message: content }) => sum + estimateRequestTokens([
      { role: 'system', content: systemPrompt }, { role: 'user', content }
    ]), 0);
    const thinking = typicalThinkingTokens(completion.thinkingAllowance);
    const estimateUsd = pricing && promptTokens * pricing.promptUsdPerToken + batches.length * (outputTokensPerBatch + thinking) * pricing.completionUsdPerToken;
    const usd = estimateUsd !== undefined && Number.isFinite(estimateUsd) && estimateUsd >= 0 ? estimateUsd : undefined;
    const key = createHash('sha256').update(JSON.stringify({
      query, files: files.map(({ relative, absolute, identity, text }) => [relative, absolute, identity, text]),
      options, modelId, completion, systemPrompt, messages: batches.map(batch => batch.message), pricing, thinking, generation
    })).digest('hex');
    const plan = Object.freeze({ key, modelId, calls: batches.length, items: items.length, files, ngramMode: options.ngramMode,
      ...(usd !== undefined && { usd }) });
    this.requests.set(plan, { query, options, modelId, generation, engine, completion, systemPrompt, batches });
    return { kind: 'planned', plan };
  }

  /** The sidebar runs straight through with its own signal and no price prompt. */
  async searchSources(input: CategorySearchPlanInput, signal?: AbortSignal, onProgress?: StatusEmitter): Promise<CategorySearchResult> {
    const planned = await this.prepare(input, false);
    if (planned.kind === 'refused') {
      const ngramMode = input.options?.ngramMode ?? 'words';
      const errors: Record<CategorySearchRefusal, string> = {
        'model-unavailable': 'OpenRouter API key not configured. Please set your API key in settings.',
        'empty-source': `No unique ${ngramMode} found in text after filtering`,
        'invalid-query': 'Query cannot be empty.',
        'prompt-unavailable': 'The Category Search prompt could not be loaded.'
      };
      return { ...this.result(input.query, ngramMode), error: errors[planned.reason] };
    }
    return this.run(planned.plan, { signal, onProgress: onProgress ?? ((...args) => this.statusListeners.emit(...args)) });
  }

  /** Compatibility entry point for callers with a single selection. */
  async searchByCategory(query: string, text: string, paths?: string[], sourceMode?: string,
    options?: CategorySearchOptions, signal?: AbortSignal): Promise<CategorySearchResult> {
    try {
      const files = paths?.length && sourceMode !== 'selection'
        ? await this.wordSearchService.readSearchFiles(paths)
        : [{ relative: '[selected text]', text }];
      return this.searchSources({ query, files, options }, signal);
    } catch {
      return { ...this.result(query, options?.ngramMode ?? 'words'), error: 'Unable to read the search files.' };
    }
  }

  async run(plan: CategorySearchPlan, control: CategorySearchRunControl = {}): Promise<CategorySearchRunResult> {
    const request = this.requests.get(plan);
    if (!request) throw new Error('Unknown Category Search plan.');
    const { engine, generation, batches, modelId, query, options, completion, systemPrompt } = request;
    const { signal, onProgress, onBatchProgress } = control;
    const calls: CategorySearchCallCounts = { planned: plan.calls, dispatched: 0, answered: 0, failed: 0, cut: 0, cancelled: 0, unsent: 0 };
    const coverage = { total: plan.items, sent: 0, checked: 0 };
    const matches = new Set<string>();
    let next = 0;
    let settled = 0;
    let limitReached = false;
    let keyChanged = false;
    const usage = { prompt: 0, completion: 0, total: 0 };
    let measured = false;
    let billed = 0;
    let exactBill = true;
    let outsideCandidates = 0;
    const stillCurrent = () => this.aiResourceManager.getEngine('category') === engine
      && this.aiResourceManager.getGeneration('category') === generation;

    onProgress?.(`Total unique ${plan.ngramMode}: ${plan.items}`, undefined, undefined);
    const worker = async () => {
      while (!signal?.aborted && !limitReached && next < batches.length) {
        if (!stillCurrent()) { keyChanged = true; return; }
        const index = next++;
        const batch = batches[index];
        calls.dispatched += 1;
        coverage.sent += batch.count;
        try {
          const response = await engine.runInitial({
            toolName: 'category_search', systemMessage: systemPrompt, userMessage: batch.message,
            policy: AGENT_RUN_POLICIES.categorySearch,
            options: { ...completion, model: modelId, signal }
          });
          if (response.usage) {
            measured = true;
            usage.prompt += response.usage.promptTokens;
            usage.completion += response.usage.completionTokens;
            usage.total += response.usage.totalTokens;
          }
          if (!response.inferenceCalls?.length || response.inferenceCalls.some(call => call.billedCostUsd === undefined)) {
            exactBill = false;
          } else {
            billed += response.inferenceCalls.reduce((sum, call) => sum + (call.billedCostUsd ?? 0), 0);
          }
          if (response.cancelled) {
            calls.cancelled += 1;
          } else {
            const parsed = parseAIMatches(response.content);
            for (const word of parsed.words) {
              const normalized = word.toLowerCase();
              if (batch.offered.has(normalized)) {
                matches.add(options.caseSensitive ? word : normalized);
              } else {
                outsideCandidates += 1;
              }
            }
            if (parsed.repaired || isAgentRunIncomplete(response.finishReason)) {
              calls.cut += 1;
            } else {
              calls.answered += 1;
              coverage.checked += batch.count;
            }
            limitReached = matches.size >= options.wordLimit;
          }
        } catch (error) {
          exactBill = false;
          if (error instanceof AgentRunUnavailableError && (error.reason === 'missing-credentials' || error.reason === 'context-window-exceeded')) {
            calls.dispatched -= 1;
            coverage.sent -= batch.count;
            if (!stillCurrent() || error.reason === 'missing-credentials') {
              keyChanged = true;
              return;
            }
          } else if (signal?.aborted) {
            calls.cancelled += 1;
          } else {
            calls.failed += 1;
          }
        } finally {
          settled += 1;
          onBatchProgress?.(settled, plan.calls, matches.size);
          onProgress?.(`Batch ${index + 1}/${plan.calls}: ${matches.size} total found`, { current: settled, total: plan.calls }, undefined);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, worker));
    calls.unsent = calls.planned - calls.dispatched;
    keyChanged ||= !stillCurrent();
    const ended = signal?.aborted ? 'stopped' : keyChanged ? 'key-changed' : limitReached ? 'word-limit'
      : calls.failed || calls.cut || calls.unsent || calls.cancelled ? 'provider-failed' : 'complete';
    const partial = ended !== 'complete';
    const words = [...matches].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).slice(0, options.wordLimit);
    const counted = this.wordSearchService.searchFrozenWords(plan.files, {
      wordsOrPhrases: words, contextWords: options.contextWords, clusterWindow: options.clusterWindow,
      minClusterSize: options.minClusterSize, caseSensitive: options.caseSensitive
    }).metrics as WordSearchResult;
    const targets = counted.targets.filter(target => target.totalOccurrences > 0);
    const warnings: string[] = [];
    if (ended === 'stopped') warnings.push(`Search cancelled after ${calls.answered + calls.cut}/${calls.planned} batches; showing partial results.`);
    if (calls.failed) warnings.push('Some batches failed; results may be incomplete.');
    if (calls.cut) warnings.push('Some batches were cut short; results may be incomplete.');
    if (keyChanged) warnings.push('The API key changed before Category Search could finish.');
    if (limitReached) warnings.push(`Stopped after reaching word limit (${options.wordLimit}); additional words may match if you increase the limit or narrow relevance.`);
    this.outputChannel?.appendLine(`[CategorySearchService] ${ended} planned=${calls.planned} dispatched=${calls.dispatched} answered=${calls.answered} failed=${calls.failed} cut=${calls.cut} cancelled=${calls.cancelled} unsent=${calls.unsent} matched=${targets.length} filtered=${outsideCandidates + counted.targets.length - targets.length}`);
    return {
      ...this.result(query, plan.ngramMode), calls, ended, partial, coverage,
      matchedWords: targets.map(target => target.target),
      wordSearchResult: { ...counted, targets },
      ...(warnings.length && { warnings }),
      ...(limitReached ? { haltedEarly: true } : {}),
      ...(measured ? { tokensUsed: { ...usage, ...(exactBill && Number.isFinite(billed) && { costUsd: billed }) } } : {})
    };
  }

  private result(query: string, ngramMode: NGramMode): CategorySearchResult {
    return {
      query, ngramMode, timestamp: Date.now(), matchedWords: [],
      wordSearchResult: { scannedFiles: [], options: { caseSensitive: false, contextWords: 10, clusterWindow: 100, minClusterSize: 3 }, targets: [] }
    };
  }
}

function effectiveOptions(options?: CategorySearchOptions): Required<CategorySearchOptions> {
  return {
    ngramMode: options?.ngramMode && NGRAM_MODE_OPTIONS.includes(options.ngramMode) ? options.ngramMode : CATEGORY_SEARCH_DEFAULTS.ngramMode,
    relevance: options?.relevance && CATEGORY_RELEVANCE_OPTIONS.includes(options.relevance) ? options.relevance : CATEGORY_SEARCH_DEFAULTS.relevance,
    wordLimit: options?.wordLimit && CATEGORY_WORD_LIMIT_OPTIONS.includes(options.wordLimit) ? options.wordLimit : CATEGORY_SEARCH_DEFAULTS.wordLimit,
    minOccurrences: options?.minOccurrences && MIN_OCCURRENCES_OPTIONS.includes(options.minOccurrences) ? options.minOccurrences : 2,
    contextWords: options?.contextWords ?? 10, clusterWindow: options?.clusterWindow ?? 100,
    minClusterSize: options?.minClusterSize ?? 3, caseSensitive: options?.caseSensitive === true
  };
}

function extractUniqueNGrams(files: readonly FrozenWordSearchFile[], size: number, minimum: number): string[] {
  const counts = new Map<string, number>();
  for (const file of files) {
    const tokens = file.text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    for (let i = 0; i + size <= tokens.length; i += 1) {
      const phrase = tokens.slice(i, i + size).join(' ');
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    }
  }
  return [...counts.entries()].filter(([, count]) => count >= minimum).sort((a, b) => b[1] - a[1]).map(([phrase]) => phrase);
}

function parseAIMatches(content: string): { words: string[]; repaired: boolean } {
  // Ignore the engine's truncation footer. Recover only complete array elements.
  const text = content.split(/\n*---\n*⚠️ Response truncated/i)[0];
  const complete = text.match(/\[[\s\S]*\]/)?.[0];
  const value = complete ?? text.match(/\[(?:\s*"(?:[^"\\]|\\.)*"\s*,?)+/)?.[0]?.replace(/,\s*$/, '')?.concat(']');
  if (!value) throw new Error('Invalid category response.');
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || parsed.some(item => typeof item !== 'string')) throw new Error('Invalid category response.');
  return { words: [...new Set(parsed.map(item => item.trim()).filter(Boolean))], repaired: complete === undefined };
}
