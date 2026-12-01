import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import type { WorkshopExcerptTruncation } from '@messages';

/** Immutable values supplied by the participant turn. A selected body comes only from its actual send. */
export interface WorkshopMeasureContext {
  readonly excerpt?: string;
  readonly excerptTruncation?: Readonly<WorkshopExcerptTruncation>;
  readonly selectedTexts: readonly string[];
  readonly signal: AbortSignal;
}

/** Rows already have stable source order, safe display labels and bounded prose fields. */
export type WorkshopMeasureOutcome =
  | { readonly kind: 'rows'; readonly rows: readonly string[]; readonly sources: number; readonly omitted: number }
  | { readonly kind: 'refused'; readonly reason: string };

/** The window's deterministic services. Only a first request reads sources. */
export interface WorkshopMeasurePort {
  run(request: WorkshopMeasureFirstRequest, context: WorkshopMeasureContext): Promise<WorkshopMeasureOutcome>;
}
