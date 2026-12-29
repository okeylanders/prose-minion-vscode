import * as React from 'react';
import type { CadenceListenFailure, CadenceListenEstimateRefusal } from '@messages/cadenceListen';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatApproximateUsd, THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import type { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import { ModelSelector } from '../../shared/ModelSelector';
import { CadenceSectionOmissions } from './CadenceSectionOmissions';
import { MODEL_FOLLOW_COPY, modelFollowLabel } from '../../shared/modelFollowing';
import { useOpenedIntoView } from './useOpenedIntoView';

const failures: Record<CadenceListenFailure, string> = {
  provider: 'The reading didn’t come back: the provider returned an error. Nothing is shown, and the call may still be charged.',
  tierFallback: 'The selected service tier was unavailable. Rhythm reading stopped before sending a second request at the Standard rate. The first request may still be charged.',
  unreadable: 'The reading came back in a form Cadence couldn’t read. Nothing is shown. The provider may charge for this call.',
  allInvalid: 'Cadence couldn’t verify any report sections or findings against the measures. Nothing is shown. The provider may charge for this call.',
  keyChanged: 'The API key changed while the reading was running. Nothing is shown.',
  reasoningCutoff: 'The model reached its output limit while reasoning and returned no report. You can change the Cadence model before starting another reading. The provider may charge for this call.',
  cutoffEmpty: 'The reply was cut off before a complete section or finding was returned. The provider may charge for this call.',
  expired: 'This measurement is unavailable. Measure again.'
};
export const stoppedMessage = 'Stopped. Nothing was read. The call may still be charged.';
function planReason(reason: CadenceListenEstimateRefusal, words: number): string {
  switch (reason) {
    case 'modelLimit': return 'This model has too little room for the passage and its reading. Choose another model or measure a shorter passage.';
    case 'noKey': return 'Add an OpenRouter key in Settings to use Rhythm reading.';
    case 'tooLong': return `Rhythm reading takes a passage of up to about ${PROMPT_BUDGETS.cadence.listen.passageWords.toLocaleString('en-US')} words. This one is about ${words.toLocaleString('en-US')}. Measured covers the whole passage. Select a shorter passage for a reading.`;
    case 'expired': return failures.expired;
    case 'pronunciationsChanged': return 'The project pronunciations changed. Measure again to use the current list.';
    case 'unavailable': return 'Cadence could not price this reading. Measure again to try again.';
  }
}
export function spokenPrice(usd: number) {
  const cents = Math.round(usd * 100);
  if (usd < 0.005) { return 'Less than one cent'; }
  return usd < 1 ? `About ${cents} ${cents === 1 ? 'cent' : 'cents'}` : `About ${usd.toFixed(2)} dollars`;
}

export const CadenceListenPanel = ({ cadence, models, measuredSourceLabel, pressedOpen }: {
  cadence: UseCadenceReturn; models: UseModelsSettingsReturn; measuredSourceLabel: string | undefined; pressedOpen: React.MutableRefObject<boolean>;
}) => {
  const { measurement, listenPlan, listenRun } = cadence;
  // A failed, stopped or repriced request describes the measurement it was sent for, not a later one.
  const listenResult = cadence.listenResult?.snapshotId === measurement?.id ? cadence.listenResult : undefined;
  const priceChanged = listenResult?.status === 'priceChanged';
  const panel = React.useRef<HTMLElement>(null);
  useOpenedIntoView(panel, pressedOpen, !measurement || listenPlan.status === 'ready' || listenPlan.status === 'refused');
  const reasonId = React.useId();
  const sourceId = React.useId();
  const running = listenRun !== 'idle';
  const follows = models.followingModelScopes.includes('cadence');
  const followedModel = models.modelSelections.assistant;
  const followedLabel = models.modelOptions.find(option => option.id === followedModel)?.label ?? followedModel;
  const picker = <ModelSelector scope="cadence" label="Cadence model (Rhythm reading)" options={models.modelOptions} value={models.modelSelections.cadence}
      onChange={models.setModelSelection} onOpenBrowser={() => models.requestModelData(true)} disabled={running}
      trigger={follows && followedLabel ? { modelLabel: followedLabel } : undefined}
      helperText={follows ? 'Following the Workshop model.' : undefined}
      follow={{ label: modelFollowLabel('cadence', models.modelSelections.assistant, models.modelOptions),
        description: MODEL_FOLLOW_COPY.cadence.description, following: follows, onFollow: () => models.followModelSelection('cadence') }} />;
  if (!measurement || cadence.measuring) {
    return <section ref={panel} className="pm-cad-listen pm-cad-estimate-panel" aria-label="Rhythm reading">
      {picker}
      <p className="pm-cad-hint">{cadence.measuring ? 'Measuring the passage…' : 'Measure a passage first to see the price.'}</p>
    </section>;
  }
  const pricing = listenPlan.status === 'pricing' || listenPlan.status === 'idle';
  const estimate = listenPlan.status === 'ready' ? listenPlan : undefined;
  const { words } = measurement.source;
  const sentences = measurement.sentences.length;
  const reason = running ? (listenRun === 'stopping' ? 'Stopping…' : 'Reading the rhythm…') :
    listenPlan.status === 'refused' ? planReason(listenPlan.reason, words) : cadence.writingPronunciation ? 'Saving the project pronunciation list…' : pricing ? 'Pricing…' : '';
  const descriptionIds = [reason && reasonId, estimate && !running && sourceId].filter(Boolean).join(' ') || undefined;
  const modelLabel = models.modelOptions.find(option => option.id === estimate?.model)?.label ?? estimate?.model;
  const label = 'Start reading';
  const namedPrice = estimate?.usd === undefined ? 'No listed price' : spokenPrice(estimate.usd);
  const spoken = estimate && !running ? `${label}. ${namedPrice}, one call to ${modelLabel}.` : label;
  return <section ref={panel} className="pm-cad-listen pm-cad-estimate-panel" aria-label="Rhythm reading">
    <p className="pm-cad-hint">A model reads how the rhythm carries the story and links its findings to the measured sentences.</p>
    {picker}
    {running ? <div className="pm-ps-progress"><div id={reasonId} className="pm-ps-progress-line">{reason}</div>
      <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div></div> : <>
      {listenResult?.status === 'failed' && <p className="pm-ps-refusal pm-cad-alert" role="alert">{failures[listenResult.reason]}</p>}
      {listenResult?.status === 'failed' && listenResult.reason === 'allInvalid' &&
        <CadenceSectionOmissions total={listenResult.droppedSections} omissions={listenResult.sectionOmissions} />}
      {listenResult?.status === 'stopped' && <p className="pm-ps-refusal">{stoppedMessage}</p>}
      {priceChanged && <p className="pm-ps-refusal">The price changed. Check it, then start the reading.</p>}
      {reason && <p id={reasonId} role={listenPlan.status === 'refused' ? 'alert' : undefined} className={pricing ? 'pm-ps-estimate-line' : 'pm-ps-refusal'}>{reason}</p>}
      {estimate && <div className="pm-ps-estimate"><p className="pm-ps-estimate-line">{estimate.usd === undefined ? 'No price is listed for this model.' : `${formatApproximateUsd(estimate.usd)} · 1 call`}</p>
        {estimate.estimatedOutputTokens !== undefined && <p className="pm-ps-meta">Estimated output: about {estimate.estimatedOutputTokens.toLocaleString('en-US')} tokens, including typical thinking. {THINKING_PRICE_NOTE}</p>}
        <p className="pm-ps-meta" id={sourceId}><span>Sends the passage and its measures: {sentences.toLocaleString('en-US')} {sentences === 1 ? 'sentence' : 'sentences'}, {words.toLocaleString('en-US')} {words === 1 ? 'word' : 'words'}.</span><br />
          Measured source: <strong>{measuredSourceLabel}</strong></p></div>}
    </>}
    <div className="pm-ps-actions pm-cad-confirm-actions"><button type="button" className="btn btn-primary"
      aria-label={spoken} aria-disabled={!!reason} aria-describedby={descriptionIds} onClick={() => { if (!reason && estimate) { cadence.startListen(); } }}>{label}</button>
      {running && <button type="button" className="btn btn-secondary" aria-disabled={listenRun === 'stopping'} aria-describedby={listenRun === 'stopping' ? reasonId : undefined}
        onClick={() => { if (listenRun === 'running') { cadence.stopListen(); } }}>Stop</button>}</div>
  </section>;
};
