/**
 * OpenRouter's voice models, from its public lists (ADR 2026-12-29 D1, D3).
 * No key is sent and no model is called. Only a successful read is kept, for
 * the window, and shared while in flight. There is no built-in fallback: a
 * stale price is worse than none.
 */
import type { LogSink } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { speechPriceUnit, type SpeechPriceUnit, type SpeechRates } from '@shared/utils/speechPrice';
import type { SpeechAudioFormat } from './speechAudio';

const BASE_URL = 'https://openrouter.ai/api/v1';
const TIMEOUT_MS = 8_000;

/** What OpenRouter's list says of the text: kept nowhere, kept only if a safety check flags it, or perhaps kept. */
export type SpeechRetention = 'none' | 'flagged' | 'may';

export interface SpeechModel {
  readonly id: string;
  readonly name: string;
  /** With its maker, as OpenRouter lists it. */
  readonly fullName: string;
  readonly voices: readonly string[];
  readonly format: SpeechAudioFormat;
  readonly maxCharacters?: number;
  /** Takes a note on how to read, beside the text. */
  readonly instructions: boolean;
  /** Names each word's time in the audio. */
  readonly timings: boolean;
  readonly unit: SpeechPriceUnit;
  readonly rates: SpeechRates;
  readonly retention: SpeechRetention;
}

/** Where a request may go, and what it costs there. */
export interface SpeechRoute {
  readonly only: readonly string[];
  readonly zeroRetention: boolean;
  readonly rates: SpeechRates;
  readonly maxCharacters?: number;
}

interface Listing {
  readonly models: readonly SpeechModel[];
  /** Each model's routes as the speech list gives them: the tag, its limit, and the formats it returns. */
  readonly routes: ReadonlyMap<string, ReadonlyArray<{ tag: string; maxCharacters?: number; formats: readonly string[] }>>;
  readonly keepNothing: ReadonlyMap<string, ReadonlySet<string>>;
}

type Json = Record<string, unknown>;
const record = (value: unknown): Json => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Json : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const strings = (value: unknown): string[] => list(value).filter((item): item is string => typeof item === 'string' && item !== '');
const text = (value: unknown): string | undefined => typeof value === 'string' && value !== '' ? value : undefined;
const count = (value: unknown): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
/** A listed rate is decimal text. A missing or odd one is no rate, never zero. */
const rate = (value: unknown): number => typeof value === 'number' || (typeof value === 'string' && value.trim() !== '') ? Number(value) : NaN;
const ratesOf = (pricing: unknown): SpeechRates => ({ prompt: rate(record(pricing).prompt), completion: rate(record(pricing).completion) });

function speechParameters(row: Json) {
  const speech = list(row.output_modalities).map(record).find(output => output.type === 'speech');
  const parameters = record(speech?.supported_parameters);
  const input = list(row.input_modalities).map(record).find(item => item.type === 'text');
  return {
    voices: strings(record(parameters.voice).values),
    formats: strings(record(parameters.response_format).values),
    instructions: parameters.instructions !== undefined,
    timings: parameters.timestamp_granularities !== undefined,
    maxCharacters: count(input?.max_characters)
  };
}

const formatOf = (formats: readonly string[]): SpeechAudioFormat | undefined =>
  formats.includes('mp3') ? 'mp3' : formats.includes('wav') ? 'wav' : undefined;

/** "ElevenLabs: Eleven v4 Turbo" is shown as "Eleven v4 Turbo". */
const shortName = (name: string): string => name.replace(/^[^:]{1,40}:\s+/, '');

/**
 * Each model's routes that keep nothing, or undefined when the list can't be
 * trusted. An empty list says no route does; a missing or damaged one says
 * nothing, and must never read as that. A row that names a model and no
 * route leaves that model with none to use.
 */
function routesThatKeepNothing(answer: unknown): { zero: Map<string, Set<string>>; flagged: Set<string> } | undefined {
  const { data } = record(answer);
  if (!Array.isArray(data)) { return undefined; }
  const zero = new Map<string, Set<string>>();
  const flagged = new Set<string>();
  for (const row of data.map(record)) {
    const id = text(row.model_id);
    const tag = text(row.tag);
    if (!id) { return undefined; }
    const tags = zero.get(id) ?? new Set<string>();
    if (tag) { tags.add(tag); }
    zero.set(id, tags);
    // One route that keeps what a safety check flags is enough to say so: any of them may be used.
    if (row.safety_retention !== undefined && row.safety_retention !== false) { flagged.add(id); }
  }
  return { zero, flagged };
}

/** Three lists as one. A model is offered only when it can read a manuscript and say what it's doing (D3). */
export function readSpeechListing(speech: unknown, priced: unknown, keepNothing: unknown): Listing | undefined {
  const kept = routesThatKeepNothing(keepNothing);
  if (!kept) { return undefined; }
  const { zero, flagged } = kept;
  const prices = new Map(list(record(priced).data).map(record).map(row => [row.id, ratesOf(row.pricing)]));
  const models: SpeechModel[] = [];
  const routes = new Map<string, Array<{ tag: string; maxCharacters?: number; formats: readonly string[] }>>();
  for (const row of list(record(speech).data).map(record)) {
    const id = text(row.id);
    const rates = prices.get(row.id);
    const facts = speechParameters(row);
    const format = formatOf(facts.formats);
    if (!id || !rates || !format || !facts.voices.length) { continue; }
    const unit = speechPriceUnit(rates);
    if (unit === 'second' || (facts.maxCharacters ?? Infinity) < PROMPT_BUDGETS.readAloud.minimumModelCharacters) { continue; }
    const routesOf = list(row.endpoints).map(record).flatMap(endpoint => {
      const tag = text(endpoint.provider_slug);
      const own = speechParameters(endpoint);
      return tag ? [{ tag, formats: own.formats, ...(own.maxCharacters && { maxCharacters: own.maxCharacters }) }] : [];
    });
    // The lowest limit among the routes that may be used: a length this model is sure to take.
    const allowed = routesOf.filter(route => route.formats.includes(format) && (zero.get(id)?.has(route.tag) ?? true));
    const limits = [facts.maxCharacters, ...allowed.map(route => route.maxCharacters)].filter((limit): limit is number => limit !== undefined);
    models.push({
      id, name: shortName(text(row.name) ?? id), fullName: text(row.name) ?? id, voices: facts.voices, format,
      ...(limits.length && { maxCharacters: Math.min(...limits) }),
      instructions: facts.instructions, timings: facts.timings, unit, rates,
      retention: flagged.has(id) ? 'flagged' : zero.has(id) ? 'none' : 'may'
    });
    routes.set(id, routesOf);
  }
  return { models, routes, keepNothing: zero };
}

export class SpeechCatalog {
  private held?: Listing;
  private loading?: Promise<Listing | undefined>;

  constructor(private readonly log: LogSink) {}

  /** The models offered, or undefined when the lists can't be read. */
  async models(): Promise<readonly SpeechModel[] | undefined> {
    return (await this.listing())?.models;
  }

  /**
   * A model's routes, read anew each time so a price is never the window's
   * old one. Where a route keeps nothing, only such routes are used. Every
   * route named costs the same, so a fallback can't cost more than was shown.
   */
  async route(model: SpeechModel, expectedUsd: (rates: SpeechRates) => number | undefined): Promise<SpeechRoute | undefined> {
    const listing = await this.listing();
    if (!listing) { return undefined; }
    const [author, slug] = [model.id.slice(0, model.id.indexOf('/')), model.id.slice(model.id.indexOf('/') + 1)];
    const answer = await this.read(`/models/${encodeURIComponent(author)}/${encodeURIComponent(slug)}/endpoints`);
    const known = new Map((listing.routes.get(model.id) ?? []).map(entry => [entry.tag, entry]));
    const keep = listing.keepNothing.get(model.id);
    const live = list(record(record(answer).data).endpoints).map(record).flatMap(endpoint => {
      const tag = text(endpoint.tag);
      const facts = tag ? known.get(tag) : undefined;
      const running = endpoint.status === undefined || (typeof endpoint.status === 'number' && endpoint.status >= 0);
      return tag && facts && running && facts.formats.includes(model.format)
        ? [{ tag, rates: ratesOf(endpoint.pricing), maxCharacters: facts.maxCharacters }] : [];
    });
    const pool = keep ? live.filter(({ tag }) => keep.has(tag)) : live;
    if (!pool.length) { return undefined; }
    const cost = (rates: SpeechRates): number => expectedUsd(rates) ?? Infinity;
    const best = pool.reduce((least, entry) => cost(entry.rates) < cost(least.rates) ? entry : least);
    // The chosen route is always named. One with a missing rate equals no other, so it stands alone.
    const same = pool.filter(entry => entry === best || (entry.rates.prompt === best.rates.prompt && entry.rates.completion === best.rates.completion));
    const limits = [model.maxCharacters, ...same.map(entry => entry.maxCharacters)].filter((limit): limit is number => limit !== undefined);
    return {
      only: same.map(({ tag }) => tag).sort(), zeroRetention: keep !== undefined, rates: best.rates,
      ...(limits.length && { maxCharacters: Math.min(...limits) })
    };
  }

  private listing(): Promise<Listing | undefined> {
    if (this.held) { return Promise.resolve(this.held); }
    this.loading ??= this.load().finally(() => { this.loading = undefined; });
    return this.loading;
  }

  private async load(): Promise<Listing | undefined> {
    const [speech, priced, keepNothing] = await Promise.all([
      this.read('/audio/speech/models'), this.read('/models?output_modalities=speech'), this.read('/endpoints/zdr')
    ]);
    const listing = speech && priced && keepNothing ? readSpeechListing(speech, priced, keepNothing) : undefined;
    this.log.appendLine(`[SpeechCatalog] ${listing?.models.length ? `${listing.models.length} voice models` : 'voice models unavailable'}`);
    if (listing?.models.length) { this.held = listing; }
    return this.held;
  }

  private async read(path: string): Promise<unknown> {
    try {
      const response = await fetch(BASE_URL + path, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      return response.ok ? await response.json() as unknown : undefined;
    } catch {
      return undefined;
    }
  }
}
