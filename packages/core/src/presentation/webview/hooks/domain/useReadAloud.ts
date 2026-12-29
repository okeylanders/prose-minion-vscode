import * as React from 'react';
import {
  MessageType, type CadenceDrawingView, type ReadAloudAudioStateMessage, type ReadAloudAudioView, type ReadAloudChoice, type ReadAloudCost,
  type ReadAloudCostMessage, type ReadAloudEstimateMessage,
  type ReadAloudEstimatePayload, type ReadAloudFailure, type ReadAloudFoundMessage, type ReadAloudPlanPayload, type ReadAloudRefusal,
  type ReadAloudProgressMessage, type ReadAloudResultMessage, type ReadAloudRunPayload, type ReadAloudWebviewToExtensionMessage
} from '@messages';
import type { AppMessagePort } from '../../ports/AppMessagePort';
import { useReadAloudVoices, type ReadAloudPost, type UseReadAloudVoicesReturn } from './useReadAloudVoices';

export type ReadAloudEstimateView =
  | { status: 'idle' | 'pricing' }
  | Extract<ReadAloudEstimatePayload, { status: 'ready' }>
  | ({ status: 'refused' } & ReadAloudRefusal);

export type ReadAloudEnding = { status: 'stopped' | 'priceChanged' } | { status: 'failed'; reason: ReadAloudFailure };

export interface ReadAloudState {
  open: boolean;
  estimate: ReadAloudEstimateView;
  /** Which of a reading's calls is out. */
  phase: 'stresses' | 'audio';
  /** The writer's model and voice, as the host last named them. */
  choice: ReadAloudChoice | undefined;
  voices: UseReadAloudVoicesReturn;
  /** True when the audio is kept on another machine; undefined until the host has said. */
  remote: boolean | undefined;
  run: 'idle' | 'running' | 'stopping';
  ending: ReadAloudEnding | undefined;
  /** What the call that ended without audio cost, once OpenRouter has said. */
  endingCost: string | undefined;
  audio: ReadAloudAudioView | undefined;
  /** The file behind `audio` was removed. */
  audioGone: boolean;
  audioTrouble: 'notDeleted' | 'unplayable' | undefined;
  /** The writer asked for the form again while the audio stays. */
  again: boolean;
  /** The audio reads a passage that has since been measured differently. */
  earlierText: boolean;
  /** Counts arrivals of new audio, so the panel can move focus to Play once. */
  arrivals: number;
  position: number;
}

export interface ReadAloudActions {
  setOpen(open: boolean): void;
  generate(): void;
  stop(): void;
  checkPrice(): void;
  generateAgain(): void;
  deleteAudio(): void;
  checkAudio(unplayable?: boolean): void;
  setPosition(seconds: number): void;
  isRunning(): boolean;
  handleEstimate(message: ReadAloudEstimateMessage): void;
  handleFound(message: ReadAloudFoundMessage): void;
  handleResult(message: ReadAloudResultMessage): void;
  handleProgress(message: ReadAloudProgressMessage): void;
  handleCost(message: ReadAloudCostMessage): void;
  handleAudioState(message: ReadAloudAudioStateMessage): void;
}

/** Prices and players last for this view only. The host finds kept audio again. */
export type ReadAloudPersistence = Record<string, never>;
export type UseReadAloudReturn = ReadAloudState & ReadAloudActions & { persistedState: ReadAloudPersistence };

interface Options {
  readonly vscode: Pick<AppMessagePort, 'postMessage'>;
  readonly nextId: () => string;
  readonly canStart: (snapshotId: string) => boolean;
  readonly measurement?: CadenceDrawingView;
  readonly credentialRevision?: string | number | boolean;
}

export function useReadAloud({ vscode, nextId, canStart, measurement, credentialRevision }: Options): UseReadAloudReturn {
  const snapshotId = measurement?.id;
  const [open, setOpenState] = React.useState(false);
  const [estimate, setEstimate] = React.useState<ReadAloudEstimateView>({ status: 'idle' });
  const [phase, setPhase] = React.useState<'stresses' | 'audio'>('audio');
  const [choice, setChoice] = React.useState<ReadAloudChoice>();
  const [remote, setRemote] = React.useState<boolean>();
  const [run, setRun] = React.useState<ReadAloudState['run']>('idle');
  const [ending, setEnding] = React.useState<ReadAloudEnding>();
  const [endingCost, setEndingCost] = React.useState<string>();
  const [audio, setAudio] = React.useState<ReadAloudAudioView>();
  const [audioGone, setGone] = React.useState(false);
  const [audioTrouble, setTrouble] = React.useState<ReadAloudState['audioTrouble']>();
  const [again, setAgain] = React.useState(false);
  const [arrivals, setArrivals] = React.useState(0);
  const [cycle, reprice] = React.useReducer((n: number) => n + 1, 0);

  const pending = React.useRef<ReadAloudPlanPayload>();
  const offer = React.useRef<{ snapshotId: string; planKey: string }>();
  const active = React.useRef<ReadAloudRunPayload>();
  const audioRequest = React.useRef<{ requestId: string; audioId: string; unplayable: boolean }>();
  const position = React.useRef(0);
  /** Calls that settled and may still be told their charge, up to about 40 seconds later, and the audio each brought. */
  const settled = React.useRef(new Map<string, string | undefined>());
  /** The call the ending on screen is about. */
  const endedRun = React.useRef<string>();
  const held = React.useRef<ReadAloudAudioView>();
  held.current = audio;

  const post = React.useCallback<ReadAloudPost>((type, payload) => vscode.postMessage({ type, payload, source: 'webview.metrics.cadence', timestamp: Date.now() }), [vscode]);

  const withdraw = React.useCallback(() => {
    pending.current = undefined;
    offer.current = undefined;
    setEstimate(current => current.status === 'idle' ? current : { status: 'pricing' });
  }, []);
  const canSample = React.useCallback((id: string) => !active.current && canStart(id), [canStart]);
  const voices = useReadAloudVoices({ post, nextId, snapshotId, canStart: canSample, onChosen: reprice, onChoosing: withdraw });
  const { isSampling } = voices;
  const isRunning = React.useCallback(() => !!active.current || isSampling(), [isSampling]);

  const show = React.useCallback((next: ReadAloudAudioView) => {
    if (held.current?.audioId !== next.audioId) { position.current = 0; }
    setAudio(next);
    setGone(false);
    setTrouble(undefined);
    setAgain(false);
  }, []);

  // A stopped or failed call belongs to the passage it was for.
  React.useLayoutEffect(() => { setEnding(undefined); }, [snapshotId]);

  // The lists are public and free. They are read only once the panel is open.
  React.useLayoutEffect(() => {
    pending.current = undefined;
    offer.current = undefined;
    if (!open || !snapshotId || active.current) { setEstimate({ status: 'idle' }); return; }
    setEstimate({ status: 'pricing' });
    pending.current = { requestId: nextId(), snapshotId };
    post(MessageType.READ_ALOUD_PLAN, pending.current);
  }, [open, snapshotId, credentialRevision, cycle, nextId, post]);

  const handleFound = React.useCallback(({ payload }: ReadAloudFoundMessage) => {
    if (pending.current?.requestId === payload.requestId && held.current?.audioId !== payload.audio.audioId) { show(payload.audio); }
  }, [show]);

  const handleEstimate = React.useCallback(({ payload }: ReadAloudEstimateMessage) => {
    if (pending.current?.requestId !== payload.requestId || pending.current.snapshotId !== payload.snapshotId) { return; }
    pending.current = undefined;
    setRemote(payload.remote);
    setChoice(payload.choice);
    if (payload.status === 'ready') { offer.current = { snapshotId: payload.snapshotId, planKey: payload.planKey }; }
    setEstimate(payload);
  }, []);

  const generate = React.useCallback(() => {
    const priced = offer.current;
    if (!priced || isRunning() || !canStart(priced.snapshotId)) { return; }
    const payload = { requestId: nextId(), ...priced, runId: nextId() };
    active.current = payload;
    offer.current = undefined;
    endedRun.current = undefined;
    setEnding(undefined);
    setEndingCost(undefined);
    setTrouble(undefined);
    setPhase('audio');
    setRun('running');
    post(MessageType.READ_ALOUD_RUN, payload);
  }, [canStart, isRunning, nextId, post]);

  const stop = React.useCallback(() => {
    if (!active.current) { return; }
    const { snapshotId: id, runId } = active.current;
    setRun('stopping');
    post(MessageType.READ_ALOUD_STOP, { requestId: nextId(), snapshotId: id, runId });
  }, [nextId, post]);

  const handleResult = React.useCallback(({ payload }: ReadAloudResultMessage) => {
    if (active.current?.runId !== payload.runId) { return; }
    active.current = undefined;
    settled.current.set(payload.runId, payload.status === 'ready' ? payload.audio.audioId : undefined);
    endedRun.current = payload.runId;
    setRun('idle');
    if (payload.status === 'ready') {
      show(payload.audio);
      setArrivals(count => count + 1);
    } else {
      setEnding(payload.status === 'failed' ? { status: 'failed', reason: payload.reason } : { status: payload.status });
    }
    // The host used that price. Another call needs a new one and another press.
    reprice();
  }, [show]);

  const handleProgress = React.useCallback(({ payload }: ReadAloudProgressMessage) => {
    if (active.current?.runId === payload.runId) { setPhase(payload.phase); }
  }, []);

  const handleCost = React.useCallback(({ payload }: ReadAloudCostMessage) => {
    if (!settled.current.has(payload.runId)) { return; }
    const audioId = settled.current.get(payload.runId);
    const cost: ReadAloudCost = payload.cost;
    if (audioId) { setAudio(current => current?.audioId === audioId ? { ...current, cost } : current); }
    else if (cost.status === 'known' && endedRun.current === payload.runId) { setEndingCost(cost.text); }
  }, []);

  const askAudio = React.useCallback((action: 'check' | 'delete', unplayable = false) => {
    const audioId = held.current?.audioId;
    if (!audioId) { return; }
    audioRequest.current = { requestId: nextId(), audioId, unplayable };
    post(MessageType.READ_ALOUD_AUDIO_REQUEST, { requestId: audioRequest.current.requestId, audioId, action });
  }, [nextId, post]);

  const handleAudioState = React.useCallback(({ payload }: ReadAloudAudioStateMessage) => {
    const asked = audioRequest.current;
    if (asked?.requestId !== payload.requestId || held.current?.audioId !== payload.audioId) { return; }
    audioRequest.current = undefined;
    switch (payload.state) {
      case 'deleted': setAudio(undefined); setGone(false); setTrouble(undefined); setAgain(false); break;
      case 'missing': setGone(true); break;
      case 'notDeleted': setTrouble('notDeleted'); break;
      case 'present': if (asked.unplayable) { setTrouble('unplayable'); } break;
    }
  }, []);

  return {
    open, estimate, choice, voices, remote, run, phase, ending, endingCost, audio, audioGone, audioTrouble, again, arrivals, position: position.current,
    earlierText: !!audio && !!measurement && audio.textIdentity !== measurement.textIdentity,
    setOpen: setOpenState, generate, stop, checkPrice: reprice, isRunning,
    generateAgain: React.useCallback(() => setAgain(true), []),
    deleteAudio: React.useCallback(() => askAudio('delete'), [askAudio]),
    checkAudio: React.useCallback((unplayable = false) => askAudio('check', unplayable), [askAudio]),
    setPosition: React.useCallback((seconds: number) => { position.current = seconds; }, []),
    handleEstimate, handleFound, handleResult, handleProgress, handleCost, handleAudioState, persistedState: {}
  };
}
