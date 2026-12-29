/**
 * What a voice model charges for (ADR 2026-12-29 D4). OpenRouter's catalog
 * gives two rates and never names their unit, so the unit is read from which
 * of them is above zero. A shape this rule does not know has no price, never
 * a wrong one. Pure; shared by the host and the webview.
 */
export type SpeechPriceUnit = 'character' | 'token' | 'second' | 'free' | 'unknown';

export interface SpeechRates {
  readonly prompt: number;
  readonly completion: number;
}

const isRate = (value: number): boolean => Number.isFinite(value) && value >= 0;

export function speechPriceUnit({ prompt, completion }: SpeechRates): SpeechPriceUnit {
  if (!isRate(prompt) || !isRate(completion)) { return 'unknown'; }
  if (prompt > 0) { return completion > 0 ? 'token' : 'character'; }
  return completion > 0 ? 'second' : 'free';
}

/** Audio tokens a second, where a provider documents its rate. A family that isn't here has no price. */
const AUDIO_TOKENS_PER_SECOND: ReadonlyArray<{ readonly prefix: string; readonly rate: number }> = [
  { prefix: 'google/gemini-', rate: 25 }
];
/** English prose runs about four characters a text token; the text side is a small part of these prices. */
const CHARACTERS_PER_TEXT_TOKEN = 4;
/** Fish bills each UTF-8 byte, so a curly quote or a dash counts three times. */
const BILLED_BY_THE_BYTE = /^fish-audio\//;

export interface SpeechPriceInput {
  readonly modelId: string;
  readonly text: string;
  /** Sent beside the text. Only a price by the token counts it (listening calls 6 and 8 cost the same). */
  readonly notes?: string;
  /** How long the audio should run. */
  readonly seconds: number;
  readonly rates: SpeechRates;
}

/** The expected charge in US dollars, or undefined when it can't be worked out. */
export function estimateSpeechUsd({ modelId, text, notes = '', seconds, rates }: SpeechPriceInput): number | undefined {
  switch (speechPriceUnit(rates)) {
    case 'free': return 0;
    case 'character': return rates.prompt * (BILLED_BY_THE_BYTE.test(modelId) ? new TextEncoder().encode(text).length : text.length);
    case 'token': {
      const audio = AUDIO_TOKENS_PER_SECOND.find(({ prefix }) => modelId.startsWith(prefix));
      return audio && Math.ceil((text.length + notes.length) / CHARACTERS_PER_TEXT_TOKEN) * rates.prompt + seconds * audio.rate * rates.completion;
    }
    case 'second':
    case 'unknown': return undefined;
  }
}
