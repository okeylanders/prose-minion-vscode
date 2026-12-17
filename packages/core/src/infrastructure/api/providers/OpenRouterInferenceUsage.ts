import type { InferenceCallEvidence, InferenceCacheWriteTtl } from '@messages';
import type { OpenRouterCacheControl } from '@providers/OpenRouterChatContracts';
import { servedProviderName } from '@shared/utils/servedProviderName';

/**
 * The per-call facts OpenRouter's `usage` (and the response's `provider`)
 * report, read strictly: a value of the wrong shape is absent, and absent
 * means unknown (ADR 2026-11-29, addendum 2026-12-16, D6a).
 */
export type OpenRouterInferenceUsage = Pick<InferenceCallEvidence,
  | 'billedCostUsd' | 'promptTokens' | 'cachedPromptTokens' | 'cacheWriteTokens' | 'outputTokens' | 'reasoningTokens'
  | 'byok' | 'upstreamCostUsd' | 'servedProvider' | 'cacheWriteTtl'>;

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function amountUsd(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * One response's (or one stream frame's) facts. `upstreamCostUsd` is read
 * only beside `is_byok: true`: on a call OpenRouter billed itself the
 * response repeats `cost` there, which would read as the writer's charge.
 */
export function readInferenceUsage(usage: unknown, provider?: unknown): OpenRouterInferenceUsage {
  const billedCostUsd = amountUsd(field(usage, 'cost'));
  const promptDetails = field(usage, 'prompt_tokens_details');
  const promptTokens = tokenCount(field(usage, 'prompt_tokens'));
  const cachedPromptTokens = tokenCount(field(promptDetails, 'cached_tokens'));
  const cacheWriteTokens = tokenCount(field(promptDetails, 'cache_write_tokens'));
  const outputTokens = tokenCount(field(usage, 'completion_tokens'));
  const reasoningTokens = tokenCount(field(field(usage, 'completion_tokens_details'), 'reasoning_tokens'));
  const rawByok = field(usage, 'is_byok');
  const byok = typeof rawByok === 'boolean' ? rawByok : undefined;
  const upstreamCostUsd = byok === true
    ? amountUsd(field(field(usage, 'cost_details'), 'upstream_inference_cost')) : undefined;
  const servedProvider = servedProviderName(provider);
  return {
    ...(billedCostUsd !== undefined && { billedCostUsd }),
    ...(promptTokens !== undefined && { promptTokens }),
    ...(cachedPromptTokens !== undefined && { cachedPromptTokens }),
    ...(cacheWriteTokens !== undefined && { cacheWriteTokens }),
    ...(outputTokens !== undefined && { outputTokens }),
    ...(reasoningTokens !== undefined && { reasoningTokens }),
    ...(byok !== undefined && { byok }),
    ...(upstreamCostUsd !== undefined && { upstreamCostUsd }),
    ...(servedProvider !== undefined && { servedProvider })
  };
}

/**
 * A stream's frames, folded: a validated update replaces a known field, and
 * an upstream cost survives only while the call still reads as BYOK.
 */
export function mergeInferenceUsage(
  known: OpenRouterInferenceUsage, update: OpenRouterInferenceUsage
): OpenRouterInferenceUsage {
  const merged = { ...known, ...update };
  if (merged.byok !== true) {delete merged.upstreamCostUsd;}
  return merged;
}

/**
 * The lifetime the request's own cache mark named, when it marked anything:
 * the response never says which lifetime a write took, and a 1-hour write
 * has its own catalog rate.
 */
export function requestCacheWriteTtl(prepared: {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- OpenRouter's wire field.
  cache_control?: OpenRouterCacheControl;
  messages: ReadonlyArray<{ content?: unknown }>;
}): InferenceCacheWriteTtl | undefined {
  const marks: Array<OpenRouterCacheControl | undefined> = [prepared.cache_control];
  for (const message of prepared.messages) {
    if (Array.isArray(message.content)) {
      for (const block of message.content) {marks.push(field(block, 'cache_control') as OpenRouterCacheControl | undefined);}
    }
  }
  const named = marks.filter((mark): mark is OpenRouterCacheControl => mark?.type === 'ephemeral');
  if (named.length === 0) {return undefined;}
  return named.some(mark => mark.ttl === '1h') ? '1h' : '5m';
}

/** The request's lifetime rides only beside a reported cache write, the one place an estimate needs it. */
export function withCacheWriteTtl(
  usage: OpenRouterInferenceUsage, ttl: InferenceCacheWriteTtl | undefined
): OpenRouterInferenceUsage {
  const rest: OpenRouterInferenceUsage = { ...usage };
  delete rest.cacheWriteTtl;
  return ttl && (usage.cacheWriteTokens ?? 0) > 0 ? { ...rest, cacheWriteTtl: ttl } : rest;
}
