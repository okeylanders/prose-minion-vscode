/**
 * The Save sheet's Summary section (design "Summary"; ADR 2026-12-04 D3):
 * Topics discussed, then Changes performed, the host's own lines from the
 * room's records.
 */

import * as React from 'react';
import type { WorkshopSessionChanges } from '@messages';
import { WorkshopSessionChangesList } from './WorkshopSessionChangesList';
import { WorkshopSessionTopicsField, type WorkshopSessionTopicsFieldProps } from './WorkshopSessionTopicsField';

export interface WorkshopSessionSummarySectionProps extends WorkshopSessionTopicsFieldProps {
  changes: WorkshopSessionChanges | undefined;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionSummarySection: React.FC<WorkshopSessionSummarySectionProps> = ({ changes, ...topics }) => {
  const ids = { head: React.useId(), changes: React.useId() };
  return (
    <section className="pm-ws-session-summary" aria-labelledby={ids.head}>
      <div className="pm-ws-session-summary-head">
        <h3 id={ids.head}>Summary</h3>
        <p>Searchable in the session browser. Personas see it when they look through past sessions.</p>
      </div>
      <WorkshopSessionTopicsField {...topics} />
      <div className="pm-ws-session-summary-part" role="group" aria-labelledby={ids.changes}>
        <div className="pm-ws-session-summary-label">
          <span id={ids.changes}>Changes performed</span>
          <small>listed from this session’s records</small>
        </div>
        <WorkshopSessionChangesList changes={changes} />
      </div>
    </section>
  );
};
