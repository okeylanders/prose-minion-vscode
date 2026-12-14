/**
 * What a Workshop room holds that an Open must never destroy (#74 U4), and
 * whether an in-tab Open may replace the room (U2). Pure.
 *
 * Work is New's rule: a conversation, to-dos or a live guest (what New's
 * confirmation already guards), or an excerpt, a shelved excerpt or context
 * files (what a full reset also guards). A "Session started" divider alone
 * is not a conversation. The host names the same rule once as
 * `workshopRoomHoldsWork` and keeps a displaced room by it (U3).
 */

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
}

export interface WorkshopRoomWork {
  /** A conversation, to-dos or a live guest: New asks first. */
  hasReplaceableSessionState: boolean;
  /** An excerpt, a shelved excerpt or context files: a full reset asks first. */
  hasWorkingSet: boolean;
  /**
   * Work an Open must keep (U4): the two above, except that a session
   * marker alone is no conversation. New's own confirmation still counts it,
   * unchanged; the host's `workshopRoomHoldsWork` skips it the same way.
   */
  holdsWork: boolean;
}

export function workshopRoomWork(facts: WorkshopRoomWorkFacts): WorkshopRoomWork {
  const others = facts.hasHostConversation || facts.todoCount > 0 || facts.liveGuestCount > 0;
  const hasWorkingSet = facts.hasExcerpt || facts.hasShelvedExcerpt || facts.contextAttachmentCount > 0;
  return {
    hasReplaceableSessionState: others || facts.turnCount > 0,
    hasWorkingSet,
    holdsWork: others || facts.turnCount > facts.sessionMarkerCount || hasWorkingSet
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
