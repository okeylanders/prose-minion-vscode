/**
 * How a request asks for thinking, and the room it gets (ADR 2026-07-10,
 * addendum 2026-12-22; ADR 2026-10-21, Amendment 2026-10-27).
 *
 * OpenRouter counts thinking and the reply against one `max_tokens`. A
 * caller names its reply's ceiling, and thinking gets an allowance on top,
 * sized by effort. Effort is what decides how much a model thinks. The
 * allowance is room, never a cap: nothing on the wire guarantees the reply's
 * share, and a `reasoning.max_tokens` budget is ignored by some models that
 * accept it (the Claude 5.5 models, measured 2026-12-22).
 *
 * The one place an allowance is read. No caller sizes its own.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ModelReasoningEffort } from '@messages';
import type { ReasoningLevel } from '@/domain/models/ReasoningLevel';
import type { OpenRouterReasoningOptions } from '@providers/OpenRouterClient';
import type { ModelReasoningFacts } from '@providers/ModelReasoningFacts';

const { allowance, allowanceMsPerToken, typicalShare } = PROMPT_BUDGETS.reasoning;

/** The room an effort's thinking gets. */
export function effortAllowance(effort: ModelReasoningEffort): number {
  switch (effort) {
    case 'none': return 0;
    case 'minimal':
    case 'low': return allowance.low;
    case 'medium': return allowance.medium;
    case 'high': return allowance.high;
    case 'xhigh':
    case 'max': return allowance.max;
    default: {
      const unplaced: never = effort;
      return unplaced;
    }
  }
}

/**
 * The room a request's thinking gets: the effort's it sends, else the effort
 * the provider will use. With no facts (the catalog wait timed out, or it
 * doesn't list the model) the provider's default could be `high`, as Sonnet
 * 5.5's is, so it gets `high`'s: OpenRouter accepts a ceiling over a model's
 * own limit, and an empty billed reply is the worse mistake.
 */
export function thinkingAllowanceFor(
  reasoning: OpenRouterReasoningOptions | undefined, facts: ModelReasoningFacts | undefined
): number {
  if (facts?.supported === false) {
    return 0;
  }
  if (reasoning) {
    return reasoning && 'maxTokens' in reasoning ? reasoning.maxTokens : effortAllowance(reasoning.effort);
  }
  if (!facts) {
    return allowance.high;
  }
  if (!facts.mandatory && facts.defaultEnabled === false) {
    return 0;
  }
  return facts.defaultEffort ? effortAllowance(facts.defaultEffort) : allowance.medium;
}

/** What a price shown before a run counts as thinking: a typical share, so a run can cost more (T6). */
export function typicalThinkingTokens(thinkingAllowance: number | undefined): number {
  return Math.round((thinkingAllowance ?? 0) * typicalShare);
}

/**
 * An allowance trimmed to what one call has left: the window's free tokens,
 * and the model's output limit less the reply. Never below zero, so it never
 * costs a request that fitted without it (T5).
 */
export function trimmedAllowance(
  thinkingAllowance: number | undefined,
  room: { readonly replyTokens: number; readonly freeTokens?: number; readonly outputLimit?: number }
): number {
  return Math.max(0, Math.floor(Math.min(
    thinkingAllowance ?? 0,
    room.freeTokens ?? Infinity,
    room.outputLimit === undefined ? Infinity : room.outputLimit - room.replyTokens
  )));
}

/** A caller's `timeoutMs` is its reply's time, as `maxTokens` is its reply's length: thinking's room adds its own (T5). */
export function withThinkingTime(timeoutMs: number, thinkingAllowance: number | undefined): number {
  return timeoutMs + (thinkingAllowance ?? 0) * allowanceMsPerToken;
}

/** A level's ask: `maxTokens` and `thinkingAllowance` go to the engine beside `reasoning`. */
export interface ReasoningRequest {
  /** The reply's ceiling; with a token budget, the budget is already in it. */
  readonly maxTokens: number;
  /** Room for thinking on top, for an effort. */
  readonly thinkingAllowance?: number;
  /** Absent for a model that doesn't reason. */
  readonly reasoning?: OpenRouterReasoningOptions;
}

const LEVEL_EFFORT: Readonly<Record<Exclude<ReasoningLevel, 'off'>, ModelReasoningEffort>> = {
  light: 'low', standard: 'medium', deep: 'high'
};

/**
 * A pass's or task's level as a request. A model that lists the level's
 * effort, and isn't known to honor a budget, is asked for that effort with
 * its allowance. Any other is sent the level's token budget on top of the
 * reply, as before. `off` sends `effort: 'none'` and no allowance.
 */
export function reasoningRequest(
  level: ReasoningLevel, replyTokens: number, facts: ModelReasoningFacts | undefined
): ReasoningRequest {
  if (level === 'off') {
    return { maxTokens: replyTokens, thinkingAllowance: 0, reasoning: { effort: 'none' } };
  }
  const effort = LEVEL_EFFORT[level];
  if (facts && !facts.takesBudget && facts.efforts.includes(effort)) {
    return { maxTokens: replyTokens, thinkingAllowance: effortAllowance(effort), reasoning: { effort } };
  }
  const budget = PROMPT_BUDGETS.reasoning[level];
  return { maxTokens: replyTokens + budget, thinkingAllowance: 0, reasoning: { maxTokens: budget } };
}

/** The whole ceiling an ask can reach, for words about it. */
export function reasoningCeiling(ask: ReasoningRequest): number {
  return ask.maxTokens + (ask.thinkingAllowance ?? 0);
}

/** An ask's typical thinking, for its pass's price: half a budget, or the shared share of an allowance. */
export function typicalAskThinking({ thinkingAllowance, reasoning }: ReasoningRequest): number {
  return reasoning && 'maxTokens' in reasoning ? Math.round(reasoning.maxTokens / 2) : typicalThinkingTokens(thinkingAllowance);
}
