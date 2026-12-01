import * as vscode from 'vscode';

/** Read the project's own map on every scan. An effective configuration read merges in user-level names. */
export function readWorkspaceCadencePronunciations(): unknown {
  return vscode.workspace.getConfiguration('proseMinion').inspect<unknown>('cadence.pronunciations')?.workspaceValue;
}
