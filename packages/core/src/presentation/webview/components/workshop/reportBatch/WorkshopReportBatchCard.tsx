import * as React from 'react';
import type {
  WorkshopReportBatchCard as Batch, WorkshopReportBatchCounts, WorkshopReportBatchGap,
  WorkshopReportBatchPrice, WorkshopReportBatchReceipt, WorkshopTurn
} from '@messages';
import { CONTEXT_PATH_GROUP_LABELS } from '@shared/constants/contextPathSuggestionWords';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { formatApproximateUsd, THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';
import { formatUsd } from '@shared/utils/inferenceCost';
import { pricedBatch, type WorkshopReportBatchControls } from '@hooks/domain/workshop/useWorkshopReportBatch';
import { WorkshopPaidRunActions, useWorkshopPaidEstimate } from '@components/workshop/WorkshopPaidRunActions';

const plural = (n: number, noun: string) => `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;
const tools = (ids: Batch['toolIds']) => ids.map(workshopToolLabel).join(' · ');
const gapLabels: Record<WorkshopReportBatchGap, string> = {
  ['save-failed']: 'Save failed', ['too-large']: 'Too large', failed: 'Request failed', stopped: 'Stopped in flight', unsent: 'Unsent'
};

function commonFolder(files: WorkshopReportBatchPrice['files']): string {
  const first = files[0]?.label ?? '';
  const prefix = first.slice(0, first.lastIndexOf('/') + 1);
  return files.every(file => file.label.startsWith(prefix)) ? prefix : '';
}

function scope(card: Batch, price?: WorkshopReportBatchPrice) {
  const files = price?.files ?? [];
  const prefix = commonFolder(files);
  const count = card.receipt?.files ?? files.length;
  const storage = card.receipt?.storage ?? price?.storage;
  return <div className="pm-rb-scope">
    <div className="pm-rb-row">
      <strong>{count > 0 && plural(count, 'file') + ' · '}{plural(card.toolIds.length, 'tool')}</strong>
      {prefix && <code className="pm-rb-end">{prefix}</code>}
    </div>
    {files.length ? <ul aria-label="Files in this estimate" tabIndex={files.length > 4 ? 0 : undefined}>
      {files.map(({ label, tooLarge, unavailable }, i) => <li key={i} className="pm-rb-row">
        <code>{label.slice(prefix.length)}</code>
        {(tooLarge.length > 0 || unavailable.length > 0) && <div className="pm-rb-warn pm-rb-end">
          {!!tooLarge.length && <div>Too large for {tools(tooLarge)}</div>}
          {!!unavailable.length && <div>Unavailable for {tools(unavailable)}</div>}
        </div>}
      </li>)}
    </ul> : <div>{card.scopes.map((item, i) => <div key={i}>
      {item.kind === 'excerpt' ? 'Excerpt file' : item.kind === 'file' ? <code>{item.path}</code>
        : <>{CONTEXT_PATH_GROUP_LABELS[item.group]} {item.match && <code>{item.match.join(', ')}</code>}</>}
    </div>)}</div>}
    <div className="pm-rb-row pm-rb-tools">{tools(card.toolIds)}
      {storage && <span className={storage === 'session' ? 'pm-rb-warn pm-rb-end' : 'pm-rb-muted pm-rb-end'}>
        {storage === 'session' ? 'Session only' : 'Project storage'}
      </span>}
    </div>
  </div>;
}

function cost({ knownCostUsd: usd, unknownCosts, byTool, cost: words }: WorkshopReportBatchReceipt) {
  const sent = byTool.reduce((sum, row) => sum + row.dispatched, 0);
  if (!sent) { return 'No requests sent.'; }
  // A receipt with a call on the writer's key reads the host's words (#88): whose key paid, an estimate,
  // or what is unknown. One without reads as D6 did, a reported part beside its unknown calls kept.
  if (words?.byok) { return words.text; }
  if (unknownCosts === sent) { return `Cost unavailable · ${unknownCosts} unknown`; }
  const value = formatUsd(usd);
  return unknownCosts ? `${value} reported · ${unknownCosts} unknown` : value + ' spent';
}

function outcomes(row: WorkshopReportBatchCounts) {
  return [
    row.saved + ' saved', row.saveFailed && row.saveFailed + ' save failed', row.failed && row.failed + ' failed',
    row.tooLarge && row.tooLarge + ' too large', row.stopped && row.stopped + ' stopped in flight',
    row.unsent && row.unsent + ' unsent'
  ].filter(Boolean).join(' · ');
}

function receipt(result: WorkshopReportBatchReceipt, persona: string) {
  const saved = result.byTool.reduce((total, row) => total + row.saved, 0);
  return <>
    <div className="pm-rb-row">
      <strong className={saved ? 'pm-rb-success' : 'pm-rb-warn'}>{plural(saved, 'report')} saved</strong>
      <span className="pm-rb-end">{cost(result)}</span>
    </div>
    <ul aria-label="Results by tool" tabIndex={result.byTool.length > 4 ? 0 : undefined}>{result.byTool.map(row =>
      <li key={row.toolId} className="pm-rb-row">
        <strong>{workshopToolLabel(row.toolId)}</strong><span className="pm-rb-end">{outcomes(row)}</span>
      </li>)}</ul>
    {!!result.gaps.length && <ul className="pm-rb-warn" aria-label="Reports not saved" tabIndex={result.gaps.length > 4 ? 0 : undefined}>
      {result.gaps.map(({ outcome, toolId, label }, i) =>
        <li key={i}>{workshopToolLabel(toolId)} · <code>{label}</code> · {gapLabels[outcome]}</li>)}
    </ul>}
    {saved > 0 && <div className="pm-rb-foot pm-rb-muted">
      {result.storage === 'session' && 'Closing this window clears session reports. '}
      {result.deliveredWith || result.consumed ? `${persona} received a note about the saved reports.`
        : `Your next message to ${persona} will say where to find the saved reports.`} No report text is included.
    </div>}
  </>;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
export function WorkshopReportBatchCard({ turn, controls }: { turn: WorkshopTurn; controls: WorkshopReportBatchControls }) {
  const { id, reportBatch: card } = turn;
  const state = controls.cards.get(id);
  const pending = !!card && !card.running && !card.cancelled && !card.receipt;
  useWorkshopPaidEstimate(id, pending && !state && !controls.locked, controls.estimate);
  if (!card) { return null; }

  const result = card.receipt;
  const price = state?.estimate;
  const priced = pricedBatch(price);
  const progress = card.running && (!state?.progress || card.running.requestId !== state.progress.requestId ||
    card.running.dispatched > state.progress.dispatched || card.running.saved > state.progress.saved) ? card.running : state?.progress;
  const runId = progress?.requestId ?? (state?.action === 'run' ? state.requestId : undefined);
  const estimating = !state || state.action === 'estimate';
  const cancelling = state?.action === 'cancel';
  const unavailable = !estimating && !priced && !cancelling;
  const status = card.cancelled ? 'Cancelled' : result ? result.stopped ? 'Stopped' : result.gaps.length ? 'Partial' : 'Complete'
    : runId ? state?.stopping ? 'Stopping' : progress?.dispatched ? 'Running' : 'Preparing'
      : cancelling ? 'Cancelling' : controls.locked ? 'Room busy' : estimating ? 'Estimating'
        : unavailable ? 'Unavailable' : state.repriced ? 'Price changed' : 'Awaiting Run';
  const warning = result ? result.stopped || result.gaps.length > 0 : !runId && (controls.locked || unavailable || state?.repriced);
  return (
    <section className="pm-ws-report-batch" aria-label="Save a batch of reports">
      <div className="pm-rb-row">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="m1 5 7-3.5L15 5l-7 3.5L1 5Zm0 3 7 3.5L15 8M1 11l7 3.5 7-3.5" />
        </svg>
        <strong className="pm-rb-title">Save a batch of reports</strong>
        <span role="status" className={'pm-rb-status pm-rb-end' + (warning ? ' pm-rb-warn' : result ? ' pm-rb-success' : '')}>{status}</span>
      </div>
      {scope(card, price)}
      {card.cancelled ? <div>Nothing sent.</div> : result ? receipt(result, turn.personaLabel ?? 'the persona') : runId ? <>
        <div role="status">{progress && `${plural(progress.saved, 'report')} saved · ${progress.dispatched} of ${plural(progress.calls, 'request')} sent. `}
          Stop keeps every saved report. Keep Workshop open to finish.</div>
        <progress aria-label="Batch in progress" />
        <div className="pm-rb-row">
          <WorkshopPaidRunActions onStop={() => controls.stop(id, runId)} stopping={!!state?.stopping} />
          <span className="pm-rb-muted">Requests already sent may incur charges.</span>
        </div>
        {state?.message && <div className="pm-rb-warn">{state.message}</div>}
      </> : <>
        <div>One request per tool for each whole file. Reports go to Saved reports. This thread gets a receipt with counts, gaps and reported costs.</div>
        {price?.storage === 'session' && <div className="pm-rb-warn">Closing this window clears these reports.</div>}
        {state?.message && <div role="status" className="pm-rb-warn">{state.message}</div>}
        {state?.repriced && !state.message && <div className="pm-rb-warn">Nothing sent. Review the new estimate before pressing Run again.</div>}
        {unavailable && !state?.message && <div className="pm-rb-warn">
          {price?.calls === 0 ? 'No eligible requests.' : 'A price is unavailable.'} Nothing sent.
        </div>}
        <div className="pm-rb-row pm-rb-foot">
          {price && <div><div className="pm-rb-muted">{price.model} · {plural(price.calls, 'request')}</div>
            {priced && <><strong className="pm-rb-price">{formatApproximateUsd(price.usd)}</strong> <span className="pm-rb-muted">Estimated cost</span>
              <div className="pm-rb-muted">{THINKING_PRICE_NOTE}</div></>}
          </div>}
          <div className="pm-rb-row pm-rb-end">
            <WorkshopPaidRunActions disabled={controls.locked || cancelling}
              onRun={priced ? () => controls.run(id) : undefined} onCancel={() => controls.cancel(id)}
              onEstimate={unavailable ? () => controls.estimate(id) : undefined} />
          </div>
        </div>
        {controls.locked ? <div className="pm-rb-warn">Wait for the room to be ready.</div>
          : priced && <div className="pm-rb-muted">Only Run sends text to the model. Actual cost may vary.</div>}
      </>}
    </section>
  );
}
