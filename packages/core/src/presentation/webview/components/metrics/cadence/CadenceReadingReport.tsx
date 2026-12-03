import * as React from 'react';
import { CADENCE_LISTEN_SECTION_KINDS, type CadenceListenSectionKind, type CadenceListenReading } from '@shared/types/cadenceListenReport';
import { shortId } from './CadenceSentenceFacts';

const sectionTitles: Record<CadenceListenSectionKind, string> = {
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
}

export function CadenceReadingReport({ reading, earlierNoticeId, onSentence }: ReportProps) {
  const prefix = React.useId();
  return <div className="pm-cad-report">{CADENCE_LISTEN_SECTION_KINDS.map(kind => {
    const section = reading.sections?.find(item => item.kind === kind);
    if (!section) { return null; }
    const headingId = prefix + '-' + kind;
    const title = sectionTitles[kind];
    return <section key={kind} aria-labelledby={headingId} className="pm-cad-report-section">
      <h3 id={headingId}>{title}</h3>
      <p>{section.text}</p>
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
