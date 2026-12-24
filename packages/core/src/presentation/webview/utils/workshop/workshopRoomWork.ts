/**
 * What a Workshop room holds that an Open must never destroy (#74 U4), and
 * whether an in-tab Open may replace the room (U2). Pure.
 *
 * Work is interaction (ADR 2026-11-25 D6d): what the writer or a persona
 * did. A conversation, to-dos or a live guest (what New's confirmation
 * already guards), an excerpt, a shelved excerpt or a context file the
 * writer added (what a full reset also guards), or a staged message
 * attachment. A "Session started" divider alone is not a conversation, and
 * the pinned files the room seed installed (`seeded`) are not the writer's.
 * The host names the same rule once as `workshopRoomHoldsWork` and keeps a
 * displaced room by it (U3); a test holds the two together.
 */

import type { WorkshopContextAttachmentSnapshot, WorkshopPersonaGuestSnapshot } from '@messages';
import { workshopWriterContextAttachmentCount } from '@shared/utils/workshopRoomWork';

export interface WorkshopRoomWorkFacts {
  hasHostConversation: boolean;
  /** Turns drawn plus turns outside the window. */
  turnCount: number;
  /** Of the drawn turns, the host's "Session started" / "Session resumed" dividers, which hold no work. */
  sessionMarkerCount: number;
  todoCount: number;
  liveGuestCount: number;
  hasExcerpt: boolean;
  hasShelvedExcerpt: boolean;
  contextAttachmentCount: number;
  /** Of the context attachments, the pinned files the room seed installed, which hold no work. */
  seededContextAttachmentCount: number;
  /** Pills staged above the composer for the next message. */
  stagedAttachmentCount: number;
}

export interface WorkshopRoomWork {
  /** A conversation, to-dos or a live guest: New asks first. */
  hasReplaceableSessionState: boolean;
  /** An excerpt, a shelved excerpt or context files: a full reset asks first. */
  hasWorkingSet: boolean;
  /**
   * Work an Open must keep (U4, D6d): the two above, except that a session
   * marker alone is no conversation and the seed's pinned files are not the
   * writer's, plus any staged message attachment. New's own confirmation
   * still counts the marker and the seeded files, unchanged; the host's
   * `workshopRoomHoldsWork` skips them the same way.
   */
  holdsWork: boolean;
}

export function workshopRoomWork(facts: WorkshopRoomWorkFacts): WorkshopRoomWork {
  const others = facts.hasHostConversation || facts.todoCount > 0 || facts.liveGuestCount > 0;
  const hasWorkingSet = facts.hasExcerpt || facts.hasShelvedExcerpt || facts.contextAttachmentCount > 0;
  return {
    hasReplaceableSessionState: others || facts.turnCount > 0,
    hasWorkingSet,
    holdsWork: others || facts.turnCount > facts.sessionMarkerCount || facts.hasExcerpt || facts.hasShelvedExcerpt ||
      facts.contextAttachmentCount > facts.seededContextAttachmentCount || facts.stagedAttachmentCount > 0
  };
}

/** What the webview holds of a room, as the host's session state sends it. */
export interface WorkshopRoomWorkSource {
  hasHostConversation: boolean;
  turns: ReadonlyArray<Parameters<typeof isWorkshopSessionMarkerTurn>[0]>;
  /** Turns outside the snapshot window. */
  hiddenTurns: number;
  todos: ReadonlyArray<unknown>;
  personaGuests: ReadonlyArray<Pick<WorkshopPersonaGuestSnapshot, 'liveness'>>;
  excerpt?: unknown;
  shelvedExcerpt?: unknown;
  contextAttachments: ReadonlyArray<Pick<WorkshopContextAttachmentSnapshot, 'seeded'>>;
  /** The pills staged above the composer for the next message. */
  pendingMessageAttachments: ReadonlyArray<unknown>;
}

/** The facts `workshopRoomWork` reads, from the room on screen. The one mapping WorkshopApp and the tests use. */
export function workshopRoomWorkFacts(room: WorkshopRoomWorkSource): WorkshopRoomWorkFacts {
  return {
    hasHostConversation: room.hasHostConversation,
    turnCount: room.turns.length + room.hiddenTurns,
    sessionMarkerCount: room.turns.filter(isWorkshopSessionMarkerTurn).length,
    todoCount: room.todos.length,
    liveGuestCount: room.personaGuests.filter((guest) => guest.liveness === 'live').length,
    hasExcerpt: !!room.excerpt,
    hasShelvedExcerpt: !!room.shelvedExcerpt,
    contextAttachmentCount: room.contextAttachments.length,
    seededContextAttachmentCount: room.contextAttachments.length - workshopWriterContextAttachmentCount(room.contextAttachments),
    stagedAttachmentCount: room.pendingMessageAttachments.length
  };
}

/**
 * Whether an in-tab Open may load over this room: only with nothing to lose,
 * an empty room or a named session with nothing unsaved. Otherwise the
 * session opens in another tab and this room stays as it is.
 *
 * "Nothing unsaved" is the host's Saved status for this room's own named
 * session (PR #420 P3-3): a status for another session, or none yet, is not
 * Saved, so the Open goes to another tab, the side that loses nothing.
 */
export function workshopOpenReplacesRoom(
  work: Pick<WorkshopRoomWork, 'holdsWork'>,
  room: {
    namedSessionId?: string;
    saveStatus?: { sessionId: string; status: 'unsaved' | 'saving' | 'saved' | 'error' };
  }
): boolean {
  if (!work.holdsWork) {
    return true;
  }
  return room.namedSessionId !== undefined
    && room.saveStatus?.sessionId === room.namedSessionId
    && room.saveStatus.status === 'saved';
}

/** The host's "Session started" / "Session resumed" divider: a marker, never work. */
export function isWorkshopSessionMarkerTurn(turn: { kind: string; participant: string; artifact: string }): boolean {
  return turn.kind === 'divider' && turn.participant === 'session' &&
    (turn.artifact === 'session_start' || turn.artifact === 'session_resume');
}
