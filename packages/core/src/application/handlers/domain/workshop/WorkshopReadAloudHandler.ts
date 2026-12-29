/**
 * A persona's card that reads a passage aloud (ADR 2026-12-29 D9, D10). The
 * webview names a turn and a price. The host reads the passage again for
 * every price and every press, and one press buys the calls it was priced for.
 */
import {
  MessageType, type WorkshopReadAloudAnswer, type WorkshopReadAloudAudio, type WorkshopReadAloudAudioView, type WorkshopReadAloudCard, type WorkshopReadAloudEstimate,
  type WorkshopReadAloudPress, type WorkshopReadAloudRequest, type WorkshopReadAloudRunning, type WorkshopTurn
} from '@messages';
import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { ReadAloudHost, ReadAloudPort, ReadAloudReports } from '@handlers/domain/ReadAloudRoute';
import { ReadAloudVoiceRoute, type ReadAloudPassageHold } from '@handlers/domain/ReadAloudVoiceRoute';
import type { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { mayHaveEndedEarly, type ReadAloudService } from '@/application/services/readAloud/ReadAloudService';
import { priceReadAloud, readAloudCost, type PricedReadAloud } from '@/application/services/readAloud/readAloudPricing';
import { describeReadAloudText, unchangedReadAloudPassage } from '@/application/services/workshop/readAloud/WorkshopReadAloudPassage';
import { workshopReadAloudCard } from '@/application/services/workshop/readAloud/WorkshopReadAloudRecords';
import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { ReadAloudAudioStore, type StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopMutationRouteRegistrar } from './WorkshopRouteContracts';
import type { WorkshopPaidRun, WorkshopPaidRunSlot } from './WorkshopPaidRunSlot';

export interface WorkshopReadAloudPorts {
  readonly service: ReadAloudPort & Pick<ReadAloudService, 'onKeyChanged'>;
  readonly choices: ReadAloudChoices;
  readonly reports: ReadAloudReports;
  readonly host: ReadAloudHost;
  readonly measures: Pick<CadenceSnapshots, 'measureText'>;
  readonly files?: Pick<ProjectScopeFiles, 'resolve'>;
}

export interface WorkshopReadAloudRoom {
  readonly session: Pick<WorkshopSessionService, 'readRoomRevision' | 'readRoomTurn' | 'getExcerpt' | 'cancelReadAloud' | 'settleReadAloudAudio'>;
  readonly persistence: Pick<WorkshopSessionPersistenceCoordinator, 'openRoomInstance' | 'onRoomReplaced' | 'markDirty' | 'isSessionOperationPending'>;
  readonly paid: WorkshopPaidRunSlot;
  readonly ports?: WorkshopReadAloudPorts;
  readonly postMessage: MessageTransport;
  postSessionState(): void;
  settled(): void;
}

type Action = WorkshopReadAloudAnswer['action'];
type Press = WorkshopReadAloudPress & { readonly planKey?: string; readonly runRequestId?: string; readonly audioId?: string };
type Outcome = WorkshopReadAloudAnswer extends infer A ? A extends unknown ? Omit<A, keyof WorkshopReadAloudPress> : never : never;
type Measured = { readonly text: string; readonly sentences: Awaited<ReturnType<CadenceSnapshots['measureText']>>; readonly uri?: string };

const id = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 256;
const BUSY = 'Wait for the current operation to finish.';
const UNREADABLE = 'The file this would read couldn’t be read just now. Check again.';
const UNAVAILABLE = 'This passage couldn’t be measured, so it can’t be read aloud now. Check again.';

function pressOf(value: unknown): Press | undefined {
  if (!value || typeof value !== 'object') { return undefined; }
  const { turnId, requestId, roomRevision, planKey, runRequestId, audioId } = value as Partial<Press>;
  if (!id(turnId) || !id(requestId) || !Number.isSafeInteger(roomRevision)) { return undefined; }
  return { turnId, requestId, roomRevision: roomRevision!, ...(id(planKey) && { planKey }), ...(id(runRequestId) && { runRequestId }), ...(id(audioId) && { audioId }) };
}

export class WorkshopReadAloudHandler {
  /** The passages priced on screen, for the voice list and its samples. */
  private readonly passages = new Map<string, Measured>();
  private readonly offers = new Map<string, string>();
  /** The passage a voice sample is being made of, until it's answered. */
  private sampling?: WorkshopPaidRun;
  private readonly running = new WeakMap<WorkshopPaidRun, WorkshopReadAloudRunning>();
  /** Readings whose charge OpenRouter hasn't reported yet, by audio id. */
  private readonly awaited = new Set<string>();
  private readonly voices?: ReadAloudVoiceRoute;
  private readonly unsubscribe: (() => void)[] = [];
  private choosing = 0;
  private disposed = false;

  constructor(private readonly room: WorkshopReadAloudRoom) {
    const { ports } = room;
    this.unsubscribe.push(room.persistence.onRoomReplaced(() => this.letGo()));
    if (!ports) { return; }
    this.voices = new ReadAloudVoiceRoute(ports.service, ports.choices, { lookup: turnId => this.passages.get(turnId), hold: turnId => this.hold(turnId, ports) }, name => ports.host.audioUrl(name),
      message => { if (!this.disposed) { void this.room.postMessage(message); } }, () => !this.disposed && !room.paid.live(), () => this.withdraw());
    const priceAgain = () => { if (this.passages.size) { this.voices?.directionChanged(); } };
    this.unsubscribe.push(ports.reports.onChanged(priceAgain));
    const keys = ports.service.onKeyChanged(priceAgain);
    this.unsubscribe.push(() => keys.dispose(), () => this.voices?.dispose());
  }

  /** Every price on screen was for a choice, or a room, that no longer stands. */
  private withdraw(): void {
    this.choosing++;
    this.offers.clear();
  }

  settingsChanged(): void { this.voices?.settingsChanged(); }

  dispose(): void {
    for (const stop of this.unsubscribe) { stop(); }
    const live = this.room.paid.live();
    if (live?.kind === 'read-aloud') { this.room.paid.stop(live); }
    this.disposed = true;
    this.letGo();
  }

  /** The room is another one, or closing. Nothing of it may still be priced or sent. */
  private letGo(): void {
    this.withdraw();
    this.passages.clear();
    this.sampling?.controller.abort();
  }

  /** Is the card's passage still the one that was asked for, in the room it was asked for in? Asked again right before a call. */
  private stillStands(turnId: string, ports: WorkshopReadAloudPorts, onUnreadable: () => void = () => {}): () => Promise<boolean> {
    const [instance, roomRevision] = [this.room.persistence.openRoomInstance(), this.room.session.readRoomRevision()];
    return async () => {
      const request = this.request(turnId);
      const passage = request && await unchangedReadAloudPassage(request, { files: ports.files, excerpt: () => this.room.session.getExcerpt() });
      if (passage === 'changed') { this.passages.delete(turnId); }
      if (passage === 'unreadable') { onUnreadable(); }
      return typeof passage === 'object' && !this.disposed && !!this.request(turnId) && instance === this.room.persistence.openRoomInstance() && roomRevision === this.room.session.readRoomRevision();
    };
  }

  /**
   * A sample says the passage's own words, so it's held to what a full reading
   * is: this room, this request, this text. It's a paid call, so it takes the room's one paid place.
   */
  private hold(turnId: string, ports: WorkshopReadAloudPorts): ReadAloudPassageHold | undefined {
    const { paid } = this.room;
    const sampling = paid.take('voice-sample', turnId, 'voice-sample', detached => detached.controller.abort());
    if (!sampling) { return undefined; }
    this.sampling = sampling;
    return {
      signal: sampling.controller.signal,
      stands: this.stillStands(turnId, ports),
      release: () => {
        const held = paid.owns(sampling);
        paid.release(sampling);
        if (this.sampling === sampling) { this.sampling = undefined; }
        if (held && !this.disposed) { this.room.settled(); }
      }
    };
  }

  registerRoutes(router: MessageRouter, registerMutation: WorkshopMutationRouteRegistrar): void {
    this.voices?.registerRoutes(router);
    const handle = (action: Action) => async (message: { payload?: unknown }) => this.handle(action, message.payload);
    router.register(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE, handle('estimate'));
    router.register(MessageType.WORKSHOP_READ_ALOUD_STOP, handle('stop'));
    router.register(MessageType.WORKSHOP_READ_ALOUD_CHECK, handle('check'));
    const blocked = (action: Action) => (_reason: string, message: { payload?: unknown }) => {
      const press = pressOf(message.payload);
      if (press && press.roomRevision === this.room.session.readRoomRevision()) { this.answer(press, { action, outcome: 'refused', message: BUSY }); }
    };
    registerMutation(MessageType.WORKSHOP_READ_ALOUD_RUN, handle('run'), undefined, blocked('run'));
    registerMutation(MessageType.WORKSHOP_READ_ALOUD_CANCEL, handle('cancel'), undefined, blocked('cancel'));
    registerMutation(MessageType.WORKSHOP_READ_ALOUD_DELETE, handle('delete'), undefined, blocked('delete'));
  }

  /** A turn's card as this view draws it. */
  card({ id: turnId, readAloudRequest: request, readAloudAudio: audio }: WorkshopTurn): WorkshopReadAloudCard | undefined {
    if (!request) { return undefined; }
    const live = this.room.paid.live();
    const running = live?.kind === 'read-aloud' && live.turnId === turnId ? this.running.get(live) : undefined;
    const view = audio && this.audioView(audio);
    return { ...workshopReadAloudCard(request), ...(running && { running }), ...(view && { audio: view }), ...(this.room.ports?.host.remote && { remote: true as const }) };
  }

  private audioView(audio: WorkshopReadAloudAudio): WorkshopReadAloudAudioView | undefined {
    const name = ReadAloudAudioStore.fileName({ id: audio.audioId, format: audio.format });
    const url = name && this.room.ports?.host.audioUrl(name);
    const { audioId, seconds, expectedSeconds, modelName, voice, rhythm, charges } = audio;
    return url ? { audioId, url, seconds, modelName, voice, ...(rhythm && { rhythm }), ...(mayHaveEndedEarly(audio) && { expectedSeconds }),
      cost: this.awaited.has(audioId) ? { status: 'awaited' } : readAloudCost(charges) } : undefined;
  }

  private answer({ turnId, roomRevision, requestId }: Press, outcome: Outcome): void {
    if (this.disposed) { return; }
    // A detached webview must never alter paid admission or what is kept.
    void Promise.resolve(this.room.postMessage({ type: MessageType.WORKSHOP_READ_ALOUD_RESULT, timestamp: Date.now(), source: 'extension.workshop',
      payload: { turnId, roomRevision, requestId, ...outcome } as WorkshopReadAloudAnswer })).catch(() => undefined);
  }

  private request(turnId: string): WorkshopReadAloudRequest | undefined {
    const request = this.room.session.readRoomTurn(turnId)?.readAloudRequest;
    return request?.cancelled ? undefined : request;
  }

  async handle(action: Action, raw: unknown): Promise<void> {
    const press = pressOf(raw);
    const { session, paid, persistence, ports } = this.room;
    if (!press || this.disposed || paid.isClosed() || press.roomRevision !== session.readRoomRevision()) { return; }
    const refuse = (message: string) => this.answer(press, { action, outcome: 'refused', message });
    const live = paid.live();
    if (action === 'stop') {
      if (live?.kind !== 'read-aloud' || live.turnId !== press.turnId || live.requestId !== press.runRequestId || !paid.stop(live)) { refuse('This reading is no longer active.'); }
      return;
    }
    const request = this.request(press.turnId);
    if (!ports || !request) { return refuse(UNAVAILABLE); }
    if (action === 'check') { return this.check(press, ports); }
    if (live?.kind === 'read-aloud' && live.turnId === press.turnId) { return refuse(BUSY); }
    if (action === 'estimate') { return this.estimate(press, request, ports); }
    if (persistence.isSessionOperationPending()) { return refuse(BUSY); }
    if (action === 'delete') { return this.delete(press, ports); }
    if (action === 'cancel') {
      this.offers.delete(press.turnId);
      this.passages.delete(press.turnId);
      if (this.sampling?.turnId === press.turnId) { this.sampling.controller.abort(); }
      if (session.cancelReadAloud(press.turnId)) { this.changed('Read aloud cancellation'); }
      return this.answer(press, { action, outcome: 'cancelled' });
    }
    return this.run(press, request, ports);
  }

  private changed(why: string): void {
    this.room.persistence.markDirty(why);
    this.room.postSessionState();
  }

  /** The passage read again and priced with the writer's choices, or why it can't be. */
  private async price(turnId: string, request: WorkshopReadAloudRequest, ports: WorkshopReadAloudPorts):
  Promise<(PricedReadAloud & { readonly estimate: WorkshopReadAloudEstimate; readonly measured: Measured }) | 'changed' | 'unreadable'> {
    const passage = await unchangedReadAloudPassage(request, { files: ports.files, excerpt: () => this.room.session.getExcerpt() });
    if (passage === 'changed') { this.passages.delete(turnId); }
    if (typeof passage === 'string') { return passage; }
    const { text, where, uri } = passage;
    const { words, sentences: _count, ...ends } = describeReadAloudText(text);
    // A passage over the limit is refused by its length, so its rhythm is never needed.
    const sentences = words > PROMPT_BUDGETS.readAloud.passageWords ? [] : await ports.measures.measureText(text);
    const measured = { text, sentences, ...(uri && { uri }) };
    const priced = await priceReadAloud(ports, measured);
    return { ...priced, measured, estimate: { ...priced.view, remote: ports.host.remote, where, ...ends } as WorkshopReadAloudEstimate };
  }

  private async estimate(press: Press, request: WorkshopReadAloudRequest, ports: WorkshopReadAloudPorts): Promise<void> {
    const { turnId } = press;
    const [choosing, instance] = [this.choosing, this.room.persistence.openRoomInstance()];
    const current = () => !this.disposed && choosing === this.choosing && instance === this.room.persistence.openRoomInstance()
      && press.roomRevision === this.room.session.readRoomRevision() && !!this.request(turnId);
    this.offers.delete(turnId);
    try {
      const priced = await this.price(turnId, request, ports);
      if (!current()) { return; }
      if (priced === 'changed') { return this.answer(press, { action: 'estimate', outcome: 'changed' }); }
      if (priced === 'unreadable') { return this.answer(press, { action: 'estimate', outcome: 'refused', message: UNREADABLE }); }
      this.passages.set(turnId, priced.measured);
      if (priced.plan) { this.offers.set(turnId, priced.plan.planKey); }
      this.answer(press, { action: 'estimate', outcome: 'priced', estimate: priced.estimate });
    } catch {
      if (current()) { this.answer(press, { action: 'estimate', outcome: 'refused', message: UNAVAILABLE }); }
    }
  }

  private async run(press: Press, request: WorkshopReadAloudRequest, ports: WorkshopReadAloudPorts): Promise<void> {
    const { paid, persistence } = this.room;
    const { turnId, requestId, planKey } = press;
    const action = 'run' as const;
    if (this.voices?.running) { return this.answer(press, { action, outcome: 'refused', message: BUSY }); }
    const offered = this.offers.get(turnId);
    const operation = paid.take('read-aloud', turnId, requestId, detached => detached.controller.abort());
    if (!operation) { return this.answer(press, { action, outcome: 'refused', message: BUSY }); }
    // Consumed before anything is awaited, so a second press can't share or repeat the call.
    this.offers.delete(turnId);
    const choosing = this.choosing;
    const { signal } = operation.controller;
    const owns = () => !this.disposed && paid.owns(operation) && !!this.request(turnId);
    const progress = (phase: 'stresses' | 'audio') => {
      if (!owns()) { return; }
      this.running.set(operation, { requestId, phase });
      this.answer(press, { action, outcome: 'running', phase });
    };
    // The card changes state in one message: the turn first, then what became of the press.
    let settled: Outcome = { action, outcome: 'failed', reason: 'provider' };
    try {
      progress('audio');
      this.room.postSessionState();
      const priced = await this.price(turnId, request, ports);
      if (!owns()) { return; }
      if (signal.aborted) { settled = { action, outcome: 'stopped' }; return; }
      if (priced === 'changed') { settled = { action, outcome: 'changed' }; return; }
      if (priced === 'unreadable') { settled = { action, outcome: 'refused', message: UNREADABLE }; return; }
      if (persistence.isSessionOperationPending()) { settled = { action, outcome: 'refused', message: BUSY }; return; }
      const { plan } = priced;
      // What was just turned down is never offered as the new price.
      const reprice = async () => {
        const next = await this.price(turnId, request, ports);
        if (!owns()) { return; }
        if (next === 'changed') { settled = { action, outcome: 'changed' }; return; }
        if (next === 'unreadable') { settled = { action, outcome: 'refused', message: UNREADABLE }; return; }
        if (next.plan) { this.offers.set(turnId, next.plan.planKey); }
        settled = { action, outcome: 'price-changed', estimate: next.estimate };
      };
      if (!plan || choosing !== this.choosing || !planKey || offered !== planKey || plan.planKey !== planKey) { await reprice(); return; }
      let unreadable = false;
      const outcome = await ports.service.run(plan, signal, progress, this.stillStands(turnId, ports, () => { unreadable = true; }));
      const kept = outcome.status === 'ready' ? outcome.audio : undefined;
      const { cost } = outcome;
      if (kept && cost) { this.awaited.add(kept.id); }
      void cost?.then(charges => this.charged(press, operation, kept, charges));
      if (!owns()) { return; }
      if (kept) {
        this.room.session.settleReadAloudAudio(turnId, reference(kept));
        persistence.markDirty('Read aloud audio');
      }
      if (outcome.status === 'priceChanged') { await reprice(); }
      else if (outcome.status === 'changed' && unreadable) { settled = { action, outcome: 'refused', message: UNREADABLE }; }
      else { settled = outcome.status === 'failed' ? { action, outcome: 'failed', reason: outcome.reason } : { action, outcome: outcome.status }; }
    } catch {
      // The service answers every outcome it knows. Anything else may still have been charged.
    } finally {
      const held = owns();
      paid.release(operation);
      if (held) { this.room.postSessionState(); this.answer(press, settled); this.room.settled(); }
    }
  }

  /** The charge comes later, for a call that kept nothing too. It belongs to the room that made the call. */
  private charged(press: Press, { roomInstance }: WorkshopPaidRun, audio: StoredAudio | undefined, charges: WorkshopReadAloudAudio['charges']): void {
    if (audio) { this.awaited.delete(audio.id); }
    if (this.disposed || roomInstance !== this.room.persistence.openRoomInstance()) { return; }
    if (!audio) { this.answer(press, { action: 'run', outcome: 'cost', cost: readAloudCost(charges) }); return; }
    const held = this.room.session.readRoomTurn(press.turnId)?.readAloudAudio;
    if (held?.audioId !== audio.id) { return; }
    if (charges && this.room.session.settleReadAloudAudio(press.turnId, { ...held, charges })) { this.room.persistence.markDirty('Read aloud charge'); }
    this.room.postSessionState();
  }

  private heldAudio({ turnId, audioId }: Press): string | undefined {
    const held = this.room.session.readRoomTurn(turnId)?.readAloudAudio?.audioId;
    return held !== undefined && held === audioId ? held : undefined;
  }

  private async check(press: Press, { service }: WorkshopReadAloudPorts): Promise<void> {
    const audioId = this.heldAudio(press);
    if (audioId === undefined) { return; }
    const present = await service.has(audioId).catch(() => false);
    this.answer(press, { action: 'check', outcome: present ? 'present' : 'missing' });
  }

  private async delete(press: Press, { service }: WorkshopReadAloudPorts): Promise<void> {
    const audioId = this.heldAudio(press);
    if (audioId === undefined) { return this.answer(press, { action: 'delete', outcome: 'refused', message: 'This audio was replaced.' }); }
    const instance = this.room.persistence.openRoomInstance();
    const deleted = await service.delete(audioId).then(() => true, () => false);
    if (this.disposed || instance !== this.room.persistence.openRoomInstance()) { return; }
    if (deleted && this.heldAudio(press) !== undefined && this.room.session.settleReadAloudAudio(press.turnId, undefined)) { this.changed('Read aloud audio deleted'); }
    this.answer(press, { action: 'delete', outcome: deleted ? 'deleted' : 'not-deleted' });
  }
}

/** What the session keeps of a reading: enough to find it here, and to say what it was anywhere else. */
function reference({ id: audioId, format, seconds, expectedSeconds, model, modelName, voice, rhythm, charges }: StoredAudio): WorkshopReadAloudAudio {
  return { audioId, format, seconds, expectedSeconds, model, modelName, voice, ...(rhythm && { rhythm }), ...(charges && { charges }) };
}
