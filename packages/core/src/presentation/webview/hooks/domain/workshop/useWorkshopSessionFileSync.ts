/**
 * A tab following its session file on disk (ADR 2026-12-09 D4, D5, D7, D8).
 *
 * - **`reloading`** arrives just before the host replaces the room: the hook
 *   notes the turn the thread shows at its top while the old room is still
 *   drawn.
 * - **`reloaded`** arrives after the new room's session state: the hook hands
 *   the noted turn to the tab once (`onReloaded`), which says the quiet line
 *   and lands on that turn when the new room holds it.
 * - **`changed` and `removed`** raise the banner for the room on screen;
 *   `settled` clears it. The host decides; the hook only holds what it said.
 * - **A choice carries ids only** (`choose`): the banner's sync, its room and
 *   a webview-minted `requestId`. One at a time; only the pending answer is
 *   taken. A choice that didn't land leaves its words under the banner.
 * - The composer is never touched. Nothing is persisted.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopSessionFileSyncChoice,
  type WorkshopSessionFileSyncChoicePayload,
  type WorkshopSessionFileSyncChoiceResultMessage,
  type WorkshopSessionFileSyncMessage
} from '@messages';
import { useMessageRouter } from '@hooks/useMessageRouter';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import {
  workshopSessionFileChoiceWords,
  workshopTopVisibleTurnId,
  type WorkshopSessionFileBannerView
} from '@utils/workshop/workshopSessionFileSync';

const THREAD_SCROLLER = '.pm-ws-thread';
const SOURCE = 'webview.workshop.sessionFileSync';

export interface WorkshopSessionFileSyncState {
  /** The banner the host raised, with the room it was raised for; the tab shows it only for that room. */
  banner?: WorkshopSessionFileBannerView;
  /** The choice the host is working on. */
  pendingChoice?: WorkshopSessionFileSyncChoice;
  /** What the last choice that didn't land said. */
  choiceError?: string;
}

export interface WorkshopSessionFileSyncActions {
  handleSync: (message: WorkshopSessionFileSyncMessage) => void;
  handleChoiceResult: (message: WorkshopSessionFileSyncChoiceResultMessage) => void;
  choose: (choice: WorkshopSessionFileSyncChoice) => void;
}

export type WorkshopSessionFileSyncPersistence = Record<string, never>;

export type UseWorkshopSessionFileSyncReturn = WorkshopSessionFileSyncState & WorkshopSessionFileSyncActions & {
  persistedState: WorkshopSessionFileSyncPersistence;
};

const NO_PERSISTENCE: WorkshopSessionFileSyncPersistence = {};

export function useWorkshopSessionFileSync(options: {
  /** The tab loaded the file on disk; `turnId` is the turn it showed before, when there was one. */
  onReloaded: (turnId: string | undefined) => void;
  /** A choice landed; `recoveryTitle` is the banner's, for Save mine as a copy's line. */
  onChoiceDone?: (choice: WorkshopSessionFileSyncChoice, recoveryTitle: string | undefined) => void;
  /** The thread's scroller, where the top turn is read; the Workshop's own by default. */
  scroller?: () => Element | null;
}): UseWorkshopSessionFileSyncReturn {
  const vscode = useVSCodeApi();
  const [banner, setBanner] = React.useState<WorkshopSessionFileBannerView>();
  const [pendingChoice, setPendingChoice] = React.useState<WorkshopSessionFileSyncChoice>();
  const [choiceError, setChoiceError] = React.useState<string>();
  const noted = React.useRef<{ syncId: string; turnId: string | undefined }>();
  const bannerRef = React.useRef<WorkshopSessionFileBannerView>();
  const pending = React.useRef<{ requestId: string; choice: WorkshopSessionFileSyncChoice; banner: WorkshopSessionFileBannerView }>();
  const ids = React.useRef({ prefix: `ws-session-file-${Math.random().toString(36).slice(2, 10)}`, count: 0 });
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const showBanner = React.useCallback((next: WorkshopSessionFileBannerView | undefined) => {
    // Another room's banner: what an earlier room's choice said is not about it (PR #445 release review P3-7).
    if (next && bannerRef.current && next.roomRevision !== bannerRef.current.roomRevision) {
      setChoiceError(undefined);
    }
    bannerRef.current = next;
    setBanner(next);
  }, []);

  const clearBanner = React.useCallback(() => {
    showBanner(undefined);
    pending.current = undefined;
    setPendingChoice(undefined);
    setChoiceError(undefined);
  }, [showBanner]);

  const handleSync = React.useCallback((message: WorkshopSessionFileSyncMessage) => {
    const { syncId, state, roomRevision, recoveryTitle } = message.payload;
    switch (state) {
      case 'reloading': {
        const scroller = optionsRef.current.scroller?.() ?? document.querySelector(THREAD_SCROLLER);
        noted.current = { syncId, turnId: workshopTopVisibleTurnId(scroller) };
        return;
      }
      case 'reloaded': {
        const turnId = noted.current?.syncId === syncId ? noted.current.turnId : undefined;
        noted.current = undefined;
        clearBanner();
        optionsRef.current.onReloaded(turnId);
        return;
      }
      case 'changed':
      case 'removed':
      case 'waiting':
        // A choice's words stay: a stale choice's banner is posted afresh, and its words describe it.
        showBanner({ syncId, roomRevision, state, ...(recoveryTitle !== undefined ? { recoveryTitle } : {}) });
        return;
      case 'settled':
        clearBanner();
        return;
    }
  }, [clearBanner, showBanner]);

  const choose = React.useCallback((choice: WorkshopSessionFileSyncChoice) => {
    const shown = bannerRef.current;
    if (!shown || pending.current) {
      return;
    }
    ids.current.count += 1;
    const requestId = `${ids.current.prefix}-${ids.current.count}`;
    pending.current = { requestId, choice, banner: shown };
    setPendingChoice(choice);
    setChoiceError(undefined);
    // Ids only (D5): no title, no path.
    const payload: WorkshopSessionFileSyncChoicePayload = { requestId, syncId: shown.syncId, roomRevision: shown.roomRevision, choice };
    vscode.postMessage({ type: MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE, source: SOURCE, payload, timestamp: Date.now() });
  }, [vscode]);

  const handleChoiceResult = React.useCallback((message: WorkshopSessionFileSyncChoiceResultMessage) => {
    const owner = pending.current;
    if (!owner || owner.requestId !== message.payload.requestId) {
      return;
    }
    pending.current = undefined;
    setPendingChoice(undefined);
    const outcome = message.payload.outcome;
    if (outcome === 'done') {
      optionsRef.current.onChoiceDone?.(owner.choice, owner.banner.recoveryTitle);
      return;
    }
    const shown = bannerRef.current;
    // A banner for another room meanwhile: the old room's answer is not said under it (P3-7).
    if (shown && shown.roomRevision !== owner.banner.roomRevision) {
      return;
    }
    setChoiceError(workshopSessionFileChoiceWords(outcome, shown ?? owner.banner));
  }, []);

  useMessageRouter({
    [MessageType.WORKSHOP_SESSION_FILE_SYNC]: handleSync,
    [MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT]: handleChoiceResult
  });

  return {
    banner, pendingChoice, choiceError,
    handleSync, handleChoiceResult, choose,
    persistedState: NO_PERSISTENCE
  };
}
