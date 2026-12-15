/** Search owns progress, cancellation and delivery facts. Paid admission is shared across the room. */
import type { WorkshopPassageSearchProgress } from '@messages';
import { WorkshopPaidRunSlot, type WorkshopPaidRunRoom, type WorkshopPaidRun } from '@handlers/domain/workshop/WorkshopPaidRunSlot';

export interface WorkshopPassageSearchOperation extends WorkshopPaidRun {
  progress?: WorkshopPassageSearchProgress;
}

function search(operation?: WorkshopPaidRun): WorkshopPassageSearchOperation | undefined {
  return operation?.kind === 'passage-search' || operation?.kind === 'category-search' ? operation : undefined;
}

export class WorkshopPassageSearchRunSlot {
  private readonly stopped = new WeakSet<WorkshopPassageSearchOperation>();

  constructor(room: WorkshopPaidRunRoom, private readonly paid = new WorkshopPaidRunSlot(room)) {}

  take(turnId: string, requestId: string, kind: 'passage-search' | 'category-search' = 'passage-search'): WorkshopPassageSearchOperation | undefined {
    return this.paid.take(kind, turnId, requestId, operation => operation.controller.abort());
  }

  live(): WorkshopPassageSearchOperation | undefined {
    return search(this.paid.live());
  }

  owns(operation: WorkshopPassageSearchOperation): boolean {
    return this.paid.owns(operation);
  }

  release(operation: WorkshopPassageSearchOperation): void {
    this.paid.release(operation);
  }

  /** Record Stop only for this search. A room replacement never withholds a later search's delivery. */
  stop(operation: WorkshopPassageSearchOperation): void {
    if (this.paid.owns(operation)) {
      this.stopped.add(operation);
      this.paid.stop(operation);
    }
  }

  stopAcknowledged(operation: WorkshopPassageSearchOperation): boolean {
    return this.stopped.has(operation);
  }

  replaced(): WorkshopPassageSearchOperation | undefined {
    return search(this.paid.replaced());
  }

  close(): void {
    this.paid.close();
  }

  isClosed(): boolean {
    return this.paid.isClosed();
  }
}
