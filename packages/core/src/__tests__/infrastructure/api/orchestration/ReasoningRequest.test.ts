/**
 * How a request asks for thinking, and the room it gets (ADR 2026-07-10,
 * addendum 2026-12-22 T2 to T6).
 */
import { MODEL_REASONING_EFFORTS } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ModelReasoningFacts } from '@providers/ModelReasoningFacts';
import {
  effortAllowance, reasoningCeiling, reasoningRequest, thinkingAllowanceFor, trimmedAllowance, typicalAskThinking, typicalThinkingTokens, withThinkingTime
} from '@orchestration/ReasoningRequest';

const EFFORTS: ModelReasoningFacts = {
  supported: true, mandatory: true, efforts: ['low', 'medium', 'high'], defaultEffort: 'high', takesBudget: false
};

describe('thinking allowances', () => {
  it('grow with effort, and off has none', () => {
    expect(MODEL_REASONING_EFFORTS.map(effortAllowance)).toEqual([0, 8_000, 8_000, 16_000, 40_000, 64_000, 64_000]);
  });

  it.each([
    ['the effort sent', { effort: 'low' }, EFFORTS, 8_000],
    ['the default a model that always reasons will use', undefined, EFFORTS, 40_000],
    ['the default of one that can stop, when thinking is on', undefined, { ...EFFORTS, mandatory: false, defaultEnabled: true }, 40_000],
    ['the default of one that can stop, when the catalog does not say', undefined, { ...EFFORTS, mandatory: false, defaultEffort: 'medium' }, 16_000],
    ['none when the catalog says thinking is off unless asked', undefined, { ...EFFORTS, mandatory: false, defaultEnabled: false }, 0],
    ['none when the writer turned thinking off', { effort: 'none' }, { ...EFFORTS, mandatory: false }, 0],
    ['none for a model with no reasoning', undefined, { ...EFFORTS, supported: false }, 0],
    ['medium when a reasoner names no default', undefined, { ...EFFORTS, defaultEffort: undefined }, 16_000],
    ['high for a model the catalog cannot describe, whose default could be', undefined, undefined, 40_000]
  ] as const)('are %s', (_name, reasoning, facts, expected) => {
    expect(thinkingAllowanceFor(reasoning, facts as ModelReasoningFacts | undefined)).toBe(expected);
  });

  it('shrink to the window and the output limit, never below zero', () => {
    expect(trimmedAllowance(40_000, { replyTokens: 10_000 })).toBe(40_000);
    expect(trimmedAllowance(40_000, { replyTokens: 10_000, freeTokens: 12_345 })).toBe(12_345);
    expect(trimmedAllowance(40_000, { replyTokens: 10_000, freeTokens: 90_000, outputLimit: 16_000 })).toBe(6_000);
    expect(trimmedAllowance(40_000, { replyTokens: 10_000, outputLimit: 8_000 })).toBe(0);
    expect(trimmedAllowance(undefined, { replyTokens: 10_000 })).toBe(0);
  });

  it('add their own time to a timeout set for the reply', () => {
    expect(withThinkingTime(15_000, 16_000)).toBe(175_000);
    expect(withThinkingTime(15_000, undefined)).toBe(15_000);
  });

  it('are priced at a typical quarter', () => {
    expect([undefined, 8_000, 16_000, 40_000].map(typicalThinkingTokens)).toEqual([0, 2_000, 4_000, 10_000]);
  });
});

describe('reasoningRequest', () => {
  it('turns thinking off with effort none, and leaves the reply its ceiling alone', () => {
    expect(reasoningRequest('off', 4_000, EFFORTS)).toEqual({ maxTokens: 4_000, thinkingAllowance: 0, reasoning: { effort: 'none' } });
  });

  it('asks a model that lists efforts for one, with room on top', () => {
    expect(reasoningRequest('light', 4_000, EFFORTS)).toEqual({ maxTokens: 4_000, thinkingAllowance: 8_000, reasoning: { effort: 'low' } });
    expect(reasoningRequest('standard', 8_000, EFFORTS)).toEqual({ maxTokens: 8_000, thinkingAllowance: 16_000, reasoning: { effort: 'medium' } });
    const deep = reasoningRequest('deep', 8_000, EFFORTS);
    expect(deep.reasoning).toEqual({ effort: 'high' });
    expect(reasoningCeiling(deep)).toBe(48_000);
  });

  it.each([
    ['is not in the catalog', undefined],
    ['lists no efforts', { ...EFFORTS, efforts: [] }],
    ['does not list this level\'s effort', { ...EFFORTS, efforts: ['high'] }],
    ['is said to honor a budget', { ...EFFORTS, takesBudget: true }]
  ] as const)('keeps the token budget for a model that %s', (_name, facts) => {
    const { light, standard } = PROMPT_BUDGETS.reasoning;
    expect(reasoningRequest('light', 4_000, facts)).toEqual({ maxTokens: 4_000 + light, thinkingAllowance: 0, reasoning: { maxTokens: light } });
    expect(reasoningRequest('standard', 8_000, facts)).toEqual({ maxTokens: 8_000 + standard, thinkingAllowance: 0, reasoning: { maxTokens: standard } });
    expect(typicalAskThinking(reasoningRequest('standard', 8_000, facts))).toBe(standard / 2);
  });

  it('prices an effort at its allowance\'s share, and off at nothing', () => {
    expect(typicalAskThinking(reasoningRequest('light', 4_000, EFFORTS))).toBe(2_000);
    expect(typicalAskThinking(reasoningRequest('off', 4_000, EFFORTS))).toBe(0);
  });
});
