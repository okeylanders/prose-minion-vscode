/** A read-only view of a single room. Recall cannot reach the ledger or its writers through this port. */
import type { WorkshopCapabilityPrincipal, WorkshopLiveSearchHit } from '@shared/types/workshopCapabilities';

export interface WorkshopLiveRoomSearchIdentity {
  liveSessionId: string;
  roomRevision: number;
}

export interface WorkshopLiveRoomSearch {
  identity(): WorkshopLiveRoomSearchIdentity;
  /** Count every visible matching turn, retaining snippets only for the requested page. */
  read(query: string, reader: WorkshopCapabilityPrincipal | undefined, page: number): {
    total: number;
    hits: WorkshopLiveSearchHit[];
  };
}
