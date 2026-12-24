/** One flag-only request, with the same file vocabulary as problems.read (ADR 2026-11-19 D29). */
import type { InferenceCharges } from '../inferenceContext';
import type { InferenceCostView } from '@shared/utils/inferenceCost';
import type { MessageEnvelope, MessageType } from '../base';
import type { WorkshopCapabilityFileTarget } from '@shared/types/workshopCapabilities';
import type { CraftFlagCategory } from '@/domain/models/CraftFlag';

export type WorkshopDraftEditRequest = {
  readonly file: WorkshopCapabilityFileTarget;
} & (
  | { readonly pass: 'proofread' }
  | { readonly pass: 'craft-flags'; readonly categories?: readonly CraftFlagCategory[] }
);

/** A durable claim without an answer has unknown cost. It can never start another run. */
export type WorkshopDraftEditCard = WorkshopDraftEditRequest & {
  readonly label: string;
  /** Identity of the authorized file without saving its absolute path. */
  readonly fileKey: string;
  /** Derived on posting only. Never accepted by the persisted codec. */
  readonly running?: { readonly requestId: string; readonly dispatched: boolean };
  readonly cancelled?: true;
  readonly excerptVersion?: number;
  readonly lines?: { readonly start: number; readonly end: number };
  readonly claim?: {
    readonly id: string;
    readonly scope: 'document' | 'selection';
    readonly result?: WorkshopDraftEditResult;
  };
};

export type WorkshopDraftEditResult = {
  readonly costUsd?: number;
  /** Who billed the run's calls (ADR 2026-11-29 addendum D6e): optional, exact, forward-only. */
  readonly charges?: InferenceCharges;
  /** The charges in the one cost helper's words: derived when the turn is sent to the webview, never stored. */
  readonly cost?: InferenceCostView;
  /** Set with the writer message that carried the report to this card's author. */
  readonly deliveredWith?: string;
} & (
  | { readonly kind: 'cancelled' | 'closed' | 'failed' }
  | {
      readonly kind: 'completed';
      readonly flagged: number;
      readonly byCategory: Readonly<Record<string, number>>;
      readonly dropped: number;
      readonly rejected: number;
      readonly excluded: number;
      readonly interrupted?: 'key-changed' | 'provider';
    }
);

/** The webview sends ids and a scope. The ledger and the checked estimate supply everything else. */
export interface WorkshopDraftEditPress {
  readonly requestId: string;
  readonly turnId: string;
  readonly roomRevision: number;
  readonly scope: 'document' | 'selection';
}

export interface WorkshopDraftEditPrice {
  readonly planKey: string;
  readonly words: number;
  readonly calls: number;
  readonly model: string;
  readonly usd: number;
  readonly reads: 'document' | 'selection';
  readonly categories?: readonly CraftFlagCategory[];
  readonly excluded: number;
}

export type WorkshopDraftEditWebviewMessage =
  | MessageEnvelope<WorkshopDraftEditPress> & { type: MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE }
  | MessageEnvelope<WorkshopDraftEditPress> & { type: MessageType.WORKSHOP_DRAFT_EDIT_CANCEL }
  | MessageEnvelope<WorkshopDraftEditPress & { planKey: string }> & { type: MessageType.WORKSHOP_DRAFT_EDIT_RUN }
  | MessageEnvelope<WorkshopDraftEditPress & { runRequestId: string }> & { type: MessageType.WORKSHOP_DRAFT_EDIT_STOP };

export interface WorkshopDraftEditAnswer extends WorkshopDraftEditPress {
  readonly action: 'estimate' | 'run' | 'stop' | 'cancel';
  readonly outcome: 'priced' | 'price-changed' | 'preparing' | 'running' | 'finished' | 'stopping' | 'refused';
  readonly message: string;
  readonly estimate?: WorkshopDraftEditPrice;
}

export interface WorkshopDraftEditExtensionMessage extends MessageEnvelope<WorkshopDraftEditAnswer> {
  type: MessageType.WORKSHOP_DRAFT_EDIT_RESULT;
}
