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
import type { HelperApproval } from '@services/helper/HelperAgentService';
import type { HelperAgent } from '@services/helper/HelperTaskPolicies';
import type { InferenceCallEvidence, InferenceCharges } from '@messages';
import type { ReadAloudFailure, ReadAloudRefusal } from '@messages/readAloud';
import type { ReadAloudKeeps } from '@shared/constants/readAloud';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { addInferenceCharges, summarizeInferenceCharges, unknownInferenceCharges } from '@shared/utils/inferenceCharges';
import { estimateSpeechUsd } from '@shared/utils/speechPrice';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';
import { countWords } from '@/utils/textUtils';
import { approvalKey, sameApproval, type ReadAloudApproval } from './readAloudApproval';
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
  /** The approval's own name. */
  readonly planKey: string;
  readonly approval: ReadAloudApproval;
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
  /** Words of the passage that aren't said: front matter, code, comments and the like. */
  readonly leftOut: number;
  readonly keeps?: ReadAloudKeeps;
  readonly seconds: number;
  /** Absent when no price can be worked out, and then whose is missing. */
  readonly usd?: number;
  readonly unpriced?: 'voice' | 'helper';
}

export interface PlannedRhythm extends ReadAloudRhythm {
  readonly key: string;
  /** The call that picks the words, as it was priced. Absent when there is none to make. */
  readonly pick?: HelperApproval;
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
  /** `changed`: the passage no longer reads as it was priced, so it isn't said. */
  | { readonly status: 'priceChanged' | 'stopped' | 'changed' }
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

/**
 * What makes a kept sound a reading of this passage: its words, and which of
 * them are thoughts. The same words set in italics are said another way.
 */
function readingIdentity(passage: string): string {
  const spoken = spokenText(passage);
  const thoughts = findThoughts(spoken);
  return sha256(thoughts.length ? JSON.stringify([spoken.text, thoughts]) : spoken.text);
}

/** Words with a letter or a digit in them, so a mark on its own isn't one, nor is a character written by name. */
const wordsSaid = (text: string): number => text.replace(/&#?\w+;/g, '').split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length;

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
    const account = apiKeyFingerprint(apiKey);
    // The helper takes up a new key a moment after it is saved. Until then one press would be paid by two accounts.
    if (rhythm?.pick && rhythm.pick.account !== account) { return refused({ reason: 'keyChanging' }); }
    const sent = direction?.sent ?? { text };
    // A model that charges by the audio's length is priced for a slower reading.
    const priced = (rates: SpeechRoute['rates']) => estimateSpeechUsd({
      modelId: model.id, text: sent.text, notes: sent.instructions, seconds: rhythm ? seconds * bounds.rhythm.lengthShare : seconds, rates
    });
    const route = await this.ports.catalog.route(model, priced);
    if (!route) { return refused({ reason: 'noRoute', modelName: model.name }); }
    const characters = sent.text.length;
    if (route.maxCharacters !== undefined && characters > route.maxCharacters) {
      return refused({ reason: 'modelLimit', characters, limit: route.maxCharacters });
    }
    const voiceUsd = priced(route.rates);
    const usd = !rhythm || rhythm.picks ? voiceUsd : voiceUsd === undefined || direction?.pickUsd === undefined ? undefined : voiceUsd + direction.pickUsd;
    const keeps = !route.zeroRetention ? 'may' as const : model.retention === 'flagged' ? 'flagged' as const : undefined;
    const approval: ReadAloudApproval = Object.freeze({
      account, model: model.id, voice, format: model.format, route, keeps, text, sent,
      ...(rhythm && { rhythm: { key: rhythm.key, picks: rhythm.picks }, pick: rhythm.pick }), usd
    });
    return { status: 'ready', plan: Object.freeze({
      planKey: approvalKey(approval), approval, request, model, voice, route, ...(keeps && { keeps }), text, words, leftOut: Math.max(0, wordsSaid(request.passage) - wordsSaid(text)), seconds, characters, calls: rhythm && !rhythm.picks ? 2 : 1, ...(direction && { direction: direction.plan }), ...(usd !== undefined ? { usd } : { unpriced: voiceUsd === undefined ? 'voice' as const : 'helper' as const })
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
    // With no model to ask, the pauses are all there is to add.
    if (!asked) { return { plan: { ...plan, rhythm: { ...planned, key: carrier, picks: [] } }, sent }; }
    const key = sha256(JSON.stringify([carrier, planned.ask, asked.model]));
    const picks = this.picked.get(key);
    return { plan: { ...plan, rhythm: { ...planned, key, ...(picks ? { picks } : { pick: asked.approval }) } }, sent, ...(asked.usd !== undefined && { pickUsd: asked.usd }) };
  }

  /** One call to the helper. No answer leaves the pauses, which need none. */
  private async pick(rhythm: PlannedRhythm, signal: AbortSignal, stands?: () => Promise<boolean>): Promise<{ readonly refused?: true; readonly picks?: readonly number[]; readonly charges?: InferenceCharges }> {
    const answer = await this.ports.helper.run('reading-weight', rhythm.ask, { signal, approved: rhythm.pick, ...(stands && { stands }) }).catch(() => undefined);
    if (answer?.kind === 'failed' && answer.reason === 'not-approved') { return { refused: true }; }
    const charges = answer && 'charges' in answer ? answer.charges : undefined;
    if (answer?.kind !== 'drafted') { return { ...(charges && { charges }) }; }
    const picks = checkedPicks(rhythm, answer.value.words);
    this.picked.delete(rhythm.key);
    this.picked.set(rhythm.key, picks);
    if (this.picked.size > bounds.rhythm.keptPicks) { this.picked.delete(this.picked.keys().next().value!); }
    return { picks, ...(charges && { charges }) };
  }

  /**
   * The key to send on, while everything the writer approved still stands.
   * The key itself is compared: a change can be read before it is announced.
   */
  private async cleared(approved: ReadAloudApproval, now: ReadAloudApproval): Promise<string | undefined> {
    const apiKey = await this.ports.keys.getApiKey();
    return apiKey && sameApproval(approved, { ...now, account: apiKeyFingerprint(apiKey) }) ? apiKey : undefined;
  }

  /**
   * `cleared`, then the passage read again as the last thing awaited, however
   * long the key took. A key changed during that read is read again too. The
   * caller sends without awaiting anything else.
   */
  private async clearedLast(approved: ReadAloudApproval, now: ReadAloudApproval, stands: (() => Promise<boolean>) | undefined, keyChanges: () => number): Promise<string | undefined> {
    for (;;) {
      const seen = keyChanges();
      const apiKey = await this.cleared(approved, now);
      if (!apiKey || !stands) { return apiKey; }
      if (!await stands()) { return undefined; }
      if (keyChanges() === seen) { return apiKey; }
    }
  }

  /**
   * One press: one call to the voice, and before it one to pick the words when
   * the plan says two. The price is read again first, and a changed one sends
   * nothing. So does a changed key: the press was for the account it was
   * priced on. Once sent, a key put back as it was stops nothing.
   *
   * After a pick, the voice's price is not read again: the pick is already
   * paid for, and the price shown was "about". The key is read again. The
   * route and retention are the approved ones, since the request is built from them.
   *
   * `reread` is for a passage that can change under the press, such as a
   * card's file: does it still say what was priced? It's asked right before
   * each call, after every other wait. A frozen measurement has none.
   */
  async run(plan: ReadAloudPlan, signal: AbortSignal, onPhase: (phase: ReadAloudPhase) => void = () => {},
    reread?: () => Promise<boolean>): Promise<ReadAloudOutcome> {
    const started = Date.now();
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop);
    let keyChanged = false;
    let keyChanges = 0;
    let sentOn: string | undefined;
    const subscription = this.ports.keys.onDidChange(() => {
      keyChanges++;
      if (sentOn === undefined) { keyChanged = true; return; }
      void this.ports.keys.getApiKey().then(key => {
        if (apiKeyFingerprint(key) !== sentOn) { keyChanged = true; stop(); }
      });
    });
    let changed = false;
    const stands = reread && (async () => !(changed = !await reread().catch(() => false)));
    let outcome: ReadAloudOutcome = { status: 'failed', reason: 'provider' };
    let bytes = 0;
    try {
      const again = await this.plan(plan.request);
      let apiKey = again.status === 'ready' ? await this.clearedLast(plan.approval, again.plan.approval, stands, () => keyChanges) : undefined;
      if (signal.aborted) { return outcome = { status: 'stopped' }; }
      if (changed) { return outcome = { status: 'changed' }; }
      if (keyChanged || !apiKey) { return outcome = { status: 'priceChanged' }; }
      const { approval, direction } = plan;
      const rhythm = direction?.rhythm;
      sentOn = approval.account;
      let picks = rhythm?.picks;
      let spent: InferenceCharges | undefined;
      if (rhythm && !picks) {
        onPhase('stresses');
        const picked = await this.pick(rhythm, controller.signal, stands);
        // Neither call was made, so the writer sees the new price before either is.
        if (picked.refused) { return outcome = { status: changed ? 'changed' : keyChanged || !signal.aborted ? 'priceChanged' : 'stopped' }; }
        ({ picks, charges: spent } = picked);
        const paid = spent ? { cost: Promise.resolve(spent) } : {};
        apiKey = await this.clearedLast(approval, approval, stands, () => keyChanges);
        if (changed) { return outcome = { status: 'changed', ...paid }; }
        if (keyChanged || !apiKey) { return outcome = { status: 'failed', reason: 'keyChanged', ...paid }; }
        if (signal.aborted) { return outcome = { status: 'stopped', ...paid }; }
        onPhase('audio');
      }
      const { model, voice, format, route, text } = approval;
      const voiced = direction ? directed(text, direction, picks) : { text };
      // What was really sent: a note carries the report whole, and marks carry it only through the picks.
      const followed = direction?.report || (picks?.length && direction?.withReport) ? 'report' as const
        : picks?.length ? 'measured' as const : rhythm?.breaths.length ? 'pauses' as const : undefined;
      const reply = await this.ports.client.speak(
        { model, voice, ...voiced, format, route }, apiKey, controller.signal);
      const asked = reply.generationId;
      const cost = (audioId?: string) => asked || spent ? { cost: this.settleCost(asked, apiKey, audioId, spent) } : {};
      if (keyChanged) { return outcome = { status: 'failed', reason: 'keyChanged', ...cost() }; }
      // Sound that arrived whole is kept, even when Stop crossed it: it's paid for.
      if (reply.status !== 'audio') { return outcome = reply.status === 'stopped' ? { status: 'stopped', ...cost() } : { status: 'failed', reason: reply.reason, ...cost() }; }
      bytes = reply.bytes.length;
      try {
        const audio = await this.ports.store.save(reply.bytes, format, {
          textSha256: readingIdentity(plan.request.passage), model, modelName: plan.model.name, voice, ...(plan.request.sample && { sample: true as const }), ...(followed && { rhythm: followed }),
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
  private async settleCost(generationId: string | undefined, apiKey: string, audioId: string | undefined, spent: InferenceCharges | undefined): Promise<InferenceCharges | undefined> {
    for (const ms of generationId ? COST_WAITS_MS : []) {
      await this.wait(ms);
      const call = await this.ports.client.cost(generationId!, apiKey);
      if (!call) { continue; }
      const voice = summarizeInferenceCharges([call]);
      const charges = spent ? addInferenceCharges(voice, spent) : voice;
      this.ports.charged(call);
      if (audioId) { await this.ports.store.recordCost(audioId, charges).catch(() => undefined); }
      return charges;
    }
    this.ports.log.appendLine('[ReadAloud] cost not reported');
    if (!spent) { return undefined; }
    // The pick's charge is known whatever the voice's is.
    const partly = addInferenceCharges(unknownInferenceCharges(), spent);
    if (audioId) { await this.ports.store.recordCost(audioId, partly).catch(() => undefined); }
    return partly;
  }

  /** The newest reading made from exactly this passage. */
  async find(passage: string): Promise<StoredAudio | undefined> {
    return (await this.ports.store.made(readingIdentity(passage)))[0];
  }

  /** The kept samples of this sentence on one model. Hearing one again is free. */
  async samples(sentence: string, model: string): Promise<readonly StoredAudio[]> {
    return (await this.ports.store.made(readingIdentity(sentence), true)).filter(audio => audio.model === model);
  }

  /** The models offered, or undefined when OpenRouter's lists can't be read. */
  models(): Promise<readonly SpeechModel[] | undefined> { return this.ports.catalog.models(); }

  /** A passage as it would be sent: its length decides which models can read it. */
  measure(passage: string): { readonly text: string; readonly words: number; readonly seconds: number } {
    const { text } = spokenText(passage);
    const words = countWords(text);
    return { text, words, seconds: readingSeconds(text, words) };
  }

  /** A price refused for want of a key, or worked out on another account, can be asked for again. */
  onKeyChanged(listener: () => void): PlatformDisposable { return this.ports.keys.onDidChange(listener); }

  has(audioId: string): Promise<boolean> { return this.ports.store.has(audioId); }
  delete(audioId: string): Promise<void> { return this.ports.store.delete(audioId); }
}

/** True when the voice may have stopped before the end. */
export const mayHaveEndedEarly = ({ seconds, expectedSeconds }: Pick<StoredAudio, 'seconds' | 'expectedSeconds'>): boolean =>
  seconds < expectedSeconds * bounds.earlyEndShare;
