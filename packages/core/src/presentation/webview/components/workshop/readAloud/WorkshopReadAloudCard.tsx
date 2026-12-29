import * as React from 'react';
import type { ReadAloudRefusal, WorkshopReadAloudCard as Card, WorkshopTurn } from '@messages';
import { READ_ALOUD_KEEPS } from '@shared/constants/readAloud';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { formatApproximateUsd } from '@shared/utils/approximateUsd';
import type { WorkshopReadAloudControls } from '@hooks/domain/workshop/useWorkshopReadAloud';
import { useWorkshopPaidEstimate } from '@components/workshop/WorkshopPaidRunActions';
import { spokenPrice } from '@components/metrics/cadence/CadenceListenPanel';
import { ReadAloudDirectionControls } from '@components/shared/readAloud/ReadAloudDirectionControls';
import { ReadAloudEndedEarly, ReadAloudVoiceField } from '@components/shared/readAloud/ReadAloudParts';
import { ReadAloudPlayer, type ReadAloudPlayerHandle } from '@components/shared/readAloud/ReadAloudPlayer';
import {
  aboutLength, audioFacts, keptOn, READ_ALOUD_FAILURES, READ_ALOUD_NOT_DELETED, READ_ALOUD_UNPLAYABLE, stoppedWords, wasCharged
} from '@components/shared/readAloud/readAloudWords';

const number = (value: number): string => value.toLocaleString('en-US');
const plural = (count: number, noun: string): string => `${number(count)} ${noun}${count === 1 ? '' : 's'}`;

function whatWords({ place }: Card): string {
  if (place.kind === 'file') { return place.path.split('/').pop()!; }
  return place.start === undefined ? 'the excerpt' : 'a passage from the excerpt';
}

function refusalWords(refusal: ReadAloudRefusal): string {
  switch (refusal.reason) {
    case 'noKey': return 'Add an OpenRouter key in Settings to hear this.';
    case 'keyChanging': return 'Your API key just changed, and not everything uses the new one yet. Check again in a moment.';
    case 'noList': return 'The list of voice models couldn’t be loaded from OpenRouter, so this can’t be read aloud yet.';
    case 'modelGone': return 'The chosen voice model isn’t in OpenRouter’s list now. Choose another in Settings.';
    case 'noRoute': return `No working route to ${refusal.modelName} could be found at OpenRouter right now. Choose another in Settings, or check again in a moment.`;
    case 'voiceGone': return `${refusal.modelName} doesn’t list the chosen voice now. Choose another.`;
    case 'tooLong': return `This passage is about ${number(refusal.words)} words. Read aloud reads up to about ${number(PROMPT_BUDGETS.readAloud.passageWords)}.`;
    case 'modelLimit': return `The chosen voice model reads up to ${number(refusal.limit)} characters at a time. This passage is ${number(refusal.characters)}. Choose another in Settings.`;
    default: return 'There is nothing to read aloud here now.';
  }
}

/** A passage a persona asked the writer to hear: the price, one press, then the player (ADR 2026-12-29 D9). */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
export function WorkshopReadAloudCard({ turn, controls }: { turn: WorkshopTurn; controls: WorkshopReadAloudControls }): React.ReactElement | null {
  const { id, readAloudCard: card } = turn;
  const state = controls.cards.get(id) ?? {};
  const { estimate, ending, again, trouble, message, arrivals = 0 } = state;
  const audio = card?.audio;
  const gone = !!audio && state.gone === audio.audioId;
  const shown = estimate ?? state.last;
  const player = React.useRef<ReadAloudPlayerHandle>(null);
  const generate = React.useRef<HTMLButtonElement>(null);
  const section = React.useRef<HTMLElement>(null);
  const outcome = React.useRef<HTMLDivElement>(null);
  const position = React.useRef<{ audioId: string; at: number }>();
  const reasonId = React.useId();
  const running = !!card?.running || state.action === 'run';
  const showForm = !!card && !card.cancelled && !running && (!audio || gone || !!again || !!ending);
  const unpriced = showForm && !estimate && !state.action && !state.changed && message === undefined;
  useWorkshopPaidEstimate(id, unpriced && !controls.locked, controls.estimate);

  const { checkAudio } = controls;
  const audioId = audio?.audioId;
  React.useEffect(() => { if (audioId) { checkAudio(id, audioId); } }, [audioId, checkAudio, id]);

  // Focus goes to Play when audio arrives, and to Generate when a run or a delete leaves the form.
  const seen = React.useRef({ arrivals, running, audioId, ending });
  React.useLayoutEffect(() => {
    const before = seen.current;
    const focused = document.activeElement;
    if (!focused || focused === document.body || section.current?.contains(focused)) {
      if (before.arrivals !== arrivals && audioId) { player.current?.focus(); }
      else if ((before.running && !running) || (before.audioId && !audioId)) { generate.current?.focus(); }
      if (before.arrivals === arrivals && (before.running !== running || (ending && ending !== before.ending))) { outcome.current?.scrollIntoView?.({ block: 'nearest' }); }
    }
    seen.current = { arrivals, running, audioId, ending };
  }, [arrivals, audioId, ending, running]);

  if (!card) { return null; }
  const persona = turn.personaLabel ?? 'the persona';
  const title = <strong className="pm-ra-title">Read aloud: {whatWords(card)}, {plural(card.sentences, 'sentence')}</strong>;
  if (card.cancelled) {
    return <section className="pm-ws-read-aloud" aria-label={`Read aloud ${persona} asked for`}>{title}<p role="status">Cancelled.</p></section>;
  }

  const refused = estimate?.status === 'refused' ? estimate : undefined;
  const priced = estimate?.status === 'ready' ? estimate : undefined;
  const pricing = showForm && !estimate && !state.changed && message === undefined;
  const reason = state.changed ? `The passage this would read has changed since ${persona} asked. Ask again to hear it as it stands.`
    : refused ? refusalWords(refused) : message ?? (pricing ? 'Working out the price…' : controls.voices.sampling !== undefined ? 'Wait for the voice sample.'
      : controls.locked ? 'Wait for the room to be ready.' : '');
  const runId = card.running?.requestId ?? (state.action === 'run' ? state.requestId : undefined);
  const phase = state.phase ?? card.running?.phase;
  const doing = state.stopping ? 'Stopping…' : phase === 'stresses' ? 'Finding the stresses…' : 'Generating audio…';
  const cost = !priced ? '' : priced.usd === undefined ? `no price is listed for ${priced.unpriced === 'helper' ? 'the helper model' : 'this voice model'}`
    : priced.usd === 0 ? 'free' : formatApproximateUsd(priced.usd);
  const locked = controls.locked || !!state.action;
  const wasRefused = shown?.status === 'refused' ? shown.reason : undefined;
  const remade = gone;

  return <section ref={section} className="pm-ws-read-aloud" aria-label={`Read aloud ${persona} asked for`}>
    {title}
    {audio && gone && <div className="pm-audio-gone" role="status"><b>This audio is no longer available.</b>
      Its file was removed, or it was made on another computer.</div>}
    {audio && !gone && <>
      <ReadAloudPlayer ref={player} key={audio.audioId} label="Read-aloud audio" src={audio.url} seconds={audio.seconds}
        position={position.current?.audioId === audio.audioId ? position.current.at : 0} onPosition={at => { position.current = { audioId: audio.audioId, at }; }}
        onUnplayable={() => checkAudio(id, audio.audioId, true)}>
        <p className="pm-audio-facts">{audioFacts(audio)} · kept {keptOn(card.remote)}</p>
      </ReadAloudPlayer>
      <ReadAloudEndedEarly audio={audio} />
      {!showForm && message !== undefined && <p className="pm-ra-alert" role="alert">{message}</p>}
      {trouble && <p className="pm-ra-alert" role="alert">{trouble === 'not-deleted' ? READ_ALOUD_NOT_DELETED : READ_ALOUD_UNPLAYABLE}</p>}
    </>}
    {showForm && <>
      {shown && !state.changed && <>
        {shown.opening && <blockquote className="pm-ra-passage">{shown.opening}{shown.closing && <>{shown.opening.endsWith('…') ? ' ' : ' … '}{shown.closing}</>}</blockquote>}
        <p>Where: <span className="pm-ra-where">{shown.where}</span> · {plural(card.words, 'word')}</p>
        {wasRefused !== 'noList' && wasRefused !== 'tooLong' && <>
          <ReadAloudVoiceField choice={shown.choice} disabled={controls.locked} onOpen={() => controls.chooseVoice(id)} />
          {shown.choice.voices !== undefined &&
            <ReadAloudDirectionControls direction={shown.choice.direction} voices={controls.voices} locked={controls.locked} />}
        </>}
      </>}
      {priced && <p className="pm-ra-price">{`${plural(priced.calls, 'call')} · ${cost} on ${priced.modelName} · ${aboutLength(priced.seconds)} of audio`}</p>}
      {reason && <p id={reasonId} role={state.changed || refused || message !== undefined ? 'alert' : undefined} className={pricing ? undefined : 'pm-ra-alert'}>{reason}</p>}
      {priced && <>
        <p>The price covers {priced.calls === 2 ? 'both calls: one picks the words to lean on, and one is the audio' : 'the audio'}. {persona} doesn’t hear it, and nothing is sent until you press Generate.</p>
        {!!priced.leftOut && <p>{plural(priced.leftOut, 'word')} of it won’t be read: front matter, code, comments, footnotes and hidden link addresses are left out.</p>}
        {priced.keeps && <p>{READ_ALOUD_KEEPS[priced.keeps]}</p>}
        <p>The audio is kept {keptOn(card.remote)}, outside your project and this session’s file.</p>
      </>}
    </>}
    <div className="pm-ra-actions">
      {running && runId && <button type="button" className="settings-button" aria-disabled={!!state.stopping}
        onClick={() => controls.stop(id, runId)}>Stop</button>}
      {showForm && (priced || pricing) && <button ref={generate} type="button" className="settings-button pm-ra-generate"
        aria-label={priced && !reason ? `${remade ? 'Generate again' : 'Generate'}. ${priced.usd === undefined ? 'No listed price' : priced.usd === 0 ? 'Free' : spokenPrice(priced.usd)}, ${priced.calls === 2 ? 'two calls, the last' : 'one call'} to ${priced.modelName}.` : undefined}
        aria-disabled={!!reason || locked} aria-describedby={reason ? reasonId : undefined}
        onClick={() => { if (!reason && !locked) { controls.generate(id); } }}>{remade ? 'Generate again' : 'Generate'}</button>}
      {showForm && (['noList', 'noRoute', 'noKey', 'keyChanging'].includes(refused?.reason ?? '') || message !== undefined) && <button type="button" className="settings-button" aria-disabled={locked}
        onClick={() => { if (!locked) { controls.estimate(id); } }}>Check again</button>}
      {showForm && !audio && <button type="button" className="settings-button" aria-disabled={controls.locked || state.action === 'cancel'}
        onClick={() => controls.cancel(id)}>Cancel</button>}
      {!running && audio && !gone && <>
        {!showForm && <button type="button" className="settings-button" onClick={() => controls.generateAgain(id)}>Generate again…</button>}
        <button type="button" className="settings-button" aria-disabled={locked} onClick={() => { if (!locked) { controls.deleteAudio(id, audio.audioId); } }}>Delete audio</button>
      </>}
    </div>
    {/* Under the buttons: in a narrow tab, what stands above the choices is out of sight. */}
    <div ref={outcome} className="pm-ra-outcome">
      {showForm && ending?.status === 'failed' && <p className="pm-ra-alert" role="alert">{READ_ALOUD_FAILURES[ending.reason]}</p>}
      {showForm && (ending ? ending.status === 'failed' : state.changed || message !== undefined) && state.endingCost && <p role="status">{wasCharged(state.endingCost)}</p>}
      {showForm && ending?.status === 'price-changed' && <p role="status">The price or your API key changed. Check the price, then press Generate.</p>}
      <div className="pm-ra-status" role="status">{running ? doing : ending?.status === 'stopped' ? stoppedWords(state.endingCost)
        : arrivals && audio && !ending ? <span className="pm-ra-said">Audio ready. {aboutLength(audio.seconds).replace('about ', '')}.</span> : ''}</div>
      {running && <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div>}
    </div>
  </section>;
}
