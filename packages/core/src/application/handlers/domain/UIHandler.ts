/**
 * UI domain handler
 * Handles UI interactions like selections and guide files
 */

import * as path from 'path';
import type { AssistantExcerptFiles } from './AssistantExcerptFiles';
import type { AssistantExcerptFileRequestMessage } from '@messages';
import type { AssistantExcerptSourceFinder } from '@/infrastructure/context/AssistantExcerptSourceFinder';
import {
  EditorContext,
  FileSystem,
  GlobalStateStore,
  LogSink,
  ShellService,
  Workspace
} from '@/platform';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import {
  OpenGuideFileMessage,
  OpenWorkshopMessage,
  type RecentWorkshopSessionsRequest,
  type UnsavedWorkshopSessionsRequest,
  OpenDocsFileMessage,
  OpenResourceMessage,
  type CancelAssistantExcerptSearchMessage, type FindAssistantExcerptSourceMessage, type AssistantExcerptSourceAdoptedMessage,
  RequestSelectionMessage,
  SelectionDataMessage,
  DismissStartupNoticeMessage,
  StartupNoticeDataMessage,
  MessageType,
  ErrorSource,
  ErrorMessage,
  StatusMessage,
  WebviewErrorMessage,
  coerceWebviewErrorText
} from '@messages';
import {
  WORKSHOP_STARTUP_NOTICE_DISMISSED_KEY,
  WORKSHOP_STARTUP_NOTICE_VERSION
} from '@shared/constants/workshopNotices';
import { MessageTransport, WorkshopUiActions } from '@handlers/MessageHandlerContracts';

import { MessageRouter } from '../MessageRouter';

export class UIHandler {
  private excerptSearch?: { id: string; controller: AbortController };
  private lastExcerptResultId?: string;

  constructor(
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly fileSystem: FileSystem,
    private readonly workspace: Workspace,
    private readonly shell: ShellService,
    private readonly editor: EditorContext,
    private readonly globalState: GlobalStateStore,
    private readonly workshopUiActions: WorkshopUiActions = {},
    private readonly excerptFinder?: Pick<AssistantExcerptSourceFinder, 'find'>,
    private readonly excerptFiles?: AssistantExcerptFiles
  ) {}

  /**
   * Register message routes for UI domain
   */
  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.OPEN_GUIDE_FILE, this.handleOpenGuideFile.bind(this));
    router.register(MessageType.OPEN_DOCS_FILE, this.handleOpenDocsFile.bind(this));
    router.register(MessageType.OPEN_RESOURCE, this.handleOpenResource.bind(this));
    if (this.workshopUiActions.surface === 'sidebar' && this.excerptFinder) {
      router.register(MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH, this.cancelExcerptSearch.bind(this));
      router.register(MessageType.FIND_ASSISTANT_EXCERPT_SOURCE, this.findExcerptSource.bind(this));
      router.register(MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED, this.logExcerptAdoption.bind(this));
    }
    if (this.workshopUiActions.surface === 'sidebar' && this.excerptFiles) {
      router.register(MessageType.ASSISTANT_EXCERPT_FILE_REQUEST, this.chooseExcerptFile.bind(this));
    }
    router.register(MessageType.REQUEST_SELECTION, this.handleSelectionRequest.bind(this));
    router.register(MessageType.WEBVIEW_ERROR, this.handleWebviewError.bind(this));
    router.register(MessageType.OPEN_WORKSHOP, this.handleOpenWorkshop.bind(this));
    if (this.workshopUiActions.surface === 'sidebar' && this.workshopUiActions.recentWorkshopSessions) {
      const handle = this.handleRecentWorkshopSessions.bind(this);
      router.register(MessageType.LIST_RECENT_WORKSHOP_SESSIONS, handle);
      router.register(MessageType.OPEN_RECENT_WORKSHOP_SESSION, handle);
    }
    if (this.workshopUiActions.surface === 'sidebar' && this.workshopUiActions.unsavedWorkshopSessions) {
      const handle = this.handleUnsavedWorkshopSessions.bind(this);
      router.register(MessageType.LIST_UNSAVED_WORKSHOP_SESSIONS, handle);
      router.register(MessageType.OPEN_UNSAVED_WORKSHOP_SESSION, handle);
      router.register(MessageType.DELETE_UNSAVED_WORKSHOP_SESSION, handle);
    }
    router.register(MessageType.OPEN_LIGHTBOX, this.handleOpenLightbox.bind(this));
    router.register(
      MessageType.OPEN_ASSISTANT_SETTINGS,
      this.handleOpenAssistantSettings.bind(this)
    );
    router.register(MessageType.REQUEST_STARTUP_NOTICE, this.handleStartupNoticeRequest.bind(this));
    router.register(MessageType.DISMISS_STARTUP_NOTICE, this.handleStartupNoticeDismiss.bind(this));
    router.register(MessageType.TAB_CHANGED, async () => {}); // No-op handler for tab changes
  }

  /**
   * Startup notice (Sprint 14 §5): show unless THIS notice version was
   * dismissed on this machine. A different stored version — older or unset —
   * re-shows the box, which is how revised notice content re-announces itself.
   */
  private async handleStartupNoticeRequest(): Promise<void> {
    const dismissedVersion = this.globalState.get<string>(WORKSHOP_STARTUP_NOTICE_DISMISSED_KEY);
    const shouldShow = dismissedVersion !== WORKSHOP_STARTUP_NOTICE_VERSION;
    this.outputChannel.appendLine(
      `[UIHandler] Startup notice check: dismissed=${dismissedVersion ?? 'none'}, ` +
      `current=${WORKSHOP_STARTUP_NOTICE_VERSION}, shouldShow=${shouldShow}`
    );
    const message: StartupNoticeDataMessage = {
      type: MessageType.STARTUP_NOTICE_DATA,
      source: 'extension.ui',
      payload: {
        shouldShow,
        noticeVersion: WORKSHOP_STARTUP_NOTICE_VERSION
      },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private async handleStartupNoticeDismiss(message: DismissStartupNoticeMessage): Promise<void> {
    const version = message.payload?.noticeVersion;
    if (version !== WORKSHOP_STARTUP_NOTICE_VERSION) {
      this.outputChannel.appendLine(
        `[UIHandler] Ignored startup-notice dismissal for unexpected version ` +
        `${typeof version === 'string' && version.length > 0 ? version : '<missing>'}; ` +
        `current=${WORKSHOP_STARTUP_NOTICE_VERSION}`
      );
      return;
    }
    try {
      await this.globalState.update(
        WORKSHOP_STARTUP_NOTICE_DISMISSED_KEY,
        WORKSHOP_STARTUP_NOTICE_VERSION
      );
      this.outputChannel.appendLine(
        `[UIHandler] Startup notice ${WORKSHOP_STARTUP_NOTICE_VERSION} dismissed for this machine`
      );
    } catch (error) {
      // Worst case the notice shows again next launch — log, never throw to the router.
      const details = error instanceof Error ? error.message : String(error);
      this.outputChannel.appendLine(
        `[UIHandler] Failed to record startup-notice dismissal ` +
        `${WORKSHOP_STARTUP_NOTICE_VERSION}: ${details}`
      );
      this.sendError(
        'ui.startup_notice',
        'Could not remember your startup-notice preference.',
        details
      );
    }
  }

  // Helper methods (domain owns its message lifecycle)

  private sendStatus(message: string, tickerMessage?: string): void {
    const statusMessage: StatusMessage = {
      type: MessageType.STATUS,
      source: 'extension.ui',
      payload: {
        message,
        tickerMessage
      },
      timestamp: Date.now()
    };
    void this.postMessage(statusMessage);
  }

  private sendError(source: ErrorSource, message: string, details?: string): void {
    const errorMessage: ErrorMessage = {
      type: MessageType.ERROR,
      source: 'extension.ui',
      payload: {
        source,
        message,
        details
      },
      timestamp: Date.now()
    };
    void this.postMessage(errorMessage);
  }

  // Message handlers

  /**
   * Handle webview error reports - log to output channel for debugging.
   *
   * Parses via the shared coercer because two producer shapes exist on this
   * wire: React error paths post the typed envelope, but the pre-React
   * bootstrap scripts post a flat `{ type, message }` — and the flat shape
   * used to throw here (`payload.message` on undefined), replacing the real
   * browser error with a meta-error about the reporter (PR #66, Oliver).
   */
  private async handleWebviewError(message: WebviewErrorMessage): Promise<void> {
    const text = coerceWebviewErrorText(message);
    this.outputChannel.appendLine(`[WEBVIEW ERROR] ${text ?? 'unknown'}`);
    const details = message.payload?.details;
    if (typeof details === 'string' && details.length > 0) {
      this.outputChannel.appendLine(`  Details: ${details}`);
    }
  }

  async handleOpenGuideFile(message: OpenGuideFileMessage): Promise<void> {
    try {
      const { guidePath } = message.payload;
      this.outputChannel.appendLine(`[UIHandler] Opening guide file: ${guidePath}`);

      // Construct the full path to the guide file, contained within the guides dir.
      // guidePath is webview/AI-supplied — reject `..` traversal out of the root.
      const guidesRoot = path.join(this.workspace.extensionPath, 'resources', 'craft-guides');
      const guideFsPath = path.join(guidesRoot, guidePath);
      if (!isPathWithinRoot(guidesRoot, guideFsPath)) {
        this.outputChannel.appendLine(`[UIHandler] ERROR: guide path escapes root: ${guidePath}`);
        this.sendError('ui.guide', 'Invalid guide path', guidePath);
        return;
      }

      this.outputChannel.appendLine(`[UIHandler] Full path: ${guideFsPath}`);

      // Check if file exists first
      try {
        await this.fileSystem.stat(guideFsPath);
      } catch (statError) {
        const errorMsg = `Guide file not found: ${guideFsPath}`;
        this.outputChannel.appendLine(`[UIHandler] ERROR: ${errorMsg}`);
        this.sendError('ui.guide', 'Guide file not found', errorMsg);
        return;
      }

      // Open beside the webview (the adapter owns the reuse-column-2 logic).
      await this.shell.openFileInEditor(guideFsPath, { beside: true });

      this.outputChannel.appendLine(`[UIHandler] Successfully opened guide: ${guidePath}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.sendError(
        'ui.guide',
        'Failed to open guide file',
        errorMsg
      );
    }
  }

  async handleOpenDocsFile(message: OpenDocsFileMessage): Promise<void> {
    try {
      const { docsPath } = message.payload;
      this.outputChannel.appendLine(`[UIHandler] Opening docs file: ${docsPath}`);

      // Construct the full path to the docs file, contained within the docs dir.
      // docsPath is webview/AI-supplied — reject `..` traversal out of the root.
      const docsRoot = path.join(this.workspace.extensionPath, 'docs');
      const docsFsPath = path.join(docsRoot, docsPath);
      if (!isPathWithinRoot(docsRoot, docsFsPath)) {
        this.outputChannel.appendLine(`[UIHandler] ERROR: docs path escapes root: ${docsPath}`);
        this.sendError('ui.docs', 'Invalid docs path', docsPath);
        return;
      }

      this.outputChannel.appendLine(`[UIHandler] Full path: ${docsFsPath}`);

      // Check if file exists first
      try {
        await this.fileSystem.stat(docsFsPath);
      } catch (statError) {
        const errorMsg = `Docs file not found: ${docsFsPath}`;
        this.outputChannel.appendLine(`[UIHandler] ERROR: ${errorMsg}`);
        this.sendError('ui.docs', 'Docs file not found', errorMsg);
        return;
      }

      // Open beside the webview (the adapter owns the reuse-column-2 logic).
      await this.shell.openFileInEditor(docsFsPath, { beside: true });

      this.outputChannel.appendLine(`[UIHandler] Successfully opened docs: ${docsPath}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.sendError(
        'ui.docs',
        'Failed to open docs file',
        errorMsg
      );
    }
  }

  async handleOpenResource(message: OpenResourceMessage): Promise<void> {
    try {
      // The payload field is a workspace-relative path (joined onto the root below).
      const { path: relativePath } = message.payload;
      this.outputChannel.appendLine(`[UIHandler] Opening resource: ${relativePath}`);

      // Get workspace root
      const workspaceRoot = this.workspace.workspaceFolders()[0]?.path;
      if (!workspaceRoot) {
        const errorMsg = 'No workspace folder open';
        this.outputChannel.appendLine(`[UIHandler] ERROR: ${errorMsg}`);
        this.sendError('ui.resource', errorMsg);
        return;
      }

      // Construct workspace-relative path, contained within the workspace root.
      // relativePath is webview/AI-supplied — reject `..` traversal out of the workspace.
      const resourceFsPath = path.join(workspaceRoot, relativePath);
      if (!isPathWithinRoot(workspaceRoot, resourceFsPath)) {
        this.outputChannel.appendLine(`[UIHandler] ERROR: resource path escapes workspace: ${relativePath}`);
        this.sendError('ui.resource', 'Invalid resource path', relativePath);
        return;
      }
      this.outputChannel.appendLine(`[UIHandler] Full path: ${resourceFsPath}`);

      // Check if file exists first
      try {
        await this.fileSystem.stat(resourceFsPath);
      } catch (statError) {
        const errorMsg = `Resource not found: ${relativePath}`;
        this.outputChannel.appendLine(`[UIHandler] ERROR: ${errorMsg}`);
        this.sendError('ui.resource', 'Resource not found', errorMsg);
        return;
      }

      // Open beside the webview (the adapter owns the reuse-column-2 logic).
      await this.shell.openFileInEditor(resourceFsPath, { beside: true });

      this.outputChannel.appendLine(`[UIHandler] Successfully opened resource: ${relativePath}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.sendError(
        'ui.resource',
        'Failed to open resource',
        errorMsg
      );
    }
  }

  private async handleRecentWorkshopSessions(request: RecentWorkshopSessionsRequest): Promise<void> {
    const requestId = request.payload?.requestId;
    const act = this.workshopUiActions.recentWorkshopSessions;
    if (typeof requestId !== 'string' || !requestId || !act) { return; }
    const result = await act(request);
    await this.postMessage({
      type: MessageType.RECENT_WORKSHOP_SESSIONS_RESULT, source: 'extension.ui', timestamp: Date.now(),
      payload: { requestId, ...result }
    });
  }

  private async handleUnsavedWorkshopSessions(request: UnsavedWorkshopSessionsRequest): Promise<void> {
    const requestId = request.payload?.requestId;
    const act = this.workshopUiActions.unsavedWorkshopSessions;
    if (typeof requestId !== 'string' || !requestId || !act) { return; }
    const result = await act(request);
    await this.postMessage({
      type: MessageType.UNSAVED_WORKSHOP_SESSIONS_RESULT, source: 'extension.ui', timestamp: Date.now(),
      payload: { requestId, ...result }
    });
  }

  async handleOpenWorkshop(message: OpenWorkshopMessage): Promise<void> {
    const open = message.payload?.newTab === true
      ? this.workshopUiActions.newWorkshopTab
      : this.workshopUiActions.openWorkshop;
    if (!open) {
      this.sendError('ui.workshop', 'Workshop is not available from this surface.');
      return;
    }
    await open();
  }

  async handleOpenLightbox(): Promise<void> {
    if (!this.workshopUiActions.openLightbox) {
      this.sendError('ui.lightbox', 'Lightbox is not available from this surface.');
      return;
    }
    this.workshopUiActions.openLightbox();
  }

  async handleOpenAssistantSettings(): Promise<void> {
    if (!this.workshopUiActions.openAssistantSettings) {
      this.sendError('ui.settings', 'Prose Minion settings are not available from this surface.');
      return;
    }
    this.workshopUiActions.openAssistantSettings();
  }

  dispose(): void {
    this.excerptSearch?.controller.abort();
    this.lastExcerptResultId = undefined;
  }

  private async cancelExcerptSearch({ payload }: CancelAssistantExcerptSearchMessage): Promise<void> {
    if (this.excerptSearch && this.excerptSearch.id === payload?.requestId) {
      this.excerptSearch.controller.abort();
      this.excerptSearch = undefined;
    }
    if (this.lastExcerptResultId === payload?.requestId) { this.lastExcerptResultId = undefined; }
  }

  private async findExcerptSource({ payload }: FindAssistantExcerptSourceMessage): Promise<void> {
    if (!this.excerptFinder || !payload || typeof payload.requestId !== 'string' || !payload.requestId
      || payload.requestId.length > 128 || typeof payload.excerpt !== 'string') { return; }
    this.excerptSearch?.controller.abort();
    this.lastExcerptResultId = undefined;
    const search = new AbortController();
    this.excerptSearch = { id: payload.requestId, controller: search };
    let result;
    try {
      result = await this.excerptFinder.find(payload.excerpt, search.signal);
    } catch {
      result = { complete: false, totalPlaces: 0, places: [] };
    }
    if (search.signal.aborted) { return; }
    this.excerptSearch = undefined;
    this.lastExcerptResultId = payload.requestId;
    await this.postMessage({
      type: MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT, source: 'extension.ui', timestamp: Date.now(),
      payload: { requestId: payload.requestId, ...result }
    });
  }

  private async logExcerptAdoption({ payload }: AssistantExcerptSourceAdoptedMessage): Promise<void> {
    if (!payload || !this.lastExcerptResultId || payload.requestId !== this.lastExcerptResultId
      || !['applied', 'chosen', 'none'].includes(payload.outcome)) { return; }
    this.lastExcerptResultId = undefined;
    this.outputChannel.appendLine(`[AssistantExcerptSourceFinder] outcome=${payload.outcome}`);
  }

  private async chooseExcerptFile({ payload }: AssistantExcerptFileRequestMessage): Promise<void> {
    if (!this.excerptFiles || typeof payload?.requestId !== 'string' || !payload.requestId || payload.requestId.length > 200) { return; }
    const result = await this.excerptFiles.answer(payload);
    this.outputChannel.appendLine(`[AssistantExcerptFiles] ${result.kind}` +
      (result.kind === 'catalog' ? ` files=${result.entries.length}` : ''));
    this.postMessage({type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY, source: 'extension.ui',
      timestamp: Date.now(), payload: { ...result, requestId: payload.requestId }});
  }

  async handleSelectionRequest(message: RequestSelectionMessage): Promise<void> {
    try {
      const { target, requestId } = message.payload;
      const selection = this.editor.getActiveSelection();

      let content: string | undefined;
      let sourceUri: string | undefined;
      let relativePath: string | undefined;
      let startLine: number | undefined;
      let endLine: number | undefined;

      if (selection && !selection.isEmpty) {
        content = selection.text;
        sourceUri = selection.uriString;
        relativePath = selection.relativePath;
        startLine = selection.startLine;
        endLine = selection.endLine;
      } else {
        // Fallback to clipboard if no selection
        try {
          const clip = await this.shell.readClipboard();
          content = clip?.trim() || undefined;
        } catch {
          // ignore
        }
      }

      if (!content && target !== 'assistant_excerpt_verify') {
        this.sendStatus('Select some text in the editor first or copy text to the clipboard.');
        return;
      }

      const selectionMessage: SelectionDataMessage = {
        type: MessageType.SELECTION_DATA,
        source: 'extension.ui',
        payload: {
          target,
          // Echoed only when the requester correlated the ask, so the shape of
          // every uncorrelated reply is unchanged.
          ...(requestId !== undefined ? { requestId } : {}),
          content: content ?? '',
          ...((!selection || selection.isEmpty) && target === 'assistant_excerpt' && { clipboardFallback: true as const }),
          sourceUri,
          relativePath,
          startLine,
          endLine
        },
        timestamp: Date.now()
      };

      this.postMessage(selectionMessage);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.sendError('ui.selection', 'Failed to get selection', msg);
    }
  }
}
