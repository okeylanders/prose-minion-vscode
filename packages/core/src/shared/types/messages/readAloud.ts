import type { MessageEnvelope, MessageType } from './base';

/** Why a passage can't be priced (ADR 2026-12-29 D13). Nothing was sent. */
export type ReadAloudRefusal =
  | { readonly reason: 'noKey' | 'noList' | 'modelGone' | 'nothingToRead' | 'expired' }
  | { readonly reason: 'voiceGone'; readonly modelName: string }
  | { readonly reason: 'tooLong'; readonly words: number }
  | { readonly reason: 'modelLimit'; readonly characters: number; readonly limit: number };

export type ReadAloudFailure =
  | 'noKey' | 'credit' | 'budget' | 'rateLimited' | 'provider' | 'notAudio' | 'keyChanged' | 'notSaved';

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
}

export type ReadAloudPlanPayload = { requestId: string; snapshotId: string };
export type ReadAloudRunPayload = ReadAloudPlanPayload & { planKey: string; runId: string };
export type ReadAloudStopPayload = ReadAloudPlanPayload & { runId: string };
export type ReadAloudAudioRequestPayload = { requestId: string; audioId: string; action: 'check' | 'delete' };

/** `remote` says the extension, and so its storage, is on another machine (Remote or WSL). */
export type ReadAloudEstimatePayload = ReadAloudPlanPayload & { remote: boolean } & (
  | {
    status: 'ready'; planKey: string; modelName: string; voice: string; seconds: number; characters: number;
    usd?: number;
    /** The price follows the length of the audio, so a slower reading costs more. */
    byLength: boolean;
    /** Set when no route to this model is listed as keeping nothing. */
    mayKeepText?: true;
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
export type ReadAloudAudioStatePayload = { requestId: string; audioId: string; state: 'present' | 'missing' | 'deleted' | 'notDeleted' };

type Envelope<T extends MessageType, P> = MessageEnvelope<P> & { type: T };
export type ReadAloudPlanMessage = Envelope<MessageType.READ_ALOUD_PLAN, ReadAloudPlanPayload>;
export type ReadAloudRunMessage = Envelope<MessageType.READ_ALOUD_RUN, ReadAloudRunPayload>;
export type ReadAloudStopMessage = Envelope<MessageType.READ_ALOUD_STOP, ReadAloudStopPayload>;
export type ReadAloudAudioRequestMessage = Envelope<MessageType.READ_ALOUD_AUDIO_REQUEST, ReadAloudAudioRequestPayload>;
export type ReadAloudEstimateMessage = Envelope<MessageType.READ_ALOUD_ESTIMATE, ReadAloudEstimatePayload>;
export type ReadAloudFoundMessage = Envelope<MessageType.READ_ALOUD_FOUND, ReadAloudFoundPayload>;
export type ReadAloudResultMessage = Envelope<MessageType.READ_ALOUD_RESULT, ReadAloudResultPayload>;
export type ReadAloudAudioStateMessage = Envelope<MessageType.READ_ALOUD_AUDIO_STATE, ReadAloudAudioStatePayload>;

export type ReadAloudWebviewToExtensionMessage = ReadAloudPlanMessage | ReadAloudRunMessage | ReadAloudStopMessage | ReadAloudAudioRequestMessage;
export type ReadAloudExtensionToWebviewMessage = ReadAloudEstimateMessage | ReadAloudFoundMessage | ReadAloudResultMessage | ReadAloudAudioStateMessage;
