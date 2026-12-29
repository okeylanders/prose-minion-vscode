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
import type { ReadAloudFailure, ReadAloudRefusal } from '@messages/readAloud';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { estimateSpeechUsd } from '@shared/utils/speechPrice';
import { countWords } from '@/utils/textUtils';
import { spokenText } from './spokenText';

export interface ReadAloudRequest {
  /** The passage as it stood when it was frozen. */
  readonly passage: string;
  readonly model: string;
  readonly voice: string;
}

export interface ReadAloudPlan {
  readonly planKey: string;
  /** The account it was priced on, by its key's fingerprint. */
  readonly account: string;
  readonly request: ReadAloudRequest;
  readonly model: SpeechModel;
  readonly route: SpeechRoute;
  /** Exactly what is sent. */
  readonly text: string;
  readonly words: number;
  readonly seconds: number;
  /** Absent when no price can be worked out. */
  readonly usd?: number;
}

export type ReadAloudEstimate =
  | { readonly status: 'ready'; readonly plan: ReadAloudPlan }
  | { readonly status: 'refused'; readonly refusal: ReadAloudRefusal };

export type ReadAloudOutcome =
  | { readonly status: 'ready'; readonly audio: StoredAudio }
  | { readonly status: 'failed'; readonly reason: ReadAloudFailure }
  | { readonly status: 'priceChanged' | 'stopped' };

export interface ReadAloudKeys {
  getApiKey(): Promise<string | undefined>;
  onDidChange(listener: () => void): PlatformDisposable;
}

interface Ports {
  readonly catalog: Pick<SpeechCatalog, 'models' | 'route'>;
  readonly client: Pick<OpenRouterSpeechClient, 'speak'>;
  readonly keys: ReadAloudKeys;
  readonly store: Pick<ReadAloudAudioStore, 'save' | 'find' | 'has' | 'delete'>;
  readonly log: LogSink;
}

const bounds = PROMPT_BUDGETS.readAloud;
const refused = (refusal: ReadAloudRefusal): ReadAloudEstimate => ({ status: 'refused', refusal });
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

export class ReadAloudService {
  constructor(private readonly ports: Ports) {}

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
    if (!model.voices.includes(request.voice)) { return refused({ reason: 'voiceGone', modelName: model.name }); }
    const seconds = words / bounds.wordsPerMinute * 60;
    const priced = (rates: SpeechRoute['rates']) => estimateSpeechUsd({ modelId: model.id, text, seconds, rates });
    const route = await this.ports.catalog.route(model, priced);
    if (!route) { return refused({ reason: 'noList' }); }
    if (route.maxCharacters !== undefined && text.length > route.maxCharacters) {
      return refused({ reason: 'modelLimit', characters: text.length, limit: route.maxCharacters });
    }
    const usd = priced(route.rates);
    const account = apiKeyFingerprint(apiKey);
    const planKey = sha256(JSON.stringify([model.id, request.voice, model.format, text, route, usd ?? null, account]));
    return { status: 'ready', plan: Object.freeze({
      planKey, account, request, model, route, text, words, seconds, ...(usd !== undefined && { usd })
    }) };
  }

  /**
   * One call at most. The price is read again first, and a changed one sends
   * nothing. So does a changed key: the press was for the account it was
   * priced on. Once sent, a key put back as it was stops nothing.
   */
  async run(plan: ReadAloudPlan, signal: AbortSignal): Promise<ReadAloudOutcome> {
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
      const { model, request, route, text } = plan;
      sentOn = plan.account;
      const reply = await this.ports.client.speak(
        { model: model.id, voice: request.voice, text, format: model.format, route }, apiKey, controller.signal);
      if (keyChanged) { return outcome = { status: 'failed', reason: 'keyChanged' }; }
      // Sound that arrived whole is kept, even when Stop crossed it: it's paid for.
      if (reply.status !== 'audio') { return outcome = reply.status === 'stopped' ? { status: 'stopped' } : { status: 'failed', reason: reply.reason }; }
      bytes = reply.bytes.length;
      try {
        const audio = await this.ports.store.save(reply.bytes, model.format, {
          textSha256: sha256(text), model: model.id, modelName: model.name, voice: request.voice,
          words: plan.words, seconds: reply.seconds, expectedSeconds: plan.seconds
        });
        return outcome = { status: 'ready', audio };
      } catch {
        return outcome = { status: 'failed', reason: 'notSaved' };
      }
    } finally {
      subscription.dispose();
      signal.removeEventListener('abort', stop);
      this.ports.log.appendLine(`[ReadAloud] ${plan.model.id}: ${outcome.status}${outcome.status === 'failed' ? ` (${outcome.reason})` : ''}; ` +
        `${plan.words} words, ${plan.text.length} characters, ${bytes} bytes, ${Date.now() - started} ms`);
    }
  }

  /** The newest audio made from exactly this passage. */
  find(passage: string): Promise<StoredAudio | undefined> {
    return this.ports.store.find(sha256(spokenText(passage).text));
  }

  has(audioId: string): Promise<boolean> { return this.ports.store.has(audioId); }
  delete(audioId: string): Promise<void> { return this.ports.store.delete(audioId); }
}

/** True when the voice may have stopped before the end. */
export const mayHaveEndedEarly = ({ seconds, expectedSeconds }: Pick<StoredAudio, 'seconds' | 'expectedSeconds'>): boolean =>
  seconds < expectedSeconds * bounds.earlyEndShare;
