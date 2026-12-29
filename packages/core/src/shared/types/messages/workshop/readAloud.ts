/** A persona's request to hear a passage (ADR 2026-12-29 D9, D10). Only the request and a reference to the sound enter a session. */
import type { MessageEnvelope, MessageType } from '../base';
import type { InferenceCharges } from '../inferenceContext';
import type { ReadAloudAudioView, ReadAloudCost, ReadAloudEstimatePayload, ReadAloudFailure } from '../readAloud';
import type { ContextPathGroup } from '../../context';

/** Where the passage is, never what it says. Excerpt offsets are UTF-16, into the room's excerpt. Lines are one-based and inclusive. */
export type WorkshopReadAloudPlace =
  | { readonly kind: 'excerpt'; readonly start?: number; readonly end?: number }
  | { readonly kind: 'file'; readonly group: ContextPathGroup; readonly path: string; readonly startLine?: number; readonly endLine?: number };

export interface WorkshopReadAloudRequest {
  readonly place: WorkshopReadAloudPlace;
  readonly words: number;
  readonly sentences: number;
  /** The passage as the persona asked for it. A passage that no longer matches is never read. */
  readonly textSha256: string;
  readonly cancelled?: true;
}

/** The newest reading made from this card. The sound itself stays in the extension's storage. */
export interface WorkshopReadAloudAudio {
  readonly audioId: string;
  readonly format: 'mp3' | 'wav';
  readonly seconds: number;
  readonly expectedSeconds: number;
  readonly model: string;
  readonly modelName: string;
  readonly voice: string;
  readonly rhythm?: 'measured' | 'report' | 'pauses';
  /** Absent until OpenRouter has said, and for good when it never does. */
  readonly charges?: InferenceCharges;
}

export type WorkshopReadAloudAudioView = Omit<ReadAloudAudioView, 'textIdentity' | 'sourceLabel'>;

export interface WorkshopReadAloudRunning {
  readonly requestId: string;
  readonly phase: 'stresses' | 'audio';
}

/** The card as the webview draws it, derived when a turn is sent. Never stored. */
export interface WorkshopReadAloudCard extends Pick<WorkshopReadAloudRequest, 'place' | 'words' | 'sentences' | 'cancelled'> {
  readonly running?: WorkshopReadAloudRunning;
  readonly audio?: WorkshopReadAloudAudioView;
  /** The extension, and so its audio, is on another machine. */
  readonly remote?: true;
}

/** What the host read again for a card, and what reading it aloud would cost. */
export type WorkshopReadAloudEstimate = {
  /** "alice-ch3.md, lines 12–18". */
  readonly where: string;
  readonly opening: string;
  /** Absent when the opening is the whole passage. */
  readonly closing?: string;
} & (ReadAloudEstimatePayload extends infer P ? P extends unknown ? Omit<P, 'requestId' | 'snapshotId'> : never : never);

export interface WorkshopReadAloudPress {
  readonly requestId: string;
  readonly turnId: string;
  readonly roomRevision: number;
}

type Envelope<T extends MessageType, P> = MessageEnvelope<P> & { type: T };
export type WorkshopReadAloudWebviewMessage =
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_ESTIMATE, WorkshopReadAloudPress>
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_RUN, WorkshopReadAloudPress & { planKey: string }>
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_STOP, WorkshopReadAloudPress & { runRequestId: string }>
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_CANCEL, WorkshopReadAloudPress>
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_CHECK, WorkshopReadAloudPress & { audioId: string }>
  | Envelope<MessageType.WORKSHOP_READ_ALOUD_DELETE, WorkshopReadAloudPress & { audioId: string }>;

export type WorkshopReadAloudAnswer = WorkshopReadAloudPress & (
  | { readonly action: 'estimate'; readonly outcome: 'priced'; readonly estimate: WorkshopReadAloudEstimate }
  /** The passage can't be found as it was, so there is nothing to price. */
  | { readonly action: 'estimate' | 'run'; readonly outcome: 'changed' }
  | { readonly action: 'run'; readonly outcome: 'running'; readonly phase: 'stresses' | 'audio' }
  | { readonly action: 'run'; readonly outcome: 'price-changed'; readonly estimate: WorkshopReadAloudEstimate }
  | { readonly action: 'run'; readonly outcome: 'ready' | 'stopped' }
  | { readonly action: 'run'; readonly outcome: 'failed'; readonly reason: ReadAloudFailure }
  /** The late charge of a call that kept nothing. */
  | { readonly action: 'run'; readonly outcome: 'cost'; readonly cost: ReadAloudCost }
  | { readonly action: 'check'; readonly outcome: 'present' | 'missing' }
  | { readonly action: 'delete'; readonly outcome: 'deleted' | 'not-deleted' }
  | { readonly action: 'cancel'; readonly outcome: 'cancelled' }
  | { readonly action: 'estimate' | 'run' | 'stop' | 'cancel' | 'check' | 'delete'; readonly outcome: 'refused'; readonly message: string }
);

export type WorkshopReadAloudExtensionMessage = Envelope<MessageType.WORKSHOP_READ_ALOUD_RESULT, WorkshopReadAloudAnswer>;
