import { MessageType, type WorkshopLandOnTurnMessage, type WorkshopLandOnTurnPayload } from '@prose-minion/core';

/**
 * One tab's landing (ADR 2026-12-04 D13), held until its webview listens. A
 * booting webview would drop a message posted before its listeners attach,
 * so a landing waits for the webview's receiver announcement, as a seed
 * does; one already listening gets it at once. The webview itself waits for
 * the session the landing names before it moves (`sessionId`), so a landing
 * that arrives before the session state is not lost either.
 *
 * Only the newest landing is kept: a second press replaces the first.
 */
export class WorkshopTurnLandingHold {
  private pending?: WorkshopLandOnTurnPayload;

  constructor(private readonly post: (message: WorkshopLandOnTurnMessage) => void) {}

  land(payload: WorkshopLandOnTurnPayload, listening: boolean): void {
    if (listening) {
      this.pending = undefined;
      this.send(payload);
    } else {
      this.pending = payload;
    }
  }

  /** The webview announced itself: send what waited for it. */
  listening(): void {
    const payload = this.pending;
    this.pending = undefined;
    if (payload) {
      this.send(payload);
    }
  }

  clear(): void {
    this.pending = undefined;
  }

  private send(payload: WorkshopLandOnTurnPayload): void {
    this.post({ type: MessageType.WORKSHOP_LAND_ON_TURN, source: 'extension.workshop', payload, timestamp: Date.now() });
  }
}
