/**
 * A voice model reads a passage: price it, run it once, keep the sound (ADR
 * 2026-12-29 D4, D5). Callers hand over frozen text and own the writer's
 * consent. This service knows no surface.
 */
import { createHash } from 'node:crypto';
import type { LogSink, PlatformDisposable } from '@/platform';
import type { OpenRouterSpeechClient } from '@/infrastructure/api/speech/OpenRouterSpeechClient';
import type { SpeechCatalog, SpeechModel, SpeechRoute } from '@/infrastructure/api/speech/SpeechCatalog';
import type { ReadAloudAudioStore, StoredAudio } from '@/infrastructure/storage/ReadAloudAudioStore';
import { apiKeyFingerprint } from '@orchestration/apiKeyFingerprint';
import type { HelperAgent } from '@services/helper/HelperTaskPolicies';
import type { InferenceCallEvidence, InferenceCharges } from '@messages';
import type { ReadAloudFailure, ReadAloudRefusal } from '@messages/readAloud';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { addInferenceCharges, summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { estimateSpeechUsd } from '@shared/utils/speechPrice';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';
import { countWords } from '@/utils/textUtils';
import { directed, type ReadAloudDirection } from './readAloudDirection';
import { checkedPicks, directionCarrier, planRhythm, type ReadAloudRhythm, type RhythmSentence } from './readAloudRhythm';
import { findThoughts } from './readAloudThoughts';
import { spokenText } from './spokenText';

export interface ReadAloudRequest {
  /** The passage as it stood when it was frozen. */
  readonly passage: string;
  readonly model: string;
  /** Absent when none was chosen yet for this model: its first listed one is used, and shown before the press. */
  readonly voice?: string;
  /** A trial of a voice on the passage's first sentence. */
  readonly sample?: true;
  /** How the writer asked for it to be read. A model that can't be directed reads the words as they are. */
  readonly direction?: {
    readonly thoughts?: boolean;
    /** The passage's measure, for its rhythm. */
    readonly measure?: readonly RhythmSentence[];
    /** A Scansion Report's comments on this very passage. Only with the measure. */
    readonly report?: string;
  };
}

export interface ReadAloudPlan {
  readonly planKey: string;
  /** The account it was priced on, by its key's fingerprint. */
  readonly account: string;
  readonly request: ReadAloudRequest;
  readonly model: SpeechModel;
  readonly voice: string;
  readonly route: SpeechRoute;
  /** What is said. Without a direction, exactly what is sent. */
  readonly text: string;
  readonly direction?: Omit<ReadAloudDirection, 'rhythm'> & { readonly rhythm?: PlannedRhythm; readonly withReport: boolean };
  /** Characters sent, any marks included. */
  readonly characters: number;
  readonly calls: 1 | 2;
  readonly words: number;
  readonly seconds: number;
  /** Absent when no price can be worked out. */
  readonly usd?: number;
}

export interface PlannedRhythm extends ReadAloudRhythm {
  readonly key: string;
  /** Absent until a model has chosen them, which is a call of its own. */
  readonly picks?: readonly number[];
}

export type ReadAloudEstimate =
  | { readonly status: 'ready'; readonly plan: ReadAloudPlan }
  | { readonly status: 'refused'; readonly refusal: ReadAloudRefusal };

/** `cost` settles later, for every call that reached a model: a stopped one may be charged in full (D11). */
export type ReadAloudOutcome = (
  | { readonly status: 'ready'; readonly audio: StoredAudio }
  | { readonly status: 'failed'; readonly reason: ReadAloudFailure }
  | { readonly status: 'priceChanged' | 'stopped' }
) & { readonly cost?: Promise<InferenceCharges | undefined> };

export interface ReadAloudKeys {
  getApiKey(): Promise<string | undefined>;
  onDidChange(listener: () => void): PlatformDisposable;
}

interface Ports {
  readonly catalog: Pick<SpeechCatalog, 'models' | 'route'>;
  readonly client: Pick<OpenRouterSpeechClient, 'speak' | 'cost'>;
  readonly keys: ReadAloudKeys;
  /** Picks the words to lean on. Nothing it writes reaches the voice. */
  readonly helper: Pick<HelperAgent, 'run' | 'estimate'>;
  readonly store: Pick<ReadAloudAudioStore, 'save' | 'made' | 'has' | 'delete' | 'recordCost'>;
  /** Told once of each call whose charge OpenRouter reported: the window's count, and the balance. */
  readonly charged: (call: InferenceCallEvidence) => void;
  readonly log: LogSink;
}

/** OpenRouter had the record 7 to 20 seconds after the test calls. Four looks, about 40 seconds. */
const COST_WAITS_MS = [6_000, 7_000, 12_000, 15_000];

const bounds = PROMPT_BUDGETS.readAloud;
const refused = (refusal: ReadAloudRefusal): ReadAloudEstimate => ({ status: 'refused', refusal });
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Clipped dialogue reads far slower than narration of the same length, so its sentences count as well as its words. */
const readingSeconds = (text: string, words: number): number => words / bounds.wordsPerMinute * 60 + proseSentenceSpans(text).length * bounds.secondsPerSentence;

/** A pick's reply is numbers: about three tokens each, and the object around them. */
const pickTokens = (most: number): number => 10 + 3 * most;

export type ReadAloudPhase = 'stresses' | 'audio';

export class ReadAloudService {
  /** Words already picked and paid for in this window, newest last. */
  private readonly picked = new Map<string, readonly number[]>();

  constructor(
    private readonly ports: Ports,
    private readonly wait: (ms: number) => Promise<void> = ms => new Promise(done => { setTimeout(done, ms); })
  ) {}

  /** Reads public lists only. Nothing is sent to a model. */
  async plan(request: ReadAloudRequest): Promise<ReadAloudEstimate> {
    const { text } = spokenText(request.passage);
    const words = countWords(text);
    if (!words) { return refused({ reason: 'nothingToRead' }); }
    if (words > bounds.passageWords) { return refused({ reason: 'tooLong', words }); }
    const apiKey = await this.ports.keys.getApiKey();
    if (!apiKey) { return refused({ reason: 'noKey' }); }
    const models = await this.ports.catalog.models();
    if (!models) { return refused({ reason: 'noList' }); }
    const model = models.find(({ id }) => id === request.model);
    if (!model) { return refused({ reason: 'modelGone' }); }
    const voice = request.voice ?? model.voices[0];
    if (!model.voices.includes(voice)) { return refused({ reason: 'voiceGone', modelName: model.name }); }
    const seconds = readingSeconds(text, words);
    const direction = await this.direct(request, model);
    const rhythm = direction?.plan.rhythm;
    const sent = direction?.sent ?? { text };
    // A model that charges by the audio's length is priced for a slower reading.
    const priced = (rates: SpeechRoute['rates']) => estimateSpeechUsd({
      modelId: model.id, text: sent.text, notes: sent.instructions, seconds: rhythm ? seconds * bounds.rhythm.lengthShare : seconds, rates
    });
    const route = await this.ports.catalog.route(model, priced);
    if (!route) { return refused({ reason: 'noList' }); }
    const characters = sent.text.length;
    if (route.maxCharacters !== undefined && characters > route.maxCharacters) {
      return refused({ reason: 'modelLimit', characters, limit: route.maxCharacters });
    }
    const voiceUsd = priced(route.rates);
    const usd = !rhythm || rhythm.picks ? voiceUsd : voiceUsd === undefined || direction?.pickUsd === undefined ? undefined : voiceUsd + direction.pickUsd;
    const account = apiKeyFingerprint(apiKey);
    const planKey = sha256(JSON.stringify([model.id, voice, model.format, text, route, usd ?? null, account,
      ...(direction ? [sent, rhythm?.key ?? null, rhythm?.picks ?? null] : [])]));
    return { status: 'ready', plan: Object.freeze({
      planKey, account, request, model, voice, route, text, words, seconds, characters, calls: rhythm && !rhythm.picks ? 2 : 1, ...(direction && { direction: direction.plan }), ...(usd !== undefined && { usd })
    }) };
  }

  /** What the voice can be told of this passage, and what asking for the words to weight costs. */
  private async direct({ passage, direction, sample }: ReadAloudRequest, model: SpeechModel):
  Promise<{ readonly plan: NonNullable<ReadAloudPlan['direction']>; readonly sent: ReturnType<typeof directed>; readonly pickUsd?: number } | undefined> {
    const carrier = direction && !sample ? directionCarrier(model) : undefined;
    if (!direction || !carrier) { return undefined; }
    const spoken = spokenText(passage);
    const thoughts = direction.thoughts ? findThoughts(spoken) : [];
    const { measure } = direction;
    const report = measure && direction.report;
    const planned = measure && planRhythm(spoken, measure, countWords(spoken.text), carrier, report);
    const plan = { carrier, thoughts, withReport: !!report, ...(report && carrier === 'notes' && { report }) };
    if (!planned) { return thoughts.length || plan.report ? { plan, sent: directed(spoken.text, plan) } : undefined; }
    const sent = directed(spoken.text, { ...plan, rhythm: planned });
    if (!planned.candidates.length) { return { plan: { ...plan, rhythm: { ...planned, key: carrier, picks: [] } }, sent }; }
    const asked = await this.ports.helper.estimate('reading-weight', planned.ask, pickTokens(planned.ask.most));
    const key = sha256(JSON.stringify([carrier, planned.ask, asked?.model ?? null]));
    const picks = this.picked.get(key);
    return { plan: { ...plan, rhythm: { ...planned, key, ...(picks && { picks }) } }, sent, ...(asked?.usd !== undefined && { pickUsd: asked.usd }) };
  }

  /** One call to the helper. No answer leaves the pauses, which need none. */
  private async pick(rhythm: PlannedRhythm, signal: AbortSignal): Promise<{ readonly picks?: readonly number[]; readonly charges?: InferenceCharges }> {
    const answer = await this.ports.helper.run('reading-weight', rhythm.ask, { signal }).catch(() => undefined);
    const charges = answer && 'charges' in answer ? answer.charges : undefined;
    if (answer?.kind !== 'drafted') { return { ...(charges && { charges }) }; }
    const picks = checkedPicks(rhythm, answer.value.words);
    this.picked.delete(rhythm.key);
    this.picked.set(rhythm.key, picks);
    if (this.picked.size > bounds.rhythm.keptPicks) { this.picked.delete(this.picked.keys().next().value!); }
    return { picks, ...(charges && { charges }) };
  }

  /**
   * One press: one call to the voice, and before it one to pick the words when
   * the plan says two. The price is read again first, and a changed one sends
   * nothing. So does a changed key: the press was for the account it was
   * priced on. Once sent, a key put back as it was stops nothing.
   */
  async run(plan: ReadAloudPlan, signal: AbortSignal, onPhase: (phase: ReadAloudPhase) => void = () => {}): Promise<ReadAloudOutcome> {
    const started = Date.now();
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop);
    let keyChanged = false;
    let sentOn: string | undefined;
    const subscription = this.ports.keys.onDidChange(() => {
      if (sentOn === undefined) { keyChanged = true; return; }
      void this.ports.keys.getApiKey().then(key => {
        if (apiKeyFingerprint(key) !== sentOn) { keyChanged = true; stop(); }
      });
    });
    let outcome: ReadAloudOutcome = { status: 'failed', reason: 'provider' };
    let bytes = 0;
    try {
      const again = await this.plan(plan.request);
      const apiKey = await this.ports.keys.getApiKey();
      if (signal.aborted) { return outcome = { status: 'stopped' }; }
      // The key read here is the one that is sent, so it is compared itself: a change can be read before it is announced.
      if (keyChanged || !apiKey || apiKeyFingerprint(apiKey) !== plan.account || again.status === 'refused' || again.plan.planKey !== plan.planKey) { return outcome = { status: 'priceChanged' }; }
      const { model, voice, route, text, direction } = plan;
      const rhythm = direction?.rhythm;
      sentOn = plan.account;
      let picks = rhythm?.picks;
      let spent: InferenceCharges | undefined;
      if (rhythm && !picks) {
        onPhase('stresses');
        ({ picks, charges: spent } = await this.pick(rhythm, controller.signal));
        const paid = spent ? { cost: Promise.resolve(spent) } : {};
        // The voice must be paid by the account the first call was.
        if (keyChanged || apiKeyFingerprint(await this.ports.keys.getApiKey()) !== sentOn) { return outcome = { status: 'failed', reason: 'keyChanged', ...paid }; }
        if (signal.aborted) { return outcome = { status: 'stopped', ...paid }; }
        onPhase('audio');
      }
      const voiced = direction ? directed(text, direction, picks) : { text };
      const followed = picks?.length ? direction?.withReport ? 'report' as const : 'measured' as const : rhythm?.breaths.length ? 'pauses' as const : undefined;
      const reply = await this.ports.client.speak(
        { model: model.id, voice, ...voiced, format: model.format, route }, apiKey, controller.signal);
      const asked = reply.generationId;
      const cost = (audioId?: string) => asked ? { cost: this.settleCost(asked, apiKey, audioId, spent) } : {};
      if (keyChanged) { return outcome = { status: 'failed', reason: 'keyChanged', ...cost() }; }
      // Sound that arrived whole is kept, even when Stop crossed it: it's paid for.
      if (reply.status !== 'audio') { return outcome = reply.status === 'stopped' ? { status: 'stopped', ...cost() } : { status: 'failed', reason: reply.reason, ...cost() }; }
      bytes = reply.bytes.length;
      try {
        const audio = await this.ports.store.save(reply.bytes, model.format, {
          textSha256: sha256(text), model: model.id, modelName: model.name, voice, ...(plan.request.sample && { sample: true as const }), ...(followed && { rhythm: followed }),
          words: plan.words, seconds: reply.seconds, expectedSeconds: plan.seconds
        });
        return outcome = { status: 'ready', audio, ...cost(audio.id) };
      } catch {
        return outcome = { status: 'failed', reason: 'notSaved', ...cost() };
      }
    } finally {
      subscription.dispose();
      signal.removeEventListener('abort', stop);
      this.ports.log.appendLine(`[ReadAloud] ${plan.model.id}: ${outcome.status}${outcome.status === 'failed' ? ` (${outcome.reason})` : ''}; ` +
        `${plan.words} words, ${plan.text.length} characters, ${bytes} bytes, ${Date.now() - started} ms`);
    }
  }

  /** The real charge takes the place of the unknown one, once. Without an answer it stays unknown, never zero. */
  private async settleCost(generationId: string, apiKey: string, audioId: string | undefined, spent: InferenceCharges | undefined): Promise<InferenceCharges | undefined> {
    for (const ms of COST_WAITS_MS) {
      await this.wait(ms);
      const call = await this.ports.client.cost(generationId, apiKey);
      if (!call) { continue; }
      const voice = summarizeInferenceCharges([call]);
      const charges = spent ? addInferenceCharges(voice, spent) : voice;
      this.ports.charged(call);
      if (audioId) { await this.ports.store.recordCost(audioId, charges).catch(() => undefined); }
      return charges;
    }
    this.ports.log.appendLine('[ReadAloud] cost not reported');
    return undefined;
  }

  /** The newest reading made from exactly this passage. */
  async find(passage: string): Promise<StoredAudio | undefined> {
    return (await this.ports.store.made(sha256(spokenText(passage).text)))[0];
  }

  /** The kept samples of this sentence on one model. Hearing one again is free. */
  async samples(sentence: string, model: string): Promise<readonly StoredAudio[]> {
    return (await this.ports.store.made(sha256(spokenText(sentence).text), true)).filter(audio => audio.model === model);
  }

  /** The models offered, or undefined when OpenRouter's lists can't be read. */
  models(): Promise<readonly SpeechModel[] | undefined> { return this.ports.catalog.models(); }

  /** A passage as it would be sent: its length decides which models can read it. */
  measure(passage: string): { readonly text: string; readonly words: number; readonly seconds: number } {
    const { text } = spokenText(passage);
    const words = countWords(text);
    return { text, words, seconds: readingSeconds(text, words) };
  }

  has(audioId: string): Promise<boolean> { return this.ports.store.has(audioId); }
  delete(audioId: string): Promise<void> { return this.ports.store.delete(audioId); }
}

/** True when the voice may have stopped before the end. */
export const mayHaveEndedEarly = ({ seconds, expectedSeconds }: Pick<StoredAudio, 'seconds' | 'expectedSeconds'>): boolean =>
  seconds < expectedSeconds * bounds.earlyEndShare;
