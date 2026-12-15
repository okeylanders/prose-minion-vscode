/** One flag-only request, with the same file vocabulary as problems.read (ADR 2026-11-19 D29). */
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
