import * as vscode from 'vscode';
import type { WorkshopUiActions } from '@prose-minion/core';

/** What a view with a player may load, and the address of a kept file in it (ADR 2026-12-29 D7). */
export function webviewAudioRoots(extensionUri: vscode.Uri, audioFolder: vscode.Uri | undefined): vscode.Uri[] {
  return audioFolder ? [extensionUri, audioFolder] : [extensionUri];
}

export function webviewAudio(webview: vscode.Webview, audioFolder: vscode.Uri | undefined): Pick<WorkshopUiActions, 'audio'> {
  return audioFolder ? { audio: {
    audioUrl: fileName => webview.asWebviewUri(vscode.Uri.joinPath(audioFolder, fileName)).toString(),
    remote: vscode.env.remoteName !== undefined
  } } : {};
}
