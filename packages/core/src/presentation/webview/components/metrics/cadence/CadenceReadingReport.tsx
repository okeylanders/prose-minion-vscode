import * as React from 'react';
import { CADENCE_LISTEN_SECTION_KINDS, type CadenceListenSectionKind, type CadenceListenReading } from '@shared/types/cadenceListenReport';
import { shortId } from './CadenceSentenceFacts';

export const sectionTitles: Record<CadenceListenSectionKind, string> = {
  verdict: 'Does the rhythm work?',
  movement: 'How the passage moves',
  weight: 'Where the weight lands',
  voice: 'Voice and counterpoint',
  experiment: 'Listen again'
};

interface ReportProps {
  reading: CadenceListenReading;
  earlierNoticeId?: string;
  onSentence(ordinal: number, id: string): void;
  onSectionSentence(kind: CadenceListenSectionKind, id: string): void;
}

export function CadenceReadingReport({ reading, earlierNoticeId, onSentence, onSectionSentence }: ReportProps) {
  const prefix = React.useId();
  return <div className="pm-cad-report">
    {!reading.sections?.some(section => section.kind === 'verdict') && <p className="pm-cad-hint">No verified overall rhythm assessment was available.</p>}
    {CADENCE_LISTEN_SECTION_KINDS.map(kind => {
    const section = reading.sections?.find(item => item.kind === kind);
    if (!section) { return null; }
    const headingId = prefix + '-' + kind;
    const title = sectionTitles[kind];
    return <section key={kind} aria-labelledby={headingId} className="pm-cad-report-section">
      <h3 id={headingId}>{title}</h3>
      <p>{section.text}</p>
      {!!section.sentences?.length && <div className="pm-cad-chips pm-cad-report-sentences" role="group" aria-label="Measured sentences">
        {section.sentences.map(id => <button type="button" key={id} className="pm-cad-id" data-cadence-section-sentence={kind + '/' + id}
          aria-label={`Show sentence ${shortId(id)}`} aria-disabled={!!earlierNoticeId} aria-describedby={earlierNoticeId}
          onClick={() => { if (!earlierNoticeId) { onSectionSentence(kind, id); } }}>{shortId(id)}</button>)}
      </div>}
      {section.claims.length > 0 && <ul className="pm-cad-report-evidence" aria-label={title + ' evidence'}>
        {section.claims.map(ordinal => {
          const finding = reading.claims[ordinal - 1];
          if (!finding) { return null; }
          return <li key={ordinal}><span>Finding {ordinal}</span>{finding.sentences.map(id =>
            <button type="button" className="pm-cad-id" key={id} aria-label={`Show ${shortId(id)} for finding ${ordinal}`}
              aria-disabled={!!earlierNoticeId} aria-describedby={earlierNoticeId}
              onClick={() => { if (!earlierNoticeId) { onSentence(ordinal, id); } }}>{shortId(id)}</button>)}</li>;
        })}
      </ul>}
    </section>;
  })}</div>;
}
