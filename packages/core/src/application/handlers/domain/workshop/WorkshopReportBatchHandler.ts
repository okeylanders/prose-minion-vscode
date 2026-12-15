/** Host-issued consent for one open room, one turn and one complete batch (saved reports D10–D11). */
import { MessageType, type WorkshopReportBatchAnswer, type WorkshopReportBatchCard, type WorkshopReportBatchPress,
  type WorkshopReportBatchPrice, type WorkshopReportBatchProgress } from '@messages';
import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopMutationRouteRegistrar } from './WorkshopRouteContracts';
import type { WorkshopPaidRun, WorkshopPaidRunSlot } from './WorkshopPaidRunSlot';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { planReportBatch, runReportBatch, type ReportBatchPorts } from '@/application/services/workshop/reportBatch/WorkshopReportBatch';

export interface ReportBatchRoom {
  session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomTurn' | 'settleReportBatch' | 'getExcerpt'>;
  persistence: Pick<WorkshopSessionPersistenceCoordinator, 'openRoomInstance' | 'onRoomReplaced' | 'markDirty' | 'isSessionOperationPending'>;
  paid: WorkshopPaidRunSlot;
  ports?: ReportBatchPorts;
  postMessage: MessageTransport;
  postSessionState(): void;
  settled(): void;
}

type Action = WorkshopReportBatchAnswer['action'];
type Press = WorkshopReportBatchPress & { planKey?: string; runRequestId?: string };
type Estimate = { controller: AbortController; instance: number; revision: number; fingerprint?: string; quote?: WorkshopReportBatchPrice };
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 256;

function pressOf(value: unknown): Press | undefined {
  if (!value || typeof value !== 'object') { return undefined; }
  const { turnId, roomRevision, requestId, planKey, runRequestId } = value as Partial<Press>;
  if (!id(turnId) || !id(requestId) || !Number.isSafeInteger(roomRevision)) { return undefined; }
  return { turnId, requestId, roomRevision: roomRevision!, ...(id(planKey) && { planKey }), ...(id(runRequestId) && { runRequestId }) };
}

const busy = 'Wait for the current operation to finish.';
const unavailable = 'The files or price could not be verified. Check the sources and estimate again.';
const refresh = 'Review the current estimate before running this batch.';

export class WorkshopReportBatchHandler {
  private readonly prices = new Map<string, Estimate>();
  private readonly progress = new WeakMap<WorkshopPaidRun, WorkshopReportBatchProgress>();
  private readonly unsubscribe: () => void;

  constructor(private readonly room: ReportBatchRoom) {
    this.unsubscribe = room.persistence.onRoomReplaced(() => this.clear());
  }

  private clear() {
    for (const price of this.prices.values()) { price.controller.abort(); }
    this.prices.clear();
  }

  dispose() {
    this.unsubscribe();
    this.clear();
    const live = this.room.paid.live();
    if (live?.kind === 'saved-reports') { this.room.paid.stop(live); }
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    const handle = (action: Action) => async (message: { payload?: unknown }) => this.handle(action, message.payload);
    router.register(MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE, handle('estimate'));
    router.register(MessageType.WORKSHOP_REPORT_BATCH_STOP, handle('stop'));
    const blocked = (action: Action) => (_reason: string, message: { payload?: unknown }) => {
      const press = pressOf(message.payload);
      if (press && press.roomRevision === this.room.session.readRoomRevision()) { this.answer(press, action, 'refused', busy); }
    };
    registerMutation(MessageType.WORKSHOP_REPORT_BATCH_RUN, handle('run'), undefined, blocked('run'));
    registerMutation(MessageType.WORKSHOP_REPORT_BATCH_CANCEL, handle('cancel'), undefined, blocked('cancel'));
  }

  running(turnId: string) {
    const operation = this.room.paid.live();
    return operation?.kind === 'saved-reports' && operation.turnId === turnId ? this.progress.get(operation) : undefined;
  }

  private card(press: Press) {
    const card = this.room.session.readRoomTurn(press.turnId)?.reportBatch;
    return card && !card.receipt && !card.cancelled ? card : undefined;
  }

  private answer(press: Press, action: Action, outcome: WorkshopReportBatchAnswer['outcome'], message: string,
    estimate?: WorkshopReportBatchPrice, progress?: WorkshopReportBatchProgress) {
    const { turnId, roomRevision, requestId } = press;
    // A detached webview must never alter paid admission or receipt settlement.
    try {
      void Promise.resolve(this.room.postMessage({
        type: MessageType.WORKSHOP_REPORT_BATCH_RESULT, timestamp: Date.now(), source: 'extension.workshop',
        payload: { turnId, roomRevision, requestId, action, outcome, message, ...(estimate && { estimate }), ...(progress && { progress }) }
      })).catch(() => undefined);
    } catch { /* Redraw reads the host's live counters or terminal receipt. */ }
  }

  async handle(action: Action, raw: unknown): Promise<void> {
    const press = pressOf(raw);
    const { session, paid, persistence, ports } = this.room;
    if (!press || paid.isClosed() || press.roomRevision !== session.readRoomRevision()) { return; }
    const refuse = (reason: string) => this.answer(press, action, 'refused', reason);
    const live = paid.live();
    if (action === 'stop') {
      if (live?.kind !== 'saved-reports' || live.turnId !== press.turnId || live.requestId !== press.runRequestId || !paid.stop(live)) {
        return refuse('This batch is no longer active.');
      }
      return this.answer(press, action, 'stopping', 'Stopping…');
    }
    const card = this.card(press);
    if (!ports || !card) { return refuse(unavailable); }
    if (this.running(press.turnId) || persistence.isSessionOperationPending()) { return refuse(busy); }
    if (action === 'estimate') { return this.estimate(press, card, ports); }
    const shown = this.prices.get(press.turnId);
    if (action === 'cancel') {
      this.prices.delete(press.turnId);
      shown?.controller.abort();
      if (session.settleReportBatch(press.turnId, 'cancelled')) {
        persistence.markDirty('Report batch cancellation');
        this.room.postSessionState();
      }
      return this.answer(press, action, 'finished', 'Cancelled. Nothing sent.');
    }
    if (!shown?.quote?.planKey || press.planKey !== shown.quote.planKey || shown.revision !== press.roomRevision
      || shown.instance !== persistence.openRoomInstance()) {
      return refuse(refresh);
    }
    const operation = paid.take('saved-reports', press.turnId, press.requestId, detached => detached.controller.abort());
    if (!operation) { return refuse(busy); }
    this.prices.delete(press.turnId);
    const { signal } = operation.controller;
    const owns = () => paid.owns(operation) && !!this.card(press);
    const update = (dispatched: number, saved: number) => {
      if (!owns()) { return; }
      const progress = { requestId: press.requestId, calls: shown.quote!.calls, dispatched, saved };
      this.progress.set(operation, progress);
      this.answer(press, action, dispatched ? 'running' : 'preparing', '', undefined, progress);
    };
    try {
      update(0, 0);
      this.room.postSessionState();
      const plan = await planReportBatch(ports, card, () => session.getExcerpt(), signal);
      if (!owns()) { return; }
      if (persistence.isSessionOperationPending()) { return refuse(busy); }
      if (plan.key !== shown.fingerprint || !plan.quote.planKey || !plan.current()) {
        this.prices.set(press.turnId, { ...shown, quote: plan.quote, fingerprint: plan.key });
        return this.answer(press, action, 'price-changed', 'The batch changed. Review the new estimate.', plan.quote);
      }
      const receipt = await runReportBatch(ports, plan, signal, owns, update);
      if (owns() && session.settleReportBatch(press.turnId, receipt)) {
        persistence.markDirty('Report batch receipt');
        this.answer(press, action, 'finished', receipt.stopped ? 'Batch stopped.' : 'Batch complete.');
      }
    } catch {
      if (owns()) {
        if (signal.aborted && session.settleReportBatch(press.turnId, 'cancelled')) {
          persistence.markDirty('Report batch stopped before dispatch');
          this.answer(press, action, 'finished', 'Stopped before sending.');
        } else { refuse(unavailable); }
      }
    } finally {
      const held = paid.owns(operation);
      paid.release(operation);
      if (held) { this.room.postSessionState(); this.room.settled(); }
    }
  }

  private async estimate(press: Press, card: WorkshopReportBatchCard, ports: ReportBatchPorts) {
    const { persistence, session } = this.room;
    this.prices.get(press.turnId)?.controller.abort();
    const price: Estimate = { instance: persistence.openRoomInstance(), revision: press.roomRevision, controller: new AbortController() };
    this.prices.set(press.turnId, price);
    const current = () => !this.room.paid.isClosed() && this.prices.get(press.turnId) === price
      && press.roomRevision === session.readRoomRevision() && price.instance === persistence.openRoomInstance() && this.card(press);
    try {
      const plan = await planReportBatch(ports, card, () => session.getExcerpt(), price.controller.signal);
      if (!current()) { return; }
      price.quote = plan.quote;
      price.fingerprint = plan.key;
      this.answer(press, 'estimate', 'priced', '', plan.quote);
    } catch {
      if (current()) { this.answer(press, 'estimate', 'refused', unavailable); }
    }
  }
}
