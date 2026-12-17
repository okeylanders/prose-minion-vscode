import type { InferenceCallEvidence, InferenceCharges } from '@messages';
import {
  addInferenceCharges, INFERENCE_CHARGE_LIMITS, inferenceChargesFault, summarizeInferenceCharges, unknownInferenceCharges
} from '@shared/utils/inferenceCharges';
import {
  describeInferenceCharges, estimateInferenceGroup, formatUsd, type InferenceTokenRates
} from '@shared/utils/inferenceCost';

// Catalog rates and live usage recorded on 2026-12-16 (lane B slice 00).
const HAIKU: InferenceTokenRates = { prompt: 1e-6, completion: 5e-6, cacheRead: 1e-7, cacheWrite: 1.25e-6, cacheWrite1h: 2e-6 };
const GPT41_MINI: InferenceTokenRates = { prompt: 4e-7, completion: 1.6e-6, cacheRead: 1e-7 };
const rates = (modelId: string) => ({ 'anthropic/claude-haiku-4.5': HAIKU, 'openai/gpt-4.1-mini': GPT41_MINI } as Record<string, InferenceTokenRates>)[modelId];
const noRates = () => undefined;

const haikuWrite = (fields: Partial<InferenceCallEvidence> = {}): InferenceCallEvidence => ({
  purpose: 'reply', requestedModelId: 'anthropic/claude-haiku-4.5', servedModelId: 'anthropic/claude-haiku-4.5',
  billedCostUsd: 0, promptTokens: 4414, cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4,
  reasoningTokens: 0, byok: true, upstreamCostUsd: 0.00553425, servedProvider: 'Anthropic', reportedServiceTier: 'standard', cacheWriteTtl: '5m',
  ...fields
});
const { upstreamCostUsd: _reported, ...haikuWriteUnreported } = haikuWrite();
const gptRead: InferenceCallEvidence = {
  purpose: 'reply', requestedModelId: 'openai/gpt-4.1-mini', billedCostUsd: 0, promptTokens: 14, cachedPromptTokens: 0,
  cacheWriteTokens: 0, outputTokens: 2, byok: true, servedProvider: 'OpenAI', reportedServiceTier: 'standard'
};
const openRouterBilled: InferenceCallEvidence = {
  purpose: 'capability-follow-up', requestedModelId: 'openai/gpt-5-mini', billedCostUsd: 0.00008525,
  promptTokens: 13, outputTokens: 41, reasoningTokens: 99, byok: false, servedProvider: 'Azure'
};

describe('formatUsd: the one exact figure', () => {
  it.each([[0, '$0.00'], [0.00553425, '$0.0055'], [0.04, '$0.04'], [0.1, '$0.10'], [0.1234, '$0.1234'],
    [1.2, '$1.20'], [0.00004, '< $0.0001']])('writes %d as %s', (usd, text) => {
    expect(formatUsd(usd)).toBe(text);
  });
});

describe('the estimate from tokens (B4)', () => {
  it('matches the provider’s reported charge to the digit, for a cache write and a cache read', () => {
    const [write] = summarizeInferenceCharges([haikuWriteUnreported]).byok!.keys[0].unpriced;
    expect(estimateInferenceGroup(write, HAIKU)).toBeCloseTo(0.00553425, 10);
    const read = { ...write, cachedPromptTokens: 4401, cacheWriteTokens: 0, cacheWriteTtl: undefined };
    expect(estimateInferenceGroup(read, HAIKU)).toBeCloseTo(0.0004731, 10);
  });

  it('prices a 1-hour write at its own rate', () => {
    const [write] = summarizeInferenceCharges([{ ...haikuWriteUnreported, cacheWriteTtl: '1h' }]).byok!.keys[0].unpriced;
    expect(estimateInferenceGroup(write, HAIKU)).toBeCloseTo(13e-6 + 4401 * 2e-6 + 4 * 5e-6, 10);
  });

  it('counts reasoning inside output, never twice', () => {
    const [group] = summarizeInferenceCharges([{ ...gptRead, outputTokens: 41, reasoningTokens: 99 }]).byok!.keys[0].unpriced;
    expect(estimateInferenceGroup(group, GPT41_MINI)).toBeCloseTo(14 * 4e-7 + 41 * 1.6e-6, 12);
  });

  it.each([
    ['no rates at all', undefined, {}],
    ['no cache-write rate', { prompt: 1e-6, completion: 5e-6, cacheRead: 1e-7 }, {}],
    ['an unknown cache lifetime', HAIKU, { cacheWriteTtl: undefined }],
    ['no cache-read rate beside cache reads', { prompt: 1e-6, completion: 5e-6 }, { cachedPromptTokens: 10, cacheWriteTokens: 0 }]
  ])('is unavailable with %s, never a guess', (_label, modelRates, fields) => {
    const [group] = summarizeInferenceCharges([{ ...haikuWriteUnreported, ...fields } as InferenceCallEvidence]).byok!.keys[0].unpriced;
    expect(estimateInferenceGroup(group, modelRates as InferenceTokenRates | undefined)).toBeUndefined();
  });
});

describe('describeInferenceCharges: the words (B2–B8)', () => {
  it('shows a BYOK call’s reported charge, labelled with the writer’s key, never $0.00', () => {
    const view = describeInferenceCharges(summarizeInferenceCharges([haikuWrite()]), rates);
    expect(view).toMatchObject({ text: '$0.0055, billed to your Anthropic key', figure: '$0.0055', payer: 'your Anthropic key',
      complete: true, approximate: false, byok: true });
    expect(view.totalUsd).toBeCloseTo(0.00553425, 10);
  });

  it('estimates a BYOK call with no reported charge, marked ≈ and estimated', () => {
    const view = describeInferenceCharges(summarizeInferenceCharges([haikuWriteUnreported as InferenceCallEvidence]), rates);
    expect(view).toMatchObject({ text: '≈ $0.0055, estimated, billed to your Anthropic key', approximate: true, estimatedCalls: 1 });
  });

  it('says unavailable when a rate is missing', () => {
    const view = describeInferenceCharges(summarizeInferenceCharges([haikuWriteUnreported as InferenceCallEvidence]), noRates);
    expect(view).toMatchObject({ text: 'Cost unavailable, billed to your Anthropic key', complete: false, unavailableCalls: 1 });
    expect(view).not.toHaveProperty('totalUsd');
  });

  it.each([
    ['served on Fast', { reportedServiceTier: 'fast' }],
    ['called on Economy with no served tier', { reportedServiceTier: undefined, calledServiceTier: 'economy' }],
    // Automatic sends no tier and the response returned none: neither tier is known (Astra review of #509).
    ['on Automatic, with no tier asked or returned', { reportedServiceTier: undefined, calledServiceTier: undefined }],
    ['asked on a :nitro route', { requestedModelId: 'anthropic/claude-haiku-4.5:nitro' }],
    ['asked on a :floor route', { requestedModelId: 'anthropic/claude-haiku-4.5:floor' }]
  ] as const)('never prices a call %s at the catalog’s Standard rates: unavailable', (_case, fields) => {
    const call = { ...haikuWriteUnreported, ...fields } as InferenceCallEvidence;
    expect(rates(call.servedModelId!)).toBeDefined();
    const view = describeInferenceCharges(summarizeInferenceCharges([call]), rates);
    expect(view).toMatchObject({ text: 'Cost unavailable, billed to your Anthropic key', unavailableCalls: 1, estimatedCalls: 0 });
  });

  it('prices an explicit Standard request whose response returned no tier at Standard’s rates', () => {
    const call = { ...haikuWriteUnreported, reportedServiceTier: undefined, calledServiceTier: 'standard' } as InferenceCallEvidence;
    expect(describeInferenceCharges(summarizeInferenceCharges([call]), rates).text)
      .toBe('≈ $0.0055, estimated, billed to your Anthropic key');
  });

  it('prices a call served on Standard after a Fast request at Standard’s rates', () => {
    const call = { ...haikuWriteUnreported, calledServiceTier: 'fast', reportedServiceTier: 'standard' } as InferenceCallEvidence;
    expect(describeInferenceCharges(summarizeInferenceCharges([call]), rates).text)
      .toBe('≈ $0.0055, estimated, billed to your Anthropic key');
  });

  it('keeps OpenRouter’s BYOK fee visible beside the provider’s charge (B5)', () => {
    const view = describeInferenceCharges(summarizeInferenceCharges([haikuWrite({ billedCostUsd: 0.0003 })]), rates);
    expect(view.text).toBe('$0.0058: $0.0055 billed to your Anthropic key; $0.0003 OpenRouter fee');
  });

  it('reads a call OpenRouter billed exactly as before (B8)', () => {
    expect(describeInferenceCharges(summarizeInferenceCharges([openRouterBilled]), rates))
      .toMatchObject({ text: '< $0.0001', totalUsd: 0.00008525, byok: false, complete: true });
    const legacy: InferenceCallEvidence = { purpose: 'reply', requestedModelId: 'x/y', billedCostUsd: 0.0123 };
    expect(describeInferenceCharges(summarizeInferenceCharges([legacy]), rates).text).toBe('$0.0123');
    expect(describeInferenceCharges(summarizeInferenceCharges([{ purpose: 'capability' }]), rates))
      .toMatchObject({ text: 'Cost unavailable', complete: false });
  });

  it('totals a mixed turn by payer, each key its own part, and marks an estimated part (B7)', () => {
    const turn = summarizeInferenceCharges([haikuWrite(), gptRead, openRouterBilled]);
    const view = describeInferenceCharges(turn, rates);
    expect(view.approximate).toBe(true);
    expect([view.figure, view.payer]).toEqual(['≈ $0.0056', 'your keys + OpenRouter']);
    expect(view.text).toBe('≈ $0.0056: $0.0055 billed to your Anthropic key; < $0.0001 estimated, billed to your OpenAI key; '
      + '< $0.0001 billed by OpenRouter');
    expect(view.parts.map(part => [part.provider, part.usd])).toEqual([
      ['Anthropic', 0.00553425], ['OpenAI', expect.closeTo(0.0000088, 12)], [undefined, 0.00008525]
    ]);
  });

  it('gives a mixed turn no total when one key is unavailable, and says which', () => {
    const turn = summarizeInferenceCharges([haikuWrite(), { ...gptRead, outputTokens: undefined }, openRouterBilled]);
    expect(describeInferenceCharges(turn, rates)).toMatchObject({
      complete: false,
      text: 'Cost unavailable: $0.0055 billed to your Anthropic key; billed to your OpenAI key: unavailable; '
        + '< $0.0001 billed by OpenRouter'
    });
  });

  it('never folds an unmeasured call into zero', () => {
    const turn = addInferenceCharges(summarizeInferenceCharges([haikuWrite()]), unknownInferenceCharges());
    expect(describeInferenceCharges(turn, rates)).toMatchObject({ complete: false });
  });
});

describe('the summary stays bounded and additive (D6e)', () => {
  it('combines batches past both bounds without losing a dollar or a call, or moving one to another key (Astra re-review)', () => {
    const providers = ['Anthropic', 'Google', 'Mistral', 'OpenAI', 'xAI', 'Zeta'];
    // Each batch: every provider once reported, once unpriced on a model of its own, and once with no counts.
    const batch = (round: number) => summarizeInferenceCharges(providers.flatMap((servedProvider, index) => [
      haikuWrite({ servedProvider, upstreamCostUsd: 0.001 * (index + 1) }),
      { ...haikuWriteUnreported, servedProvider, servedModelId: `anthropic/model-${round}-${index}` } as InferenceCallEvidence,
      { ...haikuWriteUnreported, servedProvider, outputTokens: undefined } as InferenceCallEvidence
    ]));
    const combined = addInferenceCharges(addInferenceCharges(batch(1), batch(2)), batch(3));
    expect(inferenceChargesFault(combined)).toBeUndefined();
    const keys = combined.byok!.keys;
    expect(keys.map(key => key.provider)).toEqual(['Anthropic', 'Google', 'Mistral', 'OpenAI', undefined]);
    const callsOf = (key: (typeof keys)[number]) => key.reportedCalls + key.unknownCalls + key.unpriced.reduce((sum, group) => sum + group.calls, 0);
    // Calls: 6 providers × 3 calls × 3 batches, every one still counted; reported money, every cent of it.
    expect(combined.calls).toBe(54);
    expect(keys.reduce((sum, key) => sum + callsOf(key), 0)).toBe(54);
    expect(keys.reduce((sum, key) => sum + key.reportedUsd, 0)).toBeCloseTo(3 * 0.021, 9);
    expect(keys.reduce((sum, key) => sum + key.unpriced.length, 0)).toBe(INFERENCE_CHARGE_LIMITS.unpricedGroups);
    // A named key keeps only its own provider's calls: 3 batches × 3 calls, its reported money its own.
    expect(keys.slice(0, 4).map(callsOf)).toEqual([9, 9, 9, 9]);
    expect(keys[0].reportedUsd).toBeCloseTo(3 * 0.001, 9);
    expect(keys[3].reportedUsd).toBeCloseTo(3 * 0.004, 9);
    // The two providers past the bound share the neutral key, and nothing of theirs reached a named one.
    expect(callsOf(keys[4])).toBe(18);
    expect(keys[4].reportedUsd).toBeCloseTo(3 * (0.005 + 0.006), 9);
  });

  it('adds groups by model and lifetime, and counts groups past the bound as unknown', () => {
    const calls = Array.from({ length: INFERENCE_CHARGE_LIMITS.unpricedGroups + 2 }, (_, index) =>
      ({ ...haikuWriteUnreported, servedModelId: `anthropic/model-${index}` }) as InferenceCallEvidence);
    const summary = summarizeInferenceCharges([...calls, haikuWriteUnreported as InferenceCallEvidence, haikuWriteUnreported as InferenceCallEvidence]);
    expect(summary.byok!.keys[0].unpriced).toHaveLength(INFERENCE_CHARGE_LIMITS.unpricedGroups);
    expect(summary.byok!.keys[0].unknownCalls).toBe(4);
    expect(inferenceChargesFault(summary)).toBeUndefined();
  });

  it('keeps each provider’s amount apart, and a two-provider summary reads back what each key was billed', () => {
    const summary = summarizeInferenceCharges([haikuWrite(), haikuWrite({ upstreamCostUsd: 0.002, servedProvider: 'OpenAI' }), haikuWrite()]);
    const stored = JSON.parse(JSON.stringify(summary));
    expect(inferenceChargesFault(stored)).toBeUndefined();
    expect(stored.byok.keys.map((key: { provider: string; reportedUsd: number; reportedCalls: number }) =>
      [key.provider, key.reportedUsd, key.reportedCalls])).toEqual([['Anthropic', 0.0110685, 2], ['OpenAI', 0.002, 1]]);
    expect(describeInferenceCharges(stored, rates).text)
      .toBe('$0.0131: $0.0111 billed to your Anthropic key; $0.002 billed to your OpenAI key');
  });

  it('keeps at most the bound of named keys; the rest join one neutral key that names no provider', () => {
    const names = ['Anthropic', 'OpenAI', 'Google', 'Mistral', 'xAI'];
    const summary = summarizeInferenceCharges(names.map(servedProvider => haikuWrite({ servedProvider })));
    expect(summary.byok!.keys.map(key => key.provider)).toEqual(['Anthropic', 'Google', 'Mistral', 'OpenAI', undefined]);
    expect(inferenceChargesFault(summary)).toBeUndefined();
    expect(describeInferenceCharges(summary, rates).text).toContain('$0.0055 billed to your other provider keys');
    expect(describeInferenceCharges(summarizeInferenceCharges([haikuWrite({ servedProvider: undefined })]), rates).text)
      .toBe('$0.0055, billed to your provider key');
  });

  it('checks each call’s counts before grouping, so a sum never makes a malformed call look sound', () => {
    const malformed = { ...haikuWriteUnreported, cachedPromptTokens: 4000, cacheWriteTokens: 4401 } as InferenceCallEvidence;
    const summary = summarizeInferenceCharges([haikuWriteUnreported as InferenceCallEvidence, malformed]);
    expect(summary.byok!.keys[0]).toMatchObject({ unknownCalls: 1, unpriced: [expect.objectContaining({ calls: 1 })] });
    expect(describeInferenceCharges(summary, rates)).toMatchObject({ complete: false, unavailableCalls: 1 });
  });

  it.each([
    ['extra key', (s: InferenceCharges) => ({ ...s, note: 1 })],
    ['negative OpenRouter sum', (s: InferenceCharges) => ({ ...s, openRouter: { usd: -1, unknownCalls: 0 } })],
    ['unsorted keys', (s: InferenceCharges) => ({ ...s, byok: { keys: [...s.byok!.keys].reverse() } })],
    ['two neutral keys', (s: InferenceCharges) => ({ ...s, byok: { keys: [
      { ...s.byok!.keys[0], provider: undefined }, { ...s.byok!.keys[1], provider: undefined }] } })],
    ['more BYOK calls than calls', (s: InferenceCharges) => ({ ...s, byok: { keys: [{ ...s.byok!.keys[0], unknownCalls: 9 }, s.byok!.keys[1]] } })],
    ['a key with no calls', (s: InferenceCharges) => ({ ...s, byok: { keys: [s.byok!.keys[0], {
      ...s.byok!.keys[1], reportedCalls: 0 }] } })],
    ['a lifetime with no writes', (s: InferenceCharges) => ({ ...s, byok: { keys: [
      { ...s.byok!.keys[0], unpriced: [{ ...s.byok!.keys[0].unpriced[0], cacheWriteTokens: 0 }] }, s.byok!.keys[1]] } })]
  ])('refuses a stored summary with %s', (_label, mutate) => {
    const summary = summarizeInferenceCharges([haikuWriteUnreported as InferenceCallEvidence, haikuWrite({ servedProvider: 'OpenAI' })]);
    expect(inferenceChargesFault(summary)).toBeUndefined();
    expect(inferenceChargesFault(mutate(summary))).toBeDefined();
  });
});
