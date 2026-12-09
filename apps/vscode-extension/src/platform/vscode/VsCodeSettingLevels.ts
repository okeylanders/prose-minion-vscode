/**
 * VS Code's port for a renamed setting's migration (ADR 2026-11-05
 * amendment D8): each level's own values through `inspect`, and writes to
 * exactly one level (`ConfigurationTarget`, a folder's own scope).
 */
import * as vscode from 'vscode';
import type {
  RenamedSettingLevel,
  RenamedSettingLevelValues,
  RenamedSettingPort
} from '@app/application/settings/renamedSettingMigration';

export class VsCodeSettingLevels implements RenamedSettingPort {
  constructor(
    private readonly section: string,
    private readonly oldKey: string,
    private readonly newKey: string
  ) {}

  read(): RenamedSettingLevelValues[] {
    const config = vscode.workspace.getConfiguration(this.section);
    const oldValues = config.inspect(this.oldKey);
    const newValues = config.inspect(this.newKey);
    const levels: RenamedSettingLevelValues[] = [
      { level: { kind: 'user' }, oldValue: oldValues?.globalValue, newValue: newValues?.globalValue }
    ];
    if (vscode.workspace.workspaceFile !== undefined || (vscode.workspace.workspaceFolders?.length ?? 0) > 0) {
      levels.push({ level: { kind: 'workspace' }, oldValue: oldValues?.workspaceValue, newValue: newValues?.workspaceValue });
    }
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const scoped = vscode.workspace.getConfiguration(this.section, folder.uri);
      levels.push({
        level: { kind: 'workspace-folder', folder: folder.uri.toString() },
        oldValue: scoped.inspect(this.oldKey)?.workspaceFolderValue,
        newValue: scoped.inspect(this.newKey)?.workspaceFolderValue
      });
    }
    return levels;
  }

  write(level: RenamedSettingLevel, key: 'old' | 'new', value: unknown): PromiseLike<void> {
    const name = key === 'old' ? this.oldKey : this.newKey;
    switch (level.kind) {
      case 'user':
        return vscode.workspace.getConfiguration(this.section).update(name, value, vscode.ConfigurationTarget.Global);
      case 'workspace':
        return vscode.workspace.getConfiguration(this.section).update(name, value, vscode.ConfigurationTarget.Workspace);
      case 'workspace-folder':
        return vscode.workspace.getConfiguration(this.section, vscode.Uri.parse(level.folder))
          .update(name, value, vscode.ConfigurationTarget.WorkspaceFolder);
    }
  }
}
