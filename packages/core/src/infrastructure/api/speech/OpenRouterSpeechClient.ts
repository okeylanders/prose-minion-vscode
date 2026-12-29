/**
 * One request to a voice model, sound back (ADR 2026-12-29 D2). The plain form
 * only: the stored-link and job forms keep the audio at OpenRouter for a day.
 *
 * It never retries. A second try could be a second charge.
 */
import type { InferenceCallEvidence } from '@messages';
import { servedProviderName } from '@shared/utils/servedProviderName';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { readSpeechAudio, type SpeechAudioFormat } from './speechAudio';

const SPEECH_URL = 'https://openrouter.ai/api/v1/audio/speech';
const GENERATION_URL = 'https://openrouter.ai/api/v1/generation';
const COST_TIMEOUT_MS = 8_000;
const OPENROUTER_HEADERS = {
  'HTTP-Referer': 'https://github.com/okeylanders/prose-minion-vscode',
  'X-Title': 'Prose Minion VS Code Extension'
};

export interface SpeechRequest {
  readonly model: string;
  readonly voice: string;
  readonly text: string;
  /** How to read it, for a model that takes a note. */
  readonly instructions?: string;
  readonly format: SpeechAudioFormat;
  readonly route: { readonly only: readonly string[]; readonly zeroRetention: boolean };
}

export type SpeechCallFailure = 'noKey' | 'credit' | 'budget' | 'rateLimited' | 'provider' | 'notAudio';

export type SpeechReply =
  | { readonly status: 'audio'; readonly bytes: Uint8Array; readonly seconds: number; readonly generationId?: string }
  | { readonly status: 'stopped'; readonly generationId?: string }
  | { readonly status: 'failed'; readonly reason: SpeechCallFailure; readonly generationId?: string };

const amount = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

function failureOf(status: number): SpeechCallFailure {
  switch (status) {
    case 401: return 'noKey';
    case 402: return 'credit';
    case 403: return 'budget';
    case 429: return 'rateLimited';
    default: return 'provider';
  }
}

export class OpenRouterSpeechClient {
  /**
   * What one call cost, as OpenRouter recorded it (D11): sound comes back with
   * no price on it. Undefined until the record is there. Asking is free.
   * Only the account that made the call can read its record.
   */
  async cost(generationId: string, apiKey: string): Promise<InferenceCallEvidence | undefined> {
    try {
      const response = await fetch(`${GENERATION_URL}?id=${encodeURIComponent(generationId)}`, {
        headers: { 'Authorization': `Bearer ${apiKey}`, ...OPENROUTER_HEADERS }, signal: AbortSignal.timeout(COST_TIMEOUT_MS)
      });
      if (!response.ok) { return undefined; }
      const { data } = await response.json() as { data?: Record<string, unknown> };
      const billedCostUsd = amount(data?.total_cost);
      if (!data || billedCostUsd === undefined) { return undefined; }
      const byok = data.is_byok === true;
      // OpenRouter leaves the provider's own charge at null or 0 when it doesn't know it, so 0 is no figure.
      const upstreamCostUsd = byok ? amount(data.upstream_inference_cost) || undefined : undefined;
      const servedProvider = servedProviderName(data.provider_name);
      return {
        purpose: 'reply', billedCostUsd, byok,
        ...(typeof data.model === 'string' && data.model && { servedModelId: data.model }),
        ...(upstreamCostUsd !== undefined && { upstreamCostUsd }), ...(servedProvider && { servedProvider })
      };
    } catch {
      return undefined;
    }
  }

  /** Sent before anything is awaited, on the caller's key, so no other key can take its place. */
  async speak(request: SpeechRequest, apiKey: string, signal: AbortSignal): Promise<SpeechReply> {
    if (signal.aborted) { return { status: 'stopped' }; }
    // An empty list would let OpenRouter choose the route, and so the price and who keeps the text.
    if (!request.route.only.length) { return { status: 'failed', reason: 'provider' }; }
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop);
    // The wait is for silence, not for the whole reading: each piece that arrives starts it again.
    let quiet = setTimeout(stop, PROMPT_BUDGETS.readAloud.silenceMs);
    let generationId: string | undefined;
    const named = () => generationId ? { generationId } : {};
    try {
      const response = await fetch(SPEECH_URL, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...OPENROUTER_HEADERS },
        body: JSON.stringify({
          model: request.model, input: request.text, voice: request.voice, response_format: request.format,
          ...(request.instructions && { instructions: request.instructions }),
          provider: { only: request.route.only, ...(request.route.zeroRetention && { zdr: true }) }
        }),
        signal: controller.signal
      });
      generationId = response.headers.get('X-Generation-Id') ?? undefined;
      if (!response.ok || !response.body) {
        void response.body?.cancel().catch(() => undefined);
        return { status: 'failed', reason: failureOf(response.status), ...named() };
      }
      const pieces: Uint8Array[] = [];
      let length = 0;
      const reader = response.body.getReader();
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        clearTimeout(quiet);
        quiet = setTimeout(stop, PROMPT_BUDGETS.readAloud.silenceMs);
        length += piece.value.length;
        if (length > PROMPT_BUDGETS.readAloud.replyBytes) {
          stop();
          return { status: 'failed', reason: 'notAudio', ...named() };
        }
        pieces.push(piece.value);
      }
      if (signal.aborted) { return { status: 'stopped', ...named() }; }
      const bytes = new Uint8Array(length);
      let at = 0;
      for (const piece of pieces) { bytes.set(piece, at); at += piece.length; }
      const audio = readSpeechAudio(bytes);
      return audio?.format === request.format
        ? { status: 'audio', bytes, seconds: audio.seconds, ...named() }
        : { status: 'failed', reason: 'notAudio', ...named() };
    } catch {
      return signal.aborted ? { status: 'stopped', ...named() } : { status: 'failed', reason: 'provider', ...named() };
    } finally {
      clearTimeout(quiet);
      signal.removeEventListener('abort', stop);
    }
  }
}
