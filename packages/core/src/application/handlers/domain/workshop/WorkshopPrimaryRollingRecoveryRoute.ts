/** Workshop Tabs D9. The panel confirms a host observation with opaque ids only. */
import {
  MessageType,
  type WorkshopPrimaryRollingRecoveryResultMessage,
  type WorkshopRecoverPrimaryRollingMessage
} from '@messages';
import type { LogSink } from '@/platform';
import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { PrimaryRecoveryStopped } from '@/infrastructure/storage/WorkshopPrimaryRollingRecovery';

const validId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id);

export class WorkshopPrimaryRollingRecoveryRoute {
  constructor(
    private readonly sessions: Pick<WorkshopSessionPersistenceCoordinator, 'recoverPrimaryRolling'>,
    private readonly postMessage: MessageTransport,
    private readonly log: LogSink,
    private readonly runActive: () => boolean
  ) {}

  register(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_RECOVER_PRIMARY_ROLLING, this.handle.bind(this));
  }

  async handle({ payload }: WorkshopRecoverPrimaryRollingMessage): Promise<void> {
    if (!payload || Object.keys(payload).length !== 3 || !validId(payload.requestId) || !validId(payload.offerId) ||
        !Number.isSafeInteger(payload.roomRevision) || payload.roomRevision < 0) {
      this.log.appendLine('[WorkshopPrimaryRollingRecovery] Invalid confirmation.');
      return;
    }
    const { requestId } = payload;
    let ok = false;
    let message: string;
    try {
      message = await this.sessions.recoverPrimaryRolling(payload, this.runActive);
      ok = true;
    } catch (error) {
      message = error instanceof PrimaryRecoveryStopped ? error.message :
        'Workshop could not verify the workspace or checkpoint. Review your changes in Sessions and try saving again.';
    }
    this.log.appendLine(`[WorkshopPrimaryRollingRecovery] request=${requestId} ok=${ok}`);
    const result: WorkshopPrimaryRollingRecoveryResultMessage = {
      type: MessageType.WORKSHOP_PRIMARY_ROLLING_RECOVERY_RESULT,
      source: 'extension.workshop.sessionRecovery',
      payload: { requestId, ok, message },
      timestamp: Date.now()
    };
    void this.postMessage(result);
  }
}
