/**
 * Owns the warning under a reply whose trailers were dropped (ADR
 * 2026-12-04 D2; #71 slice 1): `WORKSHOP_DISMISS_TRAILER_WARNING` in,
 * `WORKSHOP_TRAILER_WARNING_RESULT` out. Slice 2 adds Try again beside it.
 *
 * - **Ids only:** `{ requestId, roomRevision, turnId }`. The host reads the
 *   turn from its own ledger and decides whether it holds a warning.
 * - **Behind the session-operation gate,** like any room change; a Dismiss
 *   while a save or replacement runs is refused with the reason.
 * - **A run doesn't block it:** the dismissal is the writer's answer, kept
 *   on the turn, and no run reads it. It is never told to the persona.
 * - **Answers** echo the request id, the room and the turn, with the
 *   writer's words for a refusal.
 * - **Logs** carry the turn id and the outcome only.
 */

import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopDismissTrailerWarningMessage,
  type WorkshopTrailerWarningRefusal,
  type WorkshopTrailerWarningResultMessage
} from '@messages';
import { WORKSHOP_TRAILER_WARNING_REFUSAL_WORDS } from '@shared/constants/workshopTrailerWarningWords';
import type { WorkshopMutationRouteRegistrar, WorkshopRoomEffects } from '@handlers/domain/workshop/WorkshopRouteContracts';
import { workshopMemoryRequestIdOf as requestIdOf } from '@handlers/domain/workshop/WorkshopProjectMemoryRefusals';

type Ids = { readonly requestId: string; readonly roomRevision: number; readonly turnId: string };

const LOG = '[WorkshopTrailerWarningHandler]';

export class WorkshopTrailerWarningHandler {
  constructor(
    private readonly session: Pick<WorkshopSessionService, 'dismissTrailerWarning'>,
    private readonly effects: Pick<WorkshopRoomEffects, 'postSessionState' | 'markDirty' | 'reportError'>,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {}

  registerRoutes(registerMutation: WorkshopMutationRouteRegistrar): void {
    registerMutation(MessageType.WORKSHOP_DISMISS_TRAILER_WARNING, this.handleDismiss.bind(this), undefined,
      (_reason, message: WorkshopDismissTrailerWarningMessage) => {
        const ids = idsOf(message.payload);
        if (ids) {
          this.answer(ids, 'session-operation');
        }
      });
  }

  async handleDismiss(message: WorkshopDismissTrailerWarningMessage): Promise<void> {
    const ids = idsOf(message.payload);
    if (!ids) {
      this.effects.reportError(WORKSHOP_TRAILER_WARNING_REFUSAL_WORDS['invalid-request']);
      return;
    }
    const outcome = this.session.dismissTrailerWarning(ids.roomRevision, ids.turnId);
    if (outcome !== 'dismissed') {
      this.answer(ids, outcome);
      return;
    }
    this.effects.markDirty('trailer warning dismissed');
    this.effects.postSessionState();
    this.answer(ids);
  }

  /** The answer by request id: dismissed, or refused with the writer's words. */
  private answer(ids: Ids, reason?: WorkshopTrailerWarningRefusal): void {
    const reply: WorkshopTrailerWarningResultMessage = {
      type: MessageType.WORKSHOP_TRAILER_WARNING_RESULT,
      source: 'extension.workshop',
      payload: {
        ...ids,
        outcome: reason ? 'refused' : 'dismissed',
        ...(reason ? { reason } : {}),
        message: reason ? WORKSHOP_TRAILER_WARNING_REFUSAL_WORDS[reason] : ''
      },
      timestamp: Date.now()
    };
    void this.postMessage(reply);
    this.outputChannel.appendLine(`${LOG} Dismiss ${reason ? `refused (reason=${reason})` : 'kept'} turn=${ids.turnId}`);
  }
}

function idsOf(payload: { requestId?: unknown; roomRevision?: unknown; turnId?: unknown } | undefined): Ids | undefined {
  const requestId = requestIdOf(payload);
  if (!requestId || typeof payload?.turnId !== 'string' || payload.turnId.length === 0 || !Number.isSafeInteger(payload.roomRevision)) {
    return undefined;
  }
  return { requestId, roomRevision: payload.roomRevision as number, turnId: payload.turnId };
}
