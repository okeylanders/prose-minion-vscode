/** A persona's read-aloud cards (ADR 2026-12-29 D9). The host owns the request and the audio. Prices, presses and what became of them last for this room. */
import * as React from 'react';
import { useMessageRouter } from '@hooks/useMessageRouter';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useReadAloudVoices, type ReadAloudPost, type UseReadAloudVoicesReturn } from '@hooks/domain/useReadAloudVoices';
import {
  MessageType, type ReadAloudFailure, type WorkshopReadAloudAnswer, type WorkshopReadAloudEstimate, type WorkshopReadAloudExtensionMessage
} from '@messages';

type Press = 'estimate' | 'run' | 'cancel' | 'delete';

export interface WorkshopReadAloudCardState {
  /** The press or price still out, and its request. */
  readonly action?: Press;
  readonly requestId?: string;
  /** The price on screen. Only this one can be pressed. */
  readonly estimate?: WorkshopReadAloudEstimate;
  /** The estimate before it: the passage and the choices stay in view while the price is worked out again. */
  readonly last?: WorkshopReadAloudEstimate;
  /** The passage no longer reads as it was asked for. */
  readonly changed?: boolean;
  /** The host's own words for a press it couldn't take. */
  readonly message?: string;
  readonly phase?: 'stresses' | 'audio';
  readonly stopping?: boolean;
  readonly ending?: { readonly status: 'stopped' | 'price-changed' } | { readonly status: 'failed'; readonly reason: ReadAloudFailure };
  readonly endingCost?: string;
  /** The run the ending above belongs to: its charge is told later. */
  readonly endedId?: string;
  /** The audio whose file was removed. Newer audio on the card is not this one. */
  readonly gone?: string;
  readonly trouble?: 'not-deleted' | 'unplayable';
  /** The writer asked for the form again while the audio stays. */
  readonly again?: boolean;
  /** Counts new audio, so the card moves focus to Play once. */
  readonly arrivals?: number;
}

export interface WorkshopReadAloudState {
  readonly locked: boolean;
  readonly cards: ReadonlyMap<string, WorkshopReadAloudCardState>;
  readonly voices: UseReadAloudVoicesReturn;
  /** The card whose voice list is open. */
  readonly choosingFor: string | undefined;
}

export interface WorkshopReadAloudActions {
  estimate(turnId: string): void;
  generate(turnId: string): void;
  cancel(turnId: string): void;
  stop(turnId: string, runRequestId: string): void;
  generateAgain(turnId: string): void;
  deleteAudio(turnId: string, audioId: string): void;
  checkAudio(turnId: string, audioId: string, unplayable?: boolean): void;
  chooseVoice(turnId: string | undefined): void;
}

export type WorkshopReadAloudPersistence = Record<string, never>;
export type WorkshopReadAloudControls = WorkshopReadAloudState & WorkshopReadAloudActions & { persistedState: WorkshopReadAloudPersistence };

const TYPES = {
  estimate: MessageType.WORKSHOP_READ_ALOUD_ESTIMATE, run: MessageType.WORKSHOP_READ_ALOUD_RUN, cancel: MessageType.WORKSHOP_READ_ALOUD_CANCEL,
  delete: MessageType.WORKSHOP_READ_ALOUD_DELETE, stop: MessageType.WORKSHOP_READ_ALOUD_STOP, check: MessageType.WORKSHOP_READ_ALOUD_CHECK
} as const;

/** What stays on a card when a new price or press begins. */
const lasting = ({ estimate, last, ending, endingCost, endedId, gone, again, trouble, arrivals }: WorkshopReadAloudCardState = {}): WorkshopReadAloudCardState =>
  ({ last: estimate ?? last, ending, endingCost, endedId, gone, again, trouble, arrivals });

export function useWorkshopReadAloud({ roomKey, roomRevision, locked }: { roomKey: string; roomRevision?: number; locked: boolean }): WorkshopReadAloudControls {
  const port = useVSCodeApi();
  const room = React.useMemo(() => ({ roomKey, roomRevision, cards: new Map<string, WorkshopReadAloudCardState>(), checks: new Map<string, { requestId: string; audioId: string; unplayable: boolean }>() }),
    [roomKey, roomRevision]);
  const current = React.useRef(room);
  current.current = room;
  const busy = React.useRef(locked);
  busy.current = locked;
  const [version, refresh] = React.useReducer((n: number) => n + 1, 0);
  const cards = React.useMemo(() => new Map(room.cards), [room, version]);
  const [choosingFor, setChoosingFor] = React.useState<string>();
  const ids = React.useRef({ prefix: Math.random().toString(36).slice(2), count: 0 });
  const nextId = React.useCallback(() => `ws-read-aloud-${ids.current.prefix}-${++ids.current.count}`, []);

  const set = React.useCallback((turnId: string, state: WorkshopReadAloudCardState) => { current.current.cards.set(turnId, state); refresh(); }, []);
  const post = React.useCallback((action: keyof typeof TYPES, turnId: string, requestId: string, more: object = {}) =>
    port.postMessage({ type: TYPES[action], source: 'webview.workshop.readAloud', timestamp: Date.now(),
      payload: { turnId, requestId, roomRevision: current.current.roomRevision, ...more } }), [port]);

  // A choice made anywhere ends every price on screen, and each card asks again once it's kept.
  const eachWaiting = React.useCallback((next: (held: WorkshopReadAloudCardState) => WorkshopReadAloudCardState) => {
    for (const [turnId, held] of current.current.cards) {
      if (held.action === undefined || held.action === 'estimate') { current.current.cards.set(turnId, next(held)); }
    }
    refresh();
  }, []);
  const withdraw = React.useCallback(() => eachWaiting(held => ({ ...lasting(held), action: 'estimate' })), [eachWaiting]);
  const reprice = React.useCallback(() => eachWaiting(lasting), [eachWaiting]);
  const postVoices = React.useCallback<ReadAloudPost>((type, payload) => port.postMessage({ type, payload, source: 'webview.workshop.readAloud', timestamp: Date.now() }), [port]);
  const canSample = React.useCallback(() => ![...current.current.cards.values()].some(({ action }) => action === 'run'), []);
  const voices = useReadAloudVoices({ post: postVoices, nextId, snapshotId: choosingFor, canStart: canSample, onChosen: reprice, onChoosing: withdraw });
  const { loadVoices, isSampling } = voices;
  React.useEffect(() => { if (choosingFor !== undefined) { loadVoices(); } }, [choosingFor, loadVoices]);
  React.useEffect(() => { setChoosingFor(undefined); }, [room]);

  const press = React.useCallback((action: Press, turnId: string, more?: object) => {
    const active = current.current;
    const held = active.cards.get(turnId);
    // Never let a callback for an older price spend its replacement, even before React draws it.
    if (active !== room || active.roomRevision === undefined || busy.current || held !== cards.get(turnId)) { return; }
    // Cancel and Delete don't wait for a price.
    if (held?.action && !(held.action === 'estimate' && (action === 'cancel' || action === 'delete'))) { return; }
    const requestId = nextId();
    set(turnId, action === 'run' ? { arrivals: held?.arrivals, again: held?.again, gone: held?.gone, estimate: held?.estimate, action, requestId, phase: 'audio' }
      : { ...lasting(held), ...(action === 'delete' && { trouble: undefined }), action, requestId });
    post(action, turnId, requestId, more);
  }, [cards, nextId, post, room, set]);

  const handle = React.useCallback(({ payload }: WorkshopReadAloudExtensionMessage) => {
    const active = current.current;
    const { turnId, requestId } = payload;
    if (payload.roomRevision !== active.roomRevision) { return; }
    if (payload.action === 'check') {
      // Only the newest question about a card counts: an older one was about audio it no longer shows.
      const asked = active.checks.get(turnId);
      if (asked?.requestId !== requestId) { return; }
      active.checks.delete(turnId);
      const state = active.cards.get(turnId);
      if (payload.outcome === 'missing') { set(turnId, { ...state, gone: asked.audioId }); }
      else if (payload.outcome === 'present' && asked.unplayable) { set(turnId, { ...state, trouble: 'unplayable' }); }
      return;
    }
    const held = active.cards.get(turnId);
    if (!held) { return; }
    if (payload.outcome === 'cost') {
      if (held.endedId === requestId && payload.cost.status === 'known') { set(turnId, { ...held, endingCost: payload.cost.text }); }
      return;
    }
    if (payload.action === 'stop') { set(turnId, { ...held, stopping: false }); return; }
    if (held.requestId !== requestId || held.action !== payload.action) { return; }
    set(turnId, after(held, payload));
  }, [set]);
  useMessageRouter(React.useMemo(() => ({
    [MessageType.WORKSHOP_READ_ALOUD_RESULT]: handle,
    [MessageType.READ_ALOUD_MODELS]: voices.handleModels,
    [MessageType.READ_ALOUD_VOICES]: voices.handleVoices,
    [MessageType.READ_ALOUD_CHOSEN]: voices.handleChosen,
    [MessageType.READ_ALOUD_SAMPLE_RESULT]: voices.handleSample
  }), [handle, voices.handleModels, voices.handleVoices, voices.handleChosen, voices.handleSample]));

  // A card asks once for each audio it shows, so this changes with the room and never with a card.
  const checkAudio = React.useCallback((turnId: string, audioId: string, unplayable = false) => {
    if (room.roomRevision === undefined) { return; }
    const requestId = nextId();
    room.checks.set(turnId, { requestId, audioId, unplayable });
    post('check', turnId, requestId, { audioId });
  }, [nextId, post, room]);

  const actions = React.useMemo<WorkshopReadAloudActions>(() => ({
    estimate: turnId => press('estimate', turnId),
    generate: turnId => {
      const estimate = cards.get(turnId)?.estimate;
      if (estimate?.status === 'ready' && !isSampling()) { press('run', turnId, { planKey: estimate.planKey }); }
    },
    cancel: turnId => press('cancel', turnId),
    stop: (turnId, runRequestId) => {
      const held = current.current.cards.get(turnId);
      if (held?.stopping) { return; }
      set(turnId, { ...held, stopping: true });
      post('stop', turnId, nextId(), { runRequestId });
    },
    generateAgain: turnId => set(turnId, { ...current.current.cards.get(turnId), message: undefined, again: true }),
    deleteAudio: (turnId, audioId) => press('delete', turnId, { audioId }),
    checkAudio,
    chooseVoice: setChoosingFor
  }), [cards, checkAudio, isSampling, nextId, post, press, set]);

  return React.useMemo(() => ({ ...actions, locked, cards, voices, choosingFor, persistedState: {} }), [actions, locked, cards, voices, choosingFor]);
}

/** The card once an answer to its own request lands. */
function after(held: WorkshopReadAloudCardState, answer: Exclude<WorkshopReadAloudAnswer, { action: 'check' | 'stop' } | { outcome: 'cost' }>): WorkshopReadAloudCardState {
  const kept = lasting(held);
  switch (answer.outcome) {
    case 'running': return { ...held, phase: answer.phase };
    case 'priced': return { ...kept, estimate: answer.estimate };
    case 'changed': return { ...kept, changed: true, endedId: held.requestId };
    case 'price-changed': return { ...kept, estimate: answer.estimate, ending: { status: 'price-changed' } };
    case 'ready': return { arrivals: (held.arrivals ?? 0) + 1 };
    case 'stopped': return { ...kept, ending: { status: 'stopped' }, endedId: held.requestId };
    case 'failed': return { ...kept, ending: { status: 'failed', reason: answer.reason }, endedId: held.requestId };
    case 'deleted': return { arrivals: held.arrivals };
    case 'not-deleted': return { ...kept, trouble: 'not-deleted' };
    case 'cancelled': return {};
    case 'refused': return { ...kept, message: answer.message, ...(held.action === 'run' && { endedId: held.requestId }) };
    default: return held;
  }
}
