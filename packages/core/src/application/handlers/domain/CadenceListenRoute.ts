import type { CadenceListenPlan, CadenceListenService } from '@services/cadenceListen/CadenceListenService';
import {
  MessageType, type CadenceListenEstimatePayload, type CadenceListenPlanMessage, type CadenceListenRunMessage,
  type CadenceListenStopMessage, type CadenceListenResultPayload, type CadenceListenRunPayload
} from '@messages';
import type { MessageTransport } from '../MessageHandlerContracts';
import type { MessageRouter } from '../MessageRouter';

export type CadenceListenPort = Pick<CadenceListenService, 'plan' | 'run'>;

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128;
interface ActiveRun {
  readonly ids: CadenceListenRunPayload;
  readonly controller: AbortController;
}

/** The offer and run belong to the sidebar that displayed the measurement.
 * Window-wide snapshot storage does not grant another view authority to send it. */
export class CadenceListenRoute {
  private snapshotId?: string;
  private offer?: CadenceListenPlan;
  private planning = 0;
  private active?: ActiveRun;
  private disposed = false;

  constructor(private readonly service: CadenceListenPort, private readonly post: MessageTransport,
    private readonly canStart: () => boolean) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.CADENCE_LISTEN_PLAN, this.plan.bind(this));
    router.register(MessageType.CADENCE_LISTEN_RUN, this.run.bind(this));
    router.register(MessageType.CADENCE_LISTEN_STOP, this.stop.bind(this));
  }

  get running(): boolean { return this.active !== undefined; }
  get measurement(): string | undefined { return this.snapshotId; }

  setSnapshot(id: string | undefined): void {
    if (this.active && this.active.ids.snapshotId !== id) {
      const active = this.active;
      this.active = undefined;
      active.controller.abort();
      this.result({ ...active.ids, status: 'priceChanged' });
    }
    this.snapshotId = id;
    this.planning++;
    this.offer = undefined;
  }

  dispose(): void {
    this.disposed = true;
    this.setSnapshot(undefined);
    this.active?.controller.abort();
    this.active = undefined;
  }

  private estimate(payload: CadenceListenEstimatePayload): void {
    if (!this.disposed) {
      void this.post({ type: MessageType.CADENCE_LISTEN_ESTIMATE, source: 'extension.metrics', timestamp: Date.now(), payload });
    }
  }

  private result(payload: CadenceListenResultPayload): void {
    if (!this.disposed) {
      void this.post({ type: MessageType.CADENCE_LISTEN_RESULT, source: 'extension.metrics', timestamp: Date.now(), payload });
    }
  }

  private async plan({ payload }: CadenceListenPlanMessage): Promise<void> {
    if (this.disposed || !validId(payload?.requestId) || !validId(payload.snapshotId)) { return; }
    const { requestId, snapshotId } = payload;
    if (snapshotId !== this.snapshotId) {
      this.estimate({ requestId, snapshotId, status: 'refused', reason: 'expired' });
      return;
    }
    const generation = ++this.planning;
    this.offer = undefined;
    try {
      const priced = await this.service.plan(snapshotId);
      if (this.planning !== generation) { return; }
      if (priced.status === 'refused') {
        this.estimate({ requestId, snapshotId, ...priced });
        return;
      }
      this.offer = priced.plan;
      const { planKey, model, estimatedOutputTokens, usd } = priced.plan;
      this.estimate({ requestId, snapshotId, status: 'ready', planKey, model, estimatedOutputTokens, usd });
    } catch {
      if (this.planning === generation) { this.estimate({ requestId, snapshotId, status: 'refused', reason: 'unavailable' }); }
    }
  }

  private async run({ payload }: CadenceListenRunMessage): Promise<void> {
    if (this.disposed || !validId(payload?.requestId) || !validId(payload.snapshotId) ||
        !validId(payload.planKey) || !validId(payload.runId)) { return; }
    const { requestId, snapshotId, planKey, runId } = payload;
    const ids = { requestId, snapshotId, planKey, runId };
    if (this.active?.ids.runId === runId && this.active.ids.requestId === requestId) { return; }
    const plan = this.offer;
    if (this.active || !this.canStart() || !plan || plan.planKey !== planKey || plan.snapshotId !== snapshotId || this.snapshotId !== snapshotId) {
      this.result({ ...ids, status: 'priceChanged' });
      return;
    }
    // Consume synchronously. Reentrant or duplicate presses cannot share the provider call.
    const active = { ids, controller: new AbortController() };
    this.offer = undefined;
    this.active = active;
    const isCurrent = () => this.active === active && this.snapshotId === snapshotId;
    try {
      void this.post({ type: MessageType.CADENCE_LISTEN_PROGRESS, source: 'extension.metrics', timestamp: Date.now(),
        payload: { ...ids, status: 'listening' } });
      const outcome = await this.service.run(plan, active.controller.signal, isCurrent);
      if (this.active === active) { this.result({ ...ids, ...outcome }); }
    } catch {
      if (this.active === active) { this.result({ ...ids, status: 'failed', reason: 'provider' }); }
    } finally {
      if (this.active === active) { this.active = undefined; }
    }
  }

  private async stop({ payload }: CadenceListenStopMessage): Promise<void> {
    const active = this.active;
    if (this.disposed || !active || !validId(payload?.requestId) ||
        active.ids.runId !== payload.runId || active.ids.snapshotId !== payload.snapshotId) { return; }
    this.active = undefined;
    active.controller.abort();
    this.result({ ...active.ids, status: 'stopped' });
  }
}
