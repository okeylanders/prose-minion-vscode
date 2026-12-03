import {
  CURRENT_WORKSHOP_PERSISTED_SESSION_SCHEMA_VERSION,
  WorkshopPersistedSessionV2,
  WorkshopPersistedSummaryV1
} from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import type {
  WorkshopRetainedArchiveEntry
} from '@/application/services/workshop/session/WorkshopSessionRewind';

export interface WorkshopBranchCheckpointInput {
  sessionId: string;
  title: string;
  /** The branch time: creation and temporal start alike. */
  now: string;
  /** The source session's timezone, which a branch keeps. */
  timezone: string;
  /** Built from the cut room, so the browser describes the branch. */
  summary: WorkshopPersistedSummaryV1;
  workshop: WorkshopSessionStateV1;
  conversations: WorkshopRetainedArchiveEntry[];
}

/**
 * The unsaved branch's in-memory checkpoint (ADR 2026-09-30 §7): the cut room in
 * a new envelope. Its temporal state is a fresh start in the source's
 * timezone with no persona notices. Opening it queues a resume frame for
 * every retained persona, and a fresh persona gets its own session-start
 * frame. No lineage is recorded in v1.
 */
export function workshopBranchCheckpoint(
  input: WorkshopBranchCheckpointInput
): WorkshopPersistedSessionV2 {
  return {
    schemaVersion: CURRENT_WORKSHOP_PERSISTED_SESSION_SCHEMA_VERSION,
    sessionId: input.sessionId,
    title: input.title,
    createdAt: input.now,
    updatedAt: input.now,
    temporal: {
      schemaVersion: 1,
      startedAt: input.now,
      timezone: input.timezone,
      lastActivityAt: input.now,
      personaNotices: []
    },
    summary: input.summary,
    workshop: input.workshop,
    conversations: input.conversations
  };
}
