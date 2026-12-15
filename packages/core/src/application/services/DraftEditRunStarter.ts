/** Workshop's flag-only port (ADR 2026-10-21 and 2026-11-19, 2026-12-15). */
import type { CraftFlagCategory, CraftFlagsOutcome } from '@/domain/models/CraftFlag';
import type { DraftEditOutcome } from '@/domain/models/DraftEdit';

/** Resolved by the host for each request. Never accept a URI or offsets directly from a card. */
export type DraftEditRunRequest = {
  readonly uri: string;
  /** Absence means the whole document. Check the verified excerpt again in the live buffer. */
  readonly selection?:
    | { readonly start: number; readonly end: number; readonly text: string }
    | { readonly startLine: number; readonly endLine: number; readonly text: string };
} & (
  | { readonly pass: 'proofread' }
  | { readonly pass: 'craft-flags'; readonly categories?: readonly CraftFlagCategory[] }
);

export interface DraftEditRunEstimate {
  readonly kind: 'ready';
  readonly planKey: string;
  readonly words: number;
  readonly calls: number;
  readonly model: string;
  readonly usd: number;
  readonly reads: 'document' | 'selection';
  readonly categories?: readonly CraftFlagCategory[];
  readonly excluded: number;
}

export type DraftEditRunRefusal =
  | Extract<DraftEditOutcome | CraftFlagsOutcome, { kind: 'empty' | 'busy' | 'changed' | 'too-long' | 'unconfigured' | 'reasoning-required' }>
  | { readonly kind: 'no-categories'; readonly excluded: number }
  | { readonly kind: 'unavailable' | 'unsupported' | 'price-unavailable' | 'selection-changed' | 'withdrawn' };

export type DraftEditRunResult =
  | DraftEditRunRefusal
  | { readonly kind: 'price-changed'; readonly estimate: DraftEditRunEstimate }
  | { readonly kind: 'ran'; readonly pass: 'proofread'; readonly outcome: DraftEditOutcome }
  | { readonly kind: 'ran'; readonly pass: 'craft-flags'; readonly outcome: CraftFlagsOutcome };

export interface DraftEditRunApproval {
  readonly planKey: string;
  /** Explicit Stop. Room disposal withdraws permission to start only. */
  readonly signal: AbortSignal;
  /** Native progress can stop this same operation after the room releases its slot. */
  stop(): void;
  /** Resolve the same catalog key or pinned file again after all asynchronous pricing. */
  revalidate(): Promise<boolean>;
  /** Check the room, single-use claim and excerpt version synchronously. */
  stillAuthorized(): boolean;
  /** The operation has passed to the document and can outlive its originating room. */
  dispatched(): void;
}

export interface DraftEditRunStarter {
  estimate(request: DraftEditRunRequest): Promise<DraftEditRunEstimate | DraftEditRunRefusal>;
  run(request: DraftEditRunRequest, approval: DraftEditRunApproval): Promise<DraftEditRunResult>;
}
