/** Prices and presses are transient. Only a turn from the host can say a request has been spent. */
import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useMessageRouter } from '@hooks/useMessageRouter';
import {
  MessageType, type WorkshopDraftEditAnswer, type WorkshopDraftEditExtensionMessage, type WorkshopDraftEditPrice
} from '@messages';

type Scope = WorkshopDraftEditAnswer['scope'];
type Action = WorkshopDraftEditAnswer['action'];
export interface WorkshopDraftEditState {
  scope: Scope;
  estimate?: WorkshopDraftEditPrice;
  action?: Action;
  requestId?: string;
  stopping?: string;
  message?: string;
  repriced?: boolean;
}

export interface WorkshopDraftEditControls {
  locked: boolean;
  cards: ReadonlyMap<string, WorkshopDraftEditState>;
  estimate(turnId: string, scope?: Scope): void;
  run(turnId: string): void;
  stop(turnId: string, runRequestId: string): void;
  cancel(turnId: string): void;
  persistedState: Record<string, never>;
}

const types = {
  estimate: MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE,
  run: MessageType.WORKSHOP_DRAFT_EDIT_RUN,
  stop: MessageType.WORKSHOP_DRAFT_EDIT_STOP,
  cancel: MessageType.WORKSHOP_DRAFT_EDIT_CANCEL
};

export function useWorkshopDraftEdit(
  { roomKey, roomRevision, locked }: { roomKey: string; roomRevision?: number; locked: boolean }
): WorkshopDraftEditControls {
  const port = useVSCodeApi();
  const generation = React.useMemo(() => ({ roomKey, roomRevision, cards: new Map<string, WorkshopDraftEditState>() }), [roomKey, roomRevision]);
  const current = React.useRef(generation);
  current.current = generation;
  const [version, refresh] = React.useReducer((n: number) => n + 1, 0);
  // Each request or reply replaces just its own card. Keep the rendered scope and price together.
  const cards = React.useMemo(() => new Map(generation.cards), [generation, version]);
  const sequence = React.useRef({ prefix: Math.random().toString(36).slice(2), count: 0 });

  const request = React.useCallback((action: Action, turnId: string, scope?: Scope, runRequestId?: string) => {
    if (generation !== current.current || generation.roomRevision === undefined) {
      return;
    }
    const held = cards.get(turnId);
    // An earlier button must never pick up a newer quote, even before React renders the change.
    if (held !== generation.cards.get(turnId)) {
      return;
    }
    if (action !== 'stop' && (held?.action === 'run' || held?.action === 'cancel')) {
      return;
    }
    if ((action === 'estimate' && held && !scope) || (action === 'run' && !held?.estimate)
      || (action === 'stop' && (!runRequestId || held?.stopping))) {
      return;
    }
    const choice = scope ?? held?.scope ?? 'document';
    const requestId = `ws-draft-edit-${sequence.current.prefix}-${++sequence.current.count}`;
    generation.cards.set(turnId, action === 'stop' ? { ...held, scope: choice, stopping: requestId }
      : { scope: choice, action, requestId, ...(action === 'run' && { estimate: held?.estimate }) });
    refresh();
    port.postMessage({
      type: types[action], source: 'webview.workshop.draftEdit', timestamp: Date.now(),
      payload: {
        turnId, requestId, roomRevision: generation.roomRevision, scope: choice,
        ...(action === 'run' && { planKey: held!.estimate!.planKey }), ...(runRequestId && { runRequestId })
      }
    });
  }, [cards, generation, port]);

  const result = React.useCallback(({ payload }: WorkshopDraftEditExtensionMessage) => {
    const room = current.current;
    const held = room.cards.get(payload.turnId);
    if (room.roomRevision !== payload.roomRevision || !held || held.scope !== payload.scope) {
      return;
    }
    if (payload.action === 'stop') {
      if (payload.requestId === held.stopping && payload.outcome === 'refused') {
        room.cards.set(payload.turnId, { ...held, stopping: undefined, message: payload.message });
        refresh();
      }
      return;
    }
    if (payload.action !== held.action || payload.requestId !== held.requestId || payload.outcome === 'preparing' || payload.outcome === 'running') {
      return;
    }
    room.cards.set(payload.turnId, {
      scope: payload.scope, message: payload.message, estimate: payload.estimate, repriced: payload.outcome === 'price-changed'
    });
    refresh();
  }, []);

  useMessageRouter(React.useMemo(() => ({ [MessageType.WORKSHOP_DRAFT_EDIT_RESULT]: result }), [result]));
  const actions = React.useMemo(() => ({
    estimate: (turnId: string, scope?: Scope) => request('estimate', turnId, scope),
    run: (turnId: string) => request('run', turnId),
    cancel: (turnId: string) => request('cancel', turnId),
    stop: (turnId: string, runRequestId: string) => request('stop', turnId, undefined, runRequestId)
  }), [request]);
  return React.useMemo(() => ({
    ...actions, locked, cards, persistedState: {}
  }), [actions, cards, locked]);
}
