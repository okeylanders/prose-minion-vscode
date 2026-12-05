/**
 * What the saved-item screens' handlers are given (ADR 2026-12-04 D3, D5):
 * the room's id, its pager over saved sessions, and the window's open rooms.
 * Built in `extension.ts` and placed in `CoreServices`; no handler builds them.
 */

import type { WorkshopSavedScreenPager } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import type { WorkshopOpenRoomTodos } from '@/application/services/workshop/savedScreens/WorkshopOpenRoomTodos';

export interface WorkshopSavedScreenPorts {
  readonly roomId: string;
  readonly pager: WorkshopSavedScreenPager;
  readonly openRooms: WorkshopOpenRoomTodos;
}
