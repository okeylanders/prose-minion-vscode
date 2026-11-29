import { MODEL_SERVICE_TIERS, type InferenceCallEvidence, type ModelServiceTier } from '@messages';

function amount(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function callUsage(call: InferenceCallEvidence) {
  const prompt = amount(call.promptTokens);
  const reportedCached = amount(call.cachedPromptTokens);
  const cached = reportedCached !== undefined && prompt !== undefined && reportedCached > prompt ? undefined : reportedCached;
  const output = amount(call.outputTokens);
  const reportedReasoning = amount(call.reasoningTokens);
  const reasoning = reportedReasoning !== undefined && output !== undefined && reportedReasoning <= output
    ? reportedReasoning : undefined;
  return {
    purpose: call.purpose,
    tier: call.reportedServiceTier,
    requestedTier: call.calledServiceTier,
    cost: amount(call.billedCostUsd),
    fresh: prompt !== undefined && cached !== undefined ? prompt - cached : undefined,
    cached,
    output,
    reasoning,
    processed: prompt !== undefined && output !== undefined ? prompt + output : undefined
  };
}

type CallUsage = ReturnType<typeof callUsage>;
type Metric = 'cost' | 'fresh' | 'cached' | 'output' | 'reasoning' | 'processed';

/** Every metric has its own completeness requirement. One missing value leaves that total unknown. */
function sumKnown(rows: readonly CallUsage[], metric: Metric): number | undefined {
  let total = 0;
  for (const row of rows) {
    const value = row[metric];
    if (value === undefined) {
      return undefined;
    }
    total += value;
  }
  return amount(total);
}

export function summarizeWorkshopTurnUsage(calls: readonly InferenceCallEvidence[]) {
  const rows = calls.map(callUsage);
  const tiers = new Set(rows.map(row => row.tier));
  const seenTiers: readonly ModelServiceTier[] = MODEL_SERVICE_TIERS.filter(tier => tiers.has(tier));
  return {
    rows,
    tiers: seenTiers,
    tierIncomplete: tiers.has(undefined),
    standardFallback: calls.some(call => call.standardFallback !== undefined),
    cost: sumKnown(rows, 'cost'),
    fresh: sumKnown(rows, 'fresh'),
    cached: sumKnown(rows, 'cached'),
    output: sumKnown(rows, 'output'),
    reasoning: sumKnown(rows, 'reasoning'),
    processed: sumKnown(rows, 'processed')
  };
}
