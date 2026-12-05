/**
 * The Reactions tab's routes (ADR 2026-12-04 D10): three reads, never a
 * mutation, so none registers behind the session-operation gate.
 *
 * - `WORKSHOP_REQUEST_REACTION_PAGE` / `WORKSHOP_CANCEL_REACTION_PAGE`: one
 *   page of saved sessions' reacted messages, through the room's
 *   `WorkshopSavedScreenPager`. One page is in flight per webview; a newer
 *   request or a cancel aborts it, and an aborted page answers nothing.
 * - `WORKSHOP_REQUEST_LIVE_REACTIONS`: the open room's reacted messages, from
 *   its full ledger (the snapshot's reactions cover only the window).
 *
 * Both answer only for the room the request names (`roomRevision`), waiting
 * out every room replacement first. Reveal in another tab is the To-dos
 * handler's shared route (`WORKSHOP_SAVED_SCREEN_REVEAL_AT`). Logs name ids,
 * counts and outcomes, never a message's text or a title.
 */

import { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopCancelReactionPageMessage,
  type WorkshopLiveReactionsMessage,
  type WorkshopLiveReactionsPayload,
  type WorkshopReactionPageMessage,
  type WorkshopReactionPagePayload,
  type WorkshopRequestLiveReactionsMessage,
  type WorkshopRequestReactionPageMessage
} from '@messages';
import type { WorkshopSavedScreenPorts } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPorts';
import type { WorkshopSavedScreenUnavailableReason } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';
import {
  WORKSHOP_REACTION_SCREEN_ROWS,
  workshopReactedMessages
} from '@/application/services/workshop/savedScreens/WorkshopReactedMessages';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';

/** The room facts these reads need. */
export interface WorkshopReactionBrowserRoom {
  isSessionOperationPending(): boolean;
  waitForSessionOperations(): Promise<void>;
}

const REQUEST_ID_CHARACTERS = 128;
const CURSOR_CHARACTERS = 512;
const ROOM_CHANGED = 'The room changed before the reactions could be shown.';
const PAGE_FAILED = 'The saved sessions couldn’t be read just now.';
const WALK_EXPIRED = 'The list of saved sessions was reset. Close Reactions and open it again.';
const MALFORMED = 'That request could not be read.';

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the reasons' kebab-case words. */
const UNAVAILABLE: Readonly<Record<WorkshopSavedScreenUnavailableReason, string>> = {
  'no-workspace': 'Saved sessions need an open folder. Open a single folder to browse their reactions.',
  'multi-root': 'Saved sessions need a single-folder workspace. Open one folder to browse their reactions.',
  'workspace-changed': 'The workspace changed while the reactions were read. Try again.',
  'not-ready': 'The room changed while the reactions were read. Try again.'
};
/* eslint-enable @typescript-eslint/naming-convention */

export class WorkshopReactionBrowserHandler {
  private inFlight?: { requestId: string; controller: AbortController };

  constructor(
    private readonly session: Pick<WorkshopSessionService, 'readRoomLedger' | 'readRoomReactions' | 'getSelectedPersonaId' | 'readRoomRevision'>,
    private readonly room: WorkshopReactionBrowserRoom,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    private readonly reportError: (message: string) => void,
    private readonly ports?: WorkshopSavedScreenPorts
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_REQUEST_REACTION_PAGE, this.handleRequestPage.bind(this));
    router.register(MessageType.WORKSHOP_CANCEL_REACTION_PAGE, this.handleCancelPage.bind(this));
    router.register(MessageType.WORKSHOP_REQUEST_LIVE_REACTIONS, this.handleRequestLive.bind(this));
  }

  dispose(): void {
    this.inFlight?.controller.abort();
    this.inFlight = undefined;
  }

  async handleRequestPage(message: WorkshopRequestReactionPageMessage): Promise<void> {
    const payload = message.payload;
    const requestId = boundedText(payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.reportError('A reactions page must carry its request id');
      return;
    }
    const roomRevision = revisionOf(payload);
    const after = payload?.after;
    if (after !== undefined && boundedText(after, CURSOR_CHARACTERS) === undefined) {
      this.postPage({ requestId, roomRevision, error: MALFORMED }, 'refused', 'malformed');
      return;
    }
    if (!this.ports) {
      this.postPage({ requestId, roomRevision, error: PAGE_FAILED }, 'refused', 'no-pager');
      return;
    }
    this.inFlight?.controller.abort();
    const controller = new AbortController();
    this.inFlight = { requestId, controller };
    try {
      if (!(await this.sameRoom(roomRevision))) {
        this.postPage({ requestId, roomRevision, error: ROOM_CHANGED }, 'refused', 'room-changed');
        return;
      }
      const result = await this.ports.pager.page(after !== undefined ? { after } : {}, WORKSHOP_REACTION_SCREEN_ROWS, controller.signal);
      if (controller.signal.aborted) {
        this.log(`reaction page cancelled (requestId=${requestId})`);
        return;
      }
      if (this.session.readRoomRevision() !== roomRevision) {
        this.postPage({ requestId, roomRevision, error: ROOM_CHANGED }, 'refused', 'room-changed');
        return;
      }
      switch (result.kind) {
        case 'page': {
          const { sessions, ...counts } = result.page;
          const page = { ...counts, sessions: sessions.map(({ items, ...session }) => ({ ...session, messages: items })) };
          this.postPage({ requestId, roomRevision, page }, 'sent');
          return;
        }
        case 'walk-expired':
          this.postPage({ requestId, roomRevision, error: WALK_EXPIRED }, 'refused', 'walk-expired');
          return;
        case 'unavailable':
          this.postPage({ requestId, roomRevision, error: UNAVAILABLE[result.reason] }, 'refused', result.reason);
          return;
        default: {
          const unreachable: never = result;
          return unreachable;
        }
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        this.log(`reaction page cancelled (requestId=${requestId})`);
        return;
      }
      this.log(`reaction page failed (requestId=${requestId}): ${error instanceof Error ? error.name : 'error'}`);
      this.postPage({ requestId, roomRevision, error: PAGE_FAILED }, 'refused', 'error');
    } finally {
      if (this.inFlight?.controller === controller) {
        this.inFlight = undefined;
      }
    }
  }

  async handleCancelPage(message: WorkshopCancelReactionPageMessage): Promise<void> {
    const requestId = boundedText(message.payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId !== undefined && this.inFlight?.requestId === requestId) {
      this.inFlight.controller.abort();
    }
  }

  async handleRequestLive(message: WorkshopRequestLiveReactionsMessage): Promise<void> {
    const requestId = boundedText(message.payload?.requestId, REQUEST_ID_CHARACTERS);
    if (requestId === undefined) {
      this.reportError('A request for the room’s reactions must carry its request id');
      return;
    }
    const roomRevision = revisionOf(message.payload);
    if (!(await this.sameRoom(roomRevision))) {
      this.postLive({ requestId, roomRevision, error: ROOM_CHANGED }, 'refused', 'room-changed');
      return;
    }
    // Read with nothing awaited since the room was checked: these are that room's rows.
    const messages = workshopReactedMessages(
      this.session.readRoomLedger(),
      this.session.readRoomReactions(),
      this.session.getSelectedPersonaId()
    );
    this.postLive({ requestId, roomRevision, messages }, 'sent');
  }

  private async sameRoom(roomRevision: number): Promise<boolean> {
    while (this.room.isSessionOperationPending()) {
      await this.room.waitForSessionOperations();
    }
    return this.session.readRoomRevision() === roomRevision;
  }

  private postPage(payload: WorkshopReactionPagePayload, outcome: 'sent' | 'refused', reason?: string): void {
    const counts = payload.page
      ? `, read=${payload.page.read}, unreadable=${payload.page.unreadable}, ambiguous=${payload.page.ambiguous}, remaining=${payload.page.remaining}`
      : '';
    this.log(`reaction page ${outcome} (requestId=${payload.requestId}${counts}${reason ? `, reason=${reason}` : ''})`);
    const reply: WorkshopReactionPageMessage = {
      type: MessageType.WORKSHOP_REACTION_PAGE,
      source: 'extension.workshop',
      payload,
      timestamp: Date.now()
    };
    void this.postMessage(reply);
  }

  private postLive(payload: WorkshopLiveReactionsPayload, outcome: 'sent' | 'refused', reason?: string): void {
    this.log(`live reactions ${outcome} (requestId=${payload.requestId}${
      payload.messages ? `, count=${payload.messages.length}` : ''}${reason ? `, reason=${reason}` : ''})`);
    const reply: WorkshopLiveReactionsMessage = {
      type: MessageType.WORKSHOP_LIVE_REACTIONS,
      source: 'extension.workshop',
      payload,
      timestamp: Date.now()
    };
    void this.postMessage(reply);
  }

  private log(line: string): void {
    this.outputChannel.appendLine(`[WorkshopReactionBrowserHandler] ${line}`);
  }
}

function boundedText(value: unknown, limit: number): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= limit ? value : undefined;
}

function revisionOf(payload: { roomRevision?: unknown } | undefined): number {
  const revision = payload?.roomRevision;
  return typeof revision === 'number' && Number.isSafeInteger(revision) ? revision : -1;
}
