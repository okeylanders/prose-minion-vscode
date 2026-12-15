/** The editor applies the seed once. Keep retrying a lost claim or answer by id until the host confirms (Tabs D8). */
import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType, type WorkshopBranchEditOfferedMessage, type WorkshopBranchEditSettledMessage } from '@messages';
import { useWorkshopSeedClaim } from './useWorkshopSeedClaim';

type Offer = WorkshopBranchEditOfferedMessage['payload'];

export function useWorkshopBranchEdit(receiver: string, revision: number, onError: (message: string) => void) {
  const claim = useWorkshopSeedClaim<string>('branch-edit', receiver);
  const [offer, setOffer] = React.useState<Offer>();
  const [applied, setApplied] = React.useState<string>();
  const reported = React.useRef<string>();
  const settled = React.useRef<string>();
  const vscode = useVSCodeApi();
  const live = offer?.roomRevision === revision && offer.receiver === receiver ? offer : undefined;
  const granted = live && claim.granted?.deliveryId === live.deliveryId;
  const delivered = granted && applied === live?.editId;
  const handleOffered = React.useCallback((message: WorkshopBranchEditOfferedMessage) => {
    const incoming = message.payload;
    if (incoming.receiver === receiver && incoming.roomRevision >= revision && incoming.editId !== settled.current) {
      setOffer(incoming);
    }
  }, [receiver, revision]);

  React.useEffect(() => {
    if (!live || granted) { return; }
    const send = () => claim.receive(live.deliveryId, live.editId);
    send();
    const timer = setInterval(send, 2000);
    return () => clearInterval(timer);
  }, [claim.receive, live, granted]);

  React.useEffect(() => {
    if (!delivered || !live) { return; }
    // Keep the local grant until the host confirms its receipt. No editor content travels back.
    const answer = () => vscode.postMessage({
      type: MessageType.WORKSHOP_SEED_ANSWER, source: 'webview.workshop.seed-delivery',
      payload: { kind: 'branch-edit', receiver, deliveryId: live.deliveryId, opened: true }, timestamp: Date.now()
    });
    answer();
    const timer = setInterval(answer, 2500);
    return () => clearInterval(timer);
  }, [live, delivered, receiver, vscode]);

  const handleSettled = React.useCallback(({ payload }: WorkshopBranchEditSettledMessage) => {
    if (!live || payload.receiver !== receiver || payload.deliveryId !== live.deliveryId ||
        payload.roomRevision !== revision || !delivered) { return; }
    if (payload.consumed) {
      settled.current = live.editId;
      setOffer(undefined);
    } else if (reported.current !== live.deliveryId) {
      reported.current = live.deliveryId;
      onError('The branch draft opened but its checkpoint could not be updated. Workshop will retry before sending.');
    }
  }, [delivered, live, receiver, revision, onError]);

  const busy = React.useCallback(() => {
    if (!live) { return; }
    claim.answer({ deliveryId: live.deliveryId, opened: false, reason: 'busy' });
    setOffer(undefined);
  }, [live, claim.answer]);

  const content = granted && !delivered ? live?.content : undefined;
  return {
    pending: !!live,
    composer: live && content?.kind === 'composer' ? { editId: live.editId, text: content.text, applied: setApplied } : undefined,
    widget: live && content?.kind === 'widget' ? { editId: live.editId, config: content.config, applied: setApplied, busy } : undefined,
    handleOffered, handleSettled, handleSeedClaimResult: claim.handleClaimResult, persistedState: {}
  };
}
