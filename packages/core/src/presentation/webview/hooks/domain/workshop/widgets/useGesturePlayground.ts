/** Webview domain hook for Gesture Playground's transient authoring workflow. */

import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { usePersistedState } from '@hooks/usePersistence';
import { createCancelRequestMessage } from '@shared/streamingCancelMessages';
import {
  createWorkshopWidgetActionRequestToken
} from '@hooks/domain/workshop/createWorkshopWidgetActionRequestToken';
import {
  reportWorkshopWidgetActionCorrelationIssue
} from '@hooks/domain/workshop/reportWorkshopWidgetActionCorrelationIssue';
import {
  MessageType,
  WorkshopGesturePlaygroundCommitPayload,
  WorkshopGesturePlaygroundGeneratePayload,
  WorkshopGesturePlaygroundGenerationProgressMessage,
  WorkshopGesturePlaygroundGenerationProgressPayload,
  WorkshopGesturePlaygroundMenuResultMessage,
  WorkshopGesturePlaygroundMenuResultPayload,
  WorkshopWidgetActionResultMessage,
  WorkshopWidgetActionResultPayload
} from '@messages';

export interface GesturePlaygroundState {
  writeDictionaryFirst: boolean;
  widgetMenuResult: WorkshopGesturePlaygroundMenuResultPayload | null;
  widgetGenerationProgress: WorkshopGesturePlaygroundGenerationProgressPayload | null;
  widgetActionResult: WorkshopWidgetActionResultPayload | null;
}

export interface GesturePlaygroundActions {
  setWriteDictionaryFirst: (enabled: boolean) => void;
  generateWidgetMenu: (payload: WorkshopGesturePlaygroundGeneratePayload) => void;
  cancelWidgetGenerate: (requestId: string) => void;
  commitWidget: (payload: Omit<WorkshopGesturePlaygroundCommitPayload, 'requestToken'>) => void;
  handleWidgetMenuResult: (message: WorkshopGesturePlaygroundMenuResultMessage) => void;
  handleWidgetGenerationProgress: (
    message: WorkshopGesturePlaygroundGenerationProgressMessage
  ) => void;
  handleWidgetActionResult: (message: WorkshopWidgetActionResultMessage) => void;
  consumeWidgetActionResult: () => void;
}

export interface GesturePlaygroundPersistence {
  writeDictionaryFirst: boolean;
}

export type UseGesturePlaygroundReturn = GesturePlaygroundState &
  GesturePlaygroundActions & {
    persistedState: GesturePlaygroundPersistence;
  };

export function useGesturePlayground(): UseGesturePlaygroundReturn {
  const vscode = useVSCodeApi();
  const persisted = usePersistedState<Partial<GesturePlaygroundPersistence>>();
  const [writeDictionaryFirst, setWriteDictionaryFirst] = React.useState(persisted?.writeDictionaryFirst !== false);
  const latestCommitRequestTokenRef = React.useRef<string>();
  const [widgetMenuResult, setWidgetMenuResult] =
    React.useState<WorkshopGesturePlaygroundMenuResultPayload | null>(null);
  const [widgetGenerationProgress, setWidgetGenerationProgress] =
    React.useState<WorkshopGesturePlaygroundGenerationProgressPayload | null>(null);
  const [widgetActionResult, setWidgetActionResult] =
    React.useState<WorkshopWidgetActionResultPayload | null>(null);

  const post = React.useCallback((type: MessageType, payload: unknown) => {
    vscode.postMessage({
      type,
      source: 'webview.workshop',
      payload,
      timestamp: Date.now()
    });
  }, [vscode]);

  const generateWidgetMenu = React.useCallback((payload: WorkshopGesturePlaygroundGeneratePayload) => {
    setWidgetMenuResult(null);
    setWidgetGenerationProgress(null);
    post(MessageType.WORKSHOP_GESTURE_PLAYGROUND_GENERATE, payload);
  }, [post]);

  const cancelWidgetGenerate = React.useCallback((requestId: string) => {
    vscode.postMessage(
      createCancelRequestMessage(
        'workshop-gesture-playground',
        requestId,
        'webview.workshop.gesture-playground'
      )
    );
  }, [vscode]);

  const commitWidget = React.useCallback((
    payload: Omit<WorkshopGesturePlaygroundCommitPayload, 'requestToken'>
  ) => {
    const requestToken = createWorkshopWidgetActionRequestToken('commit');
    latestCommitRequestTokenRef.current = requestToken;
    setWidgetActionResult(null);
    post(MessageType.WORKSHOP_COMMIT_WIDGET, { ...payload, requestToken });
  }, [post]);

  const handleWidgetMenuResult = React.useCallback(
    (message: WorkshopGesturePlaygroundMenuResultMessage) => {
      setWidgetMenuResult(message.payload);
      setWidgetGenerationProgress((current) =>
        current?.token === message.payload.token ? null : current
      );
    },
    []
  );

  const handleWidgetGenerationProgress = React.useCallback(
    (message: WorkshopGesturePlaygroundGenerationProgressMessage) => {
      setWidgetGenerationProgress(message.payload);
    },
    []
  );

  const handleWidgetActionResult = React.useCallback(
    (message: WorkshopWidgetActionResultMessage) => {
      const requestToken = message.payload.requestToken;
      const widgetId: string = message.payload.widgetId;
      if (message.payload.action !== 'commit') {
        return;
      }
      const expectedToken = latestCommitRequestTokenRef.current;
      if (widgetId !== 'gesture-playground') {
        if (requestToken === expectedToken) {
          reportWorkshopWidgetActionCorrelationIssue(
            'useGesturePlayground',
            message,
            'expected widget gesture-playground'
          );
        }
        return;
      }
      if (requestToken !== expectedToken) {
        reportWorkshopWidgetActionCorrelationIssue(
          'useGesturePlayground',
          message,
          'no current commit request owns this token'
        );
        return;
      }
      latestCommitRequestTokenRef.current = undefined;
      setWidgetActionResult(message.payload);
    },
    []
  );

  const consumeWidgetActionResult = React.useCallback(
    () => setWidgetActionResult(null),
    []
  );

  return {
    writeDictionaryFirst,
    setWriteDictionaryFirst,
    widgetMenuResult,
    widgetGenerationProgress,
    widgetActionResult,
    generateWidgetMenu,
    cancelWidgetGenerate,
    commitWidget,
    handleWidgetMenuResult,
    handleWidgetGenerationProgress,
    handleWidgetActionResult,
    consumeWidgetActionResult,
    persistedState: { writeDictionaryFirst }
  };
}
