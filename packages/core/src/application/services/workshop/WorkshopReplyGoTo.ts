import type { WorkshopTurn } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import type { WorkshopGoToDropReason } from '@shared/types/workshopTrailerOutcomes';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import type { WorkshopReplyGoToControl } from '@/utils/workshopReplyGoTo';
import { isWorkshopTurnVisibleToParticipant } from './WorkshopRoomAudience';

export interface WorkshopReplyGoToContext {
  readonly principal: WorkshopCapabilityPrincipal;
  readonly roomRevision: number;
  readonly liveSessionId: () => string;
  readonly wasDelivered: (ref: string) => boolean;
}

interface GoToRoom {
  readRoomRevision(): number;
  readRoomTurn(turnId: string): WorkshopTurn | undefined;
}

/** Only a ref delivered to this participant may probe the current ledger. */
export function settleWorkshopReplyGoTo(
  control: WorkshopReplyGoToControl,
  context: WorkshopReplyGoToContext | undefined,
  room: GoToRoom
): { target?: {ref: string}; drops: WorkshopGoToDropReason[] } {
  const drops: WorkshopGoToDropReason[] = [...control.rejections];
  const ref = control.ref;
  if (ref) {
    const parsed = parseWorkshopCurrentTurnRef(ref);
    if (!parsed) {
      drops.push('malformed');
    } else if (!context) {
      drops.push('not-delivered');
    } else if (context.roomRevision !== room.readRoomRevision() || parsed.liveSessionId !== context.liveSessionId()) {
      drops.push('room-changed');
    } else if (!context.wasDelivered(ref)) {
      drops.push('not-delivered');
    } else {
      const turn = room.readRoomTurn(parsed.turnId);
      if (!turn) {
        drops.push('turn-not-found');
      } else if (!isWorkshopTurnVisibleToParticipant(turn, context.principal)) {
        drops.push('not-visible');
      } else {
        return { target: { ref }, drops };
      }
    }
  }
  return { drops };
}
