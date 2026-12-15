/**
 * Owns a persona's paid search cards (Passage and Category, ADR 2026-11-20 D19–D21): the 26th
 * composed route owner.
 *
 * Estimate and Run share a planner. A retry additionally names the live result on
 * an undelivered Passage card. All runs take the room's slot before planning and
 * check the displayed price before dispatch. Delivery and replacement use the
 * same guards for the first search and every retry.
 *
 * WorkshopPassageSearchRunSlot binds work to a room instance and revision.
 * Replacement or panel close aborts it and an old completion cannot release a
 * newer operation. WorkshopPassageSearchResults keeps the bounded held results.
 * A first Run needs a free place, while a retry updates its existing place.
 *
 * Ready partial results require Send. After a fully read result, the host can
 * deliver to the requesting persona in an idle room unless Stop was acknowledged.
 * Logs contain turn ids, counts and closed outcomes.
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { LogSink } from '@/platform';
import {
  MessageType,
  type PassageSearchUnsearchedReasons,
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
import { planWorkshopPaidSearch, type PassageHeldResult, type WorkshopPaidSearchHeld, type WorkshopPaidSearchPlan } from '@handlers/domain/workshop/WorkshopPaidSearchPlan';
import { workshopCategorySearchCountsWords } from '@shared/constants/workshopCategorySearchWords';
import type { PassageSearchReportExport } from '@handlers/domain/PassageSearchReportExport';
import { workshopPaidSearchRequest, workshopPassageSearchStatus, type WorkshopPaidSearchRequest, type WorkshopPassageSearchWindowCard } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchStatus';
import type { WorkshopPassageSearchListing } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import { workshopEditOfferAuthorTarget } from '@handlers/domain/workshop/WorkshopEditOfferHandler';
import type { WorkshopMutationRouteRegistrar } from '@handlers/domain/workshop/WorkshopRouteContracts';
import type { WorkshopRoomReplacement } from '@/application/services/workshop/WorkshopOpenRoomInstance';
import type { WorkshopPaidRunSlot } from '@handlers/domain/workshop/WorkshopPaidRunSlot';
import { WorkshopPassageSearchRunSlot, type WorkshopPassageSearchOperation as RunningSearch } from '@handlers/domain/workshop/WorkshopPassageSearchRunSlot';
import {
  WorkshopPassageSearchResults,
  type WorkshopPassageSearchRefused as Refused,
  type WorkshopPassageSearchRoomGate
} from '@handlers/domain/workshop/WorkshopPassageSearchDelivery';

/** The one engine, the authoritative listing a request is settled against, and the shared report export: built in `extension.ts`. */
export interface WorkshopPassageSearchPorts {
  readonly category?: WorkshopCategorySearchPort;
  readonly engine: Pick<PassageSearchEngine, 'plan' | 'planRetry' | 'run'>;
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
  markPassageSearchResultsTurn(turnId: string, cardTurnId: string, reasons?: PassageSearchUnsearchedReasons): WorkshopTurn | undefined;
}

export interface WorkshopPassageSearchEffects {
  postSessionState(): void;
  markDirty(reason: string): void;
  searchSettled?(): void; // Each card route settled: a session-file change noted meanwhile is checked (ADR 2026-12-09 D6).
}

type Card = { readonly turn: WorkshopTurn; readonly card: WorkshopPaidSearchRequest; readonly previous?: PassageHeldResult };

const LOG = '[WorkshopPassageSearchHandler]';
const ID_CHARACTERS = 256;

export class WorkshopPassageSearchHandler {
  private readonly slot: WorkshopPassageSearchRunSlot;
  private readonly results: WorkshopPassageSearchResults;
  private readonly stopListening: () => void;

  constructor(
    private readonly session: WorkshopPassageSearchSession,
    private readonly ports: WorkshopPassageSearchPorts | undefined,
    private readonly room: WorkshopPassageSearchRoomGate,
    private readonly effects: WorkshopPassageSearchEffects,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink,
    paidRuns?: WorkshopPaidRunSlot
  ) {
    this.results = new WorkshopPassageSearchResults(session, room, (line) => this.log(line));
    this.slot = new WorkshopPassageSearchRunSlot({ readRoomRevision: () => session.readRoomRevision(), openRoomInstance: () => room.openRoomInstance() }, paidRuns);
    this.stopListening = room.onRoomReplaced((replacement) => this.roomReplaced(replacement));
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    type Handle = (payload: WorkshopPassageSearchActionPayload) => Promise<void> | void;
    const taking = (action: WorkshopPassageSearchAction, handle: Handle) => async (message: { payload?: unknown }): Promise<void> =>
      this.take(action, message.payload, handle).finally(() => this.effects.searchSettled?.());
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

  /** A paid search runs, or its result waits to be sent: a session-file reload waits for both (ADR 2026-12-09 D6). */
  searchState(): 'running' | 'held' | undefined { return this.slot.live() ? 'running' : this.results.holdsUndelivered() ? 'held' : undefined; }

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
    const found = this.searchCard(payload, true, payload.retryFailed);
    if ('reason' in found) {
      return this.refuse('estimate', payload, found);
    }
    const planned = await this.plan(found);
    if (payload.roomRevision !== this.session.readRoomRevision()) {
      return this.refuse('estimate', payload, { reason: 'room-changed' });
    }
    if (found.previous && (this.results.resultOf(payload.turnId) !== found.previous
        || this.statusOf(payload) !== 'ready' || this.results.isSending(payload.turnId))) {
      return this.refuse('estimate', payload, { reason: 'not-ready' });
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
    const found = this.searchCard(payload, false, payload.retryFailed);
    if ('reason' in found) {
      return this.refuse('run', payload, found);
    }
    if (!workshopEditOfferAuthorTarget(this.session, found.turn)) {
      return this.refuse('run', payload, { reason: 'author-left' });
    }
    if (!found.previous && this.results.full()) {
      // A new result would have nowhere to go: nothing is planned or sent until Send or Discard frees a place (D21; PR #296 F5).
      return this.refuse('run', payload, { reason: 'results-full' });
    }
    // The slot is taken before anything awaits, so a second Run during the plan is refused too.
    const search = this.slot.take(payload.turnId, payload.requestId, 'category' in found.card ? 'category-search' : 'passage-search');
    if (!search) {
      return this.refuse('run', payload, { reason: 'search-running', message: 'Wait for the current paid run to finish.' });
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
      if (found.previous && !workshopEditOfferAuthorTarget(this.session, found.turn)) {
        this.slot.release(search);
        return this.refuse('run', payload, { reason: 'author-left' });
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
    const found = this.searchCard(payload);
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
    if (this.runningOn(payload.turnId) && this.results.resultOf(payload.turnId)?.kind === 'passage') {
      return this.refuse('send', payload, { reason: 'search-running' });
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

  /** A new search requires a pending card. A retry requires its undelivered Passage result. */
  private searchCard(payload: WorkshopPassageSearchActionPayload, besideASearch = false, retryFailed = false): Card | Refused {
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
    const running = this.slot.live();
    if (running && !(besideASearch && running.turnId !== payload.turnId)) {
      return { reason: 'search-running' };
    }
    if (retryFailed) {
      const previous = this.results.resultOf(payload.turnId);
      return !('category' in card) && previous?.kind === 'passage' && previous.unsearched?.length
        && this.statusOf(payload) === 'ready' && !this.results.isSending(payload.turnId)
        ? { turn, card, previous } : { reason: 'not-ready' };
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

  private async plan({ turn, card, previous }: Card): Promise<WorkshopPaidSearchPlan | Refused> {
    try {
      return await planWorkshopPaidSearch(this.ports!, card, turn.id, this.session.getExcerpt()?.text, previous);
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
  if (!idAt(payload.requestId) || !idAt(payload.turnId) || !Number.isSafeInteger(payload.roomRevision)
      || (payload.retryFailed !== undefined && payload.retryFailed !== true)) {
    return undefined;
  }
  return {
    requestId: payload.requestId,
    roomRevision: payload.roomRevision as number,
    ...(payload.retryFailed === true && { retryFailed: true }),
    turnId: payload.turnId,
    ...(typeof payload.planKey === 'string' ? { planKey: payload.planKey } : {})
  };
}
