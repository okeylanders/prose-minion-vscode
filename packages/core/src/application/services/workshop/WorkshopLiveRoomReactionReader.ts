/**
 * The host's side of recall's live-room reactions port (ADR 2026-12-04 D11):
 * the open room's reacted messages, read from the full ledger, filtered by
 * the room's own audience rule. It reads; it never writes, flushes, or
 * notifies, so asking changes nothing any persona is sent. Built only in
 * `extension.ts`, beside the bookmark reader.
 */

import type { WorkshopPersonaId, WorkshopTurn, WorkshopTurnReaction } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import {
  isWorkshopTurnVisibleToParticipant,
  workshopTurnAudience
} from '@/application/services/workshop/WorkshopRoomAudience';
import { workshopRecallReactedMessages } from '@/application/services/workshop/recall/WorkshopRecallReactions';
import type {
  WorkshopLiveRoomReactionRead,
  WorkshopLiveRoomReactions
} from '@/application/services/workshop/recall/WorkshopLiveRoomReactions';

/** Satisfied by WorkshopSessionService: defensive reads. */
export interface WorkshopLiveRoomReactionLedger {
  readRoomLedger(): WorkshopTurn[];
  readRoomReactions(): WorkshopTurnReaction[];
  getSelectedPersonaId(): WorkshopPersonaId;
}

export class WorkshopLiveRoomReactionReader implements WorkshopLiveRoomReactions {
  constructor(
    private readonly room: WorkshopLiveRoomReactionLedger,
    /** The open room's timezone, as its time service holds it. */
    private readonly timezone: () => string
  ) {}

  readLiveRoomReactions(reader: WorkshopCapabilityPrincipal | undefined): WorkshopLiveRoomReactionRead {
    const turns = this.room.readRoomLedger();
    const byId = new Map(turns.map((turn) => [turn.id, turn]));
    const messages = workshopRecallReactedMessages(turns, this.room.readRoomReactions(), this.room.getSelectedPersonaId())
      .flatMap((row) => {
        const turn = byId.get(row.turnId)!;
        const roomVisible = workshopTurnAudience(turn).kind === 'room';
        const visible = reader ? isWorkshopTurnVisibleToParticipant(turn, reader) : roomVisible;
        return visible ? [{ ...row, roomVisible }] : [];
      });
    return { timezone: this.timezone(), turnCount: turns.length, messages };
  }
}
