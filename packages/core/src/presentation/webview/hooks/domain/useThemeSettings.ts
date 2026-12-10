import React from 'react';
import { MessageType } from '@shared/types';
import { SettingsDataMessage } from '@messages';
import { useVSCodeApi } from '../useVSCodeApi';
import { usePersistedState } from '../usePersistence';

/**
 * The palette preference every surface reads (UI-only; ADR 2026-10-19 D2
 * addendum of 2026-12-10, #80): `proseMinion.ui.theme`.
 *
 * 'follow-vscode' (default) re-anchors the surface ramp on the active VS Code
 * theme ([data-pm-theme="follow"]: on .app-container in the sidebar, on #root
 * in a full tab); 'warm-dark' pins Prose Minion's brand palette.
 *
 * Mirrors useTokensSettings: seeds from webview persistence, syncs via
 * SETTINGS_DATA (key 'ui.theme'), and writes back through UPDATE_SETTING
 * (the 'ui.' prefix is already an allowed update key in ConfigurationHandler).
 * The sidebar and each full tab hold their own copy; the settings watcher
 * pushes a change to every one of them.
 */
export type ProseMinionTheme = 'warm-dark' | 'follow-vscode';

/** The value a root's `data-pm-theme` stamp takes for a preference. */
export type ProseMinionThemeStamp = 'follow' | 'warm-dark';

export const THEME_SETTING_KEY = 'ui.theme';

export interface ThemeSettings {
  theme: ProseMinionTheme;
}

export interface ThemeSettingsState {
  settings: ThemeSettings;
  /** True when the surface follows the active VS Code theme. */
  following: boolean;
}

export interface ThemeSettingsActions {
  updateSetting: (key: keyof ThemeSettings, value: ProseMinionTheme) => void;
  /** The header toggle's one action: follow VS Code, or pin warm-dark. */
  setFollowing: (following: boolean) => void;
  handleSettingsData: (message: SettingsDataMessage) => void;
}

export interface ThemeSettingsPersistence {
  themeSettings: ThemeSettings;
}

export type UseThemeSettingsReturn =
  ThemeSettingsState &
  ThemeSettingsActions &
  { persistedState: ThemeSettingsPersistence };

export const isProseMinionTheme = (value: unknown): value is ProseMinionTheme =>
  value === 'warm-dark' || value === 'follow-vscode';

export const themeStamp = (theme: ProseMinionTheme): ProseMinionThemeStamp =>
  theme === 'follow-vscode' ? 'follow' : 'warm-dark';

const DEFAULT_THEME: ProseMinionTheme = 'follow-vscode';

export const useThemeSettings = (
  source: `webview.${string}` = 'webview.hooks.useThemeSettings'
): UseThemeSettingsReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<{ themeSettings?: Partial<ThemeSettings> }>();

  // Read only the current key: a state saved before the rename carries
  // `sidebarTheme`, which is ignored (alpha, no shim).
  const [settings, setSettings] = React.useState<ThemeSettings>(() => {
    const saved = persisted?.themeSettings?.theme;
    return { theme: isProseMinionTheme(saved) ? saved : DEFAULT_THEME };
  });

  // Handle SETTINGS_DATA messages (authoritative value from config)
  const handleSettingsData = React.useCallback((message: SettingsDataMessage) => {
    if (message.type === MessageType.SETTINGS_DATA) {
      const value = message.payload.settings[THEME_SETTING_KEY];
      if (isProseMinionTheme(value)) {
        setSettings(prev => (prev.theme === value ? prev : { ...prev, theme: value }));
      }
    }
  }, []);

  // Optimistically update local state, then persist to config (key 'ui.<key>')
  const updateSetting = React.useCallback((key: keyof ThemeSettings, value: ProseMinionTheme) => {
    setSettings(prev => ({ ...prev, [key]: value }));

    vscode.postMessage({
      type: MessageType.UPDATE_SETTING,
      source,
      payload: {
        key: `ui.${key}`,
        value
      },
      timestamp: Date.now()
    });
  }, [source, vscode]);

  const setFollowing = React.useCallback((following: boolean) => {
    updateSetting('theme', following ? 'follow-vscode' : 'warm-dark');
  }, [updateSetting]);

  return {
    settings,
    following: settings.theme === 'follow-vscode',
    updateSetting,
    setFollowing,
    handleSettingsData,
    persistedState: { themeSettings: settings }
  };
};
