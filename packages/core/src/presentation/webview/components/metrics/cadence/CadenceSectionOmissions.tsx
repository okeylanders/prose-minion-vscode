import * as React from 'react';
import type { CadenceListenSectionOmission, CadenceListenSectionOmissionReason } from '@shared/types/cadenceListenReport';
import { sectionTitles } from './CadenceReadingReport';

const reasonText: Record<CadenceListenSectionOmissionReason, string> = {
  unknownKind: 'The reply used an unrecognized section type.',
  duplicateKind: 'The reply already contained a verified section of this type.',
  malformed: 'The section was incomplete or had an invalid format.',
  missingEvidence: 'The section cited no measured sentences or findings.',
  invalidSentence: 'A sentence reference was invalid or the list exceeded the supported length.',
  invalidFinding: 'The finding references were invalid. Each reference must identify a finding once.',
  rejectedFinding: 'A finding cited by the section did not pass its own checks.',
  unreadableQuote: 'Cadence could not read a quotation in the section.',
  unmatchedQuote: 'A quotation did not match the text of the cited sentences.',
  quantitativeProse: 'The section supplied a figure, count or stress pattern in its prose. Cadence takes these from the measurement.'
};

export function CadenceSectionOmissions({ total, omissions }: { total?: number; omissions?: readonly CadenceListenSectionOmission[] }) {
  if (!total) { return null; }
  return <>
    <p className="pm-cad-hint">{total} {total === 1
      ? 'report section was left out.' : 'report sections were left out.'}</p>
    {!!omissions?.length && <details className="pm-cad-omissions">
      <summary>Why sections were left out</summary>
      {omissions.length < total && <p>Showing reasons for {omissions.length} of {total} sections.</p>}
      <ul>{omissions.map(({ kind, reason }, index) => <li key={index}>
        <strong>{kind ? sectionTitles[kind] : 'Unidentified section'}</strong> {reasonText[reason]}
      </li>)}</ul>
    </details>}
  </>;
}
