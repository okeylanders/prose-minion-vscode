import * as React from 'react';
import type { CadenceListenLine, CadenceListenReading, CadenceListenStance, CadenceListenSectionKind } from '@messages/cadenceListen';
import { TabBar } from '../../shared/TabBar';
import { cadenceWordGaps, shortId, stressName, syllables } from './CadenceSentenceFacts';
import { CadenceBeat } from './CadenceSentences';
import { CadenceReadingReport } from './CadenceReadingReport';

export type ClaimFilter = 'all' | CadenceListenStance;
interface ReadingProps {
  reading: CadenceListenReading;
  modelLabel: string;
  earlierNotice?: string;
  filter: ClaimFilter;
  setFilter(filter: ClaimFilter): void;
  lit?: number;
  onToggle(ordinal: number): void;
  onSentence(ordinal: number, id: string): void;
  onSectionSentence(kind: CadenceListenSectionKind, id: string): void;
}

const SuggestedLine = ({ line }: { line: CadenceListenLine }) => {
  const end = line.terminal === 'none' ? 'no syllables' : line.terminal === 'unknown' ? 'ending stress not known' : `ends ${line.terminal}`;
  const gaps = cadenceWordGaps(line.text, 0, line.text.length, line.words);
  const tail = gaps[line.words.length];
  const terminalBeat = line.terminal === 'stressed' ? '1' : line.terminal === 'weak' ? '0' : '?';
  return <><p className="pm-cad-line" aria-hidden="true">{line.words.length ? <>{gaps[0].trailing}{line.words.map((w, i) =>
    <React.Fragment key={w.start}>{gaps[i].space}<span className={'pm-cad-w' + (w.origin === 'fallback' ? ' is-unknown' : '')}>
      <span className="pm-cad-wt">{gaps[i].leading}{w.spelling}{gaps[i + 1].trailing}</span><span className="pm-cad-b">{[...w.stress].map((b, j) => <CadenceBeat key={j} value={b} />)}</span>
    </span></React.Fragment>)}{tail.space}{tail.leading}</> : line.text}</p>
    <p className="pm-cad-live">{line.text} {line.words.map(w => w.spelling + ', ' + [...w.stress].map(stressName).join(', ')).join('. ')}</p>
    <p className="pm-cad-measured">{syllables(line.syllables)} · {line.terminal !== 'none' && <span className="pm-cad-b" aria-hidden="true"><CadenceBeat value={terminalBeat} /></span>} {end} · measured by Prose Minion</p></>;
};

export const CadenceReading = ({ reading, modelLabel, earlierNotice, filter, setFilter, lit, onToggle, onSentence, onSectionSentence }: ReadingProps) => {
  const { claims, dropped, cutoff, completeClaims } = reading;
  const hasReport = !!reading.sections?.length;
  const [roving, setRoving] = React.useState(1);
  const list = React.useRef<HTMLOListElement>(null);
  const earlierId = React.useId();
  const earlier = !!earlierNotice;
  const serves = claims.filter(c => c.stance === 'serves').length;
  const against = claims.length - serves;
  const visible = claims.map((claim, i) => ({ claim, ordinal: i + 1 })).filter(({ claim }) => filter === 'all' || claim.stance === filter);
  const active = visible.some(item => item.ordinal === roving) ? roving : visible[0]?.ordinal;
  function move(event: React.KeyboardEvent, index: number) {
    const destination = { ArrowDown: Math.min(index + 1, visible.length - 1), ArrowUp: Math.max(index - 1, 0), Home: 0, End: visible.length - 1 }[event.key];
    if (destination === undefined) { return; }
    event.preventDefault();
    list.current?.children[destination]?.querySelector<HTMLButtonElement>('.pm-cad-claim-show')?.focus();
  }
  const findingsHeader = <div className="pm-cad-claims-head">
      <h3>{hasReport ? 'Detailed findings' : claims.length ? `${claims.length} ${claims.length === 1 ? 'claim' : 'claims'}` : 'No claims'}</h3>
      <p>{claims.length > 0 && `${serves} ${serves === 1 ? 'serves' : 'serve'} · ${against} ${against === 1 ? 'works' : 'work'} against · `}{modelLabel}</p>
    </div>;
  return <section className="result-box pm-cad-view" aria-label="Cadence reading">
    {!hasReport && findingsHeader}
    {earlier && <p id={earlierId} className="pm-cad-hint">{earlierNotice}</p>}
    {cutoff && <p className="pm-ps-refusal">The reply was cut off at its length limit. {hasReport ? 'Showing the complete sections and findings received.' : <>{completeClaims} {completeClaims === 1 ? 'claim was' : 'claims were'} read whole. Anything after them is missing.</>}</p>}
    {dropped > 0 && <p className="pm-cad-hint">{dropped} {dropped === 1 ? "claim was left out: it didn't" : "claims were left out: they didn't"} match the measures.</p>}
    {!!reading.droppedSections && <p className="pm-cad-hint">{reading.droppedSections} {reading.droppedSections === 1
      ? 'report section could not be verified and was left out.' : 'report sections could not be verified and were left out.'}</p>}
    {hasReport && <><CadenceReadingReport reading={reading} earlierNoticeId={earlier ? earlierId : undefined} onSentence={onSentence} onSectionSentence={onSectionSentence} />{claims.length ? findingsHeader : <p className="pm-cad-hint">{modelLabel}</p>}</>}
    {!claims.length && !hasReport && <div className="pm-cad-quiet">The reading found no place in this passage where the rhythm stands out, for the moment or against it. That is a common answer: most sentences are simply sentences.</div>}
    {claims.length > 5 && <TabBar<ClaimFilter> ariaLabel="Show claims" className="pm-cad-filter" activeTab={filter} onTabChange={setFilter}
      tabs={[{ id: 'all', label: `All ${claims.length}` }, { id: 'serves', label: `Serves ${serves}` }, { id: 'works-against', label: `Works against ${against}` }]} />}
    {claims.length > 0 && <ol className="pm-cad-claims" aria-label="Reading claims" ref={list}>{visible.map(({ claim, ordinal }, i) => {
      const tabIndex = ordinal === active ? 0 : -1;
      const isLit = !earlier && lit === ordinal;
      const stance = claim.stance === 'serves' ? 'Serves the moment' : 'Works against the moment';
      const [measure, ...figures] = claim.evidence.split(' · ');
      return <li key={ordinal} value={ordinal} className={`pm-cad-claim ${claim.stance === 'serves' ? 'serves' : 'against'}${isLit ? ' is-lit' : ''}`}>
        <div className="pm-cad-claim-head"><button type="button" className="pm-cad-claim-show" aria-label={`${stance}, claim ${ordinal}`} data-cadence-claim={ordinal}
          tabIndex={tabIndex} onFocus={() => setRoving(ordinal)} onKeyDown={e => move(e, i)} aria-disabled={earlier} aria-describedby={earlier ? earlierId : undefined}
          aria-pressed={isLit} onClick={() => { if (!earlier) { onToggle(ordinal); } }}><span className="pm-cad-stance-mark" aria-hidden="true" />{hasReport && <span className="pm-cad-finding-number" aria-hidden="true">{ordinal}.</span>}{stance}</button>
          <span className="pm-cad-chips">{claim.sentences.map(id => <button type="button" className="pm-cad-id" key={id} tabIndex={tabIndex} aria-disabled={earlier}
            aria-describedby={earlier ? earlierId : undefined} onClick={() => { if (!earlier) { onSentence(ordinal, id); } }}>{shortId(id)}</button>)}</span></div>
        <p className="pm-cad-measure"><b>{measure}</b>{figures.length > 0 && ` · ${figures.join(' · ')}`}</p>
        <p className="pm-cad-moment"><b>{claim.who.replace(/\p{L}/u, letter => letter.toUpperCase())}{/[.!?]$/.test(claim.who) ? '' : '.'}</b> {claim.moment}</p><p className="pm-cad-reading">{claim.reading}</p>
        {claim.suggestion && <div className="pm-cad-suggest"><span>One way it could go</span><p>{claim.suggestion}</p>{claim.line && <SuggestedLine line={claim.line} />}</div>}
      </li>;
    })}</ol>}
  </section>;
};
