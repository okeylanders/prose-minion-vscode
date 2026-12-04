import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import { findWorkshopChatTurns } from '@/application/services/workshop/transcript/WorkshopFindInChat';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { MessageRouter } from '@handlers/MessageRouter';
import { MessageType, type WorkshopFindInChatMessage, type WorkshopFindInChatResultPayload } from '@messages';
import type { LogSink } from '@/platform';
import { isWorkshopFindQueryLengthValid } from '@shared/utils/workshopFindTextRuns';

/** A panel-bound read of the displayed room's entire thread (ADR 2026-11-17). */
export class WorkshopFindInChatHandler {
  constructor(
    private readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomLedger'>,
    private readonly gate: Pick<WorkshopSessionPersistenceCoordinator, 'isSessionOperationPending' | 'waitForSessionOperations'>,
    private readonly postMessage: MessageTransport,
    private readonly log: LogSink
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_FIND_IN_CHAT, this.find.bind(this));
  }

  private async find({ payload }: WorkshopFindInChatMessage): Promise<void> {
    const requestId = payload?.requestId;
    if (typeof requestId !== 'string' || requestId.length > 128 || !requestId.trim()) {
      this.log.appendLine('[WorkshopFindInChatHandler] Refused (malformed request id)');
      return;
    }

    const roomRevision = Number.isSafeInteger(payload.roomRevision) ? payload.roomRevision : -1;
    const asked = { requestId, roomRevision };
    const query = payload.query;
    let result: WorkshopFindInChatResultPayload;
    if (roomRevision < 0 || typeof query !== 'string' || !isWorkshopFindQueryLengthValid(query) || !query.trim()) {
      result = { ...asked, outcome: 'refused', reason: 'malformed' };
    } else {
      try {
        while (this.gate.isSessionOperationPending()) {
          await this.gate.waitForSessionOperations();
        }
        result = this.session.readRoomRevision() === roomRevision
          ? { ...asked, outcome: 'found', ...findWorkshopChatTurns(this.session.readRoomLedger(), query) }
          : { ...asked, outcome: 'refused', reason: 'room-changed' };
      } catch {
        result = { ...asked, outcome: 'refused', reason: 'unavailable' };
      }
    }
    this.log.appendLine(result.outcome === 'found'
      ? `[WorkshopFindInChatHandler] Found (turns=${result.hits.length}, truncated=${result.truncated})`
      : `[WorkshopFindInChatHandler] Refused (${result.reason})`);
    await this.postMessage({
      type: MessageType.WORKSHOP_FIND_IN_CHAT_RESULT, source: 'extension.workshop', timestamp: Date.now(), payload: result
    });
  }
}
