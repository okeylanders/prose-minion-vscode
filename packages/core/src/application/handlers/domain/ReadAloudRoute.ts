import type { ReadAloudPlan, ReadAloudService } from '@/application/services/readAloud/ReadAloudService';
import { mayHaveEndedEarly } from '@/application/services/readAloud/ReadAloudService';
import { directionCarrier } from '@/application/services/readAloud/readAloudRhythm';
import { scansionCommentary } from '@/application/services/readAloud/scansionCommentary';
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import type { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import type { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { ReadAloudAudioStore, type StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import type { ReadAloudRhythmChoice } from '@shared/constants/readAloud';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import {
  MessageType, type InferenceCharges, type ReadAloudAudioRequestMessage, type ReadAloudAudioView, type ReadAloudChoice, type ReadAloudCost, type ReadAloudEstimatePayload,
  type ReadAloudExtensionToWebviewMessage, type ReadAloudPlanMessage, type ReadAloudResultPayload, type ReadAloudRunMessage,
  type ReadAloudRunPayload, type ReadAloudStopMessage
} from '@messages';
import type { MessageTransport } from '../MessageHandlerContracts';
import type { MessageRouter } from '../MessageRouter';
import { ReadAloudVoiceRoute, type ReadAloudVoicePort } from './ReadAloudVoiceRoute';

export type ReadAloudPort = ReadAloudVoicePort & Pick<ReadAloudService, 'find' | 'has' | 'delete'>;

export type ReadAloudReports = Pick<SavedReports, 'newestOn' | 'onChanged'>;

export interface ReadAloudHost {
  /** A kept file's address in this view. */
  audioUrl(fileName: string): string | undefined;
  /** The extension's storage is on another machine, so the audio is too. */
  readonly remote: boolean;
}

type Estimate = ReadAloudEstimatePayload extends infer P ? P extends unknown ? Omit<P, 'remote' | 'choice'> : never : never;

/** #88's words for who billed what, as they stand after the voice and the model. */
export function readAloudCost(charges: InferenceCharges | undefined): ReadAloudCost {
  if (!charges) { return { status: 'unreported' }; }
  // Only a call with tokens can be priced from chat rates, so a voice model's never is. The pick before it may be.
  const { text } = describeInferenceCharges(charges, catalogInferenceRates);
  const { costUnavailable } = INFERENCE_COST_WORDS;
  return { status: 'known', text: text.startsWith(costUnavailable) ? costUnavailable.toLowerCase() + text.slice(costUnavailable.length) : `cost ${text}` };
}

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128;

/**
 * Read aloud in the Cadence tool (ADR 2026-12-29 D8). The webview names a
 * measurement and a plan, never text or a path, and one press buys the calls it was priced for.
 *
 * Closing the view doesn't stop a call: it may be charged in full either
 * way, and the audio is found again when the same passage is measured.
 */
export class ReadAloudRoute {
  private snapshotId?: string;
  private offer?: { readonly snapshotId: string; readonly plan: ReadAloudPlan; readonly report?: string };
  private planning = 0;
  private active?: { readonly ids: ReadAloudRunPayload; readonly controller: AbortController };
  private disposed = false;
  private readonly voices: ReadAloudVoiceRoute;
  private announced: string;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly service: ReadAloudPort,
    private readonly choices: ReadAloudChoices,
    private readonly snapshots: Pick<CadenceSnapshots, 'lookup' | 'reportSource'>,
    private readonly reports: ReadAloudReports,
    private readonly host: ReadAloudHost,
    private readonly post: MessageTransport,
    private readonly canStart: () => boolean
  ) {
    this.voices = new ReadAloudVoiceRoute(service, choices, snapshots, name => host.audioUrl(name), message => {
      if (message.type === MessageType.READ_ALOUD_CHOSEN) { this.announced = this.settings(); }
      this.send(message);
    }, () => !this.active && canStart(), () => this.revoke());
    this.announced = this.settings();
    // A report saved or deleted meanwhile may be the one this passage can use.
    this.unsubscribe = reports.onChanged(() => {
      this.revoke();
      if (this.snapshotId && !this.active) { this.chosen('rhythm'); }
    });
  }

  registerRoutes(router: MessageRouter): void {
    this.voices.registerRoutes(router);
    router.register(MessageType.READ_ALOUD_PLAN, this.plan.bind(this));
    router.register(MessageType.READ_ALOUD_RUN, this.run.bind(this));
    router.register(MessageType.READ_ALOUD_STOP, this.stop.bind(this));
    router.register(MessageType.READ_ALOUD_AUDIO_REQUEST, this.audio.bind(this));
  }

  get running(): boolean { return this.active !== undefined || this.voices.running; }

  private settings(): string { return JSON.stringify([this.choices.model(), this.choices.rhythm(), this.choices.thoughts()]); }

  /** Settings changed the model or the direction somewhere else. The view prices again. */
  settingsChanged(): void {
    if (this.settings() === this.announced) { return; }
    this.announced = this.settings();
    this.revoke();
    this.chosen('model');
  }

  /** The price on screen, and any being worked out, was for a choice that no longer stands. */
  private revoke(): void {
    this.planning++;
    this.offer = undefined;
  }

  private chosen(kind: 'model' | 'rhythm'): void {
    this.send({ type: MessageType.READ_ALOUD_CHOSEN, source: 'extension.metrics', timestamp: Date.now(), payload: { requestId: null, kind, saved: true } });
  }

  /** A new measurement ends the old price. Nothing is measured while audio is being made. */
  setSnapshot(id: string | undefined): void {
    this.snapshotId = id;
    this.revoke();
  }

  /** An abandoned measure leaves the last one on screen. The view never lost it, so it is told to price it again. */
  restoreSnapshot(id: string | undefined): void {
    this.setSnapshot(id);
    if (id) { this.chosen('rhythm'); }
  }

  dispose(): void {
    this.disposed = true;
    this.unsubscribe();
    this.setSnapshot(undefined);
  }

  private send(message: ReadAloudExtensionToWebviewMessage): void {
    if (!this.disposed) { void this.post(message); }
  }

  private async estimate(estimate: Estimate, report?: string): Promise<void> {
    const payload = { ...estimate, remote: this.host.remote, choice: await this.choice(report !== undefined) } as ReadAloudEstimatePayload;
    this.send({ type: MessageType.READ_ALOUD_ESTIMATE, source: 'extension.metrics', timestamp: Date.now(), payload });
  }

  /** Without a report the writer's third choice reads as the second. The setting is kept for a passage that has one. */
  private rhythm(report: boolean): ReadAloudRhythmChoice {
    const chosen = this.choices.rhythm();
    return chosen === 'measured-and-report' && !report ? 'measured' : chosen;
  }

  /** A saved Scansion Report of exactly this text. None is ever run for it. */
  private async report(snapshotId: string, text: string): Promise<string | undefined> {
    const source = this.snapshots.reportSource(snapshotId);
    const markdown = source && await this.reports.newestOn(source.uri, 'scansion', text).catch(() => undefined);
    return markdown && scansionCommentary(markdown);
  }

  private async choice(report: boolean): Promise<ReadAloudChoice> {
    const modelId = this.choices.model();
    const model = (await this.service.models().catch(() => undefined))?.find(({ id }) => id === modelId);
    const voice = this.choices.voice(modelId) ?? model?.voices[0];
    return { modelId, modelName: model?.name ?? modelId, ...(model && { voices: model.voices.length }), ...(voice && { voice }),
      ...(model && directionCarrier(model) && { direction: { thoughts: this.choices.thoughts(), rhythm: this.rhythm(report), report } }) };
  }

  private result(payload: ReadAloudResultPayload): void {
    this.send({ type: MessageType.READ_ALOUD_RESULT, source: 'extension.metrics', timestamp: Date.now(), payload });
  }

  private view(audio: StoredAudio, snapshotId: string, cost = readAloudCost(audio.charges)): ReadAloudAudioView | undefined {
    const record = this.snapshots.lookup(snapshotId);
    const name = ReadAloudAudioStore.fileName(audio);
    const url = name && this.host.audioUrl(name);
    return record && url ? {
      audioId: audio.id, url, seconds: audio.seconds, modelName: audio.modelName, voice: audio.voice, ...(audio.rhythm && { rhythm: audio.rhythm }),
      textIdentity: record.textIdentity, sourceLabel: record.source.label, cost,
      ...(mayHaveEndedEarly(audio) && { expectedSeconds: audio.expectedSeconds })
    } : undefined;
  }

  private async plan({ payload }: ReadAloudPlanMessage): Promise<void> {
    if (this.disposed || !validId(payload?.requestId) || !validId(payload.snapshotId) || this.active) { return; }
    const { requestId, snapshotId } = payload;
    const record = this.snapshots.lookup(snapshotId);
    if (snapshotId !== this.snapshotId || !record) {
      await this.estimate({ requestId, snapshotId, status: 'refused', reason: 'expired' });
      return;
    }
    const generation = ++this.planning;
    const current = () => this.planning === generation;
    this.offer = undefined;
    const found = await this.service.find(record.text).catch(() => undefined);
    const audio = found && current() ? this.view(found, snapshotId) : undefined;
    if (audio) {
      this.send({ type: MessageType.READ_ALOUD_FOUND, source: 'extension.metrics', timestamp: Date.now(), payload: { requestId, snapshotId, audio } });
    }
    let report: string | undefined;
    try {
      report = await this.report(snapshotId, record.text);
      const model = this.choices.model();
      const rhythm = this.rhythm(report !== undefined);
      const priced = await this.service.plan({ passage: record.text, model, voice: this.choices.voice(model), direction: {
        thoughts: this.choices.thoughts(), ...(rhythm !== 'off' && { measure: record.sentences }), ...(rhythm === 'measured-and-report' && { report })
      } });
      if (!current()) { return; }
      if (priced.status === 'refused') {
        await this.estimate({ requestId, snapshotId, status: 'refused', ...priced.refusal }, report);
        return;
      }
      const { plan } = priced;
      this.offer = { snapshotId, plan, ...(plan.direction?.withReport && report !== undefined && { report }) };
      await this.estimate({
        requestId, snapshotId, status: 'ready', planKey: plan.planKey, modelName: plan.model.name, voice: plan.voice,
        seconds: plan.seconds, characters: plan.characters, calls: plan.calls, byLength: plan.model.unit === 'token', ...(plan.keeps && { keeps: plan.keeps }), ...(plan.leftOut > 0 && { leftOut: plan.leftOut }),
        ...(plan.usd !== undefined && { usd: plan.usd }), ...(plan.unpriced && { unpriced: plan.unpriced })
      }, report);
    } catch {
      if (current()) { await this.estimate({ requestId, snapshotId, status: 'refused', reason: 'noList' }); }
    }
  }

  private async run({ payload }: ReadAloudRunMessage): Promise<void> {
    if (this.disposed || !validId(payload?.requestId) || !validId(payload.snapshotId) ||
        !validId(payload.planKey) || !validId(payload.runId)) { return; }
    const { requestId, snapshotId, planKey, runId } = payload;
    const ids = { requestId, snapshotId, planKey, runId };
    if (this.active?.ids.runId === runId) { return; }
    const offer = this.offer;
    if (this.running || !this.canStart() || !offer || offer.plan.planKey !== planKey || offer.snapshotId !== snapshotId) {
      this.result({ ...ids, status: 'priceChanged' });
      return;
    }
    // Consumed before anything is awaited, so a second press can't share or repeat the call.
    const active = { ids, controller: new AbortController() };
    this.offer = undefined;
    this.active = active;
    let settled: ReadAloudResultPayload = { ...ids, status: 'failed', reason: 'provider' };
    try {
      // A report deleted since the price was shown is not sent.
      if (offer.report !== undefined && await this.report(snapshotId, offer.plan.request.passage) !== offer.report) {
        settled = { ...ids, status: 'priceChanged' };
        return;
      }
      const outcome = await this.service.run(offer.plan, active.controller.signal, phase =>
        this.send({ type: MessageType.READ_ALOUD_PROGRESS, source: 'extension.metrics', timestamp: Date.now(), payload: { runId, phase } }));
      if (outcome.status !== 'ready') {
        settled = { ...ids, status: outcome.status, ...(outcome.status === 'failed' && { reason: outcome.reason }) } as ReadAloudResultPayload;
      } else {
        const audio = this.view(outcome.audio, snapshotId, { status: outcome.cost ? 'awaited' : 'unreported' });
        settled = audio ? { ...ids, status: 'ready', audio } : { ...ids, status: 'failed', reason: 'notSaved' };
      }
      void outcome.cost?.then(charges => this.send({ type: MessageType.READ_ALOUD_COST, source: 'extension.metrics', timestamp: Date.now(),
        payload: { runId, cost: readAloudCost(charges) } }));
    } catch {
      // The service answers every outcome it knows. Anything else may still have been charged.
    } finally {
      this.active = undefined;
      this.result(settled);
    }
  }

  /** The answer waits for the call to end: only then is it known whether the audio had already arrived. */
  private async stop({ payload }: ReadAloudStopMessage): Promise<void> {
    if (validId(payload?.runId) && this.active?.ids.runId === payload.runId) { this.active.controller.abort(); }
  }

  private async audio({ payload }: ReadAloudAudioRequestMessage): Promise<void> {
    if (this.disposed || !validId(payload?.requestId) || !validId(payload.audioId) || !['check', 'delete'].includes(payload.action)) { return; }
    const { requestId, audioId, action } = payload;
    let state: 'present' | 'missing' | 'deleted' | 'notDeleted';
    if (action === 'delete') {
      state = await this.service.delete(audioId).then(() => 'deleted' as const, () => 'notDeleted' as const);
    } else {
      state = await this.service.has(audioId).then(present => present ? 'present' as const : 'missing' as const, () => 'missing' as const);
    }
    this.send({ type: MessageType.READ_ALOUD_AUDIO_STATE, source: 'extension.metrics', timestamp: Date.now(), payload: { requestId, audioId, state } });
  }
}
