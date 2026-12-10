/**
 * useFullTabChrome — the generic state behind a full editor tab's frame
 * (ADR 2026-10-19 D2, Lightbox Slice 1).
 *
 * Every full-tab root (the Workshop today, the Lightbox next) shows the same
 * header status cluster and the same provider-paused banner. This hook owns
 * the state those pieces render from, which the Workshop used to compute
 * inline: model settings (the assistant-scope model chip), token tracking
 * (the processed chip), the OpenRouter balance, and whether an API key is
 * saved. It also issues the frame's two mount requests (model data and API-key
 * status) and owns the settings opener behind the banner's "Add API key".
 *
 * Messages this hook posts carry the caller's envelope `source`, so each tab
 * is traceable as itself (`webview.workshop`, `webview.lightbox`). The
 * matching inbound routes live in {@link buildFullTabChromeRoutes}; a root
 * merges that fragment into its own route table rather than redeclaring them.
 *
 * It also owns the palette (`proseMinion.ui.theme`; ADR 2026-10-19 D2
 * addendum of 2026-12-10, #80): it asks for the settings on mount, takes the
 * theme from every SETTINGS_DATA, and stamps `data-pm-theme` on the frame
 * root (`#root`, beside the host's `data-pm-frame`), so the full-tab tokens
 * follow the VS Code theme or pin warm-dark, live, with no reload.
 */
import * as React from 'react';
import { MessageType } from '@messages';
import type { ApiKeyStatusMessage, SettingsDataMessage } from '@messages';
import { PM_FRAME_ATTR, PM_FRAME_FULLTAB } from '@shared/types/surface';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import type { MessageHandlerMap } from '@hooks/useMessageRouter';
import { UseAccountBalanceReturn, useAccountBalance } from '@hooks/domain/useAccountBalance';
import {
  ModelsSettingsPersistence,
  UseModelsSettingsReturn,
  useModelsSettings
} from '@hooks/domain/useModelsSettings';
import {
  ThemeSettingsPersistence,
  UseThemeSettingsReturn,
  themeStamp,
  useThemeSettings
} from '@hooks/domain/useThemeSettings';
import {
  TokenTrackingPersistence,
  UseTokenTrackingReturn,
  useTokenTracking
} from '@hooks/domain/useTokenTracking';

/** The webview half of `MessageSource`: which tab a posted envelope came from. */
export type FullTabEnvelopeSource = `webview.${string}`;

export interface UseFullTabChromeArgs {
  source: FullTabEnvelopeSource;
}

export interface FullTabChromeState {
  /** Assistant-scope model chip; also the widget model the Workshop reads. */
  modelsSettings: UseModelsSettingsReturn;
  /** Processed chip and the "last request" line of the balance title. */
  tokenTracking: UseTokenTrackingReturn;
  /** OpenRouter balance chip. */
  accountBalance: UseAccountBalanceReturn;
  /** `null` until the host answers REQUEST_API_KEY. */
  hasSavedKey: boolean | null;
  /** True only once the host has said no key is saved: show the paused banner. */
  providerPaused: boolean;
  /** The palette every surface reads; each tab's header toggle writes it. */
  themeSettings: UseThemeSettingsReturn;
}

export interface FullTabChromeActions {
  handleApiKeyStatus: (message: ApiKeyStatusMessage) => void;
  /** A key self-healed host-side (CLEAR_TRANSIENT_API_KEY_WARNING). */
  handleApiKeyConfigured: () => void;
  /** Opens the existing settings overlay at the API key (OPEN_ASSISTANT_SETTINGS). */
  openAssistantSettings: () => void;
}

/**
 * Exactly what the Workshop persisted for these hooks before the extraction,
 * under the same keys, so a restored webview reads back unchanged state.
 * Balances are deliberately absent: `AccountBalancePersistence` is empty
 * because a persisted credit figure could only be stale (and intersecting its
 * `Record<string, never>` would erase every other key's type).
 */
export type FullTabChromePersistence =
  ModelsSettingsPersistence & TokenTrackingPersistence & ThemeSettingsPersistence;

export type UseFullTabChromeReturn = FullTabChromeState & FullTabChromeActions & {
  persistedState: FullTabChromePersistence;
};

/** The narrow handler set the route fragment binds; a test can supply just this. */
export interface FullTabChromeRouteDeps {
  modelsSettings: Pick<UseModelsSettingsReturn, 'handleModelData' | 'handleSettingsData'>;
  tokenTracking: Pick<UseTokenTrackingReturn, 'handleTokenUsageUpdate'>;
  accountBalance: Pick<UseAccountBalanceReturn, 'handleAccountBalanceData'>;
  handleApiKeyStatus: FullTabChromeActions['handleApiKeyStatus'];
  handleApiKeyConfigured: FullTabChromeActions['handleApiKeyConfigured'];
  themeSettings: Pick<UseThemeSettingsReturn, 'handleSettingsData'>;
}

/**
 * Inbound routes for the frame's generic messages. Roots spread this into
 * their own table; they do not declare these message types themselves.
 */
export function buildFullTabChromeRoutes(chrome: FullTabChromeRouteDeps): MessageHandlerMap {
  return {
    [MessageType.MODEL_DATA]: chrome.modelsSettings.handleModelData,
    [MessageType.SETTINGS_DATA]: (message: SettingsDataMessage) => {
      chrome.modelsSettings.handleSettingsData(message);
      chrome.themeSettings.handleSettingsData(message);
    },
    [MessageType.TOKEN_USAGE_UPDATE]: chrome.tokenTracking.handleTokenUsageUpdate,
    [MessageType.ACCOUNT_BALANCE_DATA]: chrome.accountBalance.handleAccountBalanceData,
    [MessageType.API_KEY_STATUS]: chrome.handleApiKeyStatus,
    [MessageType.CLEAR_TRANSIENT_API_KEY_WARNING]: chrome.handleApiKeyConfigured
  };
}

export function useFullTabChrome({ source }: UseFullTabChromeArgs): UseFullTabChromeReturn {
  const vscode = useVSCodeApi();
  const modelsSettings = useModelsSettings();
  const tokenTracking = useTokenTracking();
  const [hasSavedKey, setHasSavedKey] = React.useState<boolean | null>(null);
  const accountBalance = useAccountBalance({ apiKeyConfigured: hasSavedKey === true });
  const themeSettings = useThemeSettings(source);
  const stamp = themeStamp(themeSettings.settings.theme);

  const handleApiKeyStatus = React.useCallback((message: ApiKeyStatusMessage) => {
    setHasSavedKey(!!message.payload?.hasSavedKey);
  }, []);

  const handleApiKeyConfigured = React.useCallback(() => {
    setHasSavedKey(true);
  }, []);

  const openAssistantSettings = React.useCallback(() => {
    vscode.postMessage({
      type: MessageType.OPEN_ASSISTANT_SETTINGS,
      source,
      payload: {},
      timestamp: Date.now()
    });
  }, [source, vscode]);

  // Model options and selections are host truth; ask once on mount.
  React.useEffect(() => {
    modelsSettings.requestModelData();
  }, [modelsSettings.requestModelData]);

  // The paused banner and the balance refresh both wait on this answer.
  React.useEffect(() => {
    vscode.postMessage({
      type: MessageType.REQUEST_API_KEY,
      source,
      payload: {},
      timestamp: Date.now()
    });
  }, [source, vscode]);

  // The palette comes from the settings; ask once on mount. Later changes,
  // from any surface or the Settings UI, arrive as SETTINGS_DATA pushes.
  React.useEffect(() => {
    vscode.postMessage({
      type: MessageType.REQUEST_SETTINGS_DATA,
      source,
      payload: {},
      timestamp: Date.now()
    });
  }, [source, vscode]);

  // Stamp the frame root before paint, so a tab never draws a frame in the
  // other palette. The root is the host's, outside any component's markup.
  React.useLayoutEffect(() => {
    stampFullTabTheme(stamp);
  }, [stamp]);

  return {
    modelsSettings,
    tokenTracking,
    accountBalance,
    hasSavedKey,
    providerPaused: hasSavedKey === false,
    handleApiKeyStatus,
    handleApiKeyConfigured,
    openAssistantSettings,
    themeSettings,
    persistedState: {
      ...modelsSettings.persistedState,
      ...tokenTracking.persistedState,
      ...themeSettings.persistedState,
      ...accountBalance.persistedState
    }
  };
}

/** The attribute the full-tab tokens read beside `data-pm-frame`. */
export const PM_THEME_ATTR = 'data-pm-theme';

/**
 * Sets `data-pm-theme` on every full-tab frame root in the document (there
 * is one: `#root`). No root, as in a component test, is no work.
 */
export function stampFullTabTheme(stamp: ReturnType<typeof themeStamp>): void {
  if (typeof document === 'undefined') return;
  document
    .querySelectorAll(`[${PM_FRAME_ATTR}="${PM_FRAME_FULLTAB}"]`)
    .forEach((root) => root.setAttribute(PM_THEME_ATTR, stamp));
}
