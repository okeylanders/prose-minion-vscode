import type { MessageEnvelope, MessageType } from './base';
import type { CadenceListenReading } from '../cadenceListenReport';

export * from '../cadenceListenReport';

export type CadenceListenPlanPayload = { requestId: string; snapshotId: string };
export type CadenceListenRunPayload = CadenceListenPlanPayload & { planKey: string; runId: string };
export type CadenceListenStopPayload = CadenceListenPlanPayload & { runId: string };
export type CadenceListenEstimateRefusal = 'noKey' | 'tooLong' | 'modelLimit' | 'expired' | 'unavailable' | 'pronunciationsChanged';
export type CadenceListenFailure = 'provider' | 'tierFallback' | 'unreadable' | 'allInvalid' | 'keyChanged' | 'reasoningCutoff' | 'cutoffEmpty' | 'expired';

export type CadenceListenEstimatePayload = CadenceListenPlanPayload & (
  | { status: 'ready'; planKey: string; model: string; estimatedOutputTokens?: number; usd?: number }
  | { status: 'refused'; reason: CadenceListenEstimateRefusal }
);
export type CadenceListenProgressPayload = CadenceListenRunPayload & { status: 'listening' };
export type CadenceListenSectionDiagnostics = Pick<CadenceListenReading, 'droppedSections' | 'sectionOmissions'>;
export type CadenceListenResultPayload = CadenceListenRunPayload & (
  | { status: 'read'; reading: CadenceListenReading }
  | ({ status: 'failed'; reason: CadenceListenFailure } & CadenceListenSectionDiagnostics)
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
