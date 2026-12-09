/**
 * A tab following its session file on disk (ADR 2026-12-09 D4, D8).
 *
 * - **`reloading`** arrives just before the host replaces the room: the hook
 *   notes the turn the thread shows at its top while the old room is still
 *   drawn.
 * - **`reloaded`** arrives after the new room's session state: the hook hands
 *   the noted turn to the tab once (`onReloaded`), which says the quiet line
 *   and lands on that turn when the new room holds it.
 * - The composer is never touched. Nothing is persisted.
 */

import * as React from 'react';
import { MessageType, type WorkshopSessionFileSyncMessage } from '@messages';
import { useMessageRouter } from '@hooks/useMessageRouter';
import { workshopTopVisibleTurnId } from '@utils/workshop/workshopSessionFileSync';

const THREAD_SCROLLER = '.pm-ws-thread';

export interface WorkshopSessionFileSyncState {
  /** Nothing is shown from state: the reload is told through `onReloaded`. */
  readonly noted?: undefined;
}

export interface WorkshopSessionFileSyncActions {
  handleSync: (message: WorkshopSessionFileSyncMessage) => void;
}

export type WorkshopSessionFileSyncPersistence = Record<string, never>;

export type UseWorkshopSessionFileSyncReturn = WorkshopSessionFileSyncState & WorkshopSessionFileSyncActions & {
  persistedState: WorkshopSessionFileSyncPersistence;
};

export function useWorkshopSessionFileSync(options: {
  /** The clean tab loaded the file on disk; `turnId` is the turn it showed before, when there was one. */
  onReloaded: (turnId: string | undefined) => void;
  /** The thread's scroller, where the top turn is read; the Workshop's own by default. */
  scroller?: () => Element | null;
}): UseWorkshopSessionFileSyncReturn {
  const noted = React.useRef<{ syncId: string; turnId: string | undefined }>();
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const handleSync = React.useCallback((message: WorkshopSessionFileSyncMessage) => {
    const { syncId, state } = message.payload;
    if (state === 'reloading') {
      const scroller = optionsRef.current.scroller?.() ?? document.querySelector(THREAD_SCROLLER);
      noted.current = { syncId, turnId: workshopTopVisibleTurnId(scroller) };
      return;
    }
    const turnId = noted.current?.syncId === syncId ? noted.current.turnId : undefined;
    noted.current = undefined;
    optionsRef.current.onReloaded(turnId);
  }, []);

  useMessageRouter({ [MessageType.WORKSHOP_SESSION_FILE_SYNC]: handleSync });

  return { handleSync, persistedState: {} };
}
