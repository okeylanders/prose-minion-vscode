import type { MessageEnvelope, MessageType } from './base';
import type { CadenceSentenceView } from './cadence';

export type CadenceListenMeasure = 'syllables' | 'stress' | 'twin' | 'sags' | 'terminal' | 'breaths' | 'pileups';
export type CadenceListenStance = 'serves' | 'works-against';
export type CadenceListenLine = Pick<CadenceSentenceView, 'text' | 'words' | 'stress' | 'syllables' | 'terminal'>;

export interface CadenceListenClaim {
  readonly sentences: readonly string[];
  readonly measure: CadenceListenMeasure;
  readonly stance: CadenceListenStance;
  readonly moment: string;
  readonly who: string;
  readonly reading: string;
  /** Displayed figures and optional replacement scansion come from the frozen host scan. */
  readonly evidence: string;
  readonly suggestion: string | null;
  readonly line: CadenceListenLine | null;
}

export interface CadenceListenReading {
  readonly textIdentity: string;
  /** Window-local equality of the passage and the sentence evidence available to Listen. */
  readonly measurementIdentity: string;
  readonly model: string;
  readonly claims: readonly CadenceListenClaim[];
  readonly dropped: number;
  readonly ignoredFields: number;
  readonly completeClaims: number;
  readonly cutoff: boolean;
}

export type CadenceListenPlanPayload = { requestId: string; snapshotId: string };
export type CadenceListenRunPayload = CadenceListenPlanPayload & { planKey: string; runId: string };
export type CadenceListenStopPayload = CadenceListenPlanPayload & { runId: string };
export type CadenceListenEstimateRefusal = 'noKey' | 'tooLong' | 'expired' | 'unavailable' | 'pronunciationsChanged';
export type CadenceListenFailure = 'provider' | 'tierFallback' | 'unreadable' | 'allInvalid' | 'keyChanged' | 'cutoffEmpty' | 'expired';

export type CadenceListenEstimatePayload = CadenceListenPlanPayload & (
  | { status: 'ready'; planKey: string; model: string; usd?: number }
  | { status: 'refused'; reason: CadenceListenEstimateRefusal }
);
export type CadenceListenProgressPayload = CadenceListenRunPayload & { status: 'listening' };
export type CadenceListenResultPayload = CadenceListenRunPayload & (
  | { status: 'read'; reading: CadenceListenReading }
  | { status: 'failed'; reason: CadenceListenFailure }
  | { status: 'priceChanged' | 'stopped' }
);

type Envelope<T extends MessageType, P> = MessageEnvelope<P> & { type: T };
export type CadenceListenPlanMessage = Envelope<MessageType.CADENCE_LISTEN_PLAN, CadenceListenPlanPayload>;
export type CadenceListenRunMessage = Envelope<MessageType.CADENCE_LISTEN_RUN, CadenceListenRunPayload>;
export type CadenceListenStopMessage = Envelope<MessageType.CADENCE_LISTEN_STOP, CadenceListenStopPayload>;
export type CadenceListenEstimateMessage = Envelope<MessageType.CADENCE_LISTEN_ESTIMATE, CadenceListenEstimatePayload>;
export type CadenceListenProgressMessage = Envelope<MessageType.CADENCE_LISTEN_PROGRESS, CadenceListenProgressPayload>;
export type CadenceListenResultMessage = Envelope<MessageType.CADENCE_LISTEN_RESULT, CadenceListenResultPayload>;

export type CadenceListenWebviewToExtensionMessage = CadenceListenPlanMessage | CadenceListenRunMessage | CadenceListenStopMessage;
export type CadenceListenExtensionToWebviewMessage = CadenceListenEstimateMessage | CadenceListenProgressMessage | CadenceListenResultMessage;
