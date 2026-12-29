import * as React from 'react';
import type { ReadAloudRhythmChoice } from '@shared/constants/readAloud';
import {
  MessageType, type ReadAloudChosenMessage, type ReadAloudFailure, type ReadAloudModelsMessage, type ReadAloudModelsPayload,
  type ReadAloudSampleResultMessage, type ReadAloudVoicesMessage, type ReadAloudVoicesPayload, type ReadAloudWebviewToExtensionMessage
} from '@messages';

export type VoiceModels = { status: 'loading' | 'unavailable' } | Extract<ReadAloudModelsPayload, { status: 'ready' }>;
export type VoiceList = { status: 'loading' | 'unavailable' } | Extract<ReadAloudVoicesPayload, { status: 'ready' }>;

export interface ReadAloudVoicesState {
  /** Undefined until a list was asked for. */
  models: VoiceModels | undefined;
  /** The chosen model's name, known without the browser open. */
  modelName: string | undefined;
  /** The two direction settings, once a list has said or the writer has chosen. */
  thoughts: boolean | undefined;
  rhythm: ReadAloudRhythmChoice | undefined;
  voiceList: VoiceList | undefined;
  /** The voice whose sample is being made. */
  sampling: string | undefined;
  /** Why the last sample didn't come. Nothing is tried again by itself. */
  sampleTrouble: { voice: string; reason: ReadAloudFailure | 'unavailable' | 'priceChanged' | 'gone' } | undefined;
  notSaved: boolean;
}

export interface ReadAloudVoicesActions {
  loadModels(): void;
  loadVoices(): void;
  chooseModel(modelId: string): void;
  chooseVoice(voice: string): void;
  setThoughts(on: boolean): void;
  setRhythm(rhythm: ReadAloudRhythmChoice): void;
  setFavourite(voice: string, on: boolean): void;
  makeSample(voice: string): void;
  /** A sample's file is gone. Its row offers a new one, at its price. */
  loseSample(voice: string): void;
  isSampling(): boolean;
  handleModels(message: ReadAloudModelsMessage): void;
  handleVoices(message: ReadAloudVoicesMessage): void;
  handleChosen(message: ReadAloudChosenMessage): void;
  handleSample(message: ReadAloudSampleResultMessage): void;
}

/** The model is a setting and the voices are the host's own state. */
export type ReadAloudVoicesPersistence = Record<string, never>;
export type UseReadAloudVoicesReturn = ReadAloudVoicesState & ReadAloudVoicesActions & { persistedState: ReadAloudVoicesPersistence };

export type ReadAloudPost = <T extends ReadAloudWebviewToExtensionMessage['type']>(
  type: T, payload: Extract<ReadAloudWebviewToExtensionMessage, { type: T }>['payload']) => void;

interface Options {
  readonly post: ReadAloudPost;
  readonly nextId: () => string;
  readonly snapshotId?: string;
  readonly canStart: (snapshotId: string) => boolean;
  /** The model or voice changed: the price on screen is for another choice. */
  readonly onChosen: () => void;
  /** The writer is changing it: the price on screen can't be pressed from now on. */
  readonly onChoosing: () => void;
}

export function useReadAloudVoices({ post, nextId, snapshotId, canStart, onChosen, onChoosing }: Options): UseReadAloudVoicesReturn {
  const [models, setModels] = React.useState<VoiceModels>();
  const [modelName, setModelName] = React.useState<string>();
  const [thoughts, setThoughtsState] = React.useState<boolean>();
  const [rhythm, setRhythmState] = React.useState<ReadAloudRhythmChoice>();
  const [voiceList, setVoiceList] = React.useState<VoiceList>();
  const [sampling, setSampling] = React.useState<string>();
  const [sampleTrouble, setTrouble] = React.useState<ReadAloudVoicesState['sampleTrouble']>();
  const [notSaved, setNotSaved] = React.useState(false);
  const modelsRequest = React.useRef<string>();
  const voicesRequest = React.useRef<string>();
  const sampleRequest = React.useRef<string>();
  const list = React.useRef<VoiceList>();
  list.current = voiceList;
  const isSampling = React.useCallback(() => sampleRequest.current !== undefined, []);

  const loadModels = React.useCallback(() => {
    modelsRequest.current = nextId();
    setModels(current => current?.status === 'ready' ? current : { status: 'loading' });
    post(MessageType.READ_ALOUD_MODELS_REQUEST, { requestId: modelsRequest.current, ...(snapshotId && { snapshotId }) });
  }, [nextId, post, snapshotId]);

  const loadVoices = React.useCallback(() => {
    if (!snapshotId) { return; }
    voicesRequest.current = nextId();
    setTrouble(undefined);
    setVoiceList({ status: 'loading' });
    post(MessageType.READ_ALOUD_VOICES_REQUEST, { requestId: voicesRequest.current, snapshotId });
  }, [nextId, post, snapshotId]);

  const handleModels = React.useCallback(({ payload }: ReadAloudModelsMessage) => {
    if (payload.requestId !== modelsRequest.current) { return; }
    modelsRequest.current = undefined;
    setModelName(payload.selectedName);
    if (payload.status === 'ready') { setThoughtsState(payload.thoughts); setRhythmState(payload.rhythm); }
    setModels(payload.status === 'ready' ? payload : { status: 'unavailable' });
  }, []);
  const handleVoices = React.useCallback(({ payload }: ReadAloudVoicesMessage) => {
    if (payload.requestId !== voicesRequest.current) { return; }
    voicesRequest.current = undefined;
    setVoiceList(payload.status === 'ready' ? payload : { status: 'unavailable' });
  }, []);

  const change = React.useCallback((update: (held: Extract<VoiceList, { status: 'ready' }>) => VoiceList) =>
    setVoiceList(current => current?.status === 'ready' ? update(current) : current), []);

  const chooseModel = React.useCallback((modelId: string) => {
    onChoosing();
    post(MessageType.READ_ALOUD_CHOOSE, { requestId: nextId(), kind: 'model', modelId });
  }, [nextId, onChoosing, post]);
  const chooseVoice = React.useCallback((voice: string) => {
    if (list.current?.status !== 'ready') { return; }
    const { modelId } = list.current;
    onChoosing();
    change(held => ({ ...held, selected: voice }));
    post(MessageType.READ_ALOUD_CHOOSE, { requestId: nextId(), kind: 'voice', modelId, voice });
  }, [change, nextId, onChoosing, post]);
  const setThoughts = React.useCallback((on: boolean) => {
    onChoosing();
    setThoughtsState(on);
    post(MessageType.READ_ALOUD_CHOOSE, { requestId: nextId(), kind: 'thoughts', on });
  }, [nextId, onChoosing, post]);
  const setRhythm = React.useCallback((next: ReadAloudRhythmChoice) => {
    onChoosing();
    setRhythmState(next);
    post(MessageType.READ_ALOUD_CHOOSE, { requestId: nextId(), kind: 'rhythm', rhythm: next });
  }, [nextId, onChoosing, post]);
  const setFavourite = React.useCallback((voice: string, on: boolean) => {
    if (list.current?.status !== 'ready') { return; }
    const { modelId } = list.current;
    change(held => ({ ...held, favourites: on ? [...held.favourites, voice] : held.favourites.filter(name => name !== voice) }));
    post(MessageType.READ_ALOUD_CHOOSE, { requestId: nextId(), kind: 'favourite', modelId, voice, on });
  }, [change, nextId, post]);

  const handleChosen = React.useCallback(({ payload }: ReadAloudChosenMessage) => {
    setNotSaved(!payload.saved);
    if (payload.kind === 'favourite') { return; }
    // Another model has other voices. A list that was asked for, and may be open, is asked for again.
    if (payload.kind === 'model') { if (list.current) { loadVoices(); } }
    // A change made elsewhere, or one that wasn't saved, is read back.
    if (payload.kind !== 'voice') { loadModels(); }
    onChosen();
  }, [loadModels, loadVoices, onChosen]);

  const makeSample = React.useCallback((voice: string) => {
    if (!snapshotId || sampleRequest.current || list.current?.status !== 'ready' || !canStart(snapshotId)) { return; }
    sampleRequest.current = nextId();
    setSampling(voice);
    setTrouble(undefined);
    post(MessageType.READ_ALOUD_SAMPLE, { requestId: sampleRequest.current, offerId: list.current.offerId, snapshotId, modelId: list.current.modelId, voice });
  }, [snapshotId, canStart, nextId, post]);

  const loseSample = React.useCallback((voice: string) => {
    change(held => ({ ...held, samples: held.samples.filter(sample => sample.voice !== voice) }));
    setTrouble({ voice, reason: 'gone' });
  }, [change]);

  const handleSample = React.useCallback(({ payload }: ReadAloudSampleResultMessage) => {
    if (payload.requestId !== sampleRequest.current) { return; }
    sampleRequest.current = undefined;
    setSampling(undefined);
    if (payload.status === 'ready') {
      change(held => held.modelId === payload.modelId
        ? { ...held, samples: [...held.samples.filter(({ voice }) => voice !== payload.voice), payload.sample] } : held);
    } else if (payload.status === 'priceChanged') {
      const { sampleUsd, modelId, newOfferId } = payload;
      change(held => held.modelId === modelId ? { ...held, sampleUsd, offerId: newOfferId } : held);
      setTrouble({ voice: payload.voice, reason: 'priceChanged' });
    } else {
      setTrouble({ voice: payload.voice, reason: payload.reason });
    }
  }, [change]);

  // One object until something in it changes: a Workshop thread hands it to every bubble.
  return React.useMemo(() => ({
    models, modelName, thoughts, rhythm, setThoughts, setRhythm, voiceList, sampling, sampleTrouble, notSaved, loadModels, loadVoices, chooseModel, chooseVoice, setFavourite, makeSample, loseSample,
    isSampling, handleModels, handleVoices, handleChosen, handleSample, persistedState: {}
  }), [
    models, modelName, thoughts, rhythm, setThoughts, setRhythm, voiceList, sampling, sampleTrouble, notSaved, loadModels, loadVoices, chooseModel, chooseVoice, setFavourite, makeSample, loseSample, isSampling, handleModels, handleVoices, handleChosen, handleSample
  ]);
}
