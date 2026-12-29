import type { ReadAloudKeeps, ReadAloudRhythmChoice } from '@shared/constants/readAloud';
import type { MessageEnvelope, MessageType } from './base';

/** Why a passage can't be priced (ADR 2026-12-29 D13). Nothing was sent. */
export type ReadAloudRefusal =
  | { readonly reason: 'noKey' | 'keyChanging' | 'noList' | 'modelGone' | 'nothingToRead' | 'expired' }
  | { readonly reason: 'voiceGone' | 'noRoute'; readonly modelName: string }
  | { readonly reason: 'tooLong'; readonly words: number }
  | { readonly reason: 'modelLimit'; readonly characters: number; readonly limit: number };

export type ReadAloudFailure =
  | 'noKey' | 'credit' | 'budget' | 'rateLimited' | 'provider' | 'notAudio' | 'keyChanged' | 'notSaved';

/** What a call cost, in the host's words, once OpenRouter has said. */
export type ReadAloudCost = { readonly status: 'awaited' | 'unreported' } | { readonly status: 'known'; readonly text: string };

/** A kept reading as a player shows it. The URL is the webview's own. */
export interface ReadAloudAudioView {
  readonly audioId: string;
  readonly url: string;
  readonly seconds: number;
  readonly modelName: string;
  readonly voice: string;
  /** The measured passage it reads, and where that stood. */
  readonly textIdentity: string;
  readonly sourceLabel: string;
  /** Set when the audio is much shorter than the passage should take. */
  readonly expectedSeconds?: number;
  readonly cost: ReadAloudCost;
  readonly rhythm?: 'measured' | 'report' | 'pauses';
}

export type ReadAloudPlanPayload = { requestId: string; snapshotId: string };
export type ReadAloudRunPayload = ReadAloudPlanPayload & { planKey: string; runId: string };
export type ReadAloudStopPayload = ReadAloudPlanPayload & { runId: string };
export type ReadAloudAudioRequestPayload = { requestId: string; audioId: string; action: 'check' | 'delete' };

/** The writer's model and voice, named as well as the lists allow. */
export interface ReadAloudChoice {
  readonly modelId: string;
  readonly modelName: string;
  /** Absent when the model isn't listed now. */
  readonly voices?: number;
  readonly voice?: string;
  /** How it will be read, as the writer's settings and this model and passage allow. Absent when the model can't be directed. */
  readonly direction?: { readonly thoughts: boolean; readonly rhythm: ReadAloudRhythmChoice; /** A Scansion Report of this very passage is saved. */ readonly report: boolean };
}

/** One voice model in the browser. Rates and prices are the host's words. */
export interface ReadAloudModelView {
  readonly id: string;
  /** "ElevenLabs: Eleven v4 Turbo". */
  readonly name: string;
  readonly voices: number;
  readonly maxCharacters?: number;
  readonly retention: 'none' | 'flagged' | 'may';
  readonly rate: string;
  /** For the measured passage, when there is one and a price can be worked out. */
  readonly usd?: number;
  /** Takes the measured passage in one call. */
  readonly fits: boolean;
}
export type ReadAloudModelsRequestPayload = { requestId: string; snapshotId?: string };
export type ReadAloudModelsPayload = { requestId: string; selected: string; selectedName: string } & (
  | { status: 'unavailable' }
  | { status: 'ready'; thoughts: boolean; rhythm: ReadAloudRhythmChoice; models: readonly ReadAloudModelView[]; passage?: { words: number; characters: number } }
);
export type ReadAloudVoicesRequestPayload = { requestId: string; snapshotId: string };
/** A sample of a voice already made, which plays for nothing. */
export interface ReadAloudSampleView { readonly voice: string; readonly url: string; readonly seconds: number }
export type ReadAloudVoicesPayload = { requestId: string; snapshotId: string } & (
  | { status: 'unavailable' }
  | {
    /** The sample price below, and what it was worked out for. A press names it. */
    offerId: string;
    status: 'ready'; modelId: string; modelName: string; voices: readonly string[]; selected: string;
    favourites: readonly string[]; recent: readonly string[];
    /** What one new sample costs. Absent when no price is listed. */
    sampleUsd?: number;
    samples: readonly ReadAloudSampleView[];
  }
);
export type ReadAloudChoosePayload = { requestId: string } & (
  | { kind: 'model'; modelId: string }
  | { kind: 'voice'; modelId: string; voice: string }
  | { kind: 'favourite'; modelId: string; voice: string; on: boolean }
  | { kind: 'rhythm'; rhythm: ReadAloudRhythmChoice }
  | { kind: 'thoughts'; on: boolean }
);
/** The model, voice or direction changed, here or in Settings (`requestId` null). */
export type ReadAloudChosenPayload = { requestId: string | null; kind: 'model' | 'voice' | 'favourite' | 'rhythm' | 'thoughts'; saved: boolean };
export type ReadAloudSamplePayload = { requestId: string; offerId: string; snapshotId: string; modelId: string; voice: string };
export type ReadAloudSampleResultPayload = ReadAloudSamplePayload & (
  | { status: 'ready'; sample: ReadAloudSampleView }
  | { status: 'failed'; reason: ReadAloudFailure | 'unavailable' }
  | { status: 'priceChanged'; newOfferId: string; sampleUsd?: number }
);

/** `remote` says the extension, and so its storage, is on another machine (Remote or WSL). */
export type ReadAloudEstimatePayload = ReadAloudPlanPayload & { remote: boolean; choice: ReadAloudChoice } & (
  | {
    status: 'ready'; planKey: string; modelName: string; voice: string; seconds: number; characters: number;
    /** Two when a model first picks the words to weight. */
    calls: 1 | 2;
    usd?: number;
    /** Whose price isn't listed, when there is no total. */
    unpriced?: 'voice' | 'helper';
    /** The price follows the length of the audio, so a slower reading costs more. */
    byLength: boolean;
    /** Absent when the routes used are listed as keeping nothing. */
    keeps?: ReadAloudKeeps;
    /** Words of the passage that won't be said. Absent when every one will. */
    leftOut?: number;
  }
  | ({ status: 'refused' } & ReadAloudRefusal)
);
/** A reading of this very passage that is already kept, sent before the price. */
export type ReadAloudFoundPayload = ReadAloudPlanPayload & { audio: ReadAloudAudioView };
export type ReadAloudResultPayload = ReadAloudRunPayload & (
  | { status: 'ready'; audio: ReadAloudAudioView }
  | { status: 'failed'; reason: ReadAloudFailure }
  | { status: 'priceChanged' | 'stopped' }
);
/** A reading with the rhythm is two calls. This says which is out. */
export type ReadAloudProgressPayload = { runId: string; phase: 'stresses' | 'audio' };
/** The late charge of the call named by `runId`, whether it kept audio or not. */
export type ReadAloudCostPayload = { runId: string; cost: ReadAloudCost };
export type ReadAloudAudioStatePayload = { requestId: string; audioId: string; state: 'present' | 'missing' | 'deleted' | 'notDeleted' };

type Envelope<T extends MessageType, P> = MessageEnvelope<P> & { type: T };
export type ReadAloudPlanMessage = Envelope<MessageType.READ_ALOUD_PLAN, ReadAloudPlanPayload>;
export type ReadAloudRunMessage = Envelope<MessageType.READ_ALOUD_RUN, ReadAloudRunPayload>;
export type ReadAloudStopMessage = Envelope<MessageType.READ_ALOUD_STOP, ReadAloudStopPayload>;
export type ReadAloudAudioRequestMessage = Envelope<MessageType.READ_ALOUD_AUDIO_REQUEST, ReadAloudAudioRequestPayload>;
export type ReadAloudEstimateMessage = Envelope<MessageType.READ_ALOUD_ESTIMATE, ReadAloudEstimatePayload>;
export type ReadAloudFoundMessage = Envelope<MessageType.READ_ALOUD_FOUND, ReadAloudFoundPayload>;
export type ReadAloudResultMessage = Envelope<MessageType.READ_ALOUD_RESULT, ReadAloudResultPayload>;
export type ReadAloudProgressMessage = Envelope<MessageType.READ_ALOUD_PROGRESS, ReadAloudProgressPayload>;
export type ReadAloudCostMessage = Envelope<MessageType.READ_ALOUD_COST, ReadAloudCostPayload>;
export type ReadAloudAudioStateMessage = Envelope<MessageType.READ_ALOUD_AUDIO_STATE, ReadAloudAudioStatePayload>;

export type ReadAloudModelsRequestMessage = Envelope<MessageType.READ_ALOUD_MODELS_REQUEST, ReadAloudModelsRequestPayload>;
export type ReadAloudModelsMessage = Envelope<MessageType.READ_ALOUD_MODELS, ReadAloudModelsPayload>;
export type ReadAloudVoicesRequestMessage = Envelope<MessageType.READ_ALOUD_VOICES_REQUEST, ReadAloudVoicesRequestPayload>;
export type ReadAloudVoicesMessage = Envelope<MessageType.READ_ALOUD_VOICES, ReadAloudVoicesPayload>;
export type ReadAloudChooseMessage = Envelope<MessageType.READ_ALOUD_CHOOSE, ReadAloudChoosePayload>;
export type ReadAloudChosenMessage = Envelope<MessageType.READ_ALOUD_CHOSEN, ReadAloudChosenPayload>;
export type ReadAloudSampleMessage = Envelope<MessageType.READ_ALOUD_SAMPLE, ReadAloudSamplePayload>;
export type ReadAloudSampleResultMessage = Envelope<MessageType.READ_ALOUD_SAMPLE_RESULT, ReadAloudSampleResultPayload>;

/** A player in this view started, and the answer every other view gets. Nothing says what was played. */
export type ReadAloudPlayingMessage = Envelope<MessageType.READ_ALOUD_PLAYING, Record<string, never>>;
export type ReadAloudPauseMessage = Envelope<MessageType.READ_ALOUD_PAUSE, Record<string, never>>;

export type ReadAloudWebviewToExtensionMessage = ReadAloudPlanMessage | ReadAloudRunMessage | ReadAloudStopMessage | ReadAloudAudioRequestMessage
  | ReadAloudModelsRequestMessage | ReadAloudVoicesRequestMessage | ReadAloudChooseMessage | ReadAloudSampleMessage | ReadAloudPlayingMessage;
export type ReadAloudExtensionToWebviewMessage = ReadAloudEstimateMessage | ReadAloudFoundMessage | ReadAloudResultMessage | ReadAloudProgressMessage | ReadAloudCostMessage | ReadAloudAudioStateMessage
  | ReadAloudModelsMessage | ReadAloudVoicesMessage | ReadAloudChosenMessage | ReadAloudSampleResultMessage | ReadAloudPauseMessage;
