import * as React from 'react';
import type { ReadAloudAudioView, ReadAloudFailure, ReadAloudRefusal } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { READ_ALOUD_KEEPS } from '@shared/constants/readAloud';
import { speechVoiceName } from '@shared/utils/speechVoiceName';
import { formatApproximateUsd } from '@shared/utils/approximateUsd';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import type { ReadAloudState } from '@hooks/domain/useReadAloud';
import { ReadAloudPlayer, type ReadAloudPlayerHandle } from '../../shared/ReadAloudPlayer';
import { VoiceModelPicker } from '../../shared/voices/VoiceModelBrowser';
import { VoicePickerModal } from '../../shared/voices/VoicePickerModal';
import { ReadAloudDirectionControls } from './ReadAloudDirectionControls';
import { spokenPrice } from './CadenceListenPanel';

const failures: Record<ReadAloudFailure, string> = {
  provider: 'The audio didn’t come back: the provider returned an error. Nothing was kept, and the call may still be charged.',
  notAudio: 'The reply held no audio Cadence could play. Nothing was kept. The provider may charge for this call.',
  noKey: 'OpenRouter didn’t accept the API key, so nothing was read. Check the key in Settings.',
  credit: 'Your OpenRouter account is out of credit, so nothing was read.',
  budget: 'OpenRouter refused the call: the key’s spending limit or a budget is used up. Nothing was read.',
  rateLimited: 'The voice model is busy. Try again in a moment.',
  keyChanged: 'The API key changed while the audio was being generated. Nothing was kept. The call may still be charged.',
  notSaved: 'The audio came back but couldn’t be saved. Nothing was kept. The provider may charge for this call.'
};
const STOPPED = 'Stopped. No audio was kept. The call may still be charged in full.';
/** "cost $0.0980" after a call that kept nothing. */
const wasCharged = (cost: string): string => cost.startsWith('cost $') ? `It ${cost}.` : `${cost[0].toUpperCase()}${cost.slice(1)}.`;
const followed: Record<NonNullable<ReadAloudAudioView['rhythm']>, string> = { measured: 'measured rhythm', report: 'rhythm and report', pauses: 'pauses only' };
const number = (value: number): string => value.toLocaleString('en-US');

function refusalWords(refusal: ReadAloudRefusal): string {
  switch (refusal.reason) {
    case 'noKey': return 'Add an OpenRouter key in Settings to use Read aloud.';
    case 'keyChanging': return 'Your API key just changed, and not everything uses the new one yet. Check again in a moment.';
    case 'noList': return 'The list of voice models couldn’t be loaded from OpenRouter, so there is nothing to read with yet. Measure, Rhythm reading and Scansion Report work as they did.';
    case 'modelGone': return 'The chosen voice model isn’t in OpenRouter’s list now. Choose another.';
    case 'noRoute': return `No working route to ${refusal.modelName} could be found at OpenRouter right now. Choose another voice model, or check again in a moment.`;
    case 'voiceGone': return `${refusal.modelName} doesn’t list the chosen voice now. Choose another.`;
    case 'nothingToRead': return 'There are no words to read aloud in this passage.';
    case 'expired': return 'This measurement is unavailable. Measure again.';
    case 'tooLong': return `Read aloud reads a passage of up to about ${number(PROMPT_BUDGETS.readAloud.passageWords)} words. This one is about ${number(refusal.words)}. Measured covers the whole passage. Select a shorter passage to hear it.`;
    case 'modelLimit': return `This voice model reads up to ${number(refusal.limit)} characters at a time. This passage is ${number(refusal.characters)}. Choose another voice model, or select a shorter passage.`;
  }
}

/** "about 18 seconds", "about 8 minutes". */
export function aboutLength(seconds: number): string {
  if (seconds < 90) { const whole = Math.max(1, Math.round(seconds)); return `about ${whole} ${whole === 1 ? 'second' : 'seconds'}`; }
  return `about ${Math.round(seconds / 60)} minutes`;
}

/** What the tool's one live region says about audio, or nothing. Failures are alerts of their own. */
export function readAloudAnnouncement({ run, phase, arrivals, audio, ending, endingCost }: ReadAloudState): string {
  if (run !== 'idle') { return run === 'stopping' ? 'Stopping.' : phase === 'stresses' ? 'Finding the stresses.' : 'Generating audio.'; }
  if (ending?.status === 'stopped') { return endingCost ? `Stopped. ${wasCharged(endingCost)}` : STOPPED; }
  if (ending?.status === 'priceChanged') { return 'The price or your API key changed. Check the price, then generate the audio.'; }
  return arrivals && audio && !ending ? `Audio ready. ${aboutLength(audio.seconds).replace('about ', '')}.` : '';
}

const keptOn = (remote: boolean | undefined): string => remote ? 'on the remote machine' : 'on this computer';

/** Read aloud in the Cadence tool (ADR 2026-12-29): the price, one press, then the player. */
export const ReadAloudPanel = ({ cadence, measuredSourceLabel, pressedOpen }: {
  cadence: UseCadenceReturn;
  measuredSourceLabel: string | undefined;
  /** Set by the press that opened the panel, and cleared once what it opened is in view. */
  pressedOpen: React.MutableRefObject<boolean>;
}) => {
  const { measurement, readAloud } = cadence;
  const { estimate, run, phase, ending, audio, audioGone, checkAudio, arrivals } = readAloud;
  const player = React.useRef<ReadAloudPlayerHandle>(null);
  const generate = React.useRef<HTMLButtonElement>(null);
  const panel = React.useRef<HTMLElement>(null);
  const outcome = React.useRef<HTMLDivElement>(null);
  const voiceId = React.useId();
  const reasonId = React.useId();
  const sourceId = React.useId();
  const [choosing, setChoosing] = React.useState<'model' | 'voice'>();
  const running = run !== 'idle';

  // On opening, find out whether the file is still there.
  React.useEffect(() => { checkAudio(); }, [checkAudio, audio?.audioId]);
  const seen = React.useRef(arrivals);
  const hadAudio = React.useRef(!!audio);
  const wasRunning = React.useRef(running);
  const hadEnding = React.useRef(ending);
  React.useLayoutEffect(() => {
    const within = !document.activeElement || document.activeElement === document.body || !!panel.current?.contains(document.activeElement);
    if (seen.current !== arrivals) { if (within) { player.current?.focus(); } }
    else if (within && ((hadAudio.current && !audio) || (wasRunning.current && !running))) { generate.current?.focus(); }
    if (within && (running !== wasRunning.current || (ending && ending !== hadEnding.current))) { outcome.current?.scrollIntoView?.({ block: 'nearest' }); }
    hadEnding.current = ending;
    seen.current = arrivals;
    hadAudio.current = !!audio;
    wasRunning.current = running;
  }, [arrivals, audio, ending, running]);

  // In a sidebar the panel opens below what can be seen. It comes into view on the press, and once more when the price has made it taller.
  const filled = !measurement || (!!audio && !audioGone) || estimate.status === 'ready' || estimate.status === 'refused';
  React.useLayoutEffect(() => {
    if (!pressedOpen.current) { return; }
    pressedOpen.current = !filled;
    panel.current?.scrollIntoView?.({ block: 'nearest' });
  }, [filled, pressedOpen]);

  const hint = <p className="pm-cad-hint">A voice model reads the measured passage aloud.
    {readAloud.remote !== undefined && ` The audio is kept ${keptOn(readAloud.remote)}, outside your project.`}</p>;
  const showPlayer = !!audio && !audioGone;
  const showForm = !audio || audioGone || readAloud.again || running || !!ending;

  const playerPart = showPlayer && audio && <>
    {readAloud.earlierText && <p className="pm-audio-note" role="status">Read from an earlier version of this text</p>}
    <ReadAloudPlayer ref={player} key={audio.audioId} label="Read-aloud audio" src={audio.url} seconds={audio.seconds}
      position={readAloud.position} onPosition={readAloud.setPosition} onUnplayable={() => checkAudio(true)}>
      <p className="pm-audio-facts"><b>{audio.sourceLabel.replace(/ · [\d,]+ words? selected$/, '')}</b><br />
        {speechVoiceName(audio.voice).name} · {audio.modelName}{audio.rhythm ? ` · ${followed[audio.rhythm]}` : ''}{audio.cost.status === 'known' ? ` · ${audio.cost.text}` : audio.cost.status === 'unreported' ? ' · cost not reported' : ''}</p>
    </ReadAloudPlayer>
    {audio.expectedSeconds !== undefined && <p className="pm-audio-note"><b>This may stop before the end.</b> The passage should take {aboutLength(audio.expectedSeconds)}, and this audio is {aboutLength(audio.seconds)}. The voice model may have stopped early.</p>}
    {readAloud.audioTrouble && <p className="pm-ps-refusal pm-cad-alert" role="alert">{readAloud.audioTrouble === 'notDeleted'
      ? 'The audio couldn’t be deleted. Try again.' : 'This audio couldn’t be played here.'}</p>}
    {!running && <div className="pm-ps-actions pm-cad-confirm-actions">
      {!showForm && <button type="button" className="btn btn-secondary" onClick={readAloud.generateAgain}>Generate again…</button>}
      <button type="button" className="btn btn-secondary" onClick={readAloud.deleteAudio}>Delete audio</button></div>}
  </>;

  if (!measurement || cadence.measuring) {
    return <section ref={panel} className="pm-cad-listen pm-cad-estimate-panel" aria-label="Read aloud">
      {playerPart || hint}
      <p className="pm-cad-hint">{cadence.measuring ? 'Measuring the passage…' : 'Measure a passage first to see the price.'}</p>
    </section>;
  }

  const priced = estimate.status === 'ready' ? estimate : undefined;
  const pricing = estimate.status === 'pricing' || estimate.status === 'idle';
  const reason = running ? (run === 'stopping' ? 'Stopping…' : phase === 'stresses' ? 'Finding the stresses…' : 'Generating audio…')
    : estimate.status === 'refused' ? refusalWords(estimate)
      : readAloud.voices.sampling !== undefined ? 'Wait for the voice sample.' : cadence.writingPronunciation ? 'Saving the project pronunciation list…' : pricing ? 'Pricing…' : '';
  const { choice } = readAloud;
  const voice = choice?.voice && speechVoiceName(choice.voice).name;
  const words = measurement.source.words;
  const sentences = measurement.sentences.length;
  const spoken = priced && !running ? `Generate audio. ${priced.usd === undefined ? 'No listed price' : priced.usd === 0 ? 'Free' : spokenPrice(priced.usd)}, ${priced.calls === 2 ? 'two calls, the last' : 'one call'} to ${priced.modelName}.` : 'Generate audio';
  const describedBy = [reason && reasonId, priced && !running && sourceId].filter(Boolean).join(' ') || undefined;

  return <section ref={panel} className="pm-cad-listen pm-cad-estimate-panel" aria-label="Read aloud">
    {audioGone && <div className="pm-audio-gone" role="status"><b>This audio is no longer available.</b>
      It was kept {keptOn(readAloud.remote)} and has been removed. Generate it again to listen.</div>}
    {playerPart}
    {showForm && <>
      {!audio && hint}
      {choice && !(estimate.status === 'refused' && estimate.reason === 'noList') && <>
        <VoiceModelPicker voices={readAloud.voices} name={choice.modelName} disabled={running}
          open={choosing === 'model'} onOpen={open => setChoosing(open ? 'model' : undefined)} />
        {choice.voices !== undefined && <div className="pm-voice-field"><span id={voiceId}>Voice</span>
          {choice.voices === 1 && voice ? <p className="pm-voice-only">{voice}</p>
            : <button type="button" className="pm-voice-pick" aria-haspopup="dialog" aria-label={`Voice. ${voice ?? 'None chosen'}. ${number(choice.voices)} voices`} disabled={running}
              onClick={() => { readAloud.voices.loadVoices(); setChoosing('voice'); }}>
              <span>{voice ?? 'Choose a voice'} <small>{number(choice.voices)} voices</small></span><span aria-hidden="true">⌄</span></button>}</div>}
        {choosing === 'voice' && <VoicePickerModal voices={readAloud.voices} onClose={() => setChoosing(undefined)} />}
      </>}
      {!running && reason && <p id={reasonId} role={estimate.status === 'refused' ? 'alert' : undefined}
        className={pricing ? 'pm-ps-estimate-line' : 'pm-ps-refusal'}>{reason}</p>}
      {priced && !running && <div className="pm-ps-estimate">
        <p className="pm-ps-estimate-line">{`${priced.usd === undefined ? `No price is listed for ${priced.unpriced === 'helper' ? 'the helper model' : 'this voice model'}`
          : priced.usd === 0 ? 'Free' : formatApproximateUsd(priced.usd)} · ${priced.calls === 1 ? '1 call' : '2 calls'}`}</p>
        <p className="pm-ps-meta" id={sourceId}>
          <span>{priced.byLength ? `By the length of the audio, on ${priced.modelName}. A slower reading costs more.` : `By the character: ${number(priced.characters)} characters on ${priced.modelName}.`}</span><br />
          {priced.leftOut ? <span>Reads {number(Math.max(0, words - priced.leftOut))} of the {number(words)} measured words, {aboutLength(priced.seconds)} of audio. Front matter, code, comments, footnotes and hidden link addresses aren’t read.</span>
            : <span>Reads the passage as measured: {number(sentences)} {sentences === 1 ? 'sentence' : 'sentences'}, {number(words)} {words === 1 ? 'word' : 'words'}, {aboutLength(priced.seconds)} of audio.</span>}<br />
          {priced.keeps && <><span>{READ_ALOUD_KEEPS[priced.keeps]}</span><br /></>}
          Measured source: <strong>{measuredSourceLabel}</strong></p></div>}
      {choice?.voices !== undefined && <ReadAloudDirectionControls direction={choice.direction} voices={readAloud.voices} locked={running} />}
      <div className="pm-ps-actions pm-cad-confirm-actions">
        <button ref={generate} type="button" className="btn btn-primary" aria-label={spoken} aria-disabled={!!reason} aria-describedby={describedBy}
          onClick={() => { if (!reason && priced) { readAloud.generate(); } }}>Generate audio</button>
        {running && <button type="button" className="btn btn-secondary" aria-disabled={run === 'stopping'}
          onClick={() => { if (run === 'running') { readAloud.stop(); } }}>Stop</button>}
        {estimate.status === 'refused' && (estimate.reason === 'modelLimit' || estimate.reason === 'modelGone' || estimate.reason === 'noRoute') &&
          <button type="button" className="btn btn-secondary" onClick={() => { readAloud.voices.loadModels(); setChoosing('model'); }}>Choose another model</button>}
        {estimate.status === 'refused' && (estimate.reason === 'noList' || estimate.reason === 'keyChanging' || estimate.reason === 'noRoute') &&
          <button type="button" className="btn btn-secondary" onClick={readAloud.checkPrice}>Check again</button>}
      </div>
      {/* Beside the press that caused it: in a sidebar the lines above the choices are out of sight. */}
      <div ref={outcome}>
        {running && <div className="pm-ps-progress"><div id={reasonId} className="pm-ps-progress-line">{reason}</div>
          <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div></div>}
        {ending?.status === 'failed' && <p className="pm-ps-refusal pm-cad-alert" role="alert">{failures[ending.reason]}</p>}
        {ending?.status === 'failed' && readAloud.endingCost && <p className="pm-audio-note" role="status">{wasCharged(readAloud.endingCost)}</p>}
        {ending?.status === 'stopped' && <p className="pm-ps-refusal">{readAloud.endingCost
          ? `Stopped. No audio was kept. ${wasCharged(readAloud.endingCost)}` : STOPPED}</p>}
        {ending?.status === 'priceChanged' && <p className="pm-ps-refusal">The price or your API key changed. Check the price, then generate the audio.</p>}
      </div>
    </>}
  </section>;
};
