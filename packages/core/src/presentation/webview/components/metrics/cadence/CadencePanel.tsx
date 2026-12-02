import * as React from 'react';
import type { CadencePronunciationTarget, CadenceSourceMode } from '@messages';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import type { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import { CadenceListenPanel, stoppedMessage } from './CadenceListenPanel';
import { CadenceReading } from './CadenceReading';
import { shortId, stressName } from './CadenceSentenceFacts';
import { Icon } from '../../shared/Icon';
import { TabBar } from '../../shared/TabBar';
import { CadenceBeat, CadenceKey, CadenceSentences, type SentenceClaimRef } from './CadenceSentences';
import { CadencePronunciationSheet } from './CadencePronunciationSheet';

const choices = [
  { id: 'selection' as const, label: 'Selection', ariaLabel: 'Read the selection' },
  { id: 'file' as const, label: 'Active File', ariaLabel: 'Read the active file' }
];
const countLabel = (count: number, singular: string) => `${count.toLocaleString('en-US')} ${singular}${count === 1 ? '' : 's'}`;

export const CadencePanel = ({ cadence, modelsSettings, children }: { cadence: UseCadenceReturn; modelsSettings?: UseModelsSettingsReturn; children?: React.ReactNode }) => {
  const { measurement, project, sheet, refusal, actionNotice, focusRequest, requestSource, releaseSource } = cadence;
  const panel = React.useRef<HTMLDivElement>(null);
  const returnEntry = React.useRef<string>();
  const hintId = React.useId();
  React.useEffect(() => {
    requestSource();
    window.addEventListener('focus', requestSource);
    return () => {
      window.removeEventListener('focus', requestSource);
      releaseSource();
    };
  }, [requestSource, releaseSource]);
  React.useLayoutEffect(() => {
    if (!focusRequest || !panel.current) { return; }
    const { target } = focusRequest;
    let control: HTMLElement | undefined | null;
    if (target.kind === 'measure') {
      control = panel.current.querySelector<HTMLElement>('[data-cadence-measure]');
    } else if (target.kind === 'word') {
      control = panel.current.querySelector<HTMLElement>(`[data-cadence-word="${target.sentenceId}/${target.wordOrdinal}"]`);
    } else {
      const edits = Array.from(panel.current.querySelectorAll<HTMLElement>('[data-cadence-entry]'));
      control = edits.find(edit => edit.dataset.cadenceEntry === target.entryId || edit.dataset.word === returnEntry.current)
        ?? panel.current.querySelector<HTMLElement>('.pm-cad-names summary')
        ?? panel.current.querySelector<HTMLElement>('.pm-cad-head button');
    }
    control?.focus();
  }, [focusRequest]);
  const reading = cadence.listenReading;
  let earlierNotice: string | undefined;
  if (cadence.earlierReading) {
    earlierNotice = measurement && reading?.textIdentity !== measurement.textIdentity
      ? 'Read from an earlier version of this text' : 'Read from an earlier measurement of this text';
  }
  const readingActive = !!modelsSettings && (cadence.listenRun === 'running' || cadence.listenRun === 'stopping');
  const [claimFocus, setClaimFocus] = React.useState<number>();
  const claimRefs = React.useMemo(() => {
    const refs = new Map<string, SentenceClaimRef[]>();
    if (reading && !cadence.earlierReading) {
      reading.claims.forEach((claim, index) => {
        for (const id of claim.sentences) {
          const found = refs.get(id) ?? [];
          found.push({ ordinal: index + 1, stance: claim.stance });
          refs.set(id, found);
        }
      });
    }
    return refs;
  }, [reading, cadence.earlierReading]);
  React.useLayoutEffect(() => {
    if (claimFocus !== undefined) {
      panel.current?.querySelector<HTMLButtonElement>(`[data-cadence-claim="${claimFocus}"]`)?.focus();
      setClaimFocus(undefined);
    }
  }, [claimFocus]);
  function sentenceLink(ordinal: number, id: string, focus: boolean) {
    if (cadence.earlierReading) { return; }
    if (focus) { cadence.selectClaim(ordinal); }
    const node = panel.current?.querySelector<HTMLButtonElement>(`[data-cadence-sentence-id="${id}"]`);
    if (focus) { node?.focus({ preventScroll: true }); }
    node?.scrollIntoView?.({ block: 'nearest' });
  }
  const lit = cadence.litClaim;
  const [announcement, setAnnouncement] = React.useState('');
  const previousLit = React.useRef<number>();
  React.useEffect(() => {
    const lastLit = previousLit.current;
    previousLit.current = lit;
    const cited = lit && !cadence.earlierReading ? reading?.claims[lit - 1]?.sentences.map(shortId) : undefined;
    let message = '';
    if (readingActive) { message = cadence.listenRun === 'stopping' ? 'Stopping.' : 'Listening.'; }
    else if (cadence.listenResult?.status === 'failed') { /* The visible alert announces the failure. */ }
    else if (cited?.length) { message = `Claim ${lit}. Showing ${cited.length === 1 ? 'sentence' : 'sentences'} ${cited.join(', ')}.`; }
    else if (earlierNotice) { message = earlierNotice; }
    else if (lastLit) { message = 'Claim cleared.'; }
    else if (cadence.listenResult?.status === 'stopped') { message = stoppedMessage; }
    else if (cadence.priceChanged) { message = 'The price changed. Check it, then Listen.'; }
    else if (reading) {
      message = reading.cutoff ? `The reply was cut off. ${countLabel(reading.completeClaims, 'claim')} read whole.`
        : reading.claims.length ? `Reading complete. ${countLabel(reading.claims.length, 'claim')}.` : 'Reading complete. No claims.';
    }
    setAnnouncement(message);
  }, [lit, reading, readingActive, cadence.listenRun, cadence.earlierReading, earlierNotice, cadence.listenResult, cadence.priceChanged]);
  const openWord = (sentenceId: string, wordOrdinal: number) => cadence.openSheet({ kind: 'word', sentenceId, wordOrdinal });
  const source = refusal ? refusal.source : cadence.preview?.preview;
  const counts = React.useMemo(() => {
    let syllables = 0;
    const unknown = new Map<string, { sentenceId: string; ordinal: number }>();
    for (const sentence of measurement?.sentences ?? []) {
      syllables += sentence.syllables;
      sentence.words.forEach((word, index) => {
        if (word.origin === 'fallback' && !unknown.has(word.spelling)) {
          unknown.set(word.spelling, { sentenceId: sentence.id, ordinal: index + 1 });
        }
      });
    }
    return { syllables, unknown: [...unknown.entries()] };
  }, [measurement]);
  const editSheet = sheet && <CadencePronunciationSheet key={sheet.editId} sheet={sheet} storedCount={project?.storedCount ?? 0}
    busy={cadence.editing} reading={readingActive} onSave={cadence.savePronunciation} onCancel={cadence.closeSheet} />;
  const refreshRequired = actionNotice?.status === 'refreshRequired';
  const initial = !cadence.measuring && !measurement && !refusal && !refreshRequired;
  return <div ref={panel} className="pm-cad-panel" onKeyDown={event => {
    if (event.key === 'Escape') {
      if (sheet) { event.stopPropagation(); cadence.closeSheet(); }
      else if (lit) { event.stopPropagation(); cadence.clearClaim(); }
    }
  }}>
    <div className="input-container">
      <span className="field-label">Read:</span>
      <TabBar<CadenceSourceMode> tabs={choices} activeTab={cadence.choice} onTabChange={cadence.setChoice} ariaLabel="What Cadence reads" />
      {source && <p className="pm-cad-source-line"><b>{source.fileName}</b>{source.label.slice(source.fileName.length)}</p>}
      <div className="pm-ps-actions"><button type="button" data-cadence-measure className="btn btn-primary" aria-disabled={cadence.measuring || cadence.writingPronunciation || readingActive}
        aria-describedby={readingActive ? hintId + '-reading' : cadence.writingPronunciation ? hintId + '-writing' : initial || cadence.measuring ? hintId : undefined}
        onClick={() => { if (!cadence.measuring && !cadence.writingPronunciation && !readingActive) { cadence.measure(); } }}>
        {cadence.measuring ? 'Measuring…' : measurement || refreshRequired ? 'Measure again' : 'Measure'}</button></div>
      {readingActive && <p id={hintId + '-reading'} className="pm-cad-hint">Wait for the reading, or Stop.</p>}
      {initial && <p id={hintId} className="pm-cad-hint">Measuring is instant and free. It never calls a model.</p>}
      {cadence.writingPronunciation && <p id={hintId + '-writing'} className="pm-cad-hint">Saving the project pronunciation list…</p>}
      {refusal && <p className="pm-ps-refusal" role="alert">{refusal.message}</p>}
    </div>
    {cadence.measuring && <div className="pm-ps-progress" role="status"><div id={hintId} className="pm-ps-progress-line">Loading the pronunciation table…</div>
      <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div></div>}
    {initial && <div className="pm-cad-quiet"><b>Nothing measured yet.</b>Select a passage in the editor, then Measure. Cadence shows each sentence’s syllables and stress, and where the rhythm repeats, sags or crowds.</div>}
    {refusal && <div className="pm-cad-quiet"><b>Nothing measured.</b>Nothing was read, and nothing was sent anywhere.</div>}
    {measurement && !refusal && !cadence.measuring && <div className="result-box pm-cad-view">
      <div className="pm-cad-head"><div><h3>{measurement.source.label.replace(/ · [\d,]+ words? selected$/, '')}</h3>
        <p>{countLabel(measurement.sentences.length, 'sentence')} · {countLabel(counts.syllables, 'syllable')} · {countLabel(measurement.source.words, 'word')}</p></div>
        <button type="button" className="icon-button" aria-label="Copy the measures as text" title="Copy the measures as text" onClick={cadence.copy}><Icon name="copy" size={14} /></button></div>
      {counts.unknown.length > 0 && <p className="pm-cad-note">
        {counts.unknown.length === 1 ? '1 word has' : `${countLabel(counts.unknown.length, 'word')} have`} no known stress: <b>{counts.unknown.map(([name]) => name).join(', ')}</b>.{' '}
        {counts.unknown.length === 1 ? 'It is counted, and its beats show as ' : 'They are counted, and their beats show as '}
        <span className="pm-cad-b" aria-label="question marks"><CadenceBeat value="?" /></span>.{' '}
        <button type="button" className="pm-cad-link" onClick={() => openWord(counts.unknown[0][1].sentenceId, counts.unknown[0][1].ordinal)}>Say how it’s stressed</button></p>}
      <CadenceKey overlays={cadence.overlays} onToggle={cadence.toggleOverlay} />
      <CadenceSentences key={measurement.textIdentity} sentences={measurement.sentences} overlays={cadence.overlays} onReveal={cadence.showSentence} onEditWord={openWord}
        claimRefs={claimRefs} litClaim={lit} onClaim={ordinal => { cadence.selectClaim(ordinal); setClaimFocus(ordinal); }}
        renderAfterSentence={id => sheet?.target.kind === 'word' && sheet.target.sentenceId === id ? editSheet : null} />
      {!!project?.entries.length && <details className="pm-cad-names" open><summary>Pronunciations in this project ({project.entries.length})</summary>
        <ul>{project.entries.map(entry => {
          const target: CadencePronunciationTarget = { kind: 'entry', entryId: entry.entryId };
          return <li key={entry.entryId}><span>{entry.word}</span><span className="pm-cad-b" aria-label={[...entry.stress].map(stressName).join(', ')}>
            {[...entry.stress].map((beat, index) => <CadenceBeat key={index} value={beat} />)}</span>
            <button type="button" className="pm-cad-link" data-cadence-entry={entry.entryId} data-word={entry.word} aria-label={`Edit ${entry.word}`}
              onClick={() => { returnEntry.current = entry.word; cadence.openSheet(target); }}>Edit</button>
            <button type="button" className="pm-cad-link" aria-label={`Remove ${entry.word}`} aria-disabled={readingActive}
              aria-describedby={readingActive ? hintId + '-reading' : undefined} onClick={() => {
              if (readingActive) { return; }
              returnEntry.current = entry.word; cadence.removePronunciation(target);
            }}>Remove</button>
            {sheet?.target.kind === 'entry' && sheet.target.entryId === entry.entryId && editSheet}
          </li>;
        })}</ul></details>}
    </div>}
    {actionNotice && <p className={actionNotice.status === 'refused' ? 'pm-ps-refusal' : 'pm-cad-hint'} role={actionNotice.status === 'refused' ? 'alert' : 'status'}>{actionNotice.message}</p>}
    {modelsSettings && measurement && !cadence.measuring && <CadenceListenPanel cadence={cadence} models={modelsSettings} />}
    {modelsSettings && reading && <CadenceReading reading={reading} earlierNotice={earlierNotice}
      modelLabel={modelsSettings.modelOptions.find(model => model.id === reading.model)?.label ?? reading.model}
      filter={cadence.claimFilter} setFilter={cadence.setClaimFilter} lit={lit} onToggle={ordinal => {
        cadence.toggleClaim(ordinal);
        if (ordinal !== lit) { sentenceLink(ordinal, reading.claims[ordinal - 1].sentences[0], false); }
      }} onSentence={(ordinal, id) => sentenceLink(ordinal, id, true)} />}
    {modelsSettings && <div role="status" aria-live="polite" aria-atomic="true" className="pm-cad-live">{announcement}</div>}
    {children}
  </div>;
};
