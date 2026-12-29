/**
 * WebviewViewProvider - Application layer
 * Manages the lifecycle of the webview panel
 * Following Open/Closed Principle - extensible without modification
 *
 * SPRINT 05 REFACTOR: ProseAnalysisService facade removed
 * Now accepts services directly and passes them to MessageHandler
 */

import * as vscode from 'vscode';
// All core symbols via the public barrel (ADR 2026-06-16 monorepo boundary).
import {
  MessageHandler,
  WindowServices,
  Platform,
  WorkshopUiActions,
  MessageType,
  SelectionUpdatedMessage,
  OpenSettingsToggleMessage,
} from '@prose-minion/core';
import { getWebviewHtml } from './webviewHtml';

export class ProseToolsViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'prose-minion.toolsView';

  private view?: vscode.WebviewView;
  private sidebarReady = false;
  private pendingSelection?: SelectionUpdatedMessage;
  private delivering?: SelectionUpdatedMessage;
  private messageHandler?: MessageHandler;
  private configWatcher?: vscode.Disposable;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly coreServices: WindowServices,
    private readonly outputChannel: vscode.OutputChannel,
    private readonly platform: Platform,
    private readonly uiActions: WorkshopUiActions = {},
    /** Kept audio the Cadence player loads (ADR 2026-12-29 D7). */
    private readonly audioFolder?: vscode.Uri
  ) {}

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    token: vscode.CancellationToken
  ): void | Thenable<void> {
    this.view = webviewView;
    this.sidebarReady = false;
    this.delivering = undefined;

    const webviewOptions: vscode.WebviewOptions = {
      enableScripts: true,
      localResourceRoots: this.audioFolder ? [this.extensionUri, this.audioFolder] : [this.extensionUri]
    };
    webviewView.webview.options = webviewOptions;

    // SPRINT 05: Initialize message handler with direct service injection.
    // Pre-dispose any prior handler before replacing it so a re-resolve can't
    // orphan its AccountBalanceService timer/listener. Safe today (onDidDispose
    // tears the prior one down under retainContextWhenHidden), but mirrors the
    // configWatcher's guarded reassignment below so the invariant is explicit.
    this.messageHandler?.dispose();
    this.messageHandler = new MessageHandler(
      this.coreServices,
      (message) => webviewView.webview.postMessage(this.coreServices.savedReports?.sources.forSidebar(message) ?? message),
      this.platform,
      this.outputChannel,
      {
        ...this.uiActions,
        ...(this.audioFolder && {
          audio: {
            audioUrl: (fileName: string) => webviewView.webview.asWebviewUri(vscode.Uri.joinPath(this.audioFolder!, fileName)).toString(),
            remote: vscode.env.remoteName !== undefined
          }
        })
      }
    );

    // Config-change watcher lives in the shell (keeps MessageHandler vscode-free).
    // Forward changes inward as a vscode-free `affects(section)` predicate.
    this.configWatcher?.dispose();
    this.configWatcher = vscode.workspace.onDidChangeConfiguration(event => {
      this.messageHandler?.handleConfigurationChange(section => event.affectsConfiguration(section));
    });

    // Set up message listener
    webviewView.webview.onDidReceiveMessage(
      message => {
        if (this.view !== webviewView) { return; }
        // The sidebar requests its initial models after installing the App message router.
        if (message?.type === MessageType.REQUEST_MODEL_DATA) {
          this.sidebarReady = true;
          this.flushSelection();
        }
        return this.messageHandler?.handleMessage(message);
      },
      undefined,
      []
    );

    // When the view becomes visible again, replay any cached results that may have arrived while hidden
    webviewView.onDidChangeVisibility(() => {
      if (this.view === webviewView && webviewView.visible) {
        this.flushSelection();
        this.messageHandler?.flushCachedResults?.();
      }
    });

    webviewView.onDidDispose(() => {
      if (this.view !== webviewView) { return; }
      this.view = undefined;
      this.sidebarReady = false;
      this.delivering = undefined;
      this.configWatcher?.dispose();
      this.configWatcher = undefined;
      this.messageHandler?.dispose();
      this.messageHandler = undefined;
    });
    webviewView.webview.html = getWebviewHtml(webviewView.webview, this.extensionUri, 'sidebar');
  }

  /**
   * Send selected text from editor to webview
   */
  public sendSelectionToWebview(payload: SelectionUpdatedMessage['payload']): void {
    this.pendingSelection = {
      type: MessageType.SELECTION_UPDATED, source: 'extension.provider', payload, timestamp: Date.now()
    };
    this.flushSelection();
  }

  private flushSelection(): void {
    const view = this.view;
    const selection = this.pendingSelection;
    if (!view?.visible || !this.sidebarReady || !selection || this.delivering) { return; }
    this.delivering = selection;
    const settle = (sent: boolean) => {
      if (this.view !== view || this.delivering !== selection) { return; }
      this.delivering = undefined;
      if (this.pendingSelection !== selection) {
        this.flushSelection();
      } else if (sent) {
        this.pendingSelection = undefined;
      }
      // Hidden or disposed during posting: the next visible, mounted view retries the selection.
    };
    const outgoing = this.coreServices.savedReports?.sources.forSidebar(selection) ?? selection;
    void view.webview.postMessage(outgoing).then(settle, () => settle(false));
  }

  /**
   * Open the settings overlay in the webview
   */
  public openSettings(): void {
    if (this.view) {
      const message: OpenSettingsToggleMessage = {
        type: MessageType.OPEN_SETTINGS_TOGGLE,
        source: 'extension.provider',
        payload: {},
        timestamp: Date.now()
      };
      this.view.webview.postMessage(message);
    }
  }

}
