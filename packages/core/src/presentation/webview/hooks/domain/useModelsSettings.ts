import React from 'react';
import { MessageType, ModelScope, ModelOption } from '@shared/types';
import {
  SettingsDataMessage,
  ModelDataMessage,
  ClaudeCacheTtl,
  coerceClaudeCacheTtl,
  FollowingModelScope,
  MODEL_SCOPE_FOLLOWS,
  isFollowingModelScope
} from '@messages';
import { useVSCodeApi } from '../useVSCodeApi';
import { usePersistedState } from '../usePersistence';
import { CATEGORY_MODELS } from '@providers/OpenRouterModels';
import { DEFAULT_MODEL_SELECTIONS } from '@shared/constants/defaultModelSelections';

/**
 * Models Settings
 * AI model configuration and agent behavior, including Claude cache duration.
 * Syncs with package.json proseMinion.* settings
 */
export interface ModelsSettings {
  // Model Selections (5 settings)
  assistantModel: string;          // Model for prose/dialogue analysis
  dictionaryModel: string;         // Model for dictionary lookups
  contextModel: string;            // Model for context generation
  categoryModel: string;           // Model for category search
  widgetModel: string;             // Model for Conversation Widget generation

  // Agent Behavior
  includeCraftGuides: boolean;     // Include craft guides in prompts (default: true)
  temperature: number;             // Sampling temperature 0-2 (default: 0.7)
  maxTokens: number;               // Max tokens per request (default: 10000)
  claudeCacheTtl: ClaudeCacheTtl;
  applyContextWindowTrimming: boolean;  // Apply context window trimming (default: true)
}

export interface ModelsSettingsState {
  settings: ModelsSettings;
  modelOptions: ModelOption[];                          // Available models (full list)
  categoryModelOptions: ModelOption[];                  // Category models (curated list)
  categoryOptionsReady: boolean;                        // True once live category options have arrived
  modelSelections: Partial<Record<ModelScope, string>>; // Current selections by scope
  /** Latest host-confirmed Listen model used to price its next reading. */
  confirmedCadenceModel?: string;
  /**
   * Following scopes with no model of their own (Lightbox Slice 4L): each
   * one's `modelSelections` entry is the model of the scope it follows.
   */
  followingModelScopes: FollowingModelScope[];
}

export interface ModelsSettingsActions {
  updateSetting: (key: keyof ModelsSettings, value: any) => void;
  setModelSelection: (scope: ModelScope, modelId: string) => void;
  /** Give a following scope's own model up, so it follows again ("Same as Workshop"). */
  followModelSelection: (scope: FollowingModelScope) => void;
  requestModelData: (refresh?: boolean) => void;
  handleSettingsData: (message: SettingsDataMessage) => void;
  handleModelData: (message: ModelDataMessage) => void;
}

export interface ModelsSettingsPersistence {
  modelsSettings: ModelsSettings;
  modelSelections: Partial<Record<ModelScope, string>>;
  followingModelScopes: FollowingModelScope[];
}

export type UseModelsSettingsReturn =
  ModelsSettingsState &
  ModelsSettingsActions &
  { persistedState: ModelsSettingsPersistence };

/**
 * Models Settings Hook
 *
 * Manages all AI model configuration and agent behavior settings using the Domain Hooks pattern.
 * Handles both model selections (which model to use for each scope) and agent behavior
 * (temperature, max tokens, craft guides, etc.).
 *
 * Provides bidirectional sync with VSCode settings and webview persistence.
 *
 * Backend support: ConfigurationHandler.getAllSettings() (Sprint 02)
 * Config watcher: General settings watcher in MessageHandler
 *
 * @example
 * ```tsx
 * const modelsSettings = useModelsSettings();
 *
 * // Wire up message handlers in useMessageRouter
 * useMessageRouter({
 *   [MessageType.SETTINGS_DATA]: modelsSettings.handleSettingsData,
 *   [MessageType.MODEL_DATA]: modelsSettings.handleModelData,
 * });
 *
 * // Compose persistence into usePersistence
 * usePersistence({
 *   ...modelsSettings.persistedState,
 * });
 *
 * // Update a setting with optimistic update and backend sync
 * modelsSettings.updateSetting('temperature', 0.5);
 * modelsSettings.updateSetting('includeCraftGuides', false);
 * modelsSettings.updateSetting('maxTokens', 15000);
 *
 * // Change model for a specific scope
 * modelsSettings.setModelSelection('assistant', 'anthropic/claude-sonnet-4.5');
 * modelsSettings.setModelSelection('context', 'z-ai/glm-4.6');
 *
 * // Use in SettingsOverlay component
 * <SettingsOverlay
 *   modelOptions={modelsSettings.modelOptions}
 *   categoryModelOptions={modelsSettings.categoryModelOptions}
 *   settings={modelsSettings.settings}
 *   modelSelections={modelsSettings.modelSelections}
 *   onUpdateSetting={modelsSettings.updateSetting}
 *   onSetModelSelection={modelsSettings.setModelSelection}
 * />
 * ```
 *
 * @returns Settings state, actions, and persisted state
 */
export const useModelsSettings = (): UseModelsSettingsReturn => {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<{
    // Support both legacy and standardized persisted keys
    modelsSettings?: ModelsSettings;
    modelSelections?: Partial<Record<ModelScope, string>>;
    followingModelScopes?: unknown;
  }>();

  const defaults: ModelsSettings = {
    // Model Selections
    assistantModel: DEFAULT_MODEL_SELECTIONS.assistant,
    dictionaryModel: DEFAULT_MODEL_SELECTIONS.dictionary,
    contextModel: DEFAULT_MODEL_SELECTIONS.context,
    categoryModel: DEFAULT_MODEL_SELECTIONS.category,
    widgetModel: DEFAULT_MODEL_SELECTIONS.widget,

    // Agent Behavior
    includeCraftGuides: true,
    temperature: 0.7,
    maxTokens: 10000,
    claudeCacheTtl: '5m',
    applyContextWindowTrimming: true,
  };

  // Seed from persisted state
  const persistedSeed = persisted?.modelsSettings as ModelsSettings | undefined;

  const [settings, setSettings] = React.useState<ModelsSettings>({
    ...defaults,
    ...(persistedSeed ?? {}),
    claudeCacheTtl: coerceClaudeCacheTtl(persistedSeed?.claudeCacheTtl),
  });

  const [modelOptions, setModelOptions] = React.useState<ModelOption[]>([]);
  const [categoryModelOptions] = React.useState<ModelOption[]>(
    CATEGORY_MODELS.map(m => ({
      id: m.id,
      label: m.name,
      family: m.family,
      provider: m.id.split('/')[0],
      description: m.description,
    }))
  );
  const [liveCategoryModelOptions, setLiveCategoryModelOptions] = React.useState<ModelOption[]>([]);
  const [confirmedCadenceModel, setConfirmedCadenceModel] = React.useState<string>();
  const [modelSelections, setModelSelections] = React.useState<Partial<Record<ModelScope, string>>>(
    persisted?.modelSelections ?? {}
  );
  // Unset is the following scopes' default, so a first open follows until the host says otherwise.
  const [followingModelScopes, setFollowingModelScopes] = React.useState<FollowingModelScope[]>(() =>
    readFollowingScopes(persisted?.followingModelScopes) ?? defaultFollowingScopes()
  );

  // Handle SETTINGS_DATA messages and extract model/agent behavior settings
  const handleSettingsData = React.useCallback((message: SettingsDataMessage) => {
    if (message.type === MessageType.SETTINGS_DATA) {
      const { settings: settingsData } = message.payload;

      // Extract model and agent behavior settings from flat structure
      const modelsSettings: Partial<ModelsSettings> = {
        // Model Selections
        assistantModel: settingsData['assistantModel'] as string | undefined,
        dictionaryModel: settingsData['dictionaryModel'] as string | undefined,
        contextModel: settingsData['contextModel'] as string | undefined,
        categoryModel: settingsData['categoryModel'] as string | undefined,
        widgetModel: settingsData['widgetModel'] as string | undefined,

        // Agent Behavior
        includeCraftGuides: settingsData['includeCraftGuides'] as boolean | undefined,
        temperature: settingsData['temperature'] as number | undefined,
        maxTokens: settingsData['maxTokens'] as number | undefined,
        claudeCacheTtl: settingsData['claudeCacheTtl'] === undefined
          ? undefined : coerceClaudeCacheTtl(settingsData['claudeCacheTtl']),
        applyContextWindowTrimming: settingsData['applyContextWindowTrimming'] as boolean | undefined,
      };

      // Only update if we got valid data (check at least one setting is defined)
      if (
        modelsSettings.assistantModel !== undefined
        || modelsSettings.widgetModel !== undefined
        || modelsSettings.temperature !== undefined
        || modelsSettings.claudeCacheTtl !== undefined
      ) {
        setSettings(prev => ({
          ...prev,
          // Model Selections
          assistantModel: modelsSettings.assistantModel ?? prev.assistantModel,
          dictionaryModel: modelsSettings.dictionaryModel ?? prev.dictionaryModel,
          contextModel: modelsSettings.contextModel ?? prev.contextModel,
          categoryModel: modelsSettings.categoryModel ?? prev.categoryModel,
          widgetModel: modelsSettings.widgetModel ?? prev.widgetModel,
          // Agent Behavior
          includeCraftGuides: modelsSettings.includeCraftGuides ?? prev.includeCraftGuides,
          temperature: modelsSettings.temperature ?? prev.temperature,
          maxTokens: modelsSettings.maxTokens ?? prev.maxTokens,
          claudeCacheTtl: modelsSettings.claudeCacheTtl ?? prev.claudeCacheTtl,
          applyContextWindowTrimming: modelsSettings.applyContextWindowTrimming ?? prev.applyContextWindowTrimming,
        }));
      }
    }
  }, []);

  // Handle MODEL_DATA messages (model options and selections)
  const handleModelData = React.useCallback((message: ModelDataMessage) => {
    if (message.type === MessageType.MODEL_DATA) {
      const { options, selections } = message.payload;

      if (options) {
        setModelOptions(options);
      }

      if (message.payload.categoryOptions) {
        setLiveCategoryModelOptions(message.payload.categoryOptions);
      }

      if (selections) {
        if (typeof selections.cadence === 'string') {
          setConfirmedCadenceModel(selections.cadence);
        }
        setModelSelections(prev => {
          const next = {
            ...prev,
            ...(selections ?? {}),
          };
          return next;
        });
      }

      const following = readFollowingScopes(message.payload.following);
      if (following) {
        setFollowingModelScopes(following);
      }
    }
  }, []);

  const requestModelData = React.useCallback((refresh = false) => {
    vscode.postMessage({
      type: MessageType.REQUEST_MODEL_DATA,
      source: 'webview.hooks.useModelsSettings',
      payload: {
        refresh,
      },
      timestamp: Date.now()
    });
  }, [vscode]);

  // Update a specific setting (send to backend with optimistic update)
  const updateSetting = React.useCallback((key: keyof ModelsSettings, value: any) => {
    // Optimistically update local state immediately for responsive UI
    setSettings(prev => ({
      ...prev,
      [key]: value,
    }));

    // Send to backend
    vscode.postMessage({
      type: MessageType.UPDATE_SETTING,
      source: 'webview.hooks.useModelsSettings',
      payload: {
        key,  // No prefix - these are top-level settings
        value
      },
      timestamp: Date.now()
    });
  }, [vscode]);

  // Set model selection for a specific scope (special handler)
  const setModelSelection = React.useCallback((scope: ModelScope, modelId: string) => {
    // Optimistically update local state immediately
    setModelSelections(prev => ({
      ...prev,
      [scope]: modelId,
    }));
    if (isFollowingModelScope(scope)) {
      // A model picked for a following scope is its own from now on.
      setFollowingModelScopes(prev => prev.filter(following => following !== scope));
    }

    // Send to backend to persist
    vscode.postMessage({
      type: MessageType.SET_MODEL_SELECTION,
      source: 'webview.hooks.useModelsSettings',
      payload: {
        scope,
        modelId,
      },
      timestamp: Date.now(),
    });

    // Backend will send MODEL_DATA with the updated value after saving
  }, [vscode]);

  // Follow again: optimistically the followed scope's model, until the host confirms it.
  const followModelSelection = React.useCallback((scope: FollowingModelScope) => {
    setModelSelections(prev => ({
      ...prev,
      [scope]: prev[MODEL_SCOPE_FOLLOWS[scope]],
    }));
    setFollowingModelScopes(prev => (prev.includes(scope) ? prev : [...prev, scope]));
    vscode.postMessage({
      type: MessageType.SET_MODEL_SELECTION,
      source: 'webview.hooks.useModelsSettings',
      payload: {
        scope,
        modelId: null,
      },
      timestamp: Date.now(),
    });
  }, [vscode]);

  return {
    settings,
    modelOptions,
    categoryModelOptions: liveCategoryModelOptions.length > 0 ? liveCategoryModelOptions : categoryModelOptions,
    categoryOptionsReady: liveCategoryModelOptions.length > 0,
    confirmedCadenceModel,
    modelSelections,
    followingModelScopes,
    updateSetting,
    setModelSelection,
    followModelSelection,
    requestModelData,
    handleSettingsData,
    handleModelData,
    persistedState: {
      modelsSettings: settings,
      modelSelections,
      followingModelScopes,
    }
  };
};

function defaultFollowingScopes(): FollowingModelScope[] {
  return Object.keys(MODEL_SCOPE_FOLLOWS) as FollowingModelScope[];
}

/** A list of following scopes as a message or saved state holds it; undefined when it is not one. */
function readFollowingScopes(value: unknown): FollowingModelScope[] | undefined {
  return Array.isArray(value) ? [...new Set(value.filter(isFollowingModelScope))] : undefined;
}
