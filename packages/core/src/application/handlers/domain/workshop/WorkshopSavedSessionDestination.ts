/**
 * Where a saved session opens from inside a tab without replacing that tab's
 * room (ADR 2026-12-04 D13; ADR 2026-11-25, addendum of 2026-12-08, #74).
 * Two routes call it, never a copy of it:
 * - a persona's saved-session link (`WorkshopSavedSessionOpenHandler`), once
 *   it has read the link from the reply;
 * - the saved-item screens' Open at message and the in-tab Open of a room
 *   with work (`WorkshopTodoBrowserHandler`'s reveal route), which name the
 *   session by the host-built id their rows carry.
 *
 * In order: this tab's own session (`this-room`; the caller scrolls or does
 * nothing); a tab that already holds it (O3), with no read first; otherwise
 * recall's exact `savedSession` read, so a session that is gone, being saved
 * in another window, left mid-save or claimed by two files opens no tab; then,
 * unless the writer moved on meanwhile, the panel's reveal-or-open, which
 * lands the destination tab on the message (and on a split reply's part).
 *
 * It logs nothing: each route logs its own ids and the outcome.
 */

import type { WorkshopUiActions } from '@handlers/MessageHandlerContracts';
import type { WorkshopBookmarkBrowserPort } from '@handlers/domain/workshop/WorkshopBookmarkBrowserHandler';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopRecallSavedSession } from '@/application/services/workshop/recall/WorkshopRecallSavedSession';
import type { WorkshopRecallUnavailable } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import type { WorkshopSavedSessionOpenOutcome } from '@messages';

/** The room facts the destination reads. */
export interface WorkshopSavedSessionDestinationRoom {
  isSessionOperationPending(): boolean;
  openRoomIdentity(): { sessionId: string; namedSessionId?: string };
  /** The other room that holds a named session now, if any (ADR 2026-11-25 D4). */
  otherNamedSessionOwner(sessionId: string): string | undefined;
}

export interface WorkshopSavedSessionDestinationPorts {
  readonly session: Pick<WorkshopSessionService, 'readRoomRevision'>;
  readonly room: WorkshopSavedSessionDestinationRoom;
  readonly read: Pick<WorkshopBookmarkBrowserPort, 'savedSession' | 'openTabLink' | 'openTabDestination'>;
  /** Absent outside the Workshop panel: every open then answers `failed`. */
  readonly openTab?: WorkshopUiActions['openSavedWorkshopSession'];
}

export interface WorkshopSavedSessionDestinationTarget {
  sessionId: string;
  /** The message to land on; none opens the session where it stands. */
  turnId?: string;
  /** One part of a split reply (the Reactions tab), only beside a turn. */
  part?: number;
}

/** Outcomes the destination itself can reach; `room-changed` is the press's refusal. */
export type WorkshopSavedSessionDestinationOutcome =
  | Exclude<WorkshopSavedSessionOpenOutcome, 'refused' | 'tab-closed'>
  | 'room-changed';

/**
 * Open a saved session somewhere other than over this room. The caller has
 * already waited out any room replacement and checked `roomRevision`.
 */
export async function openWorkshopSavedSessionElsewhere(
  ports: WorkshopSavedSessionDestinationPorts,
  target: WorkshopSavedSessionDestinationTarget,
  roomRevision: number
): Promise<WorkshopSavedSessionDestinationOutcome> {
  const { session, room, read, openTab } = ports;
  const identity = room.openRoomIdentity();
  if (target.sessionId === identity.namedSessionId || target.sessionId === identity.sessionId) {
    return 'this-room';
  }
  if (!openTab) {
    return 'failed';
  }
  // A persona link names no part: its call stays exactly as it was.
  const open = (): Promise<WorkshopSavedSessionDestinationOutcome> => target.turnId !== undefined && target.part !== undefined
    ? openTab(target.sessionId, target.turnId, target.part)
    : openTab(target.sessionId, target.turnId);
  // O3: a tab that holds it is shown, with no read first.
  if (room.otherNamedSessionOwner(target.sessionId) !== undefined) {
    return open();
  }
  const verdict = savedSessionOpenVerdict(await read.savedSession(target.sessionId, target.turnId));
  if (verdict !== 'open') {
    return verdict;
  }
  // The writer may have moved on while the session was read (PR #417 Astra P2): a replacement queued or
  // landed means this press belongs to a room no longer shown, so nothing opens after the newer navigation.
  if (room.isSessionOperationPending() || session.readRoomRevision() !== roomRevision) {
    return 'room-changed';
  }
  // Another tab may have opened it meanwhile: the provider's reveal-or-open shows that tab.
  return open();
}

/** A read's answer: open, or why no tab opens (the design's frame 7). */
export function savedSessionOpenVerdict(
  read: WorkshopRecallSavedSession | WorkshopRecallUnavailable
): 'open' | Extract<WorkshopSavedSessionOpenOutcome, 'this-room' | 'session-gone' | 'session-busy' | 'recovery-required' | 'newer-version' | 'ambiguous-session' | 'failed'> {
  if ('available' in read) {
    return 'failed';
  }
  switch (read.kind) {
    case 'found':
      return 'open';
    case 'live-session':
      return 'this-room';
    case 'unknown-session':
      return 'session-gone';
    case 'ambiguous-session':
      return 'ambiguous-session';
    case 'busy':
      return 'session-busy';
    case 'recovery-required':
      return 'recovery-required';
    case 'newer-version':
      return 'newer-version';
    case 'unreadable':
      return 'failed';
    default:
      return assertNever(read);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled saved-session read: ${JSON.stringify(value)}`);
}
