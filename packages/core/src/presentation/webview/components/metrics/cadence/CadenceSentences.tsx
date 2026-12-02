import * as React from 'react';
import type { CadenceListenStance } from '@messages/cadenceListen';
import type { CadencePronunciationTarget, CadenceSentenceView } from '@messages/cadence';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { sentenceFacts, shortId, stressName, syllables } from './CadenceSentenceFacts';

type Overlay = 'sags' | 'pileups' | 'breaths' | 'twins';
type Overlays = Readonly<Record<Overlay, boolean>>;
const overlayLabels = { sags: 'Sags', pileups: 'Pileups', breaths: 'Breaths', twins: 'Twins' } as const;

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export function CadenceBeat({ value, inSag = false }: { value: string; inSag?: boolean }) {
  const unknown = value === '?';
  return <u aria-hidden="true" className={inSag ? 'in-sag' : undefined}>
    <i className={unknown ? 'bq' : 'b' + value}>{unknown && '?'}</i></u>;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
function OverlayMark({ name }: { name: Overlay }) {
  switch (name) {
    case 'twins': return <span className="pm-cad-key-twin" aria-hidden="true" />;
    case 'pileups': return <span aria-hidden="true">a<span className="pm-cad-tie" />b</span>;
    case 'breaths': return <span className="pm-cad-breaths" aria-hidden="true"><span>5</span><span>4</span></span>;
    case 'sags': return <span className="pm-cad-b" aria-hidden="true">{[0, 1, 2].map(i => <CadenceBeat key={i} value="0" inSag />)}</span>;
  }
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export function CadenceKey({ overlays, onToggle }: { overlays: Overlays; onToggle(name: Overlay): void }) {
  return <details open className="pm-cad-key"><summary>Key</summary>
    <ul>{['1', '2', '0', '?'].map(beat => <li key={beat}><span className="pm-cad-b" aria-hidden="true">
      <CadenceBeat value={beat} /></span>{stressName(beat)}</li>)}</ul>
    <ul>{(Object.keys(overlayLabels) as Overlay[]).map(key => <li key={key}>
      <label><input type="checkbox" checked={overlays[key]} onChange={() => onToggle(key)} />
        <OverlayMark name={key} />{overlayLabels[key]}</label></li>)}</ul>
    <p className="pm-cad-limits">Stress is how a word is said alone. Speech shifts it, and dialects differ.</p>
  </details>;
}

export interface SentenceClaimRef { ordinal: number; stance: CadenceListenStance }
interface SentencesProps {
  editingWord?: Extract<CadencePronunciationTarget, { kind: 'word' }>;
  claimRefs?: ReadonlyMap<string, readonly SentenceClaimRef[]>;
  litClaim?: number;
  onClaim?(ordinal: number): void;
  sentences: readonly CadenceSentenceView[];
  overlays: Overlays;
  onReveal(sentenceId: string): void;
  onEditWord(sentenceId: string, wordOrdinal: number): void;
  renderAfterSentence?(sentenceId: string): React.ReactNode;
}

function endingText(terminal: CadenceSentenceView['terminal']): string {
  if (terminal === 'none') { return 'No syllables.'; }
  if (terminal === 'unknown') { return 'Ending stress not known.'; }
  return `Ends ${terminal}.`;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
function Ending({ terminal }: Pick<CadenceSentenceView, 'terminal'>) {
  if (terminal === 'none') { return <span>no syllables</span>; }
  const unknown = terminal === 'unknown';
  return <span className="pm-cad-end">{unknown ? 'ending' : 'ends'} <span className="pm-cad-b" aria-hidden="true">
    <CadenceBeat value={unknown ? '?' : terminal === 'weak' ? '0' : '1'} /></span> {unknown ? 'not known' : terminal}</span>;
}

interface SentenceProps extends Omit<SentencesProps, 'sentences'> {
  sentence: CadenceSentenceView;
  nextTwin?: string;
  active: boolean;
  index: number;
  onFocusId(id: string): void;
  onMove(event: React.KeyboardEvent, index: number): void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
const SentenceRow = React.memo(function SentenceRow({ sentence, overlays, nextTwin, index, active, onFocusId, onMove, onEditWord, onReveal, renderAfterSentence, editingWord, claimRefs, litClaim, onClaim }: SentenceProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [wordOrdinal, setWordOrdinal] = React.useState(1);
  const descriptionId = React.useId();
  const detailsId = React.useId();
  const facts = React.useMemo(() => sentenceFacts(sentence, nextTwin), [sentence, nextTwin]);
  const { id, terminal, words } = sentence;
  const tabIndex = active ? 0 : -1;
  const tail = facts.gaps[words.length];
  const terminalDescription = endingText(terminal);
  const tagCount = (n: number, noun: string) => n === 1 ? noun : `${n} ${noun}s`;
  const links = claimRefs?.get(id);
  return <li className={'pm-cad-s' + (links?.some(link => link.ordinal === litClaim) ? ' is-lit' : '') + (overlays.twins && (sentence.twin || nextTwin) ? ' is-twin' : '')}
    aria-describedby={descriptionId} onFocus={() => onFocusId(id)}>
    <span hidden id={descriptionId}>{[
      `Sentence ${shortId(id)}.`, sentence.text.trim(), syllables(sentence.syllables) + '.',
      ...facts.wordReadings, terminalDescription, ...facts.details
    ].join(' ')}</span>
    <div className="pm-cad-s-main">
      <button type="button" className="pm-cad-id" data-cadence-sentence-id={id} tabIndex={tabIndex}
        aria-expanded={expanded} aria-controls={expanded ? detailsId : undefined} aria-describedby={descriptionId}
        onKeyDown={event => onMove(event, index)} onClick={() => setExpanded(!expanded)}>{shortId(id)}</button>
      <span>{syllables(sentence.syllables)}</span><Ending terminal={terminal} />
      {overlays.twins && sentence.twin && <span className="pm-cad-tag">= twin of {shortId(sentence.twin)}</span>}
      {overlays.twins && nextTwin && <span className="pm-cad-tag">= twin: {shortId(nextTwin)}</span>}
      {overlays.sags && sentence.sags.length > 0 && <span className="pm-cad-tag">{tagCount(sentence.sags.length, 'sag')}</span>}
      {overlays.pileups && sentence.pileups.length > 0 && <span className="pm-cad-tag">{tagCount(sentence.pileups.length, 'pileup')}</span>}
      <p className="pm-cad-line">{words.length ? <>
        {facts.gaps[0].trailing}{words.map((word, index) => {
          const gap = facts.gaps[index];
          const unknown = word.origin === 'fallback';
          const classes = ['pm-cad-w', unknown && 'is-unknown', word.origin === 'project' && 'is-project',
            overlays.breaths && facts.breathEnds.has(word.end) && 'breath-end'].filter(Boolean).join(' ');
          const target = id + '/' + (index + 1);
          const editing = editingWord?.sentenceId === id && editingWord.wordOrdinal === index + 1;
          const pileup = overlays.pileups && facts.pileups.get(word.end);
          return <React.Fragment key={word.start}>{gap.space}<span className={classes}><span className="pm-cad-wt">{gap.leading}{
            unknown ? <button type="button" className="pm-cad-word" data-cadence-word={target} aria-current={editing || undefined} tabIndex={tabIndex}
              aria-label={`Say how ${word.spelling} is stressed`} onClick={() => onEditWord(id, index + 1)}>{word.spelling}</button>
              : <span data-cadence-word={target} aria-current={editing || undefined} tabIndex={-1}>{word.spelling}</span>
          }{facts.gaps[index + 1].trailing}</span><span className="pm-cad-b" aria-hidden="true">
            {[...word.stress].map((beat, i) => <CadenceBeat value={beat} key={i}
              inSag={overlays.sags && facts.sagBeats.has(facts.beatStarts[index] + i)} />)}</span></span>{
            pileup && <span aria-hidden="true" title={`${pileup} consonants meet`} className={'pm-cad-tie' +
              (pileup >= PROMPT_BUDGETS.workshopMeasure.summaryPileupConsonants ? ' heavy' : '')} />
          }</React.Fragment>;
        })}{tail.space}{tail.leading}</> : sentence.text}</p>
      {links?.map(link => <button type="button" key={link.ordinal} className="pm-cad-ref" tabIndex={tabIndex}
        onClick={() => onClaim?.(link.ordinal)}>{link.stance === 'serves' ? 'serves' : 'works against'} · claim {link.ordinal}</button>)}
    </div>
    {overlays.breaths && sentence.breaths.length > 1 && <div className="pm-cad-breaths" aria-hidden="true">
      {sentence.breaths.map(b => <span key={b.start} style={{ flexGrow: b.syllables, flexBasis: 0 }}>{b.syllables}</span>)}</div>}
    {expanded && <div id={detailsId} className="pm-cad-details">
      <p><strong>{shortId(id)}.</strong> {sentence.stress ? [...sentence.stress].map(stressName).join(', ') + '.' : 'No syllables.'} {terminalDescription}</p>
      <p>{facts.wordReadings.join(' ')}</p>
      {facts.details.map((line, i) => <p key={i}>{line}</p>)}
      {words.length > 0 && <label>Change how a word is stressed <select value={wordOrdinal} tabIndex={tabIndex}
        onChange={e => setWordOrdinal(Number(e.currentTarget.value))}>{words.map((word, i) =>
          <option key={word.start} value={i + 1}>{word.spelling}</option>)}</select></label>}
      <div className="pm-cad-details-actions">
        {words.length > 0 && <button type="button" className="pm-cad-link" tabIndex={tabIndex}
          onClick={() => onEditWord(id, wordOrdinal)}>Edit pronunciation</button>}
        <button type="button" className="pm-cad-link" tabIndex={tabIndex} onClick={() => onReveal(id)}>Show in editor</button>
      </div></div>}
    {renderAfterSentence?.(id)}
  </li>;
});

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export function CadenceSentences({ sentences, ...props }: SentencesProps) {
  const [rovingId, setRovingId] = React.useState('');
  const list = React.useRef<HTMLOListElement>(null);
  const activeId = sentences.some(s => s.id === rovingId) ? rovingId : sentences[0]?.id;
  const move = React.useCallback((event: React.KeyboardEvent, index: number) => {
    let next: number;
    switch (event.key) {
      case 'ArrowDown': next = Math.min(index + 1, sentences.length - 1); break;
      case 'ArrowUp': next = Math.max(index - 1, 0); break;
      case 'Home': next = 0; break;
      case 'End': next = sentences.length - 1; break;
      default: return;
    }
    event.preventDefault();
    list.current?.children[next]?.querySelector<HTMLButtonElement>('.pm-cad-id')?.focus();
  }, [sentences.length]);
  return <ol className="pm-cad-list" aria-label="Measured sentences" ref={list}>{sentences.map((sentence, index) => {
    const next = sentences[index + 1];
    return <SentenceRow key={sentence.id} sentence={sentence} {...props} active={sentence.id === activeId}
      index={index} onFocusId={setRovingId} onMove={move}
      nextTwin={next?.twin === sentence.id ? next.id : undefined} />;
  })}</ol>;
}
