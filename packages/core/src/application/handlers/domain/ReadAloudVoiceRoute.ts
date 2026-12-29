import type { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { randomUUID } from 'node:crypto';
import { sameForAnyVoice, type ReadAloudApproval } from '@/application/services/readAloud/readAloudApproval';
import type { ReadAloudPlan, ReadAloudService } from '@/application/services/readAloud/ReadAloudService';
import type { CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import type { SpeechModel } from '@/infrastructure/api/speech/SpeechCatalog';
import { ReadAloudAudioStore, type StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import { spokenText } from '@/application/services/readAloud/spokenText';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isReadAloudRhythm } from '@shared/constants/readAloud';
import { formatUsd } from '@shared/utils/inferenceCost';
import { estimateSpeechUsd } from '@shared/utils/speechPrice';
import {
  MessageType, type ReadAloudChooseMessage, type ReadAloudChosenPayload, type ReadAloudExtensionToWebviewMessage, type ReadAloudModelView, type ReadAloudModelsRequestMessage,
  type ReadAloudSampleMessage, type ReadAloudSampleResultPayload, type ReadAloudSampleView, type ReadAloudVoicesRequestMessage
} from '@messages';
import type { MessageRouter } from '../MessageRouter';

/** A passage a voice is chosen for: its first sentence is what a sample says. */
export interface ReadAloudVoicePassages {
  lookup(id: string): Pick<CadenceSnapshotRecord, 'text' | 'sentences'> | undefined;
  /** For a passage that can change or go away after its price was shown. A frozen one has no need of it. Undefined when it can't be held now. */
  hold?(id: string): ReadAloudPassageHold | undefined;
}

export interface ReadAloudPassageHold {
  /** Aborted when the passage's owner lets go of it. */
  readonly signal: AbortSignal;
  /** Read again: does it still say what was priced? */
  stands(): Promise<boolean>;
  release(): void;
}

export type ReadAloudVoicePort = Pick<ReadAloudService, 'plan' | 'run' | 'models' | 'measure' | 'samples'>;

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200;

/** "$40 per million characters." */
export function speechRateWords({ unit, rates }: Pick<SpeechModel, 'unit' | 'rates'>, priced: boolean): string {
  const million = (rate: number) => formatUsd(rate * 1_000_000).replace(/\.0+$/, '');
  switch (unit) {
    case 'free': return 'Listed at no charge.';
    case 'character': return `${million(rates.prompt)} per million characters.`;
    case 'token': return priced ? `${million(rates.completion)} per million audio tokens. A slower reading costs more.` : 'No price is listed for this model.';
    default: return 'No price is listed for this model.';
  }
}

/** The first sentence that is said, cut at a word when it runs long: this voice, these words. Front matter and marks are gone before it is cut. */
export function sampleSentence({ text: passage }: Pick<CadenceSnapshotRecord, 'text'>): string {
  const { text } = spokenText(passage);
  const first = proseSentenceSpans(text).map(({ start, end }) => text.slice(start, end)).find(sentence => /[\p{L}\p{N}]/u.test(sentence)) ?? '';
  const limit = PROMPT_BUDGETS.readAloud.sampleCharacters;
  if (first.length <= limit) { return first; }
  const cut = first.slice(0, limit);
  return cut.slice(0, cut.search(/\s\S*$/) + 1 || limit).trimEnd();
}

/** Choosing a voice model and a voice, and hearing one (ADR 2026-12-29 D8). Lists are free; a new sample is one paid call. */
export class ReadAloudVoiceRoute {
  private offer?: { readonly id: string; readonly snapshotId: string; readonly modelId: string; readonly approval?: ReadAloudApproval; readonly usd?: number };
  private sampling = false;
  private announced: string;
  /** This view is choosing a voice itself, and is answered on its own. */
  private choosingVoice = false;
  private readonly voiceChosen: { dispose(): void };

  constructor(
    private readonly service: ReadAloudVoicePort,
    private readonly choices: ReadAloudChoices,
    private readonly snapshots: ReadAloudVoicePassages,
    private readonly audioUrl: (fileName: string) => string | undefined,
    private readonly send: (message: ReadAloudExtensionToWebviewMessage) => void,
    private readonly canStart: () => boolean,
    /** Heard before anything is awaited, so no older price outlives the choice. */
    private readonly onChoosing: () => void
  ) {
    this.announced = this.settings();
    this.voiceChosen = choices.onVoiceChosen(() => { if (!this.choosingVoice) { this.settingsChanged(); } });
  }

  dispose(): void { this.voiceChosen.dispose(); }

  private settings(): string {
    const model = this.choices.model();
    return JSON.stringify([model, this.choices.voice(model), this.choices.rhythm(), this.choices.thoughts()]);
  }

  /** The model, the voice or the direction was chosen somewhere else. The view prices again. */
  settingsChanged(): void {
    if (this.settings() === this.announced) { return; }
    this.onChoosing();
    this.chosen({ requestId: null, kind: 'model', saved: true });
  }

  /** What a passage can be read with changed, though no choice did. */
  directionChanged(): void {
    this.onChoosing();
    this.chosen({ requestId: null, kind: 'rhythm', saved: true });
  }

  private chosen(payload: ReadAloudChosenPayload): void {
    this.announced = this.settings();
    this.reply(MessageType.READ_ALOUD_CHOSEN, payload);
  }

  private offered(snapshotId: string, modelId: string, plan: ReadAloudPlan | undefined) {
    const usd = plan?.usd;
    return this.offer = { id: randomUUID(), snapshotId, modelId, ...(plan && { approval: plan.approval }), ...(usd !== undefined && { usd }) };
  }

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.READ_ALOUD_MODELS_REQUEST, this.models.bind(this));
    router.register(MessageType.READ_ALOUD_VOICES_REQUEST, this.voices.bind(this));
    router.register(MessageType.READ_ALOUD_CHOOSE, this.choose.bind(this));
    router.register(MessageType.READ_ALOUD_SAMPLE, this.sample.bind(this));
  }

  get running(): boolean { return this.sampling; }

  private reply<T extends ReadAloudExtensionToWebviewMessage['type']>(type: T, payload: Extract<ReadAloudExtensionToWebviewMessage, { type: T }>['payload']): void {
    this.send({ type, payload, source: 'extension.metrics', timestamp: Date.now() } as ReadAloudExtensionToWebviewMessage);
  }

  private async models({ payload }: ReadAloudModelsRequestMessage): Promise<void> {
    if (!validId(payload?.requestId)) { return; }
    const { requestId, snapshotId } = payload;
    const models = await this.service.models().catch(() => undefined);
    const selected = this.choices.model();
    const selectedName = models?.find(({ id }) => id === selected)?.name ?? selected;
    if (!models) { this.reply(MessageType.READ_ALOUD_MODELS, { requestId, selected, selectedName, status: 'unavailable' }); return; }
    const record = snapshotId === undefined ? undefined : this.snapshots.lookup(snapshotId);
    const passage = record && this.service.measure(record.text);
    this.reply(MessageType.READ_ALOUD_MODELS, {
      requestId, selected, selectedName, status: 'ready', thoughts: this.choices.thoughts(), rhythm: this.choices.rhythm(),
      models: models.map((model): ReadAloudModelView => {
        const usd = passage && estimateSpeechUsd({ modelId: model.id, text: passage.text, seconds: passage.seconds, rates: model.rates });
        const priced = estimateSpeechUsd({ modelId: model.id, text: 'a', seconds: 1, rates: model.rates }) !== undefined;
        return {
          id: model.id, name: model.fullName, voices: model.voices.length, retention: model.retention, rate: speechRateWords(model, priced),
          ...(model.maxCharacters !== undefined && { maxCharacters: model.maxCharacters }), ...(usd !== undefined && { usd }),
          fits: !passage || (passage.words <= PROMPT_BUDGETS.readAloud.passageWords && passage.text.length <= (model.maxCharacters ?? Infinity))
        };
      }),
      ...(passage && { passage: { words: passage.words, characters: passage.text.length } })
    });
  }

  private sampleView(audio: StoredAudio): ReadAloudSampleView | undefined {
    const name = ReadAloudAudioStore.fileName(audio);
    const url = name && this.audioUrl(name);
    return url ? { voice: audio.voice, url, seconds: audio.seconds } : undefined;
  }

  private async voices({ payload }: ReadAloudVoicesRequestMessage): Promise<void> {
    if (!validId(payload?.requestId) || !validId(payload.snapshotId)) { return; }
    const { requestId, snapshotId } = payload;
    this.offer = undefined;
    const record = this.snapshots.lookup(snapshotId);
    const modelId = this.choices.model();
    const model = (await this.service.models().catch(() => undefined))?.find(({ id }) => id === modelId);
    if (!record || !model) { this.reply(MessageType.READ_ALOUD_VOICES, { requestId, snapshotId, status: 'unavailable' }); return; }
    const sentence = sampleSentence(record);
    const [priced, kept] = await Promise.all([
      this.service.plan({ passage: sentence, model: modelId, sample: true }), this.service.samples(sentence, modelId).catch(() => [])
    ]);
    // A newer request for the list has its own offer. This answer is still sent, and its price can't be pressed.
    const { id: offerId, usd } = this.offered(snapshotId, modelId, priced.status === 'ready' ? priced.plan : undefined);
    const { favourites, recent } = this.choices.voices(modelId);
    const listed = (voice: string) => model.voices.includes(voice);
    this.reply(MessageType.READ_ALOUD_VOICES, {
      requestId, snapshotId, offerId, status: 'ready', modelId, modelName: model.name, voices: model.voices,
      selected: this.choices.voice(modelId) ?? model.voices[0], favourites: favourites.filter(listed), recent: recent.filter(listed),
      ...(usd !== undefined && { sampleUsd: usd }),
      samples: kept.flatMap(audio => this.sampleView(audio) ?? [])
    });
  }

  private async choose({ payload }: ReadAloudChooseMessage): Promise<void> {
    if (!validId(payload?.requestId)) { return; }
    if (payload.kind !== 'favourite') { this.onChoosing(); }
    if (payload.kind === 'rhythm' || payload.kind === 'thoughts') {
      if (payload.kind === 'rhythm' && !isReadAloudRhythm(payload.rhythm)) { return; }
      const choice = payload.kind === 'rhythm' ? this.choices.chooseRhythm(payload.rhythm) : this.choices.chooseThoughts(payload.on === true);
      const kept = await choice.then(() => true, () => false);
      this.chosen({ requestId: payload.requestId, kind: payload.kind, saved: kept });
      return;
    }
    if (!validId(payload.modelId) || !['model', 'voice', 'favourite'].includes(payload.kind) ||
        (payload.kind !== 'model' && !validId(payload.voice))) { return; }
    const { requestId, modelId, kind } = payload;
    let saved = false;
    // Only a listed model or voice is kept: a typo from anywhere can't become the writer's choice.
    const model = (await this.service.models().catch(() => undefined))?.find(({ id }) => id === modelId);
    if (model && (payload.kind === 'model' || model.voices.includes(payload.voice))) {
      try {
        if (payload.kind === 'model') { await this.choices.chooseModel(modelId); }
        else if (payload.kind === 'voice') {
          this.choosingVoice = true;
          await this.choices.chooseVoice(modelId, payload.voice).finally(() => { this.choosingVoice = false; });
        }
        else { await this.choices.favourite(modelId, payload.voice, payload.on === true); }
        saved = true;
      } catch {
        // Settings can refuse a write. The view is told nothing changed.
      }
    }
    this.chosen({ requestId, kind, saved });
  }

  private async sample({ payload }: ReadAloudSampleMessage): Promise<void> {
    if (!validId(payload?.requestId) || !validId(payload.snapshotId) || !validId(payload.modelId) || !validId(payload.voice) || !validId(payload.offerId)) { return; }
    const { requestId, offerId, snapshotId, modelId, voice } = payload;
    const ids = { requestId, offerId, snapshotId, modelId, voice };
    const answer = (outcome: ReadAloudSampleResultPayload extends infer P ? P extends unknown ? Omit<P, keyof typeof ids> : never : never) =>
      this.reply(MessageType.READ_ALOUD_SAMPLE_RESULT, { ...ids, ...outcome } as ReadAloudSampleResultPayload);
    const record = this.snapshots.lookup(snapshotId);
    const offer = this.offer;
    if (this.sampling || !this.canStart() || !record || offer?.snapshotId !== snapshotId || offer.modelId !== modelId) {
      answer({ status: 'failed', reason: 'unavailable' });
      return;
    }
    if (offer.id !== offerId) {
      answer({ status: 'priceChanged', newOfferId: offer.id, ...(offer.usd !== undefined && { sampleUsd: offer.usd }) });
      return;
    }
    const hold = this.snapshots.hold?.(snapshotId);
    if (this.snapshots.hold && !hold) { answer({ status: 'failed', reason: 'unavailable' }); return; }
    this.sampling = true;
    const signal = hold?.signal ?? new AbortController().signal;
    try {
      const sentence = sampleSentence(record);
      const kept = (await this.service.samples(sentence, modelId).catch(() => [])).find(audio => audio.voice === voice);
      const held = kept && this.sampleView(kept);
      if (held) { answer({ status: 'ready', sample: held }); return; }
      const priced = await this.service.plan({ passage: sentence, model: modelId, voice, sample: true });
      if (priced.status === 'refused') { answer({ status: 'failed', reason: 'unavailable' }); return; }
      const renew = () => {
        const { id, usd } = this.offered(snapshotId, modelId, priced.plan);
        answer({ status: 'priceChanged', newOfferId: id, ...(usd !== undefined && { sampleUsd: usd }) });
      };
      if (!offer.approval || !sameForAnyVoice(offer.approval, priced.plan.approval)) { renew(); return; }
      if (signal.aborted) { answer({ status: 'failed', reason: 'unavailable' }); return; }
      const outcome = await this.service.run(priced.plan, signal, undefined, hold && (() => hold.stands()));
      if (outcome.status === 'ready') {
        const made = this.sampleView(outcome.audio);
        answer(made ? { status: 'ready', sample: made } : { status: 'failed', reason: 'notSaved' });
      } else {
        if (outcome.status === 'priceChanged') { renew(); return; }
        answer({ status: 'failed', reason: outcome.status === 'failed' ? outcome.reason : outcome.status === 'changed' ? 'unavailable' : 'provider' });
      }
    } catch {
      answer({ status: 'failed', reason: 'provider' });
    } finally {
      hold?.release();
      this.sampling = false;
    }
  }
}
