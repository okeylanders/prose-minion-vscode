/** A paid whole-file request. Only the receipt and request can enter a session (saved reports D9–D12). */
import type { InferenceCharges } from '../inferenceContext';
import type { InferenceCostView } from '@shared/utils/inferenceCost';
import type { MessageEnvelope, MessageType } from '../base';
import type { WorkshopToolId } from './participants';
import type { WorkshopPassageSearchScope } from './passageSearch';

export type WorkshopReportBatchStorage = 'project' | 'session';
export type WorkshopReportBatchGap = 'save-failed' | 'too-large' | 'failed' | 'stopped' | 'unsent';

export interface WorkshopReportBatchCounts {
  readonly toolId: WorkshopToolId;
  readonly planned: number;
  readonly dispatched: number;
  readonly saved: number;
  readonly saveFailed: number;
  readonly tooLarge: number;
  readonly failed: number;
  readonly stopped: number;
  readonly unsent: number;
}

export interface WorkshopReportBatchReceipt {
  readonly id: string;
  readonly files: number;
  readonly storage: WorkshopReportBatchStorage;
  readonly stopped: boolean;
  readonly byTool: readonly WorkshopReportBatchCounts[];
  readonly gaps: readonly { label: string; toolId: WorkshopToolId; outcome: WorkshopReportBatchGap }[];
  readonly knownCostUsd: number;
  readonly unknownCosts: number;
  /** Who billed the sent calls (ADR 2026-11-29 addendum D6e): optional, exact, forward-only. */
  readonly charges?: InferenceCharges;
  /** The charges in the one cost helper's words: derived when the turn is sent to the webview, never stored. */
  readonly cost?: InferenceCostView;
  /** Writer turn that committed the one-line private hint to the requesting persona. */
  readonly deliveredWith?: string;
  /** A rewind cut the delivering turn. The hint has already been consumed. */
  readonly consumed?: true;
}

export interface WorkshopReportBatchProgress {
  readonly requestId: string;
  readonly calls: number;
  readonly dispatched: number;
  readonly saved: number;
}

export interface WorkshopReportBatchCard {
  readonly toolIds: readonly WorkshopToolId[];
  readonly scopes: readonly WorkshopPassageSearchScope[];
  readonly excerptVersion?: number;
  readonly cancelled?: true;
  readonly receipt?: WorkshopReportBatchReceipt;
  /** Derived for the current view. Never persisted. */
  readonly running?: WorkshopReportBatchProgress;
}

export interface WorkshopReportBatchPrice {
  readonly files: readonly {
    label: string;
    tooLarge: readonly WorkshopToolId[];
    unavailable: readonly WorkshopToolId[];
  }[];
  readonly calls: number;
  readonly storage: WorkshopReportBatchStorage;
  readonly model: string;
  /** Only a priced plan with an eligible pair is runnable. Zero is a real price. */
  readonly usd?: number;
  readonly planKey?: string;
}

export interface WorkshopReportBatchPress {
  readonly requestId: string;
  readonly turnId: string;
  readonly roomRevision: number;
}
export type WorkshopReportBatchWebviewMessage =
  | MessageEnvelope<WorkshopReportBatchPress> & { type: MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE }
  | MessageEnvelope<WorkshopReportBatchPress> & { type: MessageType.WORKSHOP_REPORT_BATCH_CANCEL }
  | MessageEnvelope<WorkshopReportBatchPress & { planKey: string }> & { type: MessageType.WORKSHOP_REPORT_BATCH_RUN }
  | MessageEnvelope<WorkshopReportBatchPress & { runRequestId: string }> & { type: MessageType.WORKSHOP_REPORT_BATCH_STOP };

export interface WorkshopReportBatchAnswer extends WorkshopReportBatchPress {
  readonly action: 'estimate' | 'run' | 'stop' | 'cancel';
  readonly outcome: 'priced' | 'price-changed' | 'preparing' | 'running' | 'finished' | 'stopping' | 'refused';
  readonly message: string;
  readonly estimate?: WorkshopReportBatchPrice;
  readonly progress?: WorkshopReportBatchProgress;
}

export interface WorkshopReportBatchExtensionMessage extends MessageEnvelope<WorkshopReportBatchAnswer> {
  type: MessageType.WORKSHOP_REPORT_BATCH_RESULT;
}
