import type { WorkshopSavedSessionTabOutcome } from '@prose-minion/core';

/** What the opening needs of the provider and a tab: its reveal-or-open, and the tab that owns a session. */
export interface WorkshopSavedSessionOpener {
  openRecentSession(sessionId: string, currentWorkspace: () => boolean): Promise<string | undefined>;
  namedSessionTab(sessionId: string): WorkshopSavedSessionTab | undefined;
}

export interface WorkshopSavedSessionTab {
  holdsTurn(turnId: string): boolean;
  landOnTurn(payload: { sessionId: string; landing: { kind: 'turn'; turnId: string; part?: number } | { kind: 'turn-gone' } }): void;
}

/**
 * A persona's saved-session link, opened (ADR 2026-12-04 D13; O3): the
 * provider's reveal-or-open (the tab that owns the session, a restored
 * editor, a retained room, or a new tab), then the landing for the tab that
 * holds it, on a split reply's part when one is named (#74). A turn the
 * room no longer holds lands at the end, and says so.
 * The workspace is the one at the press; a change, or another navigation,
 * supersedes it (`openRecentSession`'s rule).
 */
export async function openSavedWorkshopSession(
  opener: WorkshopSavedSessionOpener,
  sessionId: string,
  turnId: string | undefined,
  workspace: () => string,
  part?: number
): Promise<WorkshopSavedSessionTabOutcome> {
  const atPress = workspace();
  const before = opener.namedSessionTab(sessionId);
  let failure: string | undefined;
  try {
    failure = await opener.openRecentSession(sessionId, () => workspace() === atPress);
  } catch {
    return 'failed';
  }
  const tab = opener.namedSessionTab(sessionId);
  if (failure !== undefined || !tab) {
    return 'failed';
  }
  const gone = turnId !== undefined && !tab.holdsTurn(turnId);
  if (turnId !== undefined) {
    tab.landOnTurn({ sessionId, landing: gone ? { kind: 'turn-gone' } : { kind: 'turn', turnId, ...(part !== undefined ? { part } : {}) } });
  }
  return gone ? 'turn-gone' : before ? 'revealed' : 'opened';
}
