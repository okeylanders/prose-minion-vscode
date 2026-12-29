import type { WorkshopTurn } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import type { WorkshopGoToDropReason } from '@shared/types/workshopTrailerOutcomes';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { parseWorkshopOpenTabRef, type WorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import type { WorkshopRecallOpenTabLink } from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';
import { WORKSHOP_GO_TO_TAG, type WorkshopReplyGoToControl } from '@/utils/workshopReplyGoTo';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import type { WorkshopRecallSavedSession } from '@/application/services/workshop/recall/WorkshopRecallSavedSession';
import type { WorkshopRecallUnavailable } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import { isWorkshopTurnVisibleToParticipant } from './WorkshopRoomAudience';

/**
 * What a saved session's read said of a go-to link's saved ref, before the
 * reply commits (ADR 2026-12-04 D12). `live-session`: the ref names the open
 * room's own session, so the room's ledger decides at settlement.
 */
export type WorkshopSavedGoToVerdict =
  | { readonly kind: 'found' }
  | { readonly kind: 'live-session' }
  | { readonly kind: 'dropped'; readonly reason: Extract<WorkshopGoToDropReason,
    'session-not-found' | 'session-unreadable' | 'sessions-unavailable' | 'ambiguous-session' | 'turn-not-found'> };

/** One reply's saved ref and its read, for that reply only. */
export interface WorkshopReplySavedGoTo {
  readonly reply: string;
  readonly ref: string;
  readonly verdict: WorkshopSavedGoToVerdict;
}

export interface WorkshopReplyGoToContext {
  readonly principal: WorkshopCapabilityPrincipal;
  readonly roomRevision: number;
  readonly liveSessionId: () => string;
  readonly wasDelivered: (ref: string) => boolean;
  /** A saved ref delivered to this participant by a recall result (D12, O4). */
  readonly wasSavedDelivered?: (ref: string) => boolean;
  /** What a delivered link to an open tab comes to now (ADR 2026-10-05, amendment 2026-12-29 T6). */
  readonly openTabLink?: (ref: WorkshopOpenTabRef) => WorkshopRecallOpenTabLink;
  /** The saved ref's read, done before completion; matched to the reply by the caller. */
  readonly saved?: WorkshopReplySavedGoTo;
}

interface GoToRoom {
  readRoomRevision(): number;
  readRoomTurn(turnId: string): WorkshopTurn | undefined;
}

export interface WorkshopReplyGoToSettlement {
  /** A message in this conversation: the thread scrolls. */
  target?: { ref: string };
  /** A saved session, and its message when named: a control opens it in a tab (D13). */
  savedTarget?: { sessionId: string; turnId?: string };
  /** An unsaved tab open in this window, and its message when named: a control shows that tab. */
  tabTarget?: { sessionId: string; turnId?: string };
  drops: WorkshopGoToDropReason[];
}

/** Only a ref delivered to this participant may probe the current ledger, or a saved session. */
export function settleWorkshopReplyGoTo(
  control: WorkshopReplyGoToControl,
  context: WorkshopReplyGoToContext | undefined,
  room: GoToRoom
): WorkshopReplyGoToSettlement {
  const drops: WorkshopGoToDropReason[] = [...control.rejections];
  const ref = control.ref;
  if (!ref) {
    return { drops };
  }
  const current = parseWorkshopCurrentTurnRef(ref);
  const saved = current ? undefined : parseWorkshopSavedTurnRef(ref);
  const tab = current || saved ? undefined : parseWorkshopOpenTabRef(ref);
  if (!current && !saved && !tab) {
    drops.push('malformed');
  } else if (!context) {
    drops.push('not-delivered');
  } else if (context.roomRevision !== room.readRoomRevision() || (current && current.liveSessionId !== context.liveSessionId())) {
    drops.push('room-changed');
  } else if (current) {
    const drop = !context.wasDelivered(ref) ? 'not-delivered' : liveTurnDrop(current.turnId, context.principal, room);
    if (!drop) {
      return { target: { ref }, drops };
    }
    drops.push(drop);
  } else if (saved) {
    const drop = savedDrop(ref, saved, context, room);
    if (!drop) {
      return { savedTarget: saved, drops };
    }
    drops.push(drop);
  } else if (tab) {
    const link = context.wasSavedDelivered?.(ref)
      ? context.openTabLink?.(tab) ?? { kind: 'dropped' as const, reason: 'tab-not-open' as const }
      : { kind: 'dropped' as const, reason: 'not-delivered' as const };
    if (link.kind === 'open') {
      // A tab that holds a saved session is linked by that session, so the link outlives the tab.
      return link.savedSessionId !== undefined
        ? { savedTarget: { ...tab, sessionId: link.savedSessionId }, drops }
        : { tabTarget: tab, drops };
    }
    drops.push(link.reason);
  }
  return { drops };
}

/** What the pre-commit read needs: the persona's delivered refs, and recall's exact read. */
export interface WorkshopReplySavedGoToPorts {
  readonly wasSavedDelivered: (ref: string) => boolean;
  readonly savedSession: (sessionId: string, turnId: string | undefined, signal?: AbortSignal)
    => Promise<WorkshopRecallSavedSession | WorkshopRecallUnavailable>;
}

/**
 * Read a reply's saved ref before completion (ADR 2026-12-04 D12): only a
 * ref delivered to this participant is read, so a guessed id never probes a
 * session file. Undefined when the reply names no saved ref, or one never
 * delivered (settlement then drops it as `not-delivered`).
 */
export async function resolveWorkshopReplySavedGoTo(
  reply: string,
  ports: WorkshopReplySavedGoToPorts,
  signal: AbortSignal
): Promise<WorkshopReplySavedGoTo | undefined> {
  if (!reply.includes(WORKSHOP_GO_TO_TAG)) {
    return undefined;
  }
  const ref = extractWorkshopReplyControls(reply, { memoryOpen: false }).goTo?.ref;
  const saved = ref === undefined || parseWorkshopCurrentTurnRef(ref) ? undefined : parseWorkshopSavedTurnRef(ref);
  if (!ref || !saved || !ports.wasSavedDelivered(ref)) {
    return undefined;
  }
  let read: WorkshopRecallSavedSession | WorkshopRecallUnavailable;
  try {
    read = await ports.savedSession(saved.sessionId, saved.turnId, signal);
  } catch {
    return { reply, ref, verdict: { kind: 'dropped', reason: 'sessions-unavailable' } };
  }
  return { reply, ref, verdict: workshopSavedGoToVerdict(read) };
}

/** A read's answer as settlement's verdict: one closed reason each. */
export function workshopSavedGoToVerdict(read: WorkshopRecallSavedSession | WorkshopRecallUnavailable): WorkshopSavedGoToVerdict {
  if ('available' in read) {
    return { kind: 'dropped', reason: 'sessions-unavailable' };
  }
  switch (read.kind) {
    case 'found':
      return read.turn === 'gone' ? { kind: 'dropped', reason: 'turn-not-found' } : { kind: 'found' };
    case 'live-session':
      return { kind: 'live-session' };
    case 'unknown-session':
      return { kind: 'dropped', reason: 'session-not-found' };
    case 'ambiguous-session':
      return { kind: 'dropped', reason: 'ambiguous-session' };
    case 'busy':
    case 'recovery-required':
    case 'newer-version':
    case 'unreadable':
      return { kind: 'dropped', reason: 'session-unreadable' };
    default:
      return assertNever(read);
  }
}

function liveTurnDrop(turnId: string, principal: WorkshopCapabilityPrincipal, room: GoToRoom): WorkshopGoToDropReason | undefined {
  const turn = room.readRoomTurn(turnId);
  return !turn ? 'turn-not-found' : !isWorkshopTurnVisibleToParticipant(turn, principal) ? 'not-visible' : undefined;
}

/** A saved ref: delivered first (a guessed id never probes), then the read's verdict. */
function savedDrop(
  ref: string,
  saved: { sessionId: string; turnId?: string },
  context: WorkshopReplyGoToContext,
  room: GoToRoom
): WorkshopGoToDropReason | undefined {
  if (!context.wasSavedDelivered?.(ref)) {
    return 'not-delivered';
  }
  const verdict = context.saved?.ref === ref ? context.saved.verdict : undefined;
  if (!verdict) {
    // Delivered, but never read before the commit: nothing says the session is there.
    return 'sessions-unavailable';
  }
  switch (verdict.kind) {
    case 'found':
      return undefined;
    case 'live-session':
      // The open room's own session: its ledger decides, as for a live ref.
      return saved.sessionId !== context.liveSessionId() ? 'room-changed'
        : saved.turnId === undefined ? undefined : liveTurnDrop(saved.turnId, context.principal, room);
    case 'dropped':
      return verdict.reason;
    default:
      return assertNever(verdict);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled go-to verdict: ${JSON.stringify(value)}`);
}
