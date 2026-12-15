/** The host owns the card and its receipt. Prices, pending presses and progress last only for this room. */
import * as React from 'react';
import { useMessageRouter } from '@hooks/useMessageRouter';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import {
  MessageType, type WorkshopReportBatchAnswer, type WorkshopReportBatchExtensionMessage,
  type WorkshopReportBatchPrice, type WorkshopReportBatchProgress
} from '@messages';

type Action = WorkshopReportBatchAnswer['action'];
interface State {
  readonly action?: Action;
  readonly requestId?: string;
  readonly estimate?: WorkshopReportBatchPrice;
  readonly progress?: WorkshopReportBatchProgress;
  readonly stopping?: string;
  readonly message?: string;
  readonly repriced?: boolean;
}

export interface WorkshopReportBatchControls {
  locked: boolean;
  cards: ReadonlyMap<string, State>;
  estimate(turnId: string): void;
  run(turnId: string): void;
  cancel(turnId: string): void;
  stop(turnId: string, runRequestId: string): void;
  persistedState: Record<string, never>;
}

export function pricedBatch(price?: WorkshopReportBatchPrice): price is WorkshopReportBatchPrice & { usd: number; planKey: string } {
  return !!price?.planKey && price.calls > 0 && price.usd !== undefined && Number.isFinite(price.usd) && price.usd >= 0;
}

const types = {
  estimate: MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE,
  run: MessageType.WORKSHOP_REPORT_BATCH_RUN,
  stop: MessageType.WORKSHOP_REPORT_BATCH_STOP,
  cancel: MessageType.WORKSHOP_REPORT_BATCH_CANCEL
};

export function useWorkshopReportBatch(
  { roomKey, roomRevision, locked }: { roomKey: string; roomRevision?: number; locked: boolean }
): WorkshopReportBatchControls {
  const port = useVSCodeApi();
  const room = React.useMemo(() => ({ roomKey, roomRevision, cards: new Map<string, State>() }), [roomKey, roomRevision]);
  const current = React.useRef(room);
  current.current = room;
  const busy = React.useRef(locked);
  busy.current = locked;
  const [version, refresh] = React.useReducer((n: number) => n + 1, 0);
  const cards = React.useMemo(() => new Map(room.cards), [room, version]);
  const sequence = React.useRef({ prefix: Math.random().toString(36).slice(2), count: 0 });

  const request = React.useCallback((action: Action, turnId: string, runRequestId?: string) => {
    if (room !== current.current || room.roomRevision === undefined) { return; }
    const held = room.cards.get(turnId);
    if (action === 'stop') {
      // A progress notification can replace the view between pointer down and Stop.
      if (!runRequestId || held?.stopping) { return; }
      if (held?.action === 'run' ? held.requestId !== runRequestId : held !== cards.get(turnId)) { return; }
    } else {
      // Never let a callback for an older price spend its replacement, even before React renders it.
      if (busy.current || held !== cards.get(turnId) || held?.action === 'run' || held?.action === 'cancel') { return; }
      if (action === 'estimate' && held?.action === 'estimate') { return; }
      if (action === 'run' && !pricedBatch(held?.estimate)) { return; }
    }
    const requestId = `ws-report-batch-${sequence.current.prefix}-${++sequence.current.count}`;
    room.cards.set(turnId, action === 'stop' ? { ...held, stopping: requestId } : {
      action, requestId, ...(action === 'run' && { estimate: held?.estimate })
    });
    refresh();
    port.postMessage({
      type: types[action], source: 'webview.workshop.reportBatch', timestamp: Date.now(),
      payload: {
        turnId, requestId, roomRevision: room.roomRevision,
        ...(action === 'run' && { planKey: held!.estimate!.planKey }), ...(runRequestId && { runRequestId })
      }
    });
  }, [cards, room, port]);

  const result = React.useCallback(({ payload }: WorkshopReportBatchExtensionMessage) => {
    const active = current.current;
    const { turnId, roomRevision: revision, action, requestId, outcome, message, estimate, progress } = payload;
    const held = active.cards.get(turnId);
    if (active.roomRevision !== revision || !held) { return; }
    if (action === 'stop') {
      if (requestId !== held.stopping || outcome !== 'refused') { return; }
      active.cards.set(turnId, { ...held, stopping: undefined, message });
    } else if (held.action !== action || held.requestId !== requestId) {
      return;
    } else if (outcome === 'preparing' || outcome === 'running') {
      if (progress?.requestId !== requestId) { return; }
      active.cards.set(turnId, { ...held, progress });
    } else {
      const repriced = outcome === 'price-changed';
      active.cards.set(turnId, { message, repriced, ...(outcome === 'priced' || repriced ? { estimate } : {}) });
    }
    refresh();
  }, []);
  useMessageRouter(React.useMemo(() => ({ [MessageType.WORKSHOP_REPORT_BATCH_RESULT]: result }), [result]));

  const actions = React.useMemo(() => ({
    estimate: (id: string) => request('estimate', id),
    run: (id: string) => request('run', id),
    cancel: (id: string) => request('cancel', id),
    stop: (id: string, runRequestId: string) => request('stop', id, runRequestId)
  }), [request]);
  return React.useMemo(() => ({ ...actions, cards, locked, persistedState: {} }), [actions, cards, locked]);
}
