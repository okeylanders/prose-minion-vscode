/** Tabs D9. A new offer always requires a new confirmation, even for the same room. */
import * as React from 'react';
import {
  MessageType,
  type WorkshopPrimaryRollingRecoveryResultMessage,
  type WorkshopRecoverPrimaryRollingMessage,
  type WorkshopSessionSaveStatusMessage
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useMessageRouter } from '@hooks/useMessageRouter';

type Offer = WorkshopSessionSaveStatusMessage['payload']['rollingRecovery'];

export interface WorkshopPrimaryRollingRecoveryState {
  confirming: Offer;
  pending: boolean;
}

export interface WorkshopPrimaryRollingRecoveryActions {
  ask(): void;
  confirm(): void;
  cancel(): void;
  handleResult(message: WorkshopPrimaryRollingRecoveryResultMessage): void;
}

export interface WorkshopPrimaryRollingRecoveryPersistence {
  // The offer, request and confirmation end with the panel.
}

export type UseWorkshopPrimaryRollingRecoveryReturn =
  WorkshopPrimaryRollingRecoveryState & WorkshopPrimaryRollingRecoveryActions &
  { persistedState: WorkshopPrimaryRollingRecoveryPersistence };

export function useWorkshopPrimaryRollingRecovery(
  offer: Offer,
  settled: (result: WorkshopPrimaryRollingRecoveryResultMessage['payload']) => void
): UseWorkshopPrimaryRollingRecoveryReturn {
  const vscode = useVSCodeApi();
  const [opened, setOpened] = React.useState<Offer>();
  const [pending, setPending] = React.useState(false);
  const request = React.useRef<string>();
  const confirming = offer && offer.offerId === opened?.offerId ? opened : undefined;
  const confirm = () => {
    if (!confirming || request.current) { return; }
    const { offerId, roomRevision } = confirming;
    const requestId = `rolling-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    request.current = requestId;
    setPending(true);
    setOpened(undefined);
    const message: WorkshopRecoverPrimaryRollingMessage = {
      type: MessageType.WORKSHOP_RECOVER_PRIMARY_ROLLING,
      source: 'webview.workshop.sessionRecovery',
      payload: { requestId, offerId, roomRevision },
      timestamp: Date.now()
    };
    vscode.postMessage(message);
  };
  const handleResult = React.useCallback(({ payload }: WorkshopPrimaryRollingRecoveryResultMessage) => {
    if (!request.current || payload?.requestId !== request.current) { return; }
    request.current = undefined;
    setPending(false);
    settled(payload);
  }, [settled]);
  useMessageRouter({ [MessageType.WORKSHOP_PRIMARY_ROLLING_RECOVERY_RESULT]: handleResult });
  return { confirming, pending, ask: () => setOpened(offer), confirm, cancel: () => setOpened(undefined), handleResult, persistedState: {} };
}
