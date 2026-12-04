/**
 * ContextAssistantService
 *
 * Single Responsibility: Wrap ContextAssistant for AI-powered context generation
 *
 * This service provides a clean interface for context generation:
 * - Generates scene/character/setting context from writing excerpts
 * - Integrates with resource providers (files, globs, snippets)
 * - Supports conversation continuity and streaming
 * - Handles source file priming for context-aware generation
 *
 * This wrapper:
 * - Centralizes context tool orchestration
 * - Handles AI resource management and initialization
 * - Manages resource provider creation and resolution
 * - Provides clean extension point for context features
 */

import { fileURLToPath, URL } from 'url';
import { TextDecoder } from 'util';
import * as path from 'path';
import { inspectWorkspaceResource } from '@/infrastructure/context/inspectWorkspaceResource';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { FileSystem, FileType, LogSink, SettingsStore, Workspace } from '@/platform';
import { API_KEY_NOT_CONFIGURED_HEADING, type AssistantExcerptSource } from '@messages';
import { assistantSourceDisplayPath } from '@/utils/assistantSourceDisplayPath';
import { countWords, trimToWordLimit } from '@/utils/textUtils';
import { ContextAssistant, type ContextAssistantInput } from '@/tools/assist/contextAssistant';
import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { AIResourceManager } from '@orchestration/AIResourceManager';
import { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import { ToolOptionsProvider } from '../shared/ToolOptionsProvider';
import {
  ContextGenerationRequest,
  ContextGenerationResult,
  ContextResourceProvider,
  DEFAULT_CONTEXT_GROUPS
} from '@/domain/models/ContextGeneration';
import { ContextPathGroup } from '@shared/types';
import { StreamingTokenCallback as AgentStreamingTokenCallback } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

/** The bounded source evidence for the first user message. */
type SourceDocument = Pick<ContextAssistantInput, 'sourceDisplayPath' | 'sourceContent' | 'sourceUnavailableReason'>;

/** Host-only read authority. Only the Workshop can mint this from the current room's excerpt. */
interface RoomSourceAuthority {
  authorize(): Promise<{ fsPath: string; configuredPath?: string } | undefined>;
  current(): boolean;
}

export interface ContextStreamingOptions {
  roomSource?: RoomSourceAuthority;
  /** AbortSignal for cancellation support */
  signal?: AbortSignal;
  /** Callback for streaming tokens (enables streaming mode) */
  onToken?: AgentStreamingTokenCallback;
}

/**
 * Service wrapper for AI-powered context generation
 *
 * Provides context generation capabilities:
 * - Scene context (setting, mood, atmosphere)
 * - Character context (traits, motivations, relationships)
 * - Plot context (events, conflicts, goals)
 * - Resource integration (files, globs, custom content)
 * - Conversation streaming and continuity
 */
export class ContextAssistantService {
  private contextAssistant?: ContextAssistant;
  private contextResourceResolver: ContextResourceResolver;

  constructor(
    private readonly aiResourceManager: AIResourceManager,
    private readonly resourceLoader: ResourceLoaderService,
    private readonly toolOptions: ToolOptionsProvider,
    private readonly settings: SettingsStore,
    private readonly fileSystem: FileSystem,
    private readonly workspace: Workspace,
    private readonly outputChannel?: LogSink
  ) {
    this.contextResourceResolver = new ContextResourceResolver(
      this.settings,
      this.fileSystem,
      this.workspace,
      this.outputChannel
    );

    // Context assistant will be initialized when AI resources are available
    this.initializeContextAssistant().catch(error => {
      this.outputChannel?.appendLine(`[ContextAssistantService] Startup initialization failed; retried on next use: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /**
   * Initialize context assistant with AI orchestrator
   *
   * Called during construction and when configuration changes
   */
  private async initializeContextAssistant(): Promise<void> {
    await this.aiResourceManager.ensureInitialized();

    const engine = this.aiResourceManager.getEngine('context');

    if (engine) {
      const promptLoader = this.resourceLoader.getPromptLoader();

      // Initialize context assistant
      this.contextAssistant = new ContextAssistant(engine, promptLoader);
    } else {
      // No orchestrator available (no API key configured)
      this.contextAssistant = undefined;
    }
  }

  /**
   * Reinitialize context assistant after configuration changes
   *
   * Should be called when model selections or API key changes
   * SPRINT 05 FIX: Always reinitialize after AIResourceManager refresh
   * (comparison was failing because resolvedModel was already updated)
   */
  async refreshConfiguration(): Promise<void> {
    // Always reinitialize to get the latest orchestrator from AIResourceManager
    await this.initializeContextAssistant();
  }

  /**
   * Generate context using AI assistant
   *
   * @param request - Context generation request with excerpt and options
   * @param streamingOptions - Optional streaming configuration (signal, onToken)
   * @returns Context generation result with content and resource metadata
   */
  async generateContext(
    request: ContextGenerationRequest,
    streamingOptions?: ContextStreamingOptions
  ): Promise<ContextGenerationResult> {
    // Ensure context assistant is initialized with correct model
    await this.refreshConfiguration();

    if (!this.contextAssistant) {
      return {
        toolName: 'context_assistant',
        content: this.getApiKeyWarning(),
        timestamp: new Date()
      };
    }

    try {
      // Use requested groups or default groups
      const groups = (request.requestedGroups && request.requestedGroups.length > 0)
        ? request.requestedGroups
        : [...DEFAULT_CONTEXT_GROUPS];

      // Create resource provider for context groups
      const resourceProvider = await this.createContextResourceProvider(groups);
      const capability = this.aiResourceManager.createContextFileCapability(resourceProvider);

      const source = streamingOptions?.roomSource
        ? await this.readRoomSource(streamingOptions.roomSource)
        : request.excerptSource !== undefined ? await this.readSource(request.excerptSource) : {};

      if (streamingOptions?.roomSource && !streamingOptions.roomSource.current()) {
        return { toolName: 'context_assistant', content: '', timestamp: new Date() };
      }

      // Get options from ToolOptionsProvider
      const toolOptions = this.toolOptions.getOptions();

      // Log streaming status for transparency
      const isStreaming = !!streamingOptions?.onToken;
      this.outputChannel?.appendLine(
        `[ContextAssistantService] Context Generation - Streaming: ${isStreaming}`
      );

      // Generate context with assistant
      const executionResult = await this.contextAssistant.generate(
        {
          excerpt: request.excerpt,
          existingContext: request.existingContext,
          ...source,
          requestedGroups: groups
        },
        {
          capability,
          temperature: toolOptions.temperature,
          maxTokens: toolOptions.maxTokens,
          signal: streamingOptions?.signal,
          onToken: streamingOptions?.onToken
        }
      );

      // Note: orchestrator now catches AbortError internally and returns partial content
      // The executionResult.content will contain whatever was received before cancellation
      return {
        toolName: 'context_assistant',
        content: executionResult.content,
        timestamp: new Date(),
        requestedResources: executionResult.requestedResources,
        usage: executionResult.usage
      };
    } catch (error) {
      // AbortError is now caught in the orchestrator, so this is only for other errors
      const message = error instanceof Error ? error.message : String(error);
      this.outputChannel?.appendLine(`[ContextAssistantService] Context generation error: ${message}`);

      return {
        toolName: 'context_assistant',
        content: `Error generating context: ${message}`,
        timestamp: new Date()
      };
    }
  }

  /** The Workshop reader may use a freshly approved configured file outside the workspace. */
  private async readRoomSource(authority: RoomSourceAuthority): Promise<SourceDocument> {
    try {
      const target = await authority.authorize();
      if (!target || !authority.current()) { return { sourceUnavailableReason: 'unverified-room-source' }; }
      const stat = await this.fileSystem.stat(target.fsPath);
      if (stat.type !== FileType.File || !authority.current()) { return { sourceUnavailableReason: 'unverified-room-source' }; }
      const root = this.containingWorkspace(target.fsPath);
      const label = assistantSourceDisplayPath(root ? path.relative(root, target.fsPath) : target.configuredPath)
        ?? assistantSourceDisplayPath(path.basename(target.fsPath));
      const evidence = await this.readBoundedSource(target.fsPath, label, stat.size);
      if (!authority.current() || (await authority.authorize())?.fsPath !== target.fsPath || !authority.current()) {
        return { sourceUnavailableReason: 'unverified-room-source' };
      }
      if (evidence.sourceUnavailableReason === 'read-failed') {
        return { sourceDisplayPath: label, sourceUnavailableReason: 'room-read-failed' };
      }
      return evidence;
    } catch {
      return { sourceUnavailableReason: 'unverified-room-source' };
    }
  }

  private containingWorkspace(filePath: string): string | undefined {
    return this.workspace.workspaceFolders().filter(folder => isPathWithinRoot(folder.path, filePath))
      .sort((a, b) => b.path.length - a.path.length)[0]?.path;
  }

  /** The URI selects the file. Derive its prompt label from the containing workspace folder. */
  private async readSource(source: AssistantExcerptSource): Promise<SourceDocument> {
    let filePath: string;
    try {
      if (typeof source?.uri !== 'string' || !/^file:\//i.test(source.uri) || /[\u0000-\u001f\u007f\\]/u.test(source.uri)) {
        return { sourceUnavailableReason: 'invalid-file-uri' };
      }
      const uri = new URL(source.uri);
      if (uri.search || uri.hash) { return { sourceUnavailableReason: 'invalid-file-uri' }; }
      filePath = fileURLToPath(uri);
    } catch {
      return { sourceUnavailableReason: 'invalid-file-uri' };
    }

    const root = this.containingWorkspace(filePath);
    if (!root) { return { sourceUnavailableReason: 'outside-workspace' }; }
    const sourceDisplayPath = assistantSourceDisplayPath(path.relative(root, filePath).split(path.sep).join('/'));
    if (!sourceDisplayPath) { return { sourceUnavailableReason: 'unverified-file' }; }

    const checked = await inspectWorkspaceResource(this.fileSystem, root, filePath);
    if (checked.kind !== 'ok' || checked.fileType !== FileType.File) { return { sourceUnavailableReason: 'unverified-file' }; }
    const stillOpen = () => this.workspace.workspaceFolders().some(folder => folder.path === root);
    if (!stillOpen()) { return { sourceUnavailableReason: 'outside-workspace' }; }
    const evidence = await this.readBoundedSource(filePath, sourceDisplayPath, checked.sizeBytes);
    return stillOpen() ? evidence : { sourceUnavailableReason: 'outside-workspace' };
  }

  private async readBoundedSource(filePath: string, sourceDisplayPath: string | undefined, size: number): Promise<SourceDocument> {
    const byteLimit = PROMPT_BUDGETS.sourceDocument.bytes;
    if (!Number.isSafeInteger(size) || size < 0) { return { sourceUnavailableReason: 'unverified-file' }; }
    if (size > byteLimit) { return { sourceDisplayPath, sourceUnavailableReason: 'too-large' }; }
    try {
      const raw = await (this.fileSystem.readFileBounded?.(filePath, byteLimit) ?? this.fileSystem.readFile(filePath));
      if (raw === 'too-large' || raw.byteLength > byteLimit) { return { sourceDisplayPath, sourceUnavailableReason: 'too-large' }; }
      const content = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      return { sourceDisplayPath, sourceContent: this.boundSourceContent(content) };
    } catch {
      return { sourceDisplayPath, sourceUnavailableReason: 'read-failed' };
    }
  }

  /**
   * Bound the source document the same way sibling evidence paths do.
   */
  private boundSourceContent(content: string): string {
    const applyTrimming = this.settings.get<boolean>('proseMinion', 'applyContextWindowTrimming', true);
    if (!applyTrimming || countWords(content) <= PROMPT_BUDGETS.sourceDocument.words) {
      return content;
    }
    this.outputChannel?.appendLine(
      `[ContextAssistantService] Source document exceeds ${PROMPT_BUDGETS.sourceDocument.words} words; trimming to fit the context window.`
    );
    return `${trimToWordLimit(content, PROMPT_BUDGETS.sourceDocument.words).trimmed}\n\n…(source document trimmed to ${PROMPT_BUDGETS.sourceDocument.words} words to fit the context window)`;
  }

  /**
   * Create context resource provider from path groups
   *
   * @param groups - Context path groups (files, globs, custom content)
   * @returns Resource provider for context generation
   */
  private async createContextResourceProvider(
    groups: ContextPathGroup[]
  ): Promise<ContextResourceProvider> {
    return await this.contextResourceResolver.createProvider(groups);
  }

  /**
   * Get warning message for missing API key
   */
  private getApiKeyWarning(): string {
    return `${API_KEY_NOT_CONFIGURED_HEADING}

To use AI-powered context generation, you need to configure your OpenRouter API key:

1. Get an API key from https://openrouter.ai/
2. Click the ⚙️ gear icon at the top of the Prose Minion view
3. Enter your API key in the "OpenRouter API Key" field
4. Click Save
5. Select your preferred models for assistants and utilities

The measurement tools (Prose Statistics, Style Flags, Word Frequency) work without an API key.`;
  }
}
