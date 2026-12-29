/** One paid operation per open room (ADR 2026-11-19 D30). Owners decide what to cancel on detach. */
export interface WorkshopPaidRunRoom {
  readRoomRevision(): number;
  openRoomInstance(): number;
}

export type WorkshopPaidRunKind = 'passage-search' | 'category-search' | 'draft-edit' | 'saved-reports' | 'read-aloud' | 'voice-sample';

export interface WorkshopPaidRun {
  readonly id: number;
  readonly kind: WorkshopPaidRunKind;
  readonly turnId: string;
  readonly requestId: string;
  readonly roomRevision: number;
  readonly roomInstance: number;
  readonly controller: AbortController;
}

export class WorkshopPaidRunSlot {
  private active?: { operation: WorkshopPaidRun; detach: (operation: WorkshopPaidRun) => void };
  private minted = 0;
  private closed = false;

  constructor(private readonly room: WorkshopPaidRunRoom) {}

  /** Synchronous, before resolving the file, planning or checkpointing. An old request id confers no ownership. */
  take(
    kind: WorkshopPaidRunKind, turnId: string, requestId: string,
    detach: (operation: WorkshopPaidRun) => void
  ): WorkshopPaidRun | undefined {
    if (this.closed || this.live()) {
      return undefined;
    }
    const operation = {
      id: ++this.minted, kind, turnId, requestId, controller: new AbortController(),
      roomRevision: this.room.readRoomRevision(), roomInstance: this.room.openRoomInstance()
    };
    this.active = { operation, detach };
    return operation;
  }

  live(): WorkshopPaidRun | undefined {
    const operation = this.active?.operation;
    if (operation && (operation.roomRevision !== this.room.readRoomRevision() || operation.roomInstance !== this.room.openRoomInstance())) {
      this.replaced();
    }
    return this.active?.operation;
  }

  owns(operation: WorkshopPaidRun): boolean {
    return !this.closed && this.live() === operation;
  }

  stop(operation: WorkshopPaidRun): boolean {
    if (!this.owns(operation)) {
      return false;
    }
    operation.controller.abort();
    return true;
  }

  release(operation: WorkshopPaidRun): void {
    if (this.active?.operation === operation) {
      this.active = undefined;
    }
  }

  replaced(): WorkshopPaidRun | undefined {
    const previous = this.active;
    this.active = undefined;
    previous?.detach(previous.operation);
    return previous?.operation;
  }

  close(): void {
    this.closed = true;
    this.replaced();
  }

  isClosed(): boolean {
    return this.closed;
  }
}
