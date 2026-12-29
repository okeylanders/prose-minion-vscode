import * as React from 'react';
import type { CadencePronunciationTarget, CadenceSourceMode } from '@messages';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import type { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import { CadenceListenPanel, stoppedMessage } from './CadenceListenPanel';
import { ReadAloudPanel, readAloudAnnouncement } from './ReadAloudPanel';
import { CadenceReading } from './CadenceReading';
import { sectionTitles } from './CadenceReadingReport';
import type { CadenceListenReading, CadenceListenSectionKind } from '@messages/cadenceListen';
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

type ResultTab = 'measured' | 'analysis';
const resultTabs = ['measured', 'analysis'] as const;

function CadenceResultTabs({ prefix, selected, onSelect }: { prefix: string; selected: ResultTab; onSelect: (tab: ResultTab) => void }) {
  return <div className="pm-seg pm-cad-result-tabs" role="tablist" aria-label="Cadence results">
    {resultTabs.map(tab => <button key={tab} type="button" role="tab" id={prefix + '-tab-' + tab}
      className={'pm-seg-btn' + (selected === tab ? ' active' : '')} aria-selected={selected === tab}
      aria-controls={prefix + '-panel-' + tab} tabIndex={selected === tab ? 0 : -1}
      onClick={() => onSelect(tab)} onKeyDown={event => {
        let next: ResultTab;
        if (event.key === 'Home') { next = 'measured'; }
        else if (event.key === 'End') { next = 'analysis'; }
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { next = tab === 'measured' ? 'analysis' : 'measured'; }
        else { return; }
        event.preventDefault();
        onSelect(next);
        document.getElementById(prefix + '-tab-' + next)?.focus();
      }}><span className="pm-tab-label">{tab === 'measured' ? 'Measured' : 'Analysis'}</span></button>)}
  </div>;
}

/** The Scansion writing tool, run on the measured passage; its report opens in the Assistant tab. */
export interface CadenceScansionAction { run(): void; canRun: boolean; busy: boolean; sourceLabel: string | undefined }

export const CadencePanel = ({ cadence, modelsSettings, scansion, children }: { cadence: UseCadenceReturn; modelsSettings?: UseModelsSettingsReturn; scansion?: CadenceScansionAction; children?: React.ReactNode }) => {
  const { measurement, project, sheet, refusal, actionNotice, focusRequest, requestSource, releaseSource } = cadence;
  const panel = React.useRef<HTMLDivElement>(null);
  const returnEntry = React.useRef<string>();
  const hintId = React.useId();
  const currentResult = cadence.listenResult?.snapshotId === measurement?.id ? cadence.listenResult : undefined;
  const [resultTab, setResultTab] = React.useState<ResultTab>(() => currentResult?.status === 'read' ? 'analysis' : 'measured');
  const [estimateOpen, setEstimateOpen] = React.useState(() => cadence.listenRun === 'running' || cadence.listenRun === 'stopping' ||
    currentResult?.status === 'failed' || currentResult?.status === 'stopped' || currentResult?.status === 'priceChanged');
  const [destination, setDestination] = React.useState<{ sentence: string } | { claim: number } | { citation: string }>();
  const [sectionCitation, setSectionCitation] = React.useState<{ reading: CadenceListenReading; kind: CadenceListenSectionKind; sentence: string }>();
  const estimateId = hintId + '-estimate';
  const readAloudId = hintId + '-read-aloud';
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
    if (control && !control.closest('[hidden]')) { control.focus(); }
  }, [focusRequest]);
  const reading = cadence.listenReading;
  const returnCitation = sectionCitation && sectionCitation.reading === reading && !cadence.earlierReading ? sectionCitation : undefined;
  let earlierNotice: string | undefined;
  if (cadence.earlierReading) {
    earlierNotice = measurement && reading?.textIdentity !== measurement.textIdentity
      ? 'Read from an earlier version of this text' : 'Read from an earlier measurement of this text';
  }
  const readingActive = !!modelsSettings && (cadence.listenRun === 'running' || cadence.listenRun === 'stopping');
  const { readAloud } = cadence;
  const sampling = readAloud.voices.sampling !== undefined;
  const audioActive = !!modelsSettings && (readAloud.run !== 'idle' || sampling);
  /** Either paid call holds the measures it was priced from. */
  const waiting = readingActive || audioActive;
  const readAloudPressed = React.useRef(false);
  const estimatePressed = React.useRef(false);
  const previousReading = React.useRef(reading);
  const lastResultControl = React.useRef<HTMLElement>();
  React.useLayoutEffect(() => {
    const completed = reading && previousReading.current !== reading;
    previousReading.current = reading;
    if (!completed) { return; }
    const focus = document.activeElement;
    // Stop can disappear on completion before this layout effect runs.
    const lostControl = focus === document.body && lastResultControl.current && !lastResultControl.current.isConnected;
    if (lostControl || (focus && (document.getElementById(estimateId)?.contains(focus) ||
        document.getElementById(hintId + '-panel-measured')?.contains(focus)))) {
      document.getElementById(hintId + '-tab-analysis')?.focus();
    }
    setEstimateOpen(false);
    setResultTab('analysis');
  }, [reading, hintId, estimateId]);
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
    if (!destination) { return; }
    const selector = 'claim' in destination ? `[data-cadence-claim="${destination.claim}"]` :
      'citation' in destination ? `[data-cadence-section-sentence="${destination.citation}"]` : `[data-cadence-sentence-id="${destination.sentence}"]`;
    const target = panel.current?.querySelector<HTMLButtonElement>(selector);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'nearest' });
    setDestination(undefined);
  }, [destination]);
  const lit = cadence.litClaim;
  const spokenAudio = readAloudAnnouncement(readAloud);
  const [announcement, setAnnouncement] = React.useState('');
  const previousLit = React.useRef<number>();
  React.useEffect(() => {
    const lastLit = previousLit.current;
    previousLit.current = lit;
    const cited = lit && !cadence.earlierReading ? reading?.claims[lit - 1]?.sentences.map(shortId) : undefined;
    let message = '';
    if (readingActive) { message = cadence.listenRun === 'stopping' ? 'Stopping.' : 'Reading the rhythm.'; }
    else if (cadence.listenResult?.status === 'failed') { /* The visible alert announces the failure. */ }
    else if (cited?.length) { message = `Claim ${lit}. Showing ${cited.length === 1 ? 'sentence' : 'sentences'} ${cited.join(', ')}.`; }
    else if (earlierNotice) { message = earlierNotice; }
    else if (lastLit) { message = 'Claim cleared.'; }
    else if (cadence.listenResult?.status === 'stopped') { message = stoppedMessage; }
    else if (cadence.priceChanged) { message = 'The price changed. Check it, then start the reading.'; }
    else if (reading) {
      if (reading.sections?.length) { message = reading.cutoff ? 'Partial reading available.' : 'Reading complete.'; }
      else { message = reading.cutoff ? `The reply was cut off. ${countLabel(reading.completeClaims, 'claim')} read whole.`
        : reading.claims.length ? `Reading complete. ${countLabel(reading.claims.length, 'claim')}.` : 'Reading complete. No claims.'; }
    }
    setAnnouncement(message);
  }, [lit, reading, readingActive, cadence.listenRun, cadence.earlierReading, earlierNotice, cadence.listenResult, cadence.priceChanged]);
  // Whichever paid tool moved last is the one spoken of.
  React.useEffect(() => { if (spokenAudio) { setAnnouncement(spokenAudio); } }, [spokenAudio]);
  const openWord = (sentenceId: string, wordOrdinal: number) => cadence.openSheet({ kind: 'word', sentenceId, wordOrdinal });
  const source = refusal ? refusal.source : cadence.preview?.preview;
  const measuredSourceLabel = measurement?.source.label.replace(/ · [\d,]+ words? selected$/, '');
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
    busy={cadence.editing} reading={waiting} onSave={cadence.savePronunciation} onCancel={cadence.closeSheet} />;
  const skippedEntries = project ? project.storedCount - project.entries.length : 0;
  const refreshRequired = actionNotice?.status === 'refreshRequired';
  let analysisHint = estimateOpen ? 'The analysis will appear here after a reading.' : 'Open Rhythm reading to price and start a reading.';
  if (readingActive) { analysisHint = 'The reading will appear here.'; }
  else if (currentResult?.status === 'failed') { analysisHint = 'The last request returned no reading.'; }
  else if (currentResult?.status === 'stopped') { analysisHint = 'The reading was stopped.'; }
  const initial = !cadence.measuring && !measurement && !refusal && !refreshRequired;
  return <div ref={panel} className="pm-cad-panel" onFocusCapture={event => {
    lastResultControl.current = event.target.closest('.pm-cad-estimate-panel, [role="tabpanel"]') ? event.target : undefined;
  }} onKeyDown={event => {
    if (event.key === 'Escape') {
      if (sheet && resultTab === 'measured') { event.stopPropagation(); cadence.closeSheet(); }
      else if (lit) { event.stopPropagation(); cadence.clearClaim(); }
    }
  }}>
    <div className="input-container pm-cad-source">
      <span className="field-label">Read:</span>
      <TabBar<CadenceSourceMode> tabs={choices} activeTab={cadence.choice} onTabChange={cadence.setChoice} ariaLabel="What Cadence reads" />
      {source && <p className="pm-cad-source-line pm-cad-source-file-line"><b className="pm-cad-file-pill" title={source.fileName}>{source.fileName}</b>
        <span className="pm-cad-source-rest">{source.label.slice(source.fileName.length)}</span></p>}
      <div className={'pm-ps-actions pm-cad-source-actions' + (scansion && measurement ? ' has-four' : '')}><button type="button" data-cadence-measure className="btn btn-primary" aria-disabled={cadence.measuring || cadence.writingPronunciation || waiting}
        aria-describedby={waiting ? hintId + '-reading' : cadence.writingPronunciation ? hintId + '-writing' : initial || cadence.measuring ? hintId : undefined}
        onClick={() => { if (!cadence.measuring && !cadence.writingPronunciation && !waiting) { setResultTab('measured'); cadence.measure(); } }}>
        {cadence.measuring ? 'Measuring…' : measurement || refreshRequired ? 'Measure again' : 'Measure'}</button>
        {modelsSettings && <button type="button" className="btn btn-secondary" aria-expanded={estimateOpen} aria-controls={estimateId}
          aria-disabled={waiting} aria-describedby={waiting ? hintId + '-reading' : undefined}
          onClick={() => { if (!waiting) { estimatePressed.current = !estimateOpen; setEstimateOpen(!estimateOpen); readAloud.setOpen(false); } }}>Rhythm reading</button>}
        {scansion && measurement && <button type="button" data-cadence-scansion className="btn btn-secondary" aria-disabled={!scansion.canRun}
          aria-describedby={hintId + '-scansion'} onClick={() => { if (scansion.canRun) { scansion.run(); } }}>Scansion Report</button>}
        {scansion && measurement && <span id={hintId + '-scansion'} hidden>{scansion.busy
          ? 'An analysis is already running in the Assistant tab.'
          : `Reads the measured passage: ${measurement.source.label}. A full read-aloud report with your context and craft guides. It opens in the Assistant tab and is sent to your Assistant model.`}</span>}
        {modelsSettings && <button type="button" className="btn btn-secondary" aria-expanded={readAloud.open} aria-controls={readAloudId}
          aria-disabled={waiting} aria-describedby={waiting ? hintId + '-reading' : undefined}
          onClick={() => { if (!waiting) { readAloudPressed.current = !readAloud.open; readAloud.setOpen(!readAloud.open); setEstimateOpen(false); } }}>Read aloud</button>}
      </div>
      {scansion && measurement && <p className="pm-cad-source-line" data-cadence-scansion-source>Scansion Report reads what was measured: <b>{measurement.source.fileName}</b>{measurement.source.label.slice(measurement.source.fileName.length)}</p>}
      {waiting && <p id={hintId + '-reading'} className="pm-cad-hint">{readAloud.run === 'idle' && sampling ? 'Wait for the voice sample.' : `Wait for the ${audioActive ? 'audio' : 'reading'}, or Stop.`}</p>}
      {initial && <p id={hintId} className="pm-cad-hint">Measuring is instant and free. It never calls a model.</p>}
      {cadence.writingPronunciation && <p id={hintId + '-writing'} className="pm-cad-hint">Saving the project pronunciation list…</p>}
      {refusal && <p className="pm-ps-refusal" role="alert">{refusal.message}</p>}
      {modelsSettings && <div id={estimateId} hidden={!estimateOpen}>
        {estimateOpen && <CadenceListenPanel pressedOpen={estimatePressed} cadence={cadence} models={modelsSettings} measuredSourceLabel={measuredSourceLabel} />}
      </div>}
      {modelsSettings && <div id={readAloudId} hidden={!readAloud.open}>
        {readAloud.open && <ReadAloudPanel pressedOpen={readAloudPressed} cadence={cadence} measuredSourceLabel={measuredSourceLabel} />}
      </div>}
    </div>
    <CadenceResultTabs prefix={hintId} selected={resultTab} onSelect={setResultTab} />
    <div className="pm-cad-results-panel" role="tabpanel" tabIndex={0} id={hintId + '-panel-measured'} aria-labelledby={hintId + '-tab-measured'} hidden={resultTab !== 'measured'}>
      {cadence.measuring && <div className="pm-ps-progress" role="status"><div id={hintId} className="pm-ps-progress-line">Loading the pronunciation table…</div>
        <div className="pm-ps-bar is-indeterminate" aria-hidden="true"><span className="pm-ps-bar-fill" /></div></div>}
      {initial && <div className="pm-cad-quiet"><b>Nothing measured yet.</b>Select a passage in the editor, then Measure. Cadence shows each sentence’s syllables and stress, and where the rhythm repeats, sags or crowds.</div>}
      {refusal && <div className="pm-cad-quiet"><b>Nothing measured.</b>Nothing was read, and nothing was sent anywhere.</div>}
      {measurement && !refusal && !cadence.measuring && <div className="result-box pm-cad-view">
        <div className="pm-cad-head"><div><h3>{measuredSourceLabel}</h3>
          <p>{countLabel(measurement.sentences.length, 'sentence')} · {countLabel(counts.syllables, 'syllable')} · {countLabel(measurement.source.words, 'word')}</p></div>
          <button type="button" className="icon-button" aria-label="Copy the measures as text" title="Copy the measures as text" onClick={cadence.copy}><Icon name="copy" size={14} /></button></div>
        {counts.unknown.length > 0 && <p className="pm-cad-note">
          {counts.unknown.length === 1 ? '1 word has' : `${countLabel(counts.unknown.length, 'word')} have`} no known stress: <b>{counts.unknown.map(([name]) => name).join(', ')}</b>.{' '}
          {counts.unknown.length === 1 ? 'It is counted, and its beats show as ' : 'They are counted, and their beats show as '}
          <span className="pm-cad-b" aria-label="question marks"><CadenceBeat value="?" /></span>.{' '}
          <button type="button" className="pm-cad-link" onClick={() => openWord(counts.unknown[0][1].sentenceId, counts.unknown[0][1].ordinal)}>Say how it’s stressed</button></p>}
        <CadenceKey overlays={cadence.overlays} onToggle={cadence.toggleOverlay} />
        <CadenceSentences key={measurement.textIdentity} sentences={measurement.sentences} overlays={cadence.overlays} onReveal={cadence.showSentence} onEditWord={openWord}
          editingWord={sheet?.target.kind === 'word' ? sheet.target : undefined}
          claimRefs={claimRefs} litClaim={lit} onClaim={ordinal => { setSectionCitation(undefined); cadence.selectClaim(ordinal); setResultTab('analysis'); setDestination({ claim: ordinal }); }}
          renderAfterSentence={id => <>
            {sheet?.target.kind === 'word' && sheet.target.sentenceId === id && editSheet}
            {returnCitation?.sentence === id && <button type="button" className="pm-cad-link" onClick={() => {
              setResultTab('analysis'); setDestination({ citation: returnCitation.kind + '/' + id }); setSectionCitation(undefined);
            }}>Back to {sectionTitles[returnCitation.kind]}</button>}
          </>} />
        {skippedEntries > 0 && <p className="pm-cad-note">Cadence skipped {skippedEntries.toLocaleString('en-US')} {skippedEntries === 1 ? 'entry' : 'entries'} in the project pronunciation list. Check Workspace Settings for invalid names or pronunciations, duplicate names, or entries beyond the workspace limit.</p>}
      {!!project?.entries.length && <details className="pm-cad-names" open><summary>Pronunciations in this project ({project.entries.length})</summary>
          <ul>{project.entries.map(entry => {
            const target: CadencePronunciationTarget = { kind: 'entry', entryId: entry.entryId };
            return <li key={entry.entryId}><span>{entry.word}</span><span className="pm-cad-b" aria-label={[...entry.stress].map(stressName).join(', ')}>
              {[...entry.stress].map((beat, index) => <CadenceBeat key={index} value={beat} />)}</span>
              <button type="button" className="pm-cad-link" data-cadence-entry={entry.entryId} data-word={entry.word} aria-label={`Edit ${entry.word}`}
                onClick={() => { returnEntry.current = entry.word; cadence.openSheet(target); }}>Edit</button>
              <button type="button" className="pm-cad-link" aria-label={`Remove ${entry.word}`} aria-disabled={waiting}
                aria-describedby={waiting ? hintId + '-reading' : undefined} onClick={() => {
                if (waiting) { return; }
                returnEntry.current = entry.word; cadence.removePronunciation(target);
              }}>Remove</button>
              {sheet?.target.kind === 'entry' && sheet.target.entryId === entry.entryId && editSheet}
            </li>;
          })}</ul></details>}
      </div>}
    </div>
    <div className="pm-cad-results-panel" role="tabpanel" tabIndex={0} id={hintId + '-panel-analysis'} aria-labelledby={hintId + '-tab-analysis'} hidden={resultTab !== 'analysis'}>
      {!reading && <div className="pm-cad-quiet">{analysisHint}</div>}
      {modelsSettings && reading && <CadenceReading reading={reading} earlierNotice={earlierNotice}
        modelLabel={modelsSettings.modelOptions.find(model => model.id === reading.model)?.label ?? reading.model}
        filter={cadence.claimFilter} setFilter={cadence.setClaimFilter} lit={lit} onToggle={ordinal => { setSectionCitation(undefined); cadence.toggleClaim(ordinal); }}
        onSectionSentence={(kind, id) => {
          cadence.clearClaim(); setSectionCitation({ reading, kind, sentence: id }); setResultTab('measured'); setDestination({ sentence: id });
        }}
        onSentence={(ordinal, id) => { setSectionCitation(undefined); cadence.selectClaim(ordinal); setResultTab('measured'); setDestination({ sentence: id }); }} />}
    </div>
    {actionNotice && <p className={actionNotice.status === 'refused' ? 'pm-ps-refusal' : 'pm-cad-hint'} role={actionNotice.status === 'refused' ? 'alert' : 'status'}>{actionNotice.message}</p>}
    {modelsSettings && <div role="status" aria-live="polite" aria-atomic="true" className="pm-cad-live">{announcement}</div>}
    {children}
  </div>;
};
