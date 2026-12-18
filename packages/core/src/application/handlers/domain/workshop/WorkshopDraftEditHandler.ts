/** The writer owns Estimate, Run and Stop (ADR 2026-11-19 D29–D31). Only a dispatched run survives its room. */
import { randomUUID } from 'crypto';
import {
  MessageType, type WorkshopDraftEditAnswer, type WorkshopDraftEditCard, type WorkshopDraftEditPress,
  type WorkshopDraftEditResult, type WorkshopDraftEditExtensionMessage
} from '@messages';
import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopPaidRun, WorkshopPaidRunSlot } from '@handlers/domain/workshop/WorkshopPaidRunSlot';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { DraftEditRunEstimate, DraftEditRunStarter } from '@/application/services/DraftEditRunStarter';
import { authorizeDraftEditPress, type WorkshopDraftEditFiles } from '@/application/services/workshop/draftEdit/WorkshopReplyDraftEdit';
import { draftEditEvent, draftEditRefusal, draftEditReport } from '@/application/services/workshop/draftEdit/WorkshopDraftEditReport';
import { describeCraftFlagsOutcome } from '@/application/services/draftEdit/craftFlagsSummary';
import { describeDraftEditOutcome } from '@/application/services/draftEdit/draftEditSummary';

type Action = WorkshopDraftEditAnswer['action'];
type Press = WorkshopDraftEditPress & { planKey?: string; runRequestId?: string };
type Price = { scope: Press['scope']; instance: number; revision: number; estimate?: DraftEditRunEstimate };

interface Room {
  session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomLedger' | 'cancelDraftEditRun' | 'claimDraftEditRun' | 'settleDraftEditRun'>;
  persistence: Pick<WorkshopSessionPersistenceCoordinator, 'checkpointDraftEditRun' | 'openRoomInstance' | 'onRoomReplaced' | 'markDirty' | 'isSessionOperationPending'>;
  paid: WorkshopPaidRunSlot;
  starter?: DraftEditRunStarter;
  files: WorkshopDraftEditFiles;
  postMessage: MessageTransport;
  postSessionState(): void;
  settled(): void;
  log(line: string): void;
}

const stale = 'The file or selection could not be verified. Ask for a new request.';
const retry = 'The price changed. Estimate again before you run.';
const busy = 'Wait for the current paid run to finish.';
const saving = 'Wait for the session to finish saving.';
const id = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 256;

function pressOf(value: unknown): Press | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const { turnId, requestId, roomRevision, scope, planKey, runRequestId } = value as Partial<Press>;
  if (!id(turnId) || !id(requestId) || !Number.isSafeInteger(roomRevision) || (scope !== 'selection' && scope !== 'document')) {
    return undefined;
  }
  return { turnId, requestId, roomRevision: roomRevision!, scope, ...(id(planKey) && { planKey }), ...(id(runRequestId) && { runRequestId }) };
}

export class WorkshopDraftEditHandler {
  private readonly dispatched = new WeakSet<WorkshopPaidRun>();
  private readonly prices = new Map<string, Price>();
  private readonly unsubscribe: () => void;

  constructor(private readonly room: Room) {
    this.unsubscribe = room.persistence.onRoomReplaced(() => this.prices.clear());
  }

  dispose(): void {
    this.unsubscribe();
    this.prices.clear();
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    const take = (action: Action) => async (message: { payload?: unknown }) => this.handle(action, message.payload);
    router.register(MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE, take('estimate'));
    router.register(MessageType.WORKSHOP_DRAFT_EDIT_STOP, take('stop'));
    const blocked = (action: Action) => (_reason: string, message: { payload?: unknown }) => {
      const press = pressOf(message.payload);
      if (press) {
        this.answer(press, action, 'refused', saving);
      }
    };
    registerMutation(MessageType.WORKSHOP_DRAFT_EDIT_RUN, take('run'), undefined, blocked('run'));
    registerMutation(MessageType.WORKSHOP_DRAFT_EDIT_CANCEL, take('cancel'), undefined, blocked('cancel'));
  }

  running(turnId: string): WorkshopDraftEditCard['running'] {
    const operation = this.room.paid.live();
    return operation?.kind === 'draft-edit' && operation.turnId === turnId
      ? { requestId: operation.requestId, dispatched: this.dispatched.has(operation) } : undefined;
  }

  async handle(action: Action, raw: unknown): Promise<void> {
    const press = pressOf(raw);
    const { paid, session, persistence, starter } = this.room;
    if (!press || paid.isClosed() || session.readRoomRevision() !== press.roomRevision) {
      return;
    }
    const refuse = (message: string) => this.answer(press, action, 'refused', message);
    if (action === 'stop') {
      const operation = paid.live();
      if (operation?.kind !== 'draft-edit' || operation.turnId !== press.turnId || operation.requestId !== press.runRequestId
        || !paid.stop(operation)) {
        return refuse('This run is no longer active.');
      }
      return this.answer(press, action, 'stopping', 'Stopping…');
    }
    const card = this.card(press);
    if (!card || card.cancelled || card.claim || !starter || (press.scope === 'selection' && !card.lines)) {
      return refuse('This request is no longer available.');
    }
    if (action === 'estimate') {
      return this.estimate(press, card, starter);
    }
    if (persistence.isSessionOperationPending()) {
      return refuse(saving);
    }
    if (action === 'cancel') {
      this.prices.delete(press.turnId);
      session.cancelDraftEditRun(press.turnId);
      persistence.markDirty('Draft Edit cancellation');
      this.room.postSessionState();
      return this.answer(press, action, 'finished', 'Cancelled. Nothing sent.');
    }
    const shown = this.prices.get(press.turnId);
    if (!shown?.estimate || !this.current(press, shown) || shown.estimate.planKey !== press.planKey || shown.scope !== press.scope) {
      return refuse(retry);
    }
    const operation = paid.take('draft-edit', press.turnId, press.requestId, detached => {
      if (!this.dispatched.has(detached)) {
        detached.controller.abort();
      }
    });
    if (!operation) {
      return refuse(busy);
    }
    const claimId = randomUUID();
    const owns = () => paid.owns(operation) && this.card(press)?.claim?.id === claimId;
    const { signal } = operation.controller;
    let settlement: WorkshopDraftEditResult | 'unsent' = 'unsent';
    let message = 'Could not start Draft Edit. Estimate again.';
    let fresh: DraftEditRunEstimate | undefined;
    try {
      this.prices.delete(press.turnId);
      if (!session.claimDraftEditRun(press.turnId, claimId, press.scope)) {
        return refuse('This request has already been used.');
      }
      this.answer(press, action, 'preparing', 'Preparing the file…');
      this.room.postSessionState();
      const checkpoint = await persistence.checkpointDraftEditRun(press.roomRevision, press.turnId, claimId);
      if (!owns()) {
        return;
      }
      if (!checkpoint.ok) {
        message = 'Could not save the request. Nothing was sent.';
        return;
      }
      if (signal.aborted) {
        settlement = { kind: 'cancelled' };
        return;
      }
      const target = await authorizeDraftEditPress(card, press.scope, this.room.files);
      if (!target || !owns() || !target.authorized()) {
        message = stale;
        return;
      }
      const stillAuthorized = () => owns() && target.authorized() && !persistence.isSessionOperationPending();
      if (signal.aborted || !stillAuthorized()) {
        message = saving;
        return;
      }
      const result = await starter.run({ ...card, uri: target.uri, selection: target.selection }, {
        planKey: shown.estimate.planKey, signal, stillAuthorized,
        // The notification outlives the room. Never look up a successor in the paid slot here.
        stop: () => operation.controller.abort(),
        revalidate: async () => {
          const freshTarget = await authorizeDraftEditPress(card, press.scope, this.room.files);
          return !!freshTarget && freshTarget.uri === target.uri && freshTarget.authorized();
        },
        dispatched: () => {
          this.dispatched.add(operation);
          if (owns()) {
            this.answer(press, action, 'running', 'Reading the file…');
            this.room.postSessionState();
          }
        }
      });
      if (result.kind === 'ran') {
        settlement = draftEditReport(result, shown.estimate.excluded);
        message = result.pass === 'proofread' ? describeDraftEditOutcome(result.outcome, card.label).message
          : describeCraftFlagsOutcome(result.outcome, card.label).message;
      } else if (result.kind === 'price-changed' && target.authorized()) {
        fresh = result.estimate;
        message = 'The price changed. Review the new estimate before you run.';
      } else {
        message = result.kind === 'price-changed' ? stale : draftEditRefusal(card, result);
      }
    } catch {
      // A failure after handoff can still have cost money.
      if (this.dispatched.has(operation)) {
        settlement = { kind: 'failed' };
        message = 'Draft Edit could not finish.';
      }
    } finally {
      if (owns()) {
        if (signal.aborted && settlement === 'unsent') {
          settlement = { kind: 'cancelled' };
        }
        if (settlement === 'unsent' && this.dispatched.has(operation)) {
          settlement = { kind: 'failed' };
        }
        const updated = session.settleDraftEditRun(press.turnId, claimId, settlement);
        paid.release(operation);
        persistence.markDirty('Draft Edit request');
        if (settlement !== 'unsent' && updated?.draftEditRun) {
          this.answer(press, action, 'finished', settlement.kind === 'cancelled' ? draftEditEvent(updated.draftEditRun) : message);
          this.room.log(`Draft Edit turn=${updated.id} pass=${card.pass} outcome=${settlement.kind} flags=${settlement.kind === 'completed' ? settlement.flagged : 0}`);
        } else if (fresh) {
          this.prices.set(press.turnId, { ...shown, estimate: fresh });
          this.answer(press, action, 'price-changed', message, fresh);
        } else {
          refuse(message);
        }
        this.room.postSessionState();
        this.room.settled();
      } else {
        paid.release(operation);
      }
    }
  }

  private async estimate(press: Press, card: WorkshopDraftEditCard, starter: DraftEditRunStarter): Promise<void> {
    const price = { scope: press.scope, instance: this.room.persistence.openRoomInstance(), revision: press.roomRevision } as Price;
    this.prices.set(press.turnId, price);
    const current = () => this.current(press, price) && this.card(press)?.claim === undefined;
    try {
      const target = await authorizeDraftEditPress(card, press.scope, this.room.files);
      if (!current()) {
        return;
      }
      if (!target || !target.authorized()) {
        return this.answer(press, 'estimate', 'refused', stale);
      }
      const result = await starter.estimate({ ...card, uri: target.uri, selection: target.selection });
      if (current()) {
        if (result.kind === 'ready' && target.authorized()) {
          price.estimate = result;
          return this.answer(press, 'estimate', 'priced', '', result);
        }
        this.answer(press, 'estimate', 'refused', result.kind === 'ready' ? stale : draftEditRefusal(card, result));
      }
    } catch {
      if (current()) {
        this.answer(press, 'estimate', 'refused', 'Could not estimate this run.');
      }
    }
  }

  private current(press: Press, price: Price): boolean {
    return !this.room.paid.isClosed() && price === this.prices.get(press.turnId)
      && this.room.persistence.openRoomInstance() === price.instance && this.room.session.readRoomRevision() === price.revision;
  }

  private card(press: Press): WorkshopDraftEditCard | undefined {
    return this.room.session.readRoomLedger().find(turn => turn.id === press.turnId)?.draftEditRun;
  }

  private answer(press: Press, action: Action, outcome: WorkshopDraftEditAnswer['outcome'], message: string, estimate?: DraftEditRunEstimate): void {
    const { turnId, roomRevision, requestId, scope } = press;
    const response: WorkshopDraftEditExtensionMessage = {
      type: MessageType.WORKSHOP_DRAFT_EDIT_RESULT, timestamp: Date.now(), source: 'extension.workshop',
      payload: { turnId, roomRevision, requestId, scope, action, outcome, message, ...(estimate && { estimate }) }
    };
    void this.room.postMessage(response);
  }
}
