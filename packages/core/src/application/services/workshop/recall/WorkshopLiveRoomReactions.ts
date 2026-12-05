/**
 * Session recall's read of the open room's reactions (ADR 2026-12-04 D11):
 * a types-only port, as bookmarks' is (`WorkshopLiveRoomBookmarks`). Only
 * `transcript.reactions` takes it; recall still never lists, searches or
 * reads the open room's turns any other way.
 *
 * - The host implements it (`WorkshopLiveRoomReactionReader`) over the live
 *   reaction ledger and the full room ledger, never the snapshot window.
 * - It returns only reacted messages on turns the reader could see, by the
 *   room's own audience rule (`isWorkshopTurnVisibleToParticipant`). With no
 *   reader, only turns the whole room sees.
 * - Each row says whether the whole room could see its turn: what decides
 *   whether a result may be published (D11, as bookmarks' D7).
 * - Reading never writes, flushes, or changes what any persona is sent.
 */

import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import type { WorkshopRecallReactedMessage } from '@/application/services/workshop/recall/WorkshopRecallReactions';

export interface WorkshopLiveRoomReactionRow extends WorkshopRecallReactedMessage {
  /** Whether every participant in the room could see the reacted turn. */
  readonly roomVisible: boolean;
}

export interface WorkshopLiveRoomReactionRead {
  /** The open room's own IANA timezone: what its dates are days in. */
  readonly timezone: string;
  /** The room's ledger length. */
  readonly turnCount: number;
  /** Thread order; only what the reader could see. */
  readonly messages: readonly WorkshopLiveRoomReactionRow[];
}

export interface WorkshopLiveRoomReactions {
  readLiveRoomReactions(reader: WorkshopCapabilityPrincipal | undefined): WorkshopLiveRoomReactionRead;
}
