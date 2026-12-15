/** Each grant belongs to one editor. The checkpoint remains the authority across grants (Tabs D8). */
import type * as vscode from 'vscode';
import {
  type CoreServices, type ExtensionToWebviewMessage, MessageType, type WorkshopBranchEditOfferedMessage,
  type WorkshopBranchEditSettledMessage, type WorkshopSeedClaimResultMessage, type WorkshopSeedDelivery
} from '@prose-minion/core';

type Attempt = {
  receiver: string;
  roomRevision: number;
  instance: number;
  editId: string;
  deliveryId?: string;
  writing?: boolean;
  consumed?: boolean;
  grant?: WorkshopSeedClaimResultMessage;
};

export class WorkshopBranchDelivery {
  private listening = false;
  private requestedBy?: string;
  private requestNumber = 0;
  private attempt?: Attempt;
  private retry?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly panel: vscode.WebviewPanel,
    private readonly services: CoreServices,
    private readonly delivery: WorkshopSeedDelivery<vscode.WebviewPanel>,
    private readonly receiver: () => string | undefined
  ) {}

  /** Session request and announcement can arrive in either order on reload. Ignore an old completion. */
  request(payload: unknown): () => void {
    const receiver = (payload as { receiver?: unknown } | undefined)?.receiver;
    const request = ++this.requestNumber;
    this.requestedBy = typeof receiver === 'string' ? receiver : undefined;
    this.listening = false;
    if (this.requestedBy && this.requestedBy !== this.receiver()) { this.invalidateGrant(); }
    return () => {
      if (request !== this.requestNumber) { return; }
      this.listening = true;
      this.offer();
    };
  }

  /** Replacement starts before hydrate has installed the new identity. Rebind only on its final snapshot. */
  async postSession(message: Extract<ExtensionToWebviewMessage, { type: MessageType.WORKSHOP_SESSION_STATE }>): Promise<boolean> {
    const receiver = this.receiver();
    const persistence = this.services.workshopSessionPersistenceCoordinator;
    const instance = persistence.openRoomInstance?.();
    const sent = await this.panel.webview.postMessage(message);
    if (sent && this.receiver() === receiver && persistence.openRoomInstance?.() === instance &&
        this.services.workshopSessionService.readRoomRevision() === message.payload.session.roomRevision) {
      this.offer();
    }
    return sent;
  }

  invalidateGrant(): void {
    this.attempt = undefined;
    clearTimeout(this.retry);
    this.delivery.close('room-changed');
  }

  offer(): void {
    const receiver = this.receiver();
    if (!this.listening || !receiver || this.attempt || (this.requestedBy && receiver !== this.requestedBy)) { return; }
    const persistence = this.services.workshopSessionPersistenceCoordinator;
    const edit = persistence.pendingBranchEdit?.();
    if (!edit) { return; }
    const roomRevision = this.services.workshopSessionService.readRoomRevision();
    const attempt: Attempt = { receiver, roomRevision, instance: persistence.openRoomInstance(), editId: edit.editId };
    this.attempt = attempt;
    void this.delivery.offer(this.panel, deliveryId => {
      if (!this.current(attempt)) { return; }
      attempt.deliveryId = deliveryId;
      // Fetch from this room at dispatch. A delayed, uncorrelated config reply could open in a replacement.
      const config = edit.kind === 'widget' ? this.services.workshopSessionService.getWidgetConfig(edit.widgetConfigId) : undefined;
      if (edit.kind === 'widget' && (!config || config.id !== edit.widgetConfigId || config.committedTurnId)) {
        this.delivery.close();
        return;
      }
      const message: WorkshopBranchEditOfferedMessage = {
        type: MessageType.WORKSHOP_BRANCH_EDIT_OFFERED, source: 'extension.workshop', timestamp: Date.now(),
        payload: { deliveryId, editId: edit.editId, receiver, roomRevision,
          content: edit.kind === 'composer' ? { kind: 'composer', text: edit.text }
            : { kind: 'widget', widgetConfigId: edit.widgetConfigId, config: config! } }
      };
      void this.post(message).then(sent => {
        if (!sent && this.current(attempt) && !attempt.grant) { this.delivery.close(); }
      });
    }).then(outcome => {
      if (outcome.opened || !this.current(attempt)) { return; }
      this.attempt = undefined;
      // Busy sheet, lost offer or a failed post. The receiver did not consume the edit.
      this.retry = setTimeout(() => this.offer(), 1500);
    });
  }

  grant(message: WorkshopSeedClaimResultMessage): void {
    const attempt = this.attempt;
    if (attempt && this.current(attempt) && attempt.deliveryId === message.payload.deliveryId && message.payload.granted) {
      attempt.grant = message;
    }
    void this.post(message);
  }

  repeatGrant(id: string, receiver: string): boolean {
    const attempt = this.attempt;
    if (!attempt?.grant || !this.granted(attempt, id, receiver)) { return false; }
    void this.post(attempt.grant);
    return true;
  }

  applied(id: string, receiver: string): void {
    const attempt = this.attempt;
    if (!attempt || !this.current(attempt) || attempt.deliveryId !== id || attempt.receiver !== receiver || attempt.writing) { return; }
    const confirm = (consumed: boolean) => {
      if (!this.current(attempt)) { return; }
      attempt.writing = false;
      if (consumed && !attempt.consumed) {
        attempt.consumed = true;
        this.delivery.answer(this.panel, { deliveryId: id, opened: true }, receiver);
      }
      void this.post({
        type: MessageType.WORKSHOP_BRANCH_EDIT_SETTLED, source: 'extension.workshop', timestamp: Date.now(),
        payload: { deliveryId: id, roomRevision: attempt.roomRevision, receiver, consumed }
      });
    };
    if (attempt.consumed) { confirm(true); return; }
    const granted = () => this.granted(attempt, id, receiver);
    if (!granted()) { return; }
    attempt.writing = true;
    void this.services.workshopSessionPersistenceCoordinator.consumeBranchEdit(attempt.editId, granted)
      .then(confirm, () => confirm(false));
  }

  private current(attempt: Attempt): boolean {
    return this.attempt === attempt && this.receiver() === attempt.receiver &&
      this.services.workshopSessionService.readRoomRevision() === attempt.roomRevision &&
      this.services.workshopSessionPersistenceCoordinator.openRoomInstance() === attempt.instance;
  }

  private granted(attempt: Attempt, id: string, receiver: string): boolean {
    return this.current(attempt) && attempt.deliveryId === id && this.delivery.isGranted(this.panel, id, receiver);
  }

  private async post(message: WorkshopBranchEditOfferedMessage | WorkshopBranchEditSettledMessage | WorkshopSeedClaimResultMessage) {
    try { return await this.panel.webview.postMessage(message); }
    catch { return false; }
  }
}
