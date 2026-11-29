import type { SettingsStore } from '@/platform';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { MessageRouter } from '@handlers/MessageRouter';
import {
  MessageType, isModelScope, type ModelRunPreferencesPayload, type RequestModelRunPreferencesMessage,
  type SetModelRunPreferencesMessage
} from '@messages';
import { ensureModelRunCapabilities } from '@providers/ModelRunCapabilities';
import { effectiveScopedModelRunPreferences, readModelRunPreferences, writeModelRunPreferences } from '@orchestration/ModelRunPreferences';

/** The model selected in this picker has its own correlated public endpoint lookup. */
export class ModelRunPreferencesRoute {
  constructor(
    private readonly settings: SettingsStore,
    private readonly postMessage: MessageTransport,
    private readonly hasWorkshopConversation?: () => boolean
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.REQUEST_MODEL_RUN_PREFERENCES, this.handle.bind(this));
    router.register(MessageType.SET_MODEL_RUN_PREFERENCES, this.handle.bind(this));
  }

  async handle(message: RequestModelRunPreferencesMessage | SetModelRunPreferencesMessage): Promise<void> {
    const { requestId, modelId, scope } = message.payload ?? {};
    if (!isModelScope(scope) || typeof requestId !== 'string' || !requestId || typeof modelId !== 'string' || !modelId.trim()) return;
    const capabilities = await ensureModelRunCapabilities(modelId, message.type === MessageType.REQUEST_MODEL_RUN_PREFERENCES);
    let status: ModelRunPreferencesPayload['status'] = capabilities ? 'ready' : 'unavailable';
    if (capabilities && message.type === MessageType.SET_MODEL_RUN_PREFERENCES) {
      try {
        if (!await writeModelRunPreferences(this.settings, scope, modelId, message.payload.preferences, capabilities)) status = 'stale';
      } catch {
        status = 'unavailable';
      }
    }
    const preferences = readModelRunPreferences(this.settings, scope, modelId);
    await this.postMessage({
      type: MessageType.MODEL_RUN_PREFERENCES, source: 'extension.configuration', timestamp: Date.now(),
      payload: {
        requestId, scope, modelId, status, preferences, capabilities,
        effective: effectiveScopedModelRunPreferences(scope, modelId, preferences, capabilities),
        ...(scope === 'assistant' && { hasWorkshopConversation: this.hasWorkshopConversation?.() ?? false })
      }
    });
  }
}
