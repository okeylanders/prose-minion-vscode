/**
 * Search domain handler
 * Handles word search operations
 *
 * SPRINT 05 REFACTOR: Now injects WordSearchService directly (facade removed)
 */

import { LogSink } from '@/platform';
import { isTextSourceValidationError, TextSourceResolver } from '@/infrastructure/text/TextSourceResolver';
import { WordSearchService } from '@services/search/WordSearchService';
import { CategorySearchService } from '@services/search/CategorySearchService';
import {
  RunWordSearchMessage,
  CategorySearchRequestMessage,
  CategorySearchResult,
  MessageType,
  ErrorSource,
  SearchResultMessage,
  CategorySearchResultMessage,
  ErrorMessage,
  StatusMessage,
  CancelCategorySearchRequestMessage
} from '@messages';
import { MessageTransport } from '@handlers/MessageHandlerContracts';
import { MessageRouter } from '../MessageRouter';
import { PassageSearchRoute, PassageSearchRouteDeps } from './PassageSearchRoute';

export class SearchHandler {
  /** Passage Search's routes (ADR 2026-11-20 D15); absent where no engine was injected. */
  private readonly passageSearch?: PassageSearchRoute;
  private categoryRun?: AbortController;

  constructor(
    private readonly wordSearchService: WordSearchService,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly textSourceResolver: TextSourceResolver,
    private readonly categorySearchService?: CategorySearchService,
    passageSearch?: PassageSearchRouteDeps
  ) {
    this.passageSearch = passageSearch ? new PassageSearchRoute(passageSearch, postMessage, outputChannel) : undefined;
  }

  /**
   * Register message routes for search domain
   */
  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.RUN_WORD_SEARCH, this.handleMeasureWordSearch.bind(this));
    router.register(MessageType.CATEGORY_SEARCH_REQUEST, this.handleCategorySearchRequest.bind(this));
    router.register(MessageType.CANCEL_CATEGORY_SEARCH_REQUEST, this.handleCancelCategorySearch.bind(this));
    this.passageSearch?.registerRoutes(router);
  }

  /** The webview is gone: a running passage search is stopped. */
  dispose(): void {
    this.passageSearch?.dispose();
    const categoryRun = this.categoryRun;
    this.categoryRun = undefined;
    categoryRun?.abort();
  }

  // Helper methods (domain owns its message lifecycle)

  private sendSearchResult(result: any, toolName: string): void {
    const message: SearchResultMessage = {
      type: MessageType.SEARCH_RESULT,
      source: 'extension.search',
      payload: {
        result,
        toolName
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.search',
      payload: {
        source,
        message,
        details
      },
      timestamp: Date.now()
    };
    void this.postMessage(errorMessage);
  }

  private sendStatus(message: string, progress?: { current: number; total: number }, tickerMessage?: string): void {
    const status: StatusMessage = {
      type: MessageType.STATUS,
      source: 'extension.search',
      payload: { message, progress, tickerMessage },
      timestamp: Date.now()
    };
    void this.postMessage(status);
  }

  private sendCategorySearchResult(result: CategorySearchResult): void {
    const message: CategorySearchResultMessage = {
      type: MessageType.CATEGORY_SEARCH_RESULT,
      source: 'extension.search',
      payload: {
        result,
        toolName: 'category_search'
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  // Message handlers

  async handleMeasureWordSearch(message: RunWordSearchMessage): Promise<void> {
    try {
      const { text, source, options } = message.payload;

      const resolved = await this.resolveRichTextForMetrics({ text, source });

      const searchOptions = options || {};
      const result = await this.wordSearchService.searchWords(
        resolved.text,
        resolved.paths,
        resolved.mode,
        searchOptions as any
      );
      this.sendSearchResult(result.metrics, result.toolName);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine('[SearchHandler] Word search failed');
      this.sendTextSourceError('search', msg);
    }
  }

  async handleCategorySearchRequest(message: CategorySearchRequestMessage): Promise<void> {
    if (!this.categorySearchService) {
      this.sendError('search', 'Category search not available', 'CategorySearchService not initialized');
      return;
    }
    const { query, source, options } = message.payload;
    if (typeof query !== 'string' || !query.trim()) {
      this.sendError('search', 'Invalid query', 'Query cannot be empty');
      return;
    }

    this.categoryRun?.abort();
    const controller = new AbortController();
    this.categoryRun = controller;
    try {
      const resolved = await this.textSourceResolver.resolve(source, true);
      const files = resolved.files ?? [];
      if (!files.some(file => file.text.trim())) {
        throw new Error('Resolved source contains no text.');
      }
      const result = await this.categorySearchService.searchSources({ query, files, options }, controller.signal,
        (...progress) => {
          if (this.categoryRun === controller) this.sendStatus(...progress);
        });
      if (this.categoryRun === controller) {
        this.sendCategorySearchResult(result);
      }
    } catch (error) {
      if (this.categoryRun === controller) {
        const msg = error instanceof Error ? error.message : String(error);
        this.outputChannel.appendLine('[SearchHandler] Category search failed');
        this.sendTextSourceError('search', msg, 'Category search failed');
      }
    } finally {
      if (this.categoryRun === controller) {
        this.categoryRun = undefined;
      }
    }
  }

  private async handleCancelCategorySearch(): Promise<void> {
    if (this.categoryRun) {
      this.categoryRun.abort();
      this.sendStatus('Category search cancelled');
    }
  }

  private async resolveRichTextForMetrics(payload: { text?: string; source?: any }): Promise<{ text: string; paths?: string[]; mode?: string }> {
    if (!payload.source) {
      const t = (payload.text ?? '').trim();
      if (!t) {
        throw new Error('No text provided for search.');
      }
      return { text: t };
    }
    const resolved = await this.textSourceResolver.resolve(payload.source);
    const text = (resolved.text ?? '').trim();
    if (!text) throw new Error('Resolved source contains no text.');
    const mode = payload.source?.mode;
    return { text, paths: resolved.relativePaths, mode };
  }

  private sendTextSourceError(source: ErrorSource, message: string, fallback = 'Invalid selection or path'): void {
    if (isTextSourceValidationError(message)) {
      this.sendError(source, message);
      return;
    }

    this.sendError(source, fallback, message);
  }
}
