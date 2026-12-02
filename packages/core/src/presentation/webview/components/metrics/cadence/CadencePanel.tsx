import * as React from 'react';
import type { CadencePronunciationTarget, CadenceSourceMode } from '@messages';
import type { UseCadenceReturn } from '@hooks/domain/useCadence';
import { stressName } from './CadenceSentenceFacts';
import { Icon } from '../../shared/Icon';
import { TabBar } from '../../shared/TabBar';
import { CadenceBeat, CadenceKey, CadenceSentences } from './CadenceSentences';
import { CadencePronunciationSheet } from './CadencePronunciationSheet';

const choices = [
  { id: 'selection' as const, label: 'Selection', ariaLabel: 'Read the selection' },
  { id: 'file' as const, label: 'Active File', ariaLabel: 'Read the active file' }
];
const countLabel = (count: number, singular: string) => `${count.toLocaleString('en-US')} ${singular}${count === 1 ? '' : 's'}`;

export const CadencePanel = ({ cadence, children }: { cadence: UseCadenceReturn; children?: React.ReactNode }) => {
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
    if (target.kind === 'word') {
      control = panel.current.querySelector<HTMLElement>(`[data-cadence-word="${target.sentenceId}/${target.wordOrdinal}"]`);
    } else {
      const edits = Array.from(panel.current.querySelectorAll<HTMLElement>('[data-cadence-entry]'));
      control = edits.find(edit => edit.dataset.cadenceEntry === target.entryId || edit.dataset.word === returnEntry.current)
        ?? panel.current.querySelector<HTMLElement>('.pm-cad-names summary')
        ?? panel.current.querySelector<HTMLElement>('.pm-cad-head button');
    }
    control?.focus();
  }, [focusRequest]);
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
    busy={cadence.editing} onSave={cadence.savePronunciation} onCancel={cadence.closeSheet} />;
  const initial = !cadence.measuring && !measurement && !refusal;
  return <div ref={panel} className="pm-cad-panel" onKeyDown={event => {
    if (event.key === 'Escape' && sheet) { event.stopPropagation(); cadence.closeSheet(); }
  }}>
    <div className="input-container">
      <span className="field-label">Read:</span>
      <TabBar<CadenceSourceMode> tabs={choices} activeTab={cadence.choice} onTabChange={cadence.setChoice} ariaLabel="What Cadence reads" />
      {source && <p className="pm-cad-source-line"><b>{source.fileName}</b>{source.label.slice(source.fileName.length)}</p>}
      <div className="pm-ps-actions"><button type="button" className="btn btn-primary" aria-disabled={cadence.measuring || cadence.writingPronunciation}
        aria-describedby={cadence.writingPronunciation ? hintId + '-writing' : initial || cadence.measuring ? hintId : undefined}
        onClick={() => { if (!cadence.measuring && !cadence.writingPronunciation) { cadence.measure(); } }}>
        {cadence.measuring ? 'Measuring…' : measurement ? 'Measure again' : 'Measure'}</button></div>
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
        renderAfterSentence={id => sheet?.target.kind === 'word' && sheet.target.sentenceId === id ? editSheet : null} />
      {!!project?.entries.length && <details className="pm-cad-names" open><summary>Pronunciations in this project ({project.entries.length})</summary>
        <ul>{project.entries.map(entry => {
          const target: CadencePronunciationTarget = { kind: 'entry', entryId: entry.entryId };
          return <li key={entry.entryId}><span>{entry.word}</span><span className="pm-cad-b" aria-label={[...entry.stress].map(stressName).join(', ')}>
            {[...entry.stress].map((beat, index) => <CadenceBeat key={index} value={beat} />)}</span>
            <button type="button" className="pm-cad-link" data-cadence-entry={entry.entryId} data-word={entry.word} aria-label={`Edit ${entry.word}`}
              onClick={() => { returnEntry.current = entry.word; cadence.openSheet(target); }}>Edit</button>
            <button type="button" className="pm-cad-link" aria-label={`Remove ${entry.word}`} onClick={() => {
              returnEntry.current = entry.word; cadence.removePronunciation(target);
            }}>Remove</button>
            {sheet?.target.kind === 'entry' && sheet.target.entryId === entry.entryId && editSheet}
          </li>;
        })}</ul></details>}
    </div>}
    {actionNotice && <p className={actionNotice.status === 'refused' ? 'pm-ps-refusal' : 'pm-cad-hint'} role={actionNotice.status === 'refused' ? 'alert' : 'status'}>{actionNotice.message}</p>}
    {children}
  </div>;
};
