import * as React from 'react';
import type { CadenceListenFailure, CadenceListenEstimateRefusal } from '@messages/cadenceListen';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatApproximateUsd } from '@shared/utils/approximateUsd';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import type { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import { ModelSelector } from '../../shared/ModelSelector';
import { MODEL_FOLLOW_COPY, modelFollowLabel } from '../../shared/modelFollowing';

const failures: Record<CadenceListenFailure, string> = {
  provider: 'The reading didn’t come back: the provider returned an error. Nothing is shown, and the call may still be charged.',
  tierFallback: 'The selected service tier was unavailable. Listen stopped before sending a second request at the Standard rate. The first request may still be charged.',
  unreadable: 'The reading came back in a form Cadence couldn’t read. Nothing is shown. The call was charged.',
  allInvalid: 'The reading’s claims didn’t match the measures, so none is shown. The call was charged.',
  keyChanged: 'The API key changed while Listen was running. Nothing is shown.',
  cutoffEmpty: 'The reply was cut off before any claim was complete. Nothing is shown. The call was charged.',
  expired: 'This measurement is unavailable. Measure again.'
};
export const stoppedMessage = 'Stopped. Nothing was read. The call may still be charged.';
function planReason(reason: CadenceListenEstimateRefusal, words: number): string {
  switch (reason) {
    case 'noKey': return 'Add an OpenRouter key in Settings to use Listen.';
    case 'tooLong': return `Listen reads a passage of up to about ${PROMPT_BUDGETS.cadence.listen.passageWords.toLocaleString('en-US')} words. This one is about ${words.toLocaleString('en-US')}. Measured covers the whole passage. Select a shorter passage to hear a reading.`;
    case 'expired': return failures.expired;
    case 'pronunciationsChanged': return 'The project pronunciations changed. Measure again to use the current list.';
    case 'unavailable': return 'Cadence could not price this reading. Measure again to try again.';
  }
}
function spokenPrice(usd: number) {
  const cents = Math.round(usd * 100);
  if (usd < 0.005) { return 'Less than one cent'; }
  return usd < 1 ? `About ${cents} ${cents === 1 ? 'cent' : 'cents'}` : `About ${usd.toFixed(2)} dollars`;
}

export const CadenceListenPanel = ({ cadence, models, measuredSourceLabel }: {
  cadence: UseCadenceReturn; models: UseModelsSettingsReturn; measuredSourceLabel: string | undefined;
}) => {
  const { measurement, listenPlan, listenRun, listenResult, priceChanged } = cadence;
  const reasonId = React.useId();
  const sourceId = React.useId();
  if (!measurement || cadence.measuring) {
    return <section className="pm-cad-listen pm-cad-estimate-panel" aria-label="Listen">
      <p className="pm-cad-hint">{cadence.measuring ? 'Measuring the passage…' : 'Measure a passage first to see the price.'}</p>
    </section>;
  }
  const running = listenRun !== 'idle';
  const pricing = listenPlan.status === 'pricing' || listenPlan.status === 'idle';
  const estimate = listenPlan.status === 'ready' ? listenPlan : undefined;
  const { words } = measurement.source;
  const sentences = measurement.sentences.length;
  const reason = running ? (listenRun === 'stopping' ? 'Stopping…' : 'Listening…') :
    listenPlan.status === 'refused' ? planReason(listenPlan.reason, words) : cadence.writingPronunciation ? 'Saving the project pronunciation list…' : pricing ? 'Pricing…' : '';
  const descriptionIds = [reason && reasonId, estimate && !running && sourceId].filter(Boolean).join(' ') || undefined;
  const modelLabel = models.modelOptions.find(option => option.id === estimate?.model)?.label ?? estimate?.model;
  const label = 'Start reading';
  const namedPrice = estimate?.usd === undefined ? 'No listed price' : spokenPrice(estimate.usd);
  const spoken = estimate && !running ? `${label}. ${namedPrice}, one call to ${modelLabel}.` : label;
  const retry = listenResult?.status === 'failed' || listenResult?.status === 'stopped';
  const finishedHere = listenResult?.snapshotId === measurement.id && (listenResult.status === 'read' || retry);
  const passageTooLong = listenPlan.status === 'refused' && listenPlan.reason === 'tooLong';
  const showModel = !finishedHere && !passageTooLong;
  const follows = models.followingModelScopes.includes('cadence');
  const followedModel = models.modelSelections.assistant;
  const followedLabel = models.modelOptions.find(option => option.id === followedModel)?.label ?? followedModel;
  return <section className="pm-cad-listen pm-cad-estimate-panel" aria-label="Listen">
    <p className="pm-cad-hint">A model reads how the rhythm carries the story and links its findings to the measured sentences.</p>
    {showModel && <ModelSelector scope="cadence" label="Listen Model" options={models.modelOptions} value={models.modelSelections.cadence}
      onChange={models.setModelSelection} onOpenBrowser={() => models.requestModelData(true)} disabled={running}
      trigger={follows && followedLabel ? { modelLabel: followedLabel } : undefined}
      helperText={follows ? 'Following the Workshop model.' : undefined}
      follow={{ label: modelFollowLabel('cadence', models.modelSelections.assistant, models.modelOptions),
        description: MODEL_FOLLOW_COPY.cadence.description, following: follows, onFollow: () => models.followModelSelection('cadence') }} />}
    {running ? <div className="pm-ps-progress"><div id={reasonId} className="pm-ps-progress-line">{reason}</div>
      <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div></div> : <>
      {listenResult?.status === 'failed' && <p className="pm-ps-refusal pm-cad-alert" role="alert">{failures[listenResult.reason]}</p>}
      {listenResult?.status === 'stopped' && <p className="pm-ps-refusal">{stoppedMessage}</p>}
      {priceChanged && <p className="pm-ps-refusal">The price changed. Check it, then start the reading.</p>}
      {reason && <p id={reasonId} role={listenPlan.status === 'refused' ? 'alert' : undefined} className={pricing ? 'pm-ps-estimate-line' : 'pm-ps-refusal'}>{reason}</p>}
      {estimate && <div className="pm-ps-estimate"><p className="pm-ps-estimate-line">{estimate.usd === undefined ? 'No price is listed for this model.' : `${formatApproximateUsd(estimate.usd)} · 1 call`}</p>
        {estimate.estimatedOutputTokens !== undefined && <p className="pm-ps-meta">Estimated reply: about {estimate.estimatedOutputTokens.toLocaleString('en-US')} tokens.</p>}
        <p className="pm-ps-meta" id={sourceId}><span>Sends the passage and its measures: {sentences.toLocaleString('en-US')} {sentences === 1 ? 'sentence' : 'sentences'}, {words.toLocaleString('en-US')} {words === 1 ? 'word' : 'words'}.</span><br />
          Measured source: <strong>{measuredSourceLabel}</strong></p></div>}
    </>}
    <div className="pm-ps-actions pm-cad-confirm-actions"><button type="button" className="btn btn-primary"
      aria-label={spoken} aria-disabled={!!reason} aria-describedby={descriptionIds} onClick={() => { if (!reason && estimate) { cadence.startListen(); } }}>{label}</button>
      {running && <button type="button" className="btn btn-secondary" aria-disabled={listenRun === 'stopping'} aria-describedby={listenRun === 'stopping' ? reasonId : undefined}
        onClick={() => { if (listenRun === 'running') { cadence.stopListen(); } }}>Stop</button>}</div>
  </section>;
};
