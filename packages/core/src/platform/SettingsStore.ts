/**
 * SettingsStore - platform port for configuration read/write (ADR 2026-06-16).
 *
 * A `vscode`-free interface so the settings layer can be reused across runtimes:
 *   - VS Code adapter  = `VsCodeSettingsStore`, wrapping
 *     `vscode.workspace.getConfiguration` (see `src/platform/vscode/`).
 *   - Desktop adapter  = an app-owned settings store (JSON under Application
 *     Support) conforming to this shape.
 *
 * `section` is a method parameter (Prose Minion reads 'proseMinion'); each `get`
 * reads a FRESH snapshot (the adapter calls `getConfiguration(section)` per
 * call). The explicit workspace methods access the single workspace-wide
 * value without merging in the user or individual folder settings.
 */

/**
 * Where a setting's value comes from: the most specific level holding one
 * (ADR 2026-11-19 D25).
 */
export type SettingsLevel = 'default' | 'user' | 'workspace' | 'workspace-folder';

export interface SettingsStore {
  get<T>(section: string, key: string): T | undefined;
  get<T>(section: string, key: string, defaultValue: T): T;
  /** Persists at the global/user level. */
  update(section: string, key: string, value: unknown): PromiseLike<void>;
  /** The active host profile's user value before workspace overrides, when exposed by the host. */
  getUserValue?<T>(section: string, key: string): T | undefined;
  getWorkspaceValue<T>(section: string, key: string): T | undefined;
  updateWorkspace(section: string, key: string, value: unknown): PromiseLike<void>;
  /**
   * The most specific level holding a value for `key` (ADR 2026-11-19 D25),
   * so a caller can tell a user-level write would not change what this
   * window reads.
   */
  levelOf(section: string, key: string): SettingsLevel;
}
