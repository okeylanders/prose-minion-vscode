import * as React from 'react';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { formatUsd } from '@shared/utils/inferenceCost';
import type { WorkshopTurn, WorkshopDraftEditResult } from '@messages';
import type { WorkshopDraftEditControls } from '@hooks/domain/workshop/useWorkshopDraftEdit';
import { formatApproximateUsd, THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';
import { WorkshopPaidRunActions, useWorkshopPaidEstimate } from '@components/workshop/WorkshopPaidRunActions';

const categoryLabel = (id: string) => id === 'cliche' ? 'Cliché' : id.charAt(0).toUpperCase() + id.slice(1);
const plural = (count: number, noun: string) => `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

/** The run's cost (#88): the host's words from its charges, else its OpenRouter figure as before. */
function spent({ cost, costUsd }: WorkshopDraftEditResult): string {
  // A run with a call on the writer's key reads the host's words (#88); one without reads as D6 did.
  if (cost?.byok) {
    return `${cost.text}.`;
  }
  return costUsd === undefined ? `${INFERENCE_COST_WORDS.costUnavailable}.` : `${formatUsd(costUsd)} spent`;
}

function receipt(result: WorkshopDraftEditResult, persona: string) {
  const cost = spent(result);
  if (result.kind !== 'completed') {
    const message = result.kind === 'cancelled' ? 'Cancelled. No flags changed.'
      : result.kind === 'closed' ? 'The editor closed before the run finished. No flags were shown.' : 'The run could not finish.';
    return <div className="pm-de-warning">{message} {cost}</div>;
  }
  const counts = Object.entries(result.byCategory).map(([key, value]) => `${value} ${key.replace(/-/g, ' ')}`).join(' · ');
  return <>
    <div className="pm-de-row"><strong className="pm-de-success">{plural(result.flagged, 'flag')} in Problems</strong>
      <span className="pm-de-end">{cost}</span></div>
    {counts && <div>{counts}</div>}
    <div className="pm-de-muted">
      {result.dropped > 0 && `${plural(result.dropped, 'flag')} could not be placed. `}
      {result.rejected > 0 && (result.rejected === 1 ? '1 unreadable reply. ' : `${result.rejected} unreadable replies. `)}
      {result.interrupted && 'The run was interrupted. '}
      Your text is unchanged.
    </div>
    <div className="pm-de-muted pm-de-foot">{result.deliveredWith ? `${persona} received the file, pass and counts. `
      : `Your next message to ${persona} will include the file, pass and counts. `}{persona} can read the flags with <code>problems.read</code>.</div>
  </>;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
export function WorkshopDraftEditCard({ turn, controls }: { turn: WorkshopTurn; controls: WorkshopDraftEditControls }) {
  const { id, draftEditRun: card } = turn;
  const state = controls.cards.get(id);
  const pending = !!card && !card.claim && !card.cancelled;
  useWorkshopPaidEstimate(id, pending && !state, controls.estimate);
  const group = React.useId();
  if (!card) {
    return null;
  }
  const title = card.pass === 'proofread' ? 'Proofread and Flag' : 'Craft Flags';
  const result = card.claim?.result;
  const running = card.running;
  const scope = card.claim?.scope ?? state?.scope ?? 'document';
  const lines = card.lines && `Excerpt · Lines ${card.lines.start}–${card.lines.end}`;
  const price = state?.estimate;
  const unavailable = !price && !!state?.message;
  const status = card.cancelled ? 'Cancelled' : running ? running.dispatched ? 'Running' : 'Preparing' : result?.kind === 'completed'
    ? result.interrupted ? 'Partial' : 'Complete'
    : result?.kind === 'cancelled' ? 'Stopped' : result?.kind === 'closed' ? 'Editor closed' : result ? 'Failed'
      : card.claim ? 'Outcome unknown' : unavailable ? 'Unavailable' : state?.repriced ? 'Price changed'
        : state?.action === 'estimate' || !state ? 'Estimating' : controls.locked ? 'Room busy' : 'Awaiting Run';
  const disabled = controls.locked || state?.action === 'run' || state?.action === 'cancel';
  const alternatives = card.pass === 'craft-flags' ? card.categories?.filter(category => !price?.categories?.includes(category)) : undefined;
  const words = price && plural(price.words, 'word');
  return (
    <section className="pm-ws-draft-edit" aria-label={title + ' request'}>
      <div className="pm-de-row">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="M3 15V2c4-3 6 3 10 0v7c-4 3-6-3-10 0" />
        </svg>
        <strong className="pm-de-title">{title}</strong>
        <span className="pm-de-status pm-de-end" role="status">{status}</span>
      </div>
      <div className="pm-de-scope">
        <code>{card.label}</code>
        {pending && lines ? <div role="radiogroup" aria-label="Run scope" className="pm-de-row">
          {(['document', 'selection'] as const).map(choice => (
            <label key={choice}><input type="radio" name={group} checked={scope === choice} disabled={disabled}
              onChange={() => controls.estimate(id, choice)} />{choice === 'document' ? 'Whole file' : lines}</label>
          ))}
        </div> : <span className="pm-de-muted">{scope === 'document' ? 'Whole file' : lines}</span>}
      </div>
      {card.cancelled ? <div>Nothing sent.</div> : running ? <>
        {running.dispatched
          ? <div>{price && `Reading ${words} · ${plural(price.calls, 'request')}. `}You can close Workshop while this runs.</div>
          : <div>Keep Workshop open while the file and price are checked.</div>}
        <progress aria-label={running.dispatched ? 'Run in progress' : 'Preparing the run'} />
        <div className="pm-de-row">
          <WorkshopPaidRunActions onStop={() => controls.stop(id, running.requestId)} stopping={!!state?.stopping} />
          {running.dispatched && <span className="pm-de-muted">Requests already sent may incur charges.</span>}
        </div>
      </> : result ? receipt(result, turn.personaLabel ?? 'the persona')
        : card.claim ? <div className="pm-de-warning">This run may have been charged. It cannot be run again.</div> : <>
          {price?.categories && <div>
            <strong>{price.categories.map(categoryLabel).join(' · ')}</strong>
            {price.excluded > 0 && <div className="pm-de-muted">
              {price.excluded === 1 ? '1 category' : `${price.excluded} categories`} skipped. {alternatives?.map(categoryLabel).join(', ')}
              {price.excluded === 1 ? ' is' : ' are'} off in your settings.
            </div>}
          </div>}
          {price && <div>Reads {words}{scope === 'selection' ? price.reads === 'document'
            ? ` for context and flags only lines ${card.lines?.start}–${card.lines?.end}` : ' from the excerpt' : ''}.
            Flags appear in the editor and Problems. Your text stays unchanged.</div>}
          {state?.message && <div className="pm-de-warning" role="status">{state.message}</div>}
          <div className="pm-de-row pm-de-foot">
            {price && <div><div className="pm-de-muted">{price.model} · {plural(price.calls, 'request')}</div>
              <strong className="pm-de-price">{formatApproximateUsd(price.usd)}</strong> <span className="pm-de-muted">Estimated cost</span>
              <div className="pm-de-muted">{THINKING_PRICE_NOTE}</div></div>}
            <div className="pm-de-row pm-de-end">
              <WorkshopPaidRunActions disabled={disabled} starting={state?.action === 'run'}
                onRun={price ? () => controls.run(id) : undefined} onCancel={() => controls.cancel(id)}
                onEstimate={unavailable ? () => controls.estimate(id, scope) : undefined} />
            </div>
          </div>
          {price && <div className="pm-de-muted">{controls.locked ? 'Wait for the room to be ready.'
            : 'Only Run sends text to the model. Actual cost may vary.'}</div>}
        </>}
    </section>
  );
}
