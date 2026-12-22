/**
 * DictionaryService
 *
 * Single Responsibility: Wrap DictionaryUtility for AI-powered word lookups
 *
 * This service provides a clean interface for dictionary functionality:
 * - Word definitions with contextual understanding
 * - Synonyms, antonyms, and usage examples
 * - Context-aware explanations
 * - Parallel (fast) dictionary generation using fan-out pattern
 *
 * This wrapper:
 * - Centralizes dictionary tool orchestration
 * - Handles AI resource management and initialization
 * - Provides clean extension point for dictionary features
 * - Maintains consistent abstraction level across the codebase
 */

import { LogSink } from '@/platform';
import { ListenerSet } from '@/utils/ListenerSet';
import {
  API_KEY_NOT_CONFIGURED_HEADING,
  DictionaryEntryOptions,
  InferenceCallEvidence,
  ResolvedDictionaryEntryOptions,
  resolveDictionaryEntryOptions
} from '@messages';
import { CHROMATIC_PALETTE_FENCE_LANGUAGE } from '@shared/constants/chromaticPalettes';
import pLimit from 'p-limit';
import { DictionaryUtility } from '@/tools/utility/dictionaryUtility';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import {
  AgentRunEngine,
  AgentRunUnavailableError,
  inferenceCallsFromError,
  recordInferenceCallsOnError
} from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import { ToolOptionsProvider } from '../shared/ToolOptionsProvider';
import {
  AnalysisResult,
  AnalysisResultFactory,
  AnalysisResultOptions
} from '@/domain/models/AnalysisResult';
import {
  DictionaryBlockResult,
  FastGenerateDictionaryResultPayload
} from '@messages/dictionary';
import { sumTokenUsage } from '@/utils/tokenUsage';
import { TokenUsage } from '@messages/tokenUsage';
import { StatusEmitter } from '@messages/status';
import { ExecutionResult, StreamingTokenCallback } from '@orchestration/AgentRunContracts';
import { closeUnterminatedFence } from '@/utils/markdownFences';
import {
  DICTIONARY_BLOCK_NO_REPLY,
  dictionaryMissingSectionsNote,
  type DictionaryMissingBlock
} from '@services/dictionary/DictionaryMissingSections';
import {
  dictionaryEntryRunModel,
  dictionaryRunModel,
  DictionaryRunModels
} from '@services/dictionary/DictionaryRunModel';

/**
 * Service wrapper for AI-powered dictionary lookups
 *
 * Provides comprehensive word information:
 * - Contextual definitions (understanding word usage in context)
 * - Synonyms and antonyms
 * - Usage examples and explanations
 * - Part-of-speech information
 */
/**
 * Block names for parallel dictionary generation
 */
const DICTIONARY_BLOCKS = [
  'definition',
  'pronunciation',
  'parts-of-speech',
  'sense-explorer',
  'register-connotation',
  'narrative-texture',
  'collocations-idioms',
  'morphology-family',
  'character-voice',
  'soundplay-rhyme',
  'translations-cognates',
  'usage-watchpoints',
  'semantic-gradient',
  'special-focus',
  'ai-advisory-notes',
  'chromatic-palettes',
  'topic-related-lexicon'
] as const;

type DictionaryBlockName = typeof DICTIONARY_BLOCKS[number];
type DictionaryLookupMode = 'standard' | 'streaming';

/**
 * Optional blocks and the entry option that selects each; every other block
 * always runs. `resolveDictionaryEntryOptions` owns the defaults: Topic is
 * opt-out, palettes are opt-in.
 */
const OPTIONAL_BLOCK_OPTIONS: ReadonlyMap<DictionaryBlockName, keyof ResolvedDictionaryEntryOptions> = new Map([
  ['chromatic-palettes', 'includePalettes'],
  ['topic-related-lexicon', 'includeEncyclopedia']
]);

function isBlockSelected(blockName: DictionaryBlockName, entry: ResolvedDictionaryEntryOptions): boolean {
  const option = OPTIONAL_BLOCK_OPTIONS.get(blockName);
  return option === undefined || entry[option];
}

/** Sparse diagnostics: which optional sections a request selected, never its content. */
function describeEntrySelection(entry: ResolvedDictionaryEntryOptions): string {
  const state = (enabled: boolean) => (enabled ? 'enabled' : 'disabled');
  return `encyclopedia=${state(entry.includeEncyclopedia)} palettes=${state(entry.includePalettes)}`;
}

/** Count opening fences, at line start, whose info string is exactly the palette language. */
function countPaletteFences(markdown: string): number {
  return markdown.split('\n').filter(line =>
    /^`{3,}/.test(line) && line.replace(/^`{3,}/, '').trim() === CHROMATIC_PALETTE_FENCE_LANGUAGE
  ).length;
}

/**
 * Progress callback for parallel generation
 */
export type ParallelGenerationProgressCallback = (progress: {
  word: string;
  completedBlocks: string[];
  totalBlocks: number;
}) => void;

export interface ParallelDictionaryOptions extends DictionaryEntryOptions {
  onProgress?: ParallelGenerationProgressCallback;
  signal?: AbortSignal;
}

/**
 * How a single-call lookup ended. `entry` is a generated entry (complete,
 * truncated, or cut short by cancellation, which the caller's signal tells
 * apart); `unconfigured` is the API-key notice; `failed` is the `Error:` text
 * the service renders in place of an entry, or the host's line for a reply
 * with no words in it. Callers branch on this instead of
 * sniffing the content.
 */
export type DictionaryLookupOutcome = 'entry' | 'unconfigured' | 'failed';

export type DictionaryLookupResult = AnalysisResult & {
  readonly outcome: DictionaryLookupOutcome;
  /**
   * The model the provider reported for the call (`ExecutionResult.modelId`),
   * so a caller records what generated the entry rather than a selection read
   * before or after the run. Absent when unreported or when there is no entry.
   */
  readonly modelId?: string;
};

/** A block's result with its run's models and reply source (Workshop stamps). */
type DictionaryRunBlockResult = DictionaryBlockResult
  & Pick<ExecutionResult, 'models' | 'replySource' | 'finishReason'>
  & { readonly dispatchOrder?: number };

/** One block attempt, held in dispatch order across concurrent blocks and their retries. */
interface DictionaryBlockReceipt {
  inferenceCalls: readonly InferenceCallEvidence[];
  usage?: TokenUsage;
}

/**
 * A full entry, with the stamp-only reading of its runs (`DictionaryRunModel`).
 * The handler sends the webview only the payload's own fields.
 */
export type ParallelDictionaryResult = FastGenerateDictionaryResultPayload & DictionaryRunModels
  & Pick<ExecutionResult, 'inferenceCalls'> & { readonly incomplete?: true };

/** A block that ran past its own time. It isn't retried: a second one would most likely think as long. */
class DictionaryBlockTimeoutError extends Error {
  constructor() { super('The block took too long'); }
}

export class DictionaryService {
  private dictionaryUtility?: DictionaryUtility;
  private readonly statusListeners: ListenerSet<Parameters<StatusEmitter>>;

  // Parallel generation constants
  private readonly CONCURRENCY_LIMIT = 7;
  private readonly BLOCK_TIMEOUT = 15000; // 15 seconds per block

  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly resourceLoader: ResourceLoaderService,
    private readonly toolOptions: ToolOptionsProvider,
    private readonly outputChannel?: LogSink
  ) {
    this.statusListeners = new ListenerSet(
      '[DictionaryService] Status listener',
      outputChannel
    );
    // Dictionary will be initialized when AI resources are available
    void this.initializeDictionary();
  }

  /**
   * Subscribe to generation-progress status. Returns an unsubscribe function —
   * each webview's MessageHandler owns its registration and releases it on
   * dispose (the service is shared across webviews).
   */
  addStatusListener(listener: StatusEmitter): () => void {
    return this.statusListeners.add(listener);
  }

  /**
   * Initialize dictionary tool with AI orchestrator
   *
   * Called during construction and when configuration changes
   */
  private async initializeDictionary(): Promise<void> {
    await this.aiResourceManager.ensureInitialized();

    // Bind to the manager-owned dictionary generation; service initialization
    // must never rebuild sibling bundles.
    const engine = this.aiResourceManager.getEngine('dictionary');

    if (engine) {
      const promptLoader = this.resourceLoader.getPromptLoader();

      // Initialize dictionary utility
      this.dictionaryUtility = new DictionaryUtility(engine, promptLoader);
    } else {
      // No orchestrator available (no API key configured)
      this.dictionaryUtility = undefined;
    }
  }

  /**
   * Reinitialize dictionary after configuration changes
   *
   * Should be called when model selections or API key changes
   */
  async refreshConfiguration(): Promise<void> {
    await this.initializeDictionary();
  }

  /**
   * Look up a word in the dictionary with AI assistance
   *
   * @param word - Word to look up
   * @param contextText - Optional context text to understand word usage
   * @returns Dictionary lookup result with definitions, synonyms, and usage
   */
  async lookupWord(
    word: string,
    contextText?: string,
    entryOptions: DictionaryEntryOptions = {}
  ): Promise<DictionaryLookupResult> {
    if (!this.dictionaryUtility) {
      return this.lookupResult('unconfigured', this.getApiKeyWarning());
    }

    try {
      // Get options from ToolOptionsProvider
      const options = this.toolOptions.getOptions();
      const entry = resolveDictionaryEntryOptions(entryOptions);
      this.logLookupStarted('standard', entry, options.maxTokens);

      const executionResult = await this.dictionaryUtility.lookup(
        { word, contextText, ...entry },
        {
          temperature: options.temperature ?? 0.4,
          maxTokens: options.maxTokens
        }
      );
      this.logLookupCompleted('standard', entry, executionResult);

      return this.lookupResult(
        // The host's line in place of an empty reply is no entry (ADR 2026-07-10, addendum 2026-12-22b T10).
        executionResult.replySource === 'host-fallback' ? 'failed' : 'entry',
        executionResult.content,
        {
          usage: executionResult.usage,
          inferenceCalls: executionResult.inferenceCalls,
          finishReason: executionResult.finishReason,
          ...dictionaryRunModel(executionResult)
        },
        executionResult.modelId
      );
    } catch (error) {
      return this.lookupResult('failed', this.formatLookupFailure(error), { inferenceCalls: inferenceCallsFromError(error)?.slice() });
    }
  }

  /**
   * Look up a word with streaming response
   * Tokens are delivered progressively via the onToken callback
   *
   * @param word - Word to look up
   * @param contextText - Optional context text
   * @param onToken - Callback for each token received
   * @param signal - AbortSignal for cancellation
   * @returns Dictionary lookup result (after streaming completes)
   */
  async lookupWordStreaming(
    word: string,
    contextText: string | undefined,
    onToken: StreamingTokenCallback,
    signal?: AbortSignal,
    entryOptions: DictionaryEntryOptions = {}
  ): Promise<DictionaryLookupResult> {
    if (!this.dictionaryUtility) {
      return this.lookupResult('unconfigured', this.getApiKeyWarning());
    }

    try {
      const options = this.toolOptions.getOptions();
      const entry = resolveDictionaryEntryOptions(entryOptions);
      this.logLookupStarted('streaming', entry, options.maxTokens);

      const executionResult = await this.dictionaryUtility.lookup(
        { word, contextText, ...entry },
        {
          temperature: options.temperature ?? 0.4,
          maxTokens: options.maxTokens,
          signal,
          onToken
        }
      );
      this.logLookupCompleted('streaming', entry, executionResult);

      // Note: orchestrator now catches AbortError internally and returns partial content
      // The executionResult.content will contain whatever was received before cancellation
      return this.lookupResult(
        // The host's line in place of an empty reply is no entry (ADR 2026-07-10, addendum 2026-12-22b T10).
        executionResult.replySource === 'host-fallback' ? 'failed' : 'entry',
        executionResult.content,
        {
          usage: executionResult.usage,
          inferenceCalls: executionResult.inferenceCalls,
          finishReason: executionResult.finishReason,
          ...dictionaryRunModel(executionResult)
        },
        executionResult.modelId
      );
    } catch (error) {
      // AbortError is now caught in the orchestrator, so this is only for other errors
      return this.lookupResult('failed', this.formatLookupFailure(error), { inferenceCalls: inferenceCallsFromError(error)?.slice() });
    }
  }

  private lookupResult(
    outcome: DictionaryLookupOutcome,
    content: string,
    options?: AnalysisResultOptions,
    modelId?: string
  ): DictionaryLookupResult {
    return {
      ...AnalysisResultFactory.createAnalysisResult('dictionary_lookup', content, options),
      outcome,
      ...(modelId ? { modelId } : {})
    };
  }

  private logLookupStarted(mode: DictionaryLookupMode, entry: ResolvedDictionaryEntryOptions, maxTokens: number): void {
    this.outputChannel?.appendLine(
      `[DictionaryService] Lookup started: mode=${mode} ${describeEntrySelection(entry)} maxTokens=${maxTokens}`
    );
  }

  private logLookupCompleted(mode: DictionaryLookupMode, entry: ResolvedDictionaryEntryOptions, result: ExecutionResult): void {
    if (!this.outputChannel) return;

    const hasTopicSection = result.content.split('\n').some(line =>
      /^#{1,6}\s/.test(line) && line
        .replace(/^#{1,6}\s*/, '')
        .replace(/[*_]/g, '')
        .replace(/^📂\s*/, '')
        .trim()
        .toLowerCase() === 'topic & related lexicon'
    );
    this.outputChannel.appendLine(
      `[DictionaryService] Lookup completed: mode=${mode} ${describeEntrySelection(entry)} ` +
      `finishReason=${result.finishReason ?? 'unreported'} completionTokens=${result.usage?.completionTokens ?? 'unreported'} ` +
      `cancelled=${result.cancelled === true} hasTopicSection=${hasTopicSection} paletteFences=${countPaletteFences(result.content)}`
    );
    if (entry.includeEncyclopedia && !hasTopicSection && !result.cancelled && result.finishReason === 'stop') {
      this.outputChannel.appendLine(
        `[DictionaryService] Encyclopedia section missing from completed lookup: mode=${mode} finishReason=stop`
      );
    }
  }

  /**
   * Keep the readable run-engine message while preserving the provider response
   * needed to diagnose rejected requests and transient routing failures.
   */
  private formatLookupFailure(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    const providerDetails = error instanceof AgentRunUnavailableError
      ? error.providerDetails?.trim()
      : undefined;

    const outcome = error instanceof AgentRunUnavailableError ? error.reason : 'failed';
    this.outputChannel?.appendLine(`[DictionaryService] Lookup outcome=${outcome}`);

    return providerDetails
      ? `Error: ${message}\n\nProvider details: ${providerDetails}`
      : `Error: ${message}`;
  }

  /**
   * Get warning message for missing API key
   */
  private getApiKeyWarning(): string {
    return `${API_KEY_NOT_CONFIGURED_HEADING}

To use AI-powered dictionary tools, you need to configure your OpenRouter API key:

1. Get an API key from https://openrouter.ai/
2. Click the ⚙️ gear icon at the top of the Prose Minion view
3. Enter your API key in the "OpenRouter API Key" field
4. Click Save
5. Select your preferred models for assistants and utilities

The measurement tools (Prose Statistics, Style Flags, Word Frequency) work without an API key.`;
  }

  // ============================================
  // Parallel Dictionary Generation (Fast Generate)
  // ============================================

  /**
   * Generate dictionary entry using parallel fan-out pattern
   * Fires concurrent API calls for each block and reassembles results
   *
   * Progress updates are sent via STATUS messages through the statusEmitter.
   *
   * @param word - Word to look up
   * @param context - Optional context text
   * @param options - Optional entry content, progress, and cancellation controls.
   * @returns Combined dictionary result with metadata
   */
  async generateParallelDictionary(
    word: string,
    context?: string,
    options: ParallelDictionaryOptions = {}
  ): Promise<ParallelDictionaryResult> {
    const startTime = Date.now();
    const entry = resolveDictionaryEntryOptions(options);
    this.outputChannel?.appendLine(
      `\n[DictionaryService] Starting parallel dictionary generation: ${describeEntrySelection(entry)}`
    );

    const engine = this.aiResourceManager.getEngine('dictionary');
    if (!engine) {
      return {
        word,
        result: this.getApiKeyWarning(),
        metadata: {
          totalDuration: 0,
          blockDurations: {},
          partialFailures: [],
          successCount: 0,
          totalBlocks: 0
        },
        modelIds: []
      };
    }

    // Load prompts
    const baseInstructions = await this.loadBlockPrompt('00-base-instructions');
    const completedBlocks: string[] = [];
    const selectedBlocks = DICTIONARY_BLOCKS.filter(blockName => isBlockSelected(blockName, entry));
    const totalBlocks = selectedBlocks.length;

    // Create concurrency limiter
    const limit = pLimit(this.CONCURRENCY_LIMIT);
    // Numbers each block's request as it is sent, so the entry's stamp reads
    // its runs in the order they were requested (D7; Astra N-02).
    const receipts: DictionaryBlockReceipt[] = [];

    // Create block generation promises
    const blockPromises = selectedBlocks.map(blockName =>
      limit(async () => {
        const result = await this.generateSingleBlock(
          engine,
          baseInstructions,
          blockName,
          DICTIONARY_BLOCKS.indexOf(blockName) + 1,
          word,
          context,
          options.signal,
          receipts
        );

        // Update progress
        if (!result.error) {
          completedBlocks.push(blockName);

          // Send STATUS message with progress
          this.sendStatus(
            `Block ${completedBlocks.length}/${totalBlocks} complete`,
            { current: completedBlocks.length, total: totalBlocks }
          );

          // Let nested Workshop capability runs surface deterministic progress.
          options.onProgress?.({
            word,
            completedBlocks: [...completedBlocks],
            totalBlocks
          });
        }

        return result;
      })
    );

    // A cancellation can arrive while other blocks are still reporting billed work.
    const settled = await Promise.allSettled(blockPromises);
    const blockResults: DictionaryRunBlockResult[] = [];
    for (const outcome of settled) {
      if (outcome.status === 'rejected') {
        const failure = outcome.reason instanceof Error ? outcome.reason : new Error('Dictionary generation failed');
        recordInferenceCallsOnError(failure, receipts.flatMap(receipt => receipt.inferenceCalls));
        throw failure;
      }
      blockResults.push(outcome.value);
    }

    // Assemble and return result
    return this.assembleParallelResult(word, selectedBlocks, blockResults, startTime, receipts);
  }

  /**
   * Generate a single dictionary block
   */
  private async generateSingleBlock(
    engine: AgentRunEngine,
    baseInstructions: string,
    blockName: DictionaryBlockName,
    blockNumber: number,
    word: string,
    context: string | undefined,
    signal: AbortSignal | undefined,
    receipts: DictionaryBlockReceipt[]
  ): Promise<DictionaryRunBlockResult> {
    const startTime = Date.now();
    const paddedNumber = String(blockNumber).padStart(2, '0');
    const isTopicLexicon = blockName === 'topic-related-lexicon';
    // Developed topic explanations, vocabulary, and reading suggestions need
    // more generation room than the compact dictionary blocks.
    const blockOptions = {
      temperature: 0.4,
      maxTokens: isTopicLexicon ? 6000 : 3500,
      timeoutMs: isTopicLexicon ? 90000 : this.BLOCK_TIMEOUT,
      signal
    };

    const runBlock = async (retry: boolean): Promise<DictionaryRunBlockResult> => {
      if (signal?.aborted) throw this.abortError(signal);
      const blockPrompt = await this.loadBlockPrompt(`${paddedNumber}-${blockName}-block`);
      const systemMessage = `${baseInstructions}\n\n---\n\n${blockPrompt}`;
      const userMessage = this.buildBlockUserMessage(blockName, word, context);
      this.outputChannel?.appendLine(`[DictionaryService] ${retry ? 'Retrying' : 'Generating'} block: ${blockName}`);

      // Reserve the position before dispatch so concurrency and retries cannot reorder receipts.
      const receipt: DictionaryBlockReceipt = { inferenceCalls: [] };
      const dispatchOrder = receipts.push(receipt) - 1;
      let result: ExecutionResult;
      try {
        result = await engine.runInitial({
          toolName: `dictionary-fast-${blockName}${retry ? '-retry' : ''}`,
          systemMessage, userMessage, policy: AGENT_RUN_POLICIES.dictionary, options: blockOptions
        });
      } catch (error) {
        receipt.inferenceCalls = inferenceCallsFromError(error) ?? [];
        throw error;
      }
      receipt.usage = result.usage;
      receipt.inferenceCalls = result.inferenceCalls ?? Array.from(
        { length: result.usage?.requestCount ?? 1 }, () => ({ purpose: 'capability' as const })
      );
      if (signal?.aborted) throw this.abortError(signal);
      // The writer didn't stop it, so the block's own clock did: this block failed, and the others stand.
      if (result.cancelled) throw new DictionaryBlockTimeoutError();
      const duration = Date.now() - startTime;
      if (result.replySource === 'host-fallback') {
        // Billed, and none of it is the entry's. Not sent again: a second one would most likely think as long.
        this.outputChannel?.appendLine(`[DictionaryService] Block "${blockName}" failed: no words in the reply`);
        return { blockName, content: '', duration, error: DICTIONARY_BLOCK_NO_REPLY };
      }
      this.outputChannel?.appendLine(`[DictionaryService] Block "${blockName}" completed in ${duration}ms`);
      return {
        blockName, content: result.content, duration, usage: result.usage, modelId: result.modelId,
        models: result.models, replySource: result.replySource, finishReason: result.finishReason, dispatchOrder
      };
    };

    try {
      return await runBlock(false);
    } catch (error) {
      if (this.isAbortError(error) || signal?.aborted) throw this.abortError(signal);
      this.outputChannel?.appendLine(`[DictionaryService] Block "${blockName}" failed`);
      if (error instanceof DictionaryBlockTimeoutError) {
        return { blockName, content: '', duration: Date.now() - startTime, error: error.message };
      }
    }
    try {
      return await runBlock(true);
    } catch (error) {
      if (this.isAbortError(error) || signal?.aborted) throw this.abortError(signal);
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel?.appendLine(`[DictionaryService] Block "${blockName}" retry failed`);
      return { blockName, content: '', duration: Date.now() - startTime, error: message };
    }
  }

  private abortError(signal?: AbortSignal): Error {
    const error = signal?.reason instanceof Error
      ? signal.reason
      : new Error('Dictionary generation cancelled');
    error.name = 'AbortError';
    return error;
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
  }

  /**
   * Load a block-specific prompt from the dictionary-fast directory
   */
  private async loadBlockPrompt(promptName: string): Promise<string> {
    const promptLoader = this.resourceLoader.getPromptLoader();
    try {
      return await promptLoader.loadPrompts([`dictionary-fast/${promptName}.md`]);
    } catch {
      this.outputChannel?.appendLine(`[DictionaryService] Failed to load prompt id=${promptName}`);
      return '';
    }
  }

  /**
   * Build user message for block generation
   */
  private buildBlockUserMessage(blockName: DictionaryBlockName, word: string, context?: string): string {
    const lines = [
      `Generate the dictionary section for the following word:`,
      '',
      `Word: ${word.trim()}`,
      `Requested block: ${blockName}`
    ];

    if (context?.trim()) {
      lines.push('', 'Context (use to tailor examples and usage notes):', context.trim());
    }

    if (blockName === 'special-focus') {
      lines.push(
        '',
        'Use the provided context to generate the dedicated "Special Focus" section and answer the writer\'s contextual question or use case directly.'
      );
    } else {
      lines.push('', 'Do NOT generate a "Special Focus" section in this block.');
    }

    lines.push('', 'Output ONLY the section content as specified in the block instructions.');

    return lines.join('\n');
  }

  /**
   * Assemble parallel block results into final dictionary entry
   */
  private assembleParallelResult(
    word: string,
    selectedBlocks: readonly DictionaryBlockName[],
    blockResults: DictionaryRunBlockResult[],
    startTime: number,
    receipts: readonly DictionaryBlockReceipt[]
  ): ParallelDictionaryResult {
    const totalDuration = Date.now() - startTime;

    // Collect metadata
    const blockDurations: Record<string, number> = {};
    const partialFailures: string[] = [];
    const missing: DictionaryMissingBlock[] = [];
    let successCount = 0;

    // Sort blocks to maintain order and build result
    const orderedContent: string[] = [];
    // What generated the entry: blocks share one engine, so a model swap
    // mid-run shows up here as a second model rather than being hidden.
    const modelIds: string[] = [];
    const includedBlocks: DictionaryRunBlockResult[] = [];

    for (const blockName of selectedBlocks) {
      const result = blockResults.find(r => r.blockName === blockName);
      if (result) {
        blockDurations[blockName] = result.duration;

        if (result.error) {
          partialFailures.push(blockName);
          missing.push({ blockName, error: result.error });
        } else if (result.content.trim()) {
          successCount++;
          const retained = this.normalizeBlockContent(blockName, result.content);
          orderedContent.push(retained);
          // Only text the entry keeps can be attributed to a model (Astra
          // F-04): a block normalization empties adds nothing to the stamp.
          if (retained.trim()) {
            includedBlocks.push(result);
          }
          if (result.modelId && !modelIds.includes(result.modelId)) {
            modelIds.push(result.modelId);
          }
        }
      }
    }

    // Build header
    const header = `# Prose Minion | Writer's Dictionary Lookup\n\n# Word: *${word}*\n`;

    // Combine all successful blocks
    const missingNote = dictionaryMissingSectionsNote(missing, selectedBlocks.length);
    // With no section written there is no entry to save, so the reason is what the result says.
    const combinedResult = header + '\n' + (successCount === 0 && missingNote ? missingNote : orderedContent.join('\n\n'));

    this.outputChannel?.appendLine(
      `[DictionaryService] Parallel generation completed: ${successCount}/${selectedBlocks.length} blocks in ${totalDuration}ms ` +
      `paletteFences=${countPaletteFences(combinedResult)}`
    );

    if (partialFailures.length > 0) {
      this.outputChannel?.appendLine(
        `[DictionaryService] Partial failures: ${partialFailures.join(', ')}`
      );
    }

    return {
      word,
      result: combinedResult,
      ...(successCount > 0 && missingNote && { missingSections: missingNote }),
      metadata: {
        totalDuration,
        blockDurations,
        partialFailures,
        successCount,
        totalBlocks: selectedBlocks.length
      },
      modelIds,
      // A cut-off provider response is still paid evidence. Preserve the
      // text and receipts without retrying it or certifying a complete entry.
      ...(blockResults.some(block => block.finishReason !== undefined && block.finishReason !== 'stop')
        && { incomplete: true as const }),
      ...dictionaryEntryRunModel(includedBlocks),
      inferenceCalls: receipts.flatMap(receipt => receipt.inferenceCalls),
      usage: sumTokenUsage(receipts.flatMap(receipt =>
        receipt.usage ? [receipt.usage] : receipt.inferenceCalls.map(() => undefined)
      ))
    };
  }

  /**
   * Send status update to every registered listener
   */
  private sendStatus(message: string, progress?: { current: number; total: number }, tickerMessage?: string): void {
    this.statusListeners.emit(message, progress, tickerMessage);
  }

  /**
   * Defensive cleanup for block spillover when the model ignores block boundaries.
   */
  private normalizeBlockContent(blockName: DictionaryBlockName, content: string): string {
    const trimmed = content.trim();
    const specialFocusHeader = /(?:^|\n)## \*\*Special Focus:[\s\S]*$/i;
    const normalized = blockName === 'special-focus'
      ? trimmed
      : trimmed.replace(specialFocusHeader, '').trim();

    // Blocks are generated independently and then concatenated. A block that
    // ends inside a fence (a token-limited response, a forgotten closer) would
    // otherwise absorb every block after it.
    const closed = closeUnterminatedFence(normalized);
    if (closed !== normalized) {
      this.outputChannel?.appendLine(`[DictionaryService] Closed an unterminated fence in block "${blockName}"`);
    }
    return closed;
  }
}
