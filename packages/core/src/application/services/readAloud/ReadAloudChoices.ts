/**
 * The writer's voice model, and per model the last voice, the favourites and
 * the recent ones (ADR 2026-12-29 D8). The model is an ordinary setting; the
 * voices are this machine's own state.
 */
import type { GlobalStateStore, PlatformDisposable, SettingsStore } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { READ_ALOUD_MODEL_SETTING, READ_ALOUD_RHYTHM_SETTING, READ_ALOUD_START, READ_ALOUD_THOUGHTS_SETTING, isReadAloudRhythm, type ReadAloudRhythmChoice } from '@shared/constants/readAloud';

const STATE_KEY = 'proseMinion.readAloud.voices';

interface ModelVoices {
  readonly last?: string;
  readonly favourites: readonly string[];
  readonly recent: readonly string[];
}

const names = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item !== '') : [];

export class ReadAloudChoices {
  private readonly voiceListeners = new Set<() => void>();

  constructor(private readonly settings: Pick<SettingsStore, 'get' | 'update'>, private readonly state: GlobalStateStore) {}

  /** The voice isn't a setting, so nothing else tells the other views of a new one. */
  onVoiceChosen(listener: () => void): PlatformDisposable {
    this.voiceListeners.add(listener);
    return { dispose: () => { this.voiceListeners.delete(listener); } };
  }

  model(): string {
    const chosen = this.settings.get<unknown>(READ_ALOUD_MODEL_SETTING.section, READ_ALOUD_MODEL_SETTING.key);
    return typeof chosen === 'string' && chosen.trim() ? chosen.trim() : READ_ALOUD_START.model;
  }

  /** A setting that isn't one of the choices costs nothing extra: it reads as off. */
  rhythm(): ReadAloudRhythmChoice {
    const chosen = this.settings.get<unknown>(READ_ALOUD_RHYTHM_SETTING.section, READ_ALOUD_RHYTHM_SETTING.key);
    return isReadAloudRhythm(chosen) ? chosen : 'off';
  }

  thoughts(): boolean {
    return this.settings.get<unknown>(READ_ALOUD_THOUGHTS_SETTING.section, READ_ALOUD_THOUGHTS_SETTING.key) !== false;
  }

  /** The voice last used with a model, or the starting one on the starting model. */
  voice(model: string): string | undefined {
    return this.voices(model).last ?? (model === READ_ALOUD_START.model ? READ_ALOUD_START.voice : undefined);
  }

  voices(model: string): ModelVoices {
    const held = this.all()[model] as Partial<Record<keyof ModelVoices, unknown>> | undefined;
    return {
      ...(typeof held?.last === 'string' && held.last && { last: held.last }), favourites: names(held?.favourites), recent: names(held?.recent)
    };
  }

  async chooseModel(model: string): Promise<void> {
    await this.settings.update(READ_ALOUD_MODEL_SETTING.section, READ_ALOUD_MODEL_SETTING.key, model);
  }

  async chooseRhythm(rhythm: ReadAloudRhythmChoice): Promise<void> {
    await this.settings.update(READ_ALOUD_RHYTHM_SETTING.section, READ_ALOUD_RHYTHM_SETTING.key, rhythm);
  }

  async chooseThoughts(on: boolean): Promise<void> {
    await this.settings.update(READ_ALOUD_THOUGHTS_SETTING.section, READ_ALOUD_THOUGHTS_SETTING.key, on);
  }

  async chooseVoice(model: string, voice: string): Promise<void> {
    const held = this.voices(model);
    await this.keep(model, { ...held, last: voice, recent: [voice, ...held.recent.filter(name => name !== voice)].slice(0, PROMPT_BUDGETS.readAloud.recentVoices) });
    for (const listener of [...this.voiceListeners]) { listener(); }
  }

  async favourite(model: string, voice: string, on: boolean): Promise<void> {
    const held = this.voices(model);
    const others = held.favourites.filter(name => name !== voice);
    await this.keep(model, { ...held, favourites: on ? [...others, voice] : others });
  }

  private all(): Record<string, unknown> {
    const held = this.state.get<unknown>(STATE_KEY);
    return typeof held === 'object' && held !== null && !Array.isArray(held) ? held as Record<string, unknown> : {};
  }

  private async keep(model: string, voices: ModelVoices): Promise<void> {
    await this.state.update(STATE_KEY, { ...this.all(), [model]: voices });
  }
}
