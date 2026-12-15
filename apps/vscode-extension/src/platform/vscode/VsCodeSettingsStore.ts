/**
 * VsCodeSettingsStore - VS Code adapter for the `SettingsStore` port.
 *
 * Convention (ADR 2026-06-16):
 *   - Ports live in `src/platform/*.ts` (vscode-free → future `packages/core`).
 *   - Their VS Code adapters live in `src/platform/vscode/*.ts` (import vscode →
 *     future `apps/vscode-extension`).
 *
 * Delegates to `vscode.workspace.getConfiguration(section)`, called fresh on each
 * method. A workspace update goes to the workspace configuration shared by all roots.
 */
import * as vscode from 'vscode';
import type { SettingsLevel, SettingsStore } from '@prose-minion/core';

export class VsCodeSettingsStore implements SettingsStore {
  get<T>(section: string, key: string): T | undefined;
  get<T>(section: string, key: string, defaultValue: T): T;
  get<T>(section: string, key: string, defaultValue?: T): T | undefined {
    const config = vscode.workspace.getConfiguration(section);
    return defaultValue === undefined ? config.get<T>(key) : config.get<T>(key, defaultValue);
  }

  update(section: string, key: string, value: unknown): PromiseLike<void> {
    return Promise.resolve(
      vscode.workspace.getConfiguration(section).update(key, value, vscode.ConfigurationTarget.Global)
    );
  }

  levelOf(section: string, key: string): SettingsLevel {
    const inspected = vscode.workspace.getConfiguration(section).inspect(key);
    if (inspected?.workspaceFolderValue !== undefined) {
      return 'workspace-folder';
    }
    if (inspected?.workspaceValue !== undefined) {
      return 'workspace';
    }
    if (inspected?.globalValue !== undefined) {
      return 'user';
    }
    return 'default';
  }

  getUserValue<T>(section: string, key: string): T | undefined {
    return vscode.workspace.getConfiguration(section).inspect<T>(key)?.globalValue;
  }

  getWorkspaceValue<T>(section: string, key: string): T | undefined {
    return vscode.workspace.getConfiguration(section).inspect<T>(key)?.workspaceValue;
  }

  updateWorkspace(section: string, key: string, value: unknown): PromiseLike<void> {
    return vscode.workspace.getConfiguration(section).update(key, value, vscode.ConfigurationTarget.Workspace);
  }
}
