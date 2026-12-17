import * as React from 'react';
import type { InferenceCallPurpose, WorkshopTurn } from '@messages';
import { MODEL_SERVICE_TIER_LABEL } from '@components/shared/modelRunCopy';
import { WorkshopFooterStat } from './WorkshopFooterStat';
import { summarizeWorkshopTurnUsage } from './workshopTurnUsageSummary';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { summarizeInferenceCharges } from '@shared/utils/inferenceCharges';
import { describeInferenceCharges, type InferenceCostView } from '@shared/utils/inferenceCost';

const PURPOSES: Readonly<Record<InferenceCallPurpose, string>> = {
  reply: 'Reply',
  capability: 'Capability call',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- Wire purpose.
  'capability-follow-up': 'Capability follow-up',
  correction: 'Correction'
};

/** A cost the host didn't price (no view sent): the one helper, with no rates, so an estimate reads unavailable. */
function costViewOf(turn: Pick<WorkshopTurn, 'inferenceCalls' | 'costView'>): NonNullable<WorkshopTurn['costView']> {
  if (turn.costView) {
    return turn.costView;
  }
  const calls = turn.inferenceCalls ?? [];
  const unpriced = () => undefined;
  return {
    total: describeInferenceCharges(summarizeInferenceCharges(calls), unpriced),
    calls: calls.map(call => describeInferenceCharges(summarizeInferenceCharges([call]), unpriced))
  };
}

/** D6's rule for a call OpenRouter billed: no figure shows as not reported; a BYOK call always says whose key. */
function shownCost(view: InferenceCostView | undefined): string | undefined {
  return view && (view.complete || view.byok) ? view.text : undefined;
}

/** A table cell: the figure, and for a call on the writer's key, who paid beneath it; the whole sentence names it. */
function costCell(view: InferenceCostView | undefined): React.ReactNode {
  if (!shownCost(view) || !view) {
    return unreported;
  }
  return view.byok
    ? <span className="pm-ws-usage-cost" aria-label={view.text}><span aria-hidden="true">{view.figure}<small>{view.payer}</small></span></span>
    : view.figure;
}

function count(value: number | undefined): string {
  return value === undefined ? '—' : value.toLocaleString();
}

const unreported = <><span aria-hidden="true">—</span><span className="pm-ws-visually-hidden">Not reported</span></>;

function unavailableCell<T>(value: T | undefined, format: (value: T) => string): React.ReactNode {
  return value === undefined ? unreported : format(value);
}

type UsageSummary = ReturnType<typeof summarizeWorkshopTurnUsage>;

function usageTable(summary: UsageSummary, cost: NonNullable<WorkshopTurn['costView']>): React.ReactNode {
  return (
    <>
      {summary.processed !== undefined && <p>{count(summary.processed)} tokens processed</p>}
      <div className="pm-ws-usage-table-scroll">
        <table>
          <caption className="pm-ws-visually-hidden">Usage by call</caption>
          <thead>
            <tr>
              <th scope="col">Call</th>
              <th scope="col">Served tier</th>
              <th scope="col">Fresh</th>
              <th scope="col">Cached</th>
              <th scope="col"><abbr title="Output tokens">Out</abbr></th>
              <th scope="col">Cost</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row, index) => (
              <tr key={index}>
                <th scope="row">{index + 1}. {PURPOSES[row.purpose]}</th>
                <td>
                  {row.tier ? MODEL_SERVICE_TIER_LABEL[row.tier] : unreported}
                  {row.requestedTier && row.requestedTier !== row.tier &&
                    <small>Requested {MODEL_SERVICE_TIER_LABEL[row.requestedTier]}</small>}
                </td>
                <td>{unavailableCell(row.fresh, count)}</td>
                <td>{unavailableCell(row.cached, count)}</td>
                <td>
                  {unavailableCell(row.output, count)}
                  {row.reasoning !== undefined && summary.reasoning === undefined && (
                    <small>{count(row.reasoning)} reasoning</small>
                  )}
                </td>
                <td>{costCell(cost.calls[index])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>Total</th>
              <td>{unavailableCell(summary.fresh, count)}</td>
              <td>{unavailableCell(summary.cached, count)}</td>
              <td>{unavailableCell(summary.output, count)}</td>
              <td>{costCell(cost.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {cost.total.byok && <p className="pm-ws-usage-cost-whole">{cost.total.text}</p>}
      <p>
        {summary.reasoning !== undefined && <>Out includes {count(summary.reasoning)} reasoning tokens. </>}
        {INFERENCE_COST_WORDS.explainer}
      </p>
    </>
  );
}

function legacyUsage(usage: NonNullable<WorkshopTurn['usage']>): React.ReactNode {
  const calls = usage.requestCount && usage.requestCount > 1 ? `${count(usage.requestCount)} calls` : undefined;
  return (
    <WorkshopFooterStat floating label={calls ? `Usage details. ${calls}.` : 'Usage details'} className="pm-ws-turn-usage-line"
      description={
        <>
          <p>Reported tokens processed: {count(usage.totalTokens)}.</p>
          {usage.requestCount !== undefined && <p>Reported calls: {count(usage.requestCount)}.</p>}
          {usage.cachedTokens !== undefined && (
            <p>Reported cache reads: {count(usage.cachedTokens)} tokens.
              {usage.cacheWriteTokens !== undefined && <> Reported cache writes: {count(usage.cacheWriteTokens)} tokens.</>}
            </p>
          )}
          <p>Per-call usage and the complete billed total are unavailable for this saved reply.</p>
        </>
      }>
      {calls ?? 'Usage details'}
    </WorkshopFooterStat>
  );
}

interface WorkshopTurnUsageProps {
  turn: Pick<WorkshopTurn, 'usage' | 'inferenceCalls' | 'serviceTiers' | 'costView'>;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopTurnUsage({ turn }: WorkshopTurnUsageProps): React.ReactNode {
  if (!turn.inferenceCalls?.length) {
    return turn.usage ? legacyUsage(turn.usage) : null;
  }

  const summary = summarizeWorkshopTurnUsage(turn.inferenceCalls);
  const fallback = summary.standardFallback || turn.serviceTiers?.standardFallback !== undefined
    || Boolean(turn.serviceTiers?.requested && turn.serviceTiers.requested !== 'standard' && summary.tiers.includes('standard'));
  const showTier = fallback || summary.tiers.some(tier => tier !== 'standard')
    || summary.rows.some(row => row.requestedTier && row.requestedTier !== 'standard');
  const tierLabel = [
    ...summary.tiers.map(tier => MODEL_SERVICE_TIER_LABEL[tier]),
    ...(summary.tierIncomplete ? ['Unknown tier'] : [])
  ].join(' + ');
  const calls = summary.rows.length;
  const cost = costViewOf(turn);
  const costText = shownCost(cost.total);
  const freshText = summary.fresh !== undefined ? `${count(summary.fresh)} fresh prompt tokens` : 'Fresh prompt tokens unavailable';
  const cachedText = summary.cached !== undefined ? `${count(summary.cached)} read from cache` : undefined;

  const label = [
    showTier && tierLabel ? `${tierLabel}.` : undefined,
    costText ? (costText.startsWith(INFERENCE_COST_WORDS.costUnavailable) ? `${costText}.` : `Cost ${costText}.`) : undefined,
    calls > 1 ? `${count(calls)} calls.` : undefined,
    `${freshText}${cachedText ? `, ${cachedText}` : ''}.`
  ].filter(Boolean).join(' ');

  const items: React.ReactNode[] = [];
  if (showTier && tierLabel) {
    items.push(<span key="tier">
      {summary.tiers.map((tier, index) => (
        <React.Fragment key={tier}>
          {index > 0 && ' + '}
          <span className={`pm-ws-usage-${tier === 'standard' && fallback ? 'fallback' : tier}`}>{MODEL_SERVICE_TIER_LABEL[tier]}</span>
        </React.Fragment>
      ))}
      {summary.tierIncomplete && <>{summary.tiers.length > 0 && ' + '}Unknown tier</>}
    </span>);
  }
  if (costText) {
    items.push(<span key="cost">{cost.total.byok ? `${cost.total.figure} · ${cost.total.payer}` : costText}</span>);
  }
  if (calls > 1) {
    items.push(<span key="calls">{count(calls)} calls</span>);
  }
  items.push(<span key="fresh">{summary.fresh !== undefined ? `${count(summary.fresh)} fresh` : 'Fresh unavailable'}</span>);
  if (summary.cached !== undefined) {
    items.push(<span key="cached" className={summary.cached > 0 ? 'pm-ws-usage-cache-hit' : undefined}>{count(summary.cached)} cached</span>);
  }

  return (
    <WorkshopFooterStat floating label={label} className="pm-ws-turn-usage-line" description={usageTable(summary, cost)}>
      {items.map((item, index) => <React.Fragment key={index}>{index > 0 && <span aria-hidden="true">·</span>}{item}</React.Fragment>)}
    </WorkshopFooterStat>
  );
}
