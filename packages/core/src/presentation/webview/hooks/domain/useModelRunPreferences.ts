import * as React from 'react';
import { MessageType, type ModelRunPreferences, type ModelRunPreferencesMessage, type ModelScope, type RequestModelRunPreferencesMessage, type SetModelRunPreferencesMessage } from '@messages';
import { useMessageRouter } from '@hooks/useMessageRouter';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

type PreferenceResult = ModelRunPreferencesMessage['payload'];

/** Mounted for the selected card. The scope/model key drops pending UI work on a card change. */
export function useModelRunPreferences(scope: ModelScope, modelId: string) {
  const vscode = useVSCodeApi();
  const requestPrefix = React.useId();
  const sequence = React.useRef(0);
  const pending = React.useRef<{ id: string; before?: ModelRunPreferences }>();
  const [result, setResult] = React.useState<PreferenceResult>();
  const [preview, setPreview] = React.useState<ModelRunPreferences>();
  const [change, setChange] = React.useState<ModelRunPreferences>();
  const request = React.useCallback((preferences?: ModelRunPreferences, before?: ModelRunPreferences) => {
    const requestId = `model-options-${requestPrefix}-${++sequence.current}`;
    pending.current = { id: requestId, before };
    const envelope = { source: 'webview.modelRunPreferences' as const, timestamp: Date.now() };
    const model = { requestId, scope, modelId };
    if (preferences) {
      const message: SetModelRunPreferencesMessage = {
        ...envelope, type: MessageType.SET_MODEL_RUN_PREFERENCES, payload: { ...model, preferences }
      };
      vscode.postMessage(message);
    } else {
      const message: RequestModelRunPreferencesMessage = {
        ...envelope, type: MessageType.REQUEST_MODEL_RUN_PREFERENCES, payload: model
      };
      vscode.postMessage(message);
    }
  }, [modelId, requestPrefix, scope, vscode]);

  const receive = (message: ModelRunPreferencesMessage) => {
    const answer = message.payload;
    if (answer.requestId !== pending.current?.id || answer.scope !== scope || answer.modelId !== modelId) {
      return;
    }
    const before = pending.current.before;
    pending.current = undefined;
    setResult(answer);
    setPreview(undefined);
    if (before && answer.status === 'ready') {
      const { serviceTier, reasoningEffort } = answer.effective;
      setChange({
        serviceTier: serviceTier !== before.serviceTier ? serviceTier : undefined,
        reasoningEffort: reasoningEffort !== before.reasoningEffort ? reasoningEffort : undefined
      });
    }
  };
  useMessageRouter({ [MessageType.MODEL_RUN_PREFERENCES]: receive });

  const retry = React.useCallback(() => {
    setResult(undefined);
    request();
  }, [request]);
  React.useEffect(retry, [retry]);

  const choose = (preferences: ModelRunPreferences) => {
    if (result?.status !== 'ready') {
      return;
    }
    setPreview(current => ({ ...result.effective, ...current, ...preferences }));
    setChange(undefined);
    const before = pending.current?.before ?? result.effective;
    request(preferences, before);
  };

  return { result, effective: preview ?? result?.effective, change, retry, choose };
}
