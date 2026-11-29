/**
 * Owns a persona's paid search cards (Passage and Category, ADR 2026-11-20 D19–D21): the 26th
 * composed route owner.
 *
 * - **Ids in, an answer by `requestId` out.** Every route names the room
 *   revision and the reply that holds the card; a Run adds the `planKey`
 *   the writer saw. The host finds the card on its own ledger, and builds
 *   the engine's request from it: groups, files by catalog key, and the
 *   excerpt by value. Nothing from the webview becomes a scope.
 * - **The price is never skipped.** `ESTIMATE` plans and answers the price
 *   and its key. `RUN` plans again and runs only when the key is the one
 *   sent; otherwise it answers the new estimate (`price-changed`) and sends
 *   nothing.
 * - **One search at a time** in this window's Workshop; a second Run is
 *   refused in the room's busy words. The search runs on the engine's own
 *   model: the persona's model never reads the files.
 * - **A search belongs to the room it began in** (`WorkshopPassageSearchRunSlot`,
 *   PR #296 F3 and re-review). A replacement, a Rewind's too, aborts it and
 *   frees the slot as it lands, so the new room's cards can be priced, run
 *   and cancelled at once; what it found goes nowhere, and an old Run's late
 *   exit releases only its own operation.
 * - **Closing the panel ends everything this window was doing.** Whatever
 *   an await brings back afterwards is held nowhere, sent to no one and
 *   posted nowhere. A Stop with the panel open still keeps what was found.
 * - **Held results are this window's** (`WorkshopPassageSearchResults`): at
 *   most `heldResults`, so a Run is refused before anything is planned while
 *   every place holds a result not yet delivered (`results-full`).
 * - **Delivery** (D19a, D21) is a results-delivery directed run to the
 *   card's author. The host starts it only for a search that read
 *   everything it planned (`isWorkshopPassageSearchFullyRead`) and was
 *   not stopped, with the room idle and no session save or replacement
 *   pending; any other waits for the writer's Send. Every send checks
 *   first, with nothing awaited before the dispatch: no session operation
 *   pending, this room, the card still here and undelivered, its author
 *   still in the room, no run going, and a frame that fits.
 * - **Logs** carry turn ids, counts, closed outcomes and reason kinds:
 *   never the question, a quote, a note, a label or a path (D22).
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type WorkshopExcerpt,
  type WorkshopPassageSearchAction,
  type WorkshopPassageSearchActionPayload,
  type WorkshopPassageSearchEstimateView,
  type WorkshopPassageSearchProgress,
  type WorkshopPassageSearchProgressMessage,
  type WorkshopPassageSearchRefusal,

  type WorkshopPassageSearchResultMessage,
  type WorkshopPassageSearchResultOutcome,
  type WorkshopPassageSearchRunPayload,
  type WorkshopPersonaId,
  type WorkshopTurn
} from '@messages';
import {
  WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS,
  workshopPassageSearchCountsWords
} from '@shared/constants/workshopPassageSearchWords';
import type { PassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
import type { WorkshopCategorySearchPort } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
import { planWorkshopPaidSearch, type WorkshopPaidSearchHeld, type WorkshopPaidSearchPlan } from '@handlers/domain/workshop/WorkshopPaidSearchPlan';
import { workshopCategorySearchCountsWords } from '@shared/constants/workshopCategorySearchWords';
import type { PassageSearchReportExport } from '@handlers/domain/PassageSearchReportExport';
import { workshopPaidSearchRequest, workshopPassageSearchStatus, type WorkshopPaidSearchRequest, type WorkshopPassageSearchWindowCard } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchStatus';
import type { WorkshopPassageSearchListing } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import { workshopEditOfferAuthorTarget } from '@handlers/domain/workshop/WorkshopEditOfferHandler';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopRoomReplacement } from '@/application/services/workshop/WorkshopOpenRoomInstance';
import { WorkshopPassageSearchRunSlot, type WorkshopPassageSearchOperation as RunningSearch } from '@handlers/domain/workshop/WorkshopPassageSearchRunSlot';
import {
  WorkshopPassageSearchResults,
  type WorkshopPassageSearchRefused as Refused,
  type WorkshopPassageSearchRoomGate
} from '@handlers/domain/workshop/WorkshopPassageSearchDelivery';

/** The one engine, the authoritative listing a request is settled against, and the shared report export: built in `extension.ts`. */
export interface WorkshopPassageSearchPorts {
  readonly category?: WorkshopCategorySearchPort;
  readonly engine: Pick<PassageSearchEngine, 'plan' | 'run'>;
  readonly listing: WorkshopPassageSearchListing;
  readonly reports: Pick<PassageSearchReportExport, 'save'>;
}

export interface WorkshopPassageSearchSession {
  readRoomRevision(): number;
  readRoomLedger(): readonly WorkshopTurn[];
  getExcerpt(): Pick<WorkshopExcerpt, 'text'> | undefined;
  getSelectedPersonaId(): WorkshopPersonaId;
  isLivePersonaGuest(personaId: WorkshopPersonaId): boolean;
  cancelCategorySearch?(turnId: string): WorkshopTurn | undefined;
  markCategorySearchResultsTurn?(turnId: string, cardTurnId: string): WorkshopTurn | undefined;
  cancelPassageSearch(turnId: string): WorkshopTurn | undefined;
  markPassageSearchResultsTurn(turnId: string, cardTurnId: string): WorkshopTurn | undefined;
}

export interface WorkshopPassageSearchEffects {
  postSessionState(): void;
  markDirty(reason: string): void;
}

type Card = { readonly turn: WorkshopTurn; readonly card: WorkshopPaidSearchRequest };

const LOG = '[WorkshopPassageSearchHandler]';
const ID_CHARACTERS = 256;

export class WorkshopPassageSearchHandler {
  /** The one search this window runs, by operation. */
  private readonly slot: WorkshopPassageSearchRunSlot;
  /** What this window holds for its cards, and their delivery. */
  private readonly results: WorkshopPassageSearchResults;
  private readonly stopListening: () => void;

  constructor(
    private readonly session: WorkshopPassageSearchSession,
    private readonly ports: WorkshopPassageSearchPorts | undefined,
    private readonly room: WorkshopPassageSearchRoomGate,
    private readonly effects: WorkshopPassageSearchEffects,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {
    this.results = new WorkshopPassageSearchResults(session, room, (line) => this.log(line));
    this.slot = new WorkshopPassageSearchRunSlot({ readRoomRevision: () => session.readRoomRevision(), openRoomInstance: () => room.openRoomInstance() });
    this.stopListening = room.onRoomReplaced((replacement) => this.roomReplaced(replacement));
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    type Handle = (payload: WorkshopPassageSearchActionPayload) => Promise<void> | void;
    const taking = (action: WorkshopPassageSearchAction, handle: Handle) => async (message: { payload?: unknown }): Promise<void> =>
      this.take(action, message.payload, handle);
    const blocked = (action: WorkshopPassageSearchAction) => (_reason: string, message: { payload?: unknown }): void => {
      const payload = payloadOf(message.payload);
      if (payload) {
        this.refuse(action, payload, { reason: 'session-operation' });
      }
    };
    // The price is a read, never behind the mutation gate (D20); Stop, Discard and Open report touch only this window.
    router.register(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE, taking('estimate', (payload) => this.handleEstimate(payload)));
    router.register(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP, taking('stop', (payload) => this.handleStop(payload)));
    router.register(MessageType.WORKSHOP_PASSAGE_SEARCH_DISCARD, taking('discard', (payload) => this.handleDiscard(payload)));
    router.register(MessageType.WORKSHOP_PASSAGE_SEARCH_OPEN_REPORT, taking('open-report', (payload) => this.handleOpenReport(payload)));
    registerMutation(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, taking('run', (payload) => this.handleRun(payload)), undefined, blocked('run'));
    registerMutation(MessageType.WORKSHOP_PASSAGE_SEARCH_CANCEL, taking('cancel', (payload) => this.handleCancel(payload)), undefined, blocked('cancel'));
    registerMutation(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND, taking('send', (payload) => this.handleSend(payload)), undefined, blocked('send'));
  }

  /** What this window is doing for a card, read each time a turn is sent to the webview (D19). */
  windowCard(turnId: string): WorkshopPassageSearchWindowCard | undefined {
    this.syncRoom();
    const search = this.runningOn(turnId);
    const running = search ? { ...(search.progress ? { progress: search.progress } : {}) } : undefined;
    const held = this.results.heldOf(turnId);
    return running || held
      ? { ...(running ? { running } : {}), ...(held ? { held } : {}), ...(this.results.isSending(turnId) ? { sending: true } : {}) }
      : undefined;
  }

  /** The listing a reply's request is settled against (D17). */
  listing(): WorkshopPassageSearchListing | undefined {
    return this.ports?.listing;
  }

  /** The panel is closing: a running search stops, and its results go nowhere. */
  dispose(): void {
    this.stopListening();
    this.slot.close();
    this.results.close();
  }

  async handleEstimate(payload: WorkshopPassageSearchActionPayload): Promise<void> {
    // A price is a read: another card's search does not hold it up.
    const found = this.pendingCard(payload, true);
    if ('reason' in found) {
      return this.refuse('estimate', payload, found);
    }
    const planned = await this.plan(found);
    if (payload.roomRevision !== this.session.readRoomRevision()) {
      return this.refuse('estimate', payload, { reason: 'room-changed' });
    }
    if ('reason' in planned) {
      return this.refuse('estimate', payload, planned);
    }
    this.answer('estimate', payload, 'done', { estimate: planned.estimate });
  }

  async handleRun(payload: WorkshopPassageSearchActionPayload): Promise<void> {
    const planKey = (payload as Partial<WorkshopPassageSearchRunPayload>).planKey;
    if (typeof planKey !== 'string' || planKey.length === 0 || planKey.length > ID_CHARACTERS) {
      return this.refuse('run', payload, { reason: 'invalid-request' });
    }
    const found = this.pendingCard(payload);
    if ('reason' in found) {
      return this.refuse('run', payload, found);
    }
    if (!workshopEditOfferAuthorTarget(this.session, found.turn)) {
      return this.refuse('run', payload, { reason: 'author-left' });
    }
    if (this.results.full()) {
      // A new result would have nowhere to go: nothing is planned or sent until Send or Discard frees a place (D21; PR #296 F5).
      return this.refuse('run', payload, { reason: 'results-full' });
    }
    // The slot is taken before anything awaits, so a second Run during the plan is refused too.
    const search = this.slot.take(payload.turnId, payload.requestId);
    if (!search) {
      return;
    }
    let result: WorkshopPaidSearchHeld;
    try {
      const planned = await this.plan(found);
      if (!this.stillOwns(search)) {
        // Another room took the slot's place while the plan was made: this Run is over, and frees only its own slot.
        this.slot.release(search);
        return this.overtaken(payload);
      }
      if ('reason' in planned) {
        this.slot.release(search);
        return this.refuse('run', payload, planned);
      }
      if (planned.estimate.planKey !== planKey) {
        // The price the writer saw no longer holds: the new one is shown, and nothing is sent (D20).
        this.slot.release(search);
        this.log(`run price-changed turn=${payload.turnId}`);
        return this.answer('run', payload, 'price-changed', { estimate: planned.estimate });
      }
      if (search.controller.signal.aborted) {
        this.slot.release(search);
        return this.refuse('run', payload, { reason: 'not-running' });
      }
      this.log(`run started turn=${payload.turnId} calls=${planned.estimate.calls} files=${planned.estimate.files}`);
      this.answer('run', payload, 'started');
      this.postState();
      result = await planned.run(search.controller.signal, (progress) => this.reportProgress(search, progress));
    } catch {
      const owned = this.stillOwns(search);
      this.slot.release(search);
      this.log(`run failed turn=${payload.turnId} reason=search-failed`);
      if (!owned) {
        return this.overtaken(payload);
      }
      this.refuse('run', payload, { reason: 'search-failed' });
      this.postState();
      return;
    }
    const owned = this.stillOwns(search);
    this.slot.release(search);
    if (!owned) {
      // Another room now: what was found goes nowhere (D20).
      this.log(`run dropped turn=${payload.turnId} reason=room-changed`);
      return this.overtaken(payload);
    }
    this.results.hold(payload.turnId, result);
    const facts = result.kind === 'passage'
      ? `instances=${result.counts.instances} files=${result.counts.files} searched=${result.counts.searched ?? 0}`
      : `words=${result.counts.words} occurrences=${result.counts.occurrences} files=${result.counts.files}`;
    this.log(`run finished turn=${payload.turnId} kind=${result.kind} ended=${result.counts.ended} ${facts} answered=${result.counts.calls.answered} failed=${result.counts.calls.failed}`);
    // Only a search that read everything it planned is delivered by the host, only into an idle room (D21), and never
    // one whose Stop was acknowledged, whatever its result says: that waits for Send (PR #296 combined re-review).
    const auto = !this.slot.stopAcknowledged(search)
      && !result.partial && this.room.activeRunLabel() === undefined;
    const sent = auto ? await this.results.deliver(payload.turnId) : undefined;
    this.postState();
    const words = result.kind === 'passage' ? workshopPassageSearchCountsWords(result.counts) : workshopCategorySearchCountsWords(result.counts);
    this.answer('run', payload, 'finished', {
      message: sent === undefined ? words
        : sent === true ? `${words} The results were sent.`
          : `${words} ${sent.message ?? WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS[sent.reason]}`
    });
  }

  handleStop(payload: WorkshopPassageSearchActionPayload): void {
    const search = this.runningOn(payload.turnId);
    if (!search || payload.roomRevision !== search.roomRevision) {
      return this.refuse('stop', payload, { reason: 'not-running' });
    }
    this.log(`stop turn=${payload.turnId}`);
    this.slot.stop(search);
    this.answer('stop', payload, 'done');
  }

  handleCancel(payload: WorkshopPassageSearchActionPayload): void {
    const found = this.pendingCard(payload);
    if ('reason' in found) {
      return this.refuse('cancel', payload, found);
    }
    const cancelled = 'category' in found.card
      ? this.session.cancelCategorySearch?.(payload.turnId)
      : this.session.cancelPassageSearch(payload.turnId);
    if (cancelled) {
      this.effects.markDirty('category' in found.card ? 'category search cancelled' : 'passage search cancelled');
      this.postState();
    }
    this.log(`cancel turn=${payload.turnId}`);
    this.answer('cancel', payload, 'done');
  }

  async handleSend(payload: WorkshopPassageSearchActionPayload): Promise<void> {
    if (payload.roomRevision !== this.session.readRoomRevision()) {
      return this.refuse('send', payload, { reason: 'room-changed' });
    }
    const sent = await this.results.deliver(payload.turnId);
    this.postState();
    if (sent !== true) {
      return this.refuse('send', payload, sent);
    }
    this.answer('send', payload, 'done');
  }

  handleDiscard(payload: WorkshopPassageSearchActionPayload): void {
    const status = this.statusOf(payload);
    if (status !== 'ready' || this.results.isSending(payload.turnId)) {
      return this.refuse('discard', payload, { reason: status === undefined ? 'no-card' : 'not-ready' });
    }
    this.results.discard(payload.turnId);
    this.log(`discard turn=${payload.turnId}`);
    this.postState();
    this.answer('discard', payload, 'done');
  }

  async handleOpenReport(payload: WorkshopPassageSearchActionPayload): Promise<void> {
    if (this.statusOf(payload) === undefined) {
      return this.refuse('open-report', payload, { reason: 'no-card' });
    }
    const held = this.results.resultOf(payload.turnId);
    if (!held || !this.ports) {
      return this.refuse('open-report', payload, { reason: 'not-held' });
    }
    // One writer for every surface: the report is written from the shared view, which shows no exterior path.
    const saved = await held.openReport().catch(() => false);
    this.log(`open-report turn=${payload.turnId} outcome=${saved ? 'saved' : 'failed'}`);
    if (!saved) {
      return this.refuse('open-report', payload, { reason: 'report-failed' });
    }
    this.answer('open-report', payload, 'done');
  }

  /** A card that may still be priced, run or cancelled: in this room, with no answer, no search and no result. */
  private pendingCard(payload: WorkshopPassageSearchActionPayload, besideASearch = false): Card | Refused {
    if (!this.ports) {
      return { reason: 'unavailable' };
    }
    if (payload.roomRevision !== this.session.readRoomRevision()) {
      return { reason: 'room-changed' };
    }
    const turn = this.session.readRoomLedger().find((candidate) => candidate.id === payload.turnId);
    const card = workshopPaidSearchRequest(turn);
    if (!turn || !card) {
      return { reason: 'no-card' };
    }
    if ('category' in card && (!this.ports.category || !this.session.cancelCategorySearch || !this.session.markCategorySearchResultsTurn)) {
      return { reason: 'unavailable', message: 'Category Search isn’t available here.' };
    }
    // Only a search in this room is busy: one begun in a replaced room let go of the slot when the room went.
    const running = this.slot.live();
    if (running && !(besideASearch && running.turnId !== payload.turnId)) {
      return { reason: 'search-running' };
    }
    return this.statusOf(payload) === 'pending' ? { turn, card } : { reason: 'not-pending' };
  }

  private statusOf(payload: WorkshopPassageSearchActionPayload) {
    this.syncRoom();
    if (payload.roomRevision !== this.session.readRoomRevision()) {
      return undefined;
    }
    return workshopPassageSearchStatus(this.session.readRoomLedger(), payload.turnId, {
      running: this.runningOn(payload.turnId) !== undefined,
      held: this.results.resultOf(payload.turnId) !== undefined
    });
  }

  private async plan({ turn, card }: Card): Promise<WorkshopPaidSearchPlan | Refused> {
    try {
      return await planWorkshopPaidSearch(this.ports!, card, turn.id, this.session.getExcerpt()?.text);
    } catch {
      return { reason: 'search-failed' };
    }
  }

  private reportProgress(search: RunningSearch, progress: WorkshopPassageSearchProgress): void {
    if (!this.stillOwns(search)) {
      search.controller.abort();
      return;
    }
    search.progress = progress;
    const message: WorkshopPassageSearchProgressMessage = {
      type: MessageType.WORKSHOP_PASSAGE_SEARCH_PROGRESS,
      source: 'extension.workshop.passageSearch',
      payload: { requestId: search.requestId, turnId: search.turnId, ...progress },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  /** Whether the operation still holds the slot in the room it began in, and that room still holds its card. */
  private stillOwns(search: RunningSearch): boolean {
    return this.slot.owns(search)
      && this.session.readRoomLedger().some((turn) => turn.id === search.turnId && workshopPaidSearchRequest(turn) !== undefined);
  }

  /** A Run whose room or window went while it awaited: it touches nothing; an open window hears that the room changed. */
  private overtaken(payload: WorkshopPassageSearchActionPayload): void {
    if (this.slot.isClosed()) {
      this.log(`run ended turn=${payload.turnId} reason=window-closed`);
      return;
    }
    this.refuse('run', payload, { reason: 'room-changed' });
  }

  /** The room's state, posted only while the window is open: nothing that settles after closing posts anything. */
  private postState(): void {
    if (!this.slot.isClosed()) {
      this.effects.postSessionState();
    }
  }

  /** The search on this card in this room: one begun in a room since replaced is another room's, whatever its turn id. */
  private runningOn(turnId: string): RunningSearch | undefined {
    const running = this.slot.live();
    return running?.turnId === turnId ? running : undefined;
  }

  /** The coordinator's word, as the replacement lands: the running search stops and frees the slot now, and the holder applies its rule. */
  private roomReplaced(replacement: WorkshopRoomReplacement): void {
    const stopped = this.slot.replaced();
    if (stopped) {
      this.log(`room replaced turn=${stopped.turnId} search=stopped rewound=${replacement.rewound}`);
    }
    this.results.roomReplaced(replacement);
  }

  /** A fallback for a replacement nobody told: a search whose room moved is stopped and let go. */
  private syncRoom(): void {
    this.results.sync();
    this.slot.live();
  }

  private async take(action: WorkshopPassageSearchAction, value: unknown, handle: (payload: WorkshopPassageSearchActionPayload) => Promise<void> | void): Promise<void> {
    const payload = payloadOf(value);
    if (!payload) {
      this.log(`${action} refused reason=invalid-request`);
      return;
    }
    await handle(payload);
  }

  private refuse(action: WorkshopPassageSearchAction, payload: WorkshopPassageSearchActionPayload, refused: Refused): void {
    // A refused IPC can carry an arbitrary string where a turn id belongs.
    const loggedTurn = /^turn-\d+-(?:assistant|user|system)-\d+$/.test(payload.turnId) ? ` turn=${payload.turnId}` : '';
    this.log(`${action} refused${loggedTurn} reason=${refused.reason}`);
    this.answer(action, payload, 'refused', { reason: refused.reason, message: refused.message ?? WORKSHOP_PASSAGE_SEARCH_REFUSAL_WORDS[refused.reason] });
  }

  private answer(
    action: WorkshopPassageSearchAction,
    payload: WorkshopPassageSearchActionPayload,
    outcome: WorkshopPassageSearchResultOutcome,
    extra: { reason?: WorkshopPassageSearchRefusal; message?: string; estimate?: WorkshopPassageSearchEstimateView } = {}
  ): void {
    if (this.slot.isClosed()) {
      return;
    }
    const message: WorkshopPassageSearchResultMessage = {
      type: MessageType.WORKSHOP_PASSAGE_SEARCH_RESULT,
      source: 'extension.workshop.passageSearch',
      payload: { requestId: payload.requestId, turnId: payload.turnId, action, outcome, ...extra },
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private log(line: string): void {
    this.outputChannel.appendLine(`${LOG} ${line}`);
  }
}

const idAt = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= ID_CHARACTERS;

function payloadOf(value: unknown): WorkshopPassageSearchActionPayload | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const payload = value as Partial<WorkshopPassageSearchRunPayload>;
  if (!idAt(payload.requestId) || !idAt(payload.turnId) || !Number.isSafeInteger(payload.roomRevision)) {
    return undefined;
  }
  return {
    requestId: payload.requestId,
    roomRevision: payload.roomRevision as number,
    turnId: payload.turnId,
    ...(typeof payload.planKey === 'string' ? { planKey: payload.planKey } : {})
  };
}
