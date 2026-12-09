import * as React from 'react';
import type { StreamStartedMessage, StreamCompleteMessage, WorkshopSendAcknowledgedMessage, WorkshopSessionStateMessage, WorkshopTurnMessage } from '@messages';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';

type Submission = NonNullable<WorkshopTurnMessage['payload']['writerSubmission']>;

/** One writer send may move this webview once. Replaying the ledger never arms it. */
export function useWorkshopRoomSearchView(cancelAutoPage: () => void) {
  const room = React.useRef<{ revision: number; id?: string }>();
  const intent = React.useRef<(Submission & { moved: boolean; requestId?: string })>();
  const dragScrollTop = React.useRef<number>();
  const landing = React.useRef<string>();
  const heldAt = React.useRef<string>();
  const holdScroll = React.useRef(false);

  const handleSessionState = React.useCallback(({ payload }: WorkshopSessionStateMessage) => {
    const { roomRevision, liveSessionId } = payload.session;
    if (room.current?.revision !== roomRevision || room.current?.id !== liveSessionId) {
      intent.current = undefined;
      landing.current = undefined;
      heldAt.current = undefined;
      holdScroll.current = false;
      room.current = { revision: roomRevision, id: liveSessionId };
      cancelAutoPage();
    }
  }, [cancelAutoPage]);

  const noteSubmission = React.useCallback((submissionId: string, roomRevision: number) => {
    cancelAutoPage();
    landing.current = undefined;
    heldAt.current = undefined;
    holdScroll.current = false;
    intent.current = { submissionId, roomRevision, moved: false };
  }, [cancelAutoPage]);

  const noteMovement = React.useCallback(() => {
    if (intent.current) {
      intent.current.moved = true;
      holdScroll.current = true;
    }
    landing.current = undefined;
    cancelAutoPage();
  }, [cancelAutoPage]);
  React.useEffect(() => {
    const visibilityChanged = () => { if (document.hidden) { noteMovement(); } };
    const endDrag = () => { dragScrollTop.current = undefined; };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', noteMovement);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('blur', noteMovement);
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [noteMovement]);

  const handleAcknowledged = React.useCallback(({ payload }: WorkshopSendAcknowledgedMessage) => {
    if (!payload.accepted && intent.current?.submissionId === payload.submissionId
      && intent.current.roomRevision === payload.roomRevision) {
      intent.current = undefined;
      holdScroll.current = false;
    }
  }, []);

  const handleStreamStarted = React.useCallback(({ payload }: StreamStartedMessage) => {
    if (payload.domain === 'workshop' && intent.current && !intent.current.requestId) {
      intent.current.requestId = payload.requestId;
    }
  }, []);
  const handleStreamComplete = React.useCallback(({ payload }: StreamCompleteMessage) => {
    if (payload.domain === 'workshop' && payload.cancelled && intent.current?.requestId === payload.requestId) {
      intent.current = undefined;
      holdScroll.current = false;
    }
  }, []);

  const threadMovement: React.HTMLAttributes<HTMLDivElement> = {
    onWheelCapture: noteMovement, onTouchMoveCapture: noteMovement,
    // A click in the gutter or a text selection need not scroll. Track the genuine drag until it moves the viewport.
    onPointerDownCapture: event => { dragScrollTop.current = event.currentTarget.scrollTop; },
    onScroll: event => {
      if (dragScrollTop.current !== undefined && dragScrollTop.current !== event.currentTarget.scrollTop) { noteMovement(); }
    },
    onKeyDownCapture: event => {
      if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)
        && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) { noteMovement(); }
    }
  };

  const canJump = React.useCallback((ref: string): boolean => {
    const target = parseWorkshopCurrentTurnRef(ref);
    return target !== undefined && target.liveSessionId === room.current?.id;
  }, []);
  const handleTurn = React.useCallback(({ payload }: WorkshopTurnMessage) => {
    const { turn, writerSubmission } = payload;
    if (heldAt.current && heldAt.current !== turn.id) {
      heldAt.current = undefined;
      holdScroll.current = false;
    }
    const sent = intent.current;
    if (!sent || writerSubmission?.submissionId !== sent.submissionId
      || writerSubmission.roomRevision !== sent.roomRevision || room.current?.revision !== sent.roomRevision) { return; }
    intent.current = undefined;
    const ref = turn.goToTurn?.ref;
    if (!sent.moved && ref && canJump(ref) && !document.hidden && !document.querySelector('[role="dialog"][aria-modal="true"]')) {
      landing.current = ref;
      holdScroll.current = true;
    }
    if (holdScroll.current) { heldAt.current = turn.id; }
  }, [canJump]);
  const takeLanding = React.useCallback(() => {
    const ref = landing.current;
    landing.current = undefined;
    return ref;
  }, []);
  return { handleSessionState, handleStreamStarted, handleStreamComplete, threadMovement, noteSubmission, noteMovement, handleAcknowledged, canJump, handleTurn, takeLanding, holdScroll };
}
