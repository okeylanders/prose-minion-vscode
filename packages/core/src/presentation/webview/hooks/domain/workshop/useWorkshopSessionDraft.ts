/**
 * The helper's session drafts as the webview asks for them (ADR 2026-12-04
 * D7): the Save and Export sheets on opening and on a press, and a browser
 * row's Draft again. Transport and correlation only; the sheets hold their
 * own state (`workshopSessionDraftSheet`).
 *
 * - **Ids only.** A request names the room's revision or a saved session's
 *   id; the host reads the turns itself.
 * - **One draft at a time, by owner.** A new request stops the one before
 *   it; only the pending request's answer is taken, and only the owner that
 *   asked reads it.
 * - **Stopping** (design Q4): a sheet's Close and Save, and unmount, tell the
 *   host to abort; nothing lands after.
 *
 * It persists nothing.
 */

import * as React from 'react';
import {
  MessageType,
  type WorkshopSessionDraftOutcome,
  type WorkshopSessionDraftReason,
  type WorkshopSessionDraftResultMessage,
  type WorkshopSessionDraftTrigger,
  type WorkshopSessionTopics
} from '@messages';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

/** Who asked: the Save sheet, the Export sheet, or a saved session's row. */
export type WorkshopSessionDraftOwner = 'save' | 'export' | `row:${string}`;

export interface WorkshopSessionDraftAnswer {
  readonly owner: WorkshopSessionDraftOwner;
  readonly requestId: string;
  readonly trigger: WorkshopSessionDraftTrigger;
  readonly outcome: WorkshopSessionDraftOutcome;
  readonly reason?: WorkshopSessionDraftReason;
  readonly name?: string;
  readonly topics?: WorkshopSessionTopics;
}

export interface WorkshopSessionDraftState {
  /** The last answer taken; a sheet reads it when its owner and request match. */
  readonly answer?: WorkshopSessionDraftAnswer;
}

export interface WorkshopSessionDraftActions {
  /** Asks for the open room (`roomRevision`) or a saved session (`sessionId`); returns the request id. */
  ask: (
    owner: WorkshopSessionDraftOwner,
    trigger: WorkshopSessionDraftTrigger,
    target: { readonly roomRevision?: number } | { readonly sessionId: string }
  ) => string;
  /** Stops the owner's draft still out, if any. */
  stop: (owner: WorkshopSessionDraftOwner) => void;
  handleDraftResult: (message: WorkshopSessionDraftResultMessage) => void;
}

export interface WorkshopSessionDraftPersistence {
  // Nothing: a draft lives only while its sheet is open.
}

export type UseWorkshopSessionDraftReturn = WorkshopSessionDraftState &
  WorkshopSessionDraftActions & { persistedState: WorkshopSessionDraftPersistence };

let draftSequence = 0;
const mintRequestId = (): string => `session-draft-${Date.now().toString(36)}-${(draftSequence += 1).toString(36)}`;

export function useWorkshopSessionDraft(): UseWorkshopSessionDraftReturn {
  const vscode = useVSCodeApi();
  const [answer, setAnswer] = React.useState<WorkshopSessionDraftAnswer>();
  const pendingRef = React.useRef<{ owner: WorkshopSessionDraftOwner; requestId: string; trigger: WorkshopSessionDraftTrigger }>();

  const post = React.useCallback((type: MessageType, payload: object) => {
    vscode.postMessage({ type, source: 'webview.workshop.session-draft', payload, timestamp: Date.now() });
  }, [vscode]);

  const cancelPending = React.useCallback(() => {
    const pending = pendingRef.current;
    if (pending) {
      pendingRef.current = undefined;
      post(MessageType.WORKSHOP_SESSION_DRAFT_CANCEL, { requestId: pending.requestId });
    }
  }, [post]);

  const ask = React.useCallback<WorkshopSessionDraftActions['ask']>((owner, trigger, target) => {
    cancelPending();
    const requestId = mintRequestId();
    pendingRef.current = { owner, requestId, trigger };
    post(MessageType.WORKSHOP_SESSION_DRAFT_REQUEST, {
      requestId,
      trigger,
      ...('sessionId' in target ? { sessionId: target.sessionId } : target.roomRevision !== undefined ? { roomRevision: target.roomRevision } : {})
    });
    return requestId;
  }, [cancelPending, post]);

  const stop = React.useCallback((owner: WorkshopSessionDraftOwner) => {
    if (pendingRef.current?.owner === owner) {
      cancelPending();
    }
  }, [cancelPending]);

  const handleDraftResult = React.useCallback((message: WorkshopSessionDraftResultMessage) => {
    const pending = pendingRef.current;
    const payload = message.payload;
    if (!pending || payload?.requestId !== pending.requestId) {
      return;
    }
    pendingRef.current = undefined;
    setAnswer({
      owner: pending.owner,
      requestId: pending.requestId,
      trigger: pending.trigger,
      outcome: payload.outcome,
      ...(payload.reason ? { reason: payload.reason } : {}),
      ...(typeof payload.name === 'string' ? { name: payload.name } : {}),
      ...(payload.topics ? { topics: payload.topics } : {})
    });
  }, []);

  // A draft still out when the Workshop unmounts is stopped.
  React.useEffect(() => cancelPending, [cancelPending]);

  return { answer, ask, stop, handleDraftResult, persistedState: {} };
}
