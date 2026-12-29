/**
 * Sound the writer paid for, in the extension's own folder (ADR 2026-12-29
 * D6). Never in the project.
 *
 * Each file is `<id>.mp3` or `<id>.wav` beside a small `<id>.json`, written
 * after it, so a half-written one is never listed. The record holds a
 * fingerprint of the text, never the text. The newest are kept, within a
 * count and a size.
 */
import { randomUUID } from 'node:crypto';
import type { FolderFile, FolderStorage, LogSink } from '@/platform';
import type { InferenceCharges } from '@messages';
import { inferenceChargesFault } from '@shared/utils/inferenceCharges';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

export type StoredAudioFormat = 'mp3' | 'wav';

export interface StoredAudioDetails {
  readonly textSha256: string;
  readonly model: string;
  readonly modelName: string;
  readonly voice: string;
  readonly words: number;
  readonly seconds: number;
  /** How long it was expected to run. */
  readonly expectedSeconds: number;
  /** A short trial of a voice, counted apart. */
  readonly sample?: true;
  /** Read with the measured rhythm, with a report's comments too, or with the pauses alone. */
  readonly rhythm?: 'measured' | 'report' | 'pauses';
}

export interface StoredAudio extends StoredAudioDetails {
  readonly id: string;
  readonly format: StoredAudioFormat;
  readonly createdAt: number;
  /** What it cost, once OpenRouter said. */
  readonly charges?: InferenceCharges;
}

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const AUDIO_NAME = new RegExp(`^(${ID})\\.(mp3|wav)$`);
const RECORD_NAME = new RegExp(`^(${ID})\\.json$`);
const WHOLE_ID = new RegExp(`^${ID}$`);
/** A staged or orphaned file this old belongs to no write still going on. */
const LEFTOVER_MS = 60 * 60 * 1000;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function readRecord(id: string, bytes: Uint8Array): StoredAudio | undefined {
  try {
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Record<string, unknown>;
    const { textSha256, model, modelName, voice, words, seconds, expectedSeconds, createdAt, format, charges, sample, rhythm } = value;
    return value.id === id && isText(textSha256) && isText(model) && isText(modelName) && isText(voice) &&
      isAmount(words) && isAmount(seconds) && isAmount(expectedSeconds) && isAmount(createdAt) && (format === 'mp3' || format === 'wav')
      ? { id, format, createdAt, textSha256, model, modelName, voice, words, seconds, expectedSeconds, ...(sample === true && { sample: true as const }),
        ...((rhythm === 'measured' || rhythm === 'report' || rhythm === 'pauses') && { rhythm }),
        ...(charges !== undefined && !inferenceChargesFault(charges) && { charges: charges as InferenceCharges }) } : undefined;
  } catch {
    return undefined;
  }
}

export class ReadAloudAudioStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly folder: FolderStorage,
    private readonly log: LogSink,
    private readonly now: () => number = Date.now
  ) {}

  /** The file a player loads. The id is checked, so no other name can be asked for. */
  static fileName({ id, format }: Pick<StoredAudio, 'id' | 'format'>): string | undefined {
    return WHOLE_ID.test(id) ? `${id}.${format}` : undefined;
  }

  /** Keeps the sound, then makes room. Rejects when it can't be written; nothing is left behind. */
  save(bytes: Uint8Array, format: StoredAudioFormat, details: StoredAudioDetails): Promise<StoredAudio> {
    return this.enqueue(async () => {
      const audio: StoredAudio = { id: randomUUID(), format, createdAt: this.now(), ...details };
      await this.place(`${audio.id}.${format}`, bytes);
      try {
        await this.place(`${audio.id}.json`, new TextEncoder().encode(JSON.stringify(audio)));
      } catch (error) {
        await this.folder.delete(`${audio.id}.${format}`).catch(() => undefined);
        throw error;
      }
      await this.makeRoom(audio.id).catch(() => this.log.appendLine('[AudioStore] older audio could not be cleared'));
      return audio;
    });
  }

  /** Adds what a kept sound cost. One deleted meanwhile stays deleted. */
  recordCost(id: string, charges: InferenceCharges): Promise<void> {
    return this.enqueue(async () => {
      const held = (await this.held()).find(({ audio }) => audio.id === id);
      if (held) { await this.place(`${id}.json`, new TextEncoder().encode(JSON.stringify({ ...held.audio, charges }))); }
    });
  }

  /** The sounds made from exactly this text, newest first. */
  made(textSha256: string, sample = false): Promise<readonly StoredAudio[]> {
    return this.enqueue(async () => {
      const held = await this.held();
      return held.map(({ audio }) => audio).filter(audio => audio.textSha256 === textSha256 && (audio.sample === true) === sample)
        .sort((a, b) => b.createdAt - a.createdAt);
    });
  }

  has(id: string): Promise<boolean> {
    return this.enqueue(async () => (await this.folder.list()).some(file => AUDIO_NAME.exec(file.name)?.[1] === id && file.bytes > 0));
  }

  delete(id: string): Promise<void> {
    return this.enqueue(async () => {
      if (!WHOLE_ID.test(id)) { return; }
      const names = (await this.folder.list()).map(file => file.name).filter(name => name.startsWith(id));
      // The sound goes first: a record alone is never listed.
      for (const name of names.sort((a, b) => Number(a.endsWith('.json')) - Number(b.endsWith('.json')))) { await this.folder.delete(name); }
    });
  }

  /** Deactivation waits for what is being written. */
  async shutDown(): Promise<void> {
    await this.queue;
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async place(name: string, bytes: Uint8Array): Promise<void> {
    const staged = `${name}.tmp-${randomUUID()}`;
    try {
      await this.folder.write(staged, bytes);
      await this.folder.rename(staged, name);
    } catch (error) {
      await this.folder.delete(staged).catch(() => undefined);
      throw error;
    }
  }

  /** Every sound that has both its files. */
  private async held(files?: readonly FolderFile[]): Promise<Array<{ audio: StoredAudio; bytes: number }>> {
    const all = files ?? await this.folder.list();
    const sizes = new Map(all.filter(file => AUDIO_NAME.test(file.name)).map(file => [file.name, file.bytes]));
    const held: Array<{ audio: StoredAudio; bytes: number }> = [];
    for (const { name } of all) {
      const id = RECORD_NAME.exec(name)?.[1];
      if (!id || !(sizes.get(`${id}.mp3`) || sizes.get(`${id}.wav`))) { continue; }
      const audio = await this.folder.read(name).then(bytes => readRecord(id, bytes), () => undefined);
      const bytes = audio && sizes.get(`${id}.${audio.format}`);
      if (audio && bytes) { held.push({ audio, bytes }); }
    }
    return held;
  }

  private async makeRoom(keep: string): Promise<void> {
    const files = await this.folder.list();
    const held = (await this.held(files)).sort((a, b) =>
      Number(b.audio.id === keep) - Number(a.audio.id === keep) || b.audio.createdAt - a.audio.createdAt);
    const { keptReadings, keptSamples, keptBytes } = PROMPT_BUDGETS.readAloud;
    const kept = new Set<string>();
    const room = { readings: keptReadings, samples: keptSamples };
    let total = 0;
    for (const { audio, bytes } of held) {
      const kind = audio.sample ? 'samples' : 'readings';
      if (kept.size > 0 && (room[kind] === 0 || total + bytes > keptBytes)) { continue; }
      room[kind]--;
      total += bytes;
      kept.add(audio.id);
    }
    const known = new Set(held.map(({ audio }) => audio.id));
    for (const { name, modifiedAt } of files) {
      const id = (AUDIO_NAME.exec(name) ?? RECORD_NAME.exec(name))?.[1];
      const old = this.now() - modifiedAt > LEFTOVER_MS;
      const drop = id ? (known.has(id) ? !kept.has(id) : old) : /\.tmp-/.test(name) && old;
      if (drop) { await this.folder.delete(name); }
    }
  }
}
