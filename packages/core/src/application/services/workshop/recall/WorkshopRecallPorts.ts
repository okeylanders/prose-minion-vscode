/**
 * Session recall's port types (ADR 2026-10-05 §2), apart from the service so
 * it stays within its size: the scope the coordinator reports and the listing
 * fields recall may read. The service re-exports them.
 */

import type { WorkshopPersonaId, WorkshopSessionScope } from '@messages';
import type { WorkshopRecallUnavailableReason } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';

export type WorkshopRecallScope =
  | { available: true; liveSessionId: string }
  | { available: false; reason: WorkshopRecallUnavailableReason };

/** Satisfied by WorkshopSessionPersistenceCoordinator. */
export interface WorkshopRecallScopePort {
  recallScope(): WorkshopRecallScope;
}

/**
 * The listing fields recall may read. `preview` and `excerptIdentity` are
 * deliberately absent, so no recall code can reach them (F6).
 */
export interface WorkshopRecallSessionSummary {
  readonly sessionId: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly savedAt?: string;
  readonly timezone: string;
  readonly hostPersonaId: WorkshopPersonaId;
  readonly participantPersonaIds: readonly WorkshopPersonaId[];
  readonly turnCount: number;
  readonly scope?: WorkshopSessionScope;
  readonly excerptLabel?: string;
  /** The session's topics (ADR 2026-12-04 D6): a finding aid, read as text only. */
  readonly description?: { readonly topics: { readonly text: string } };
}
