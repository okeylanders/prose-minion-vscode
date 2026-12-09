/**
 * A browser row's summary (ADR 2026-12-04 D5; design "The session browser"),
 * in place of the preview line: TOPICS (two lines, whole when the search
 * matched them, the matched words marked), CHANGES (counts only, design
 * Q13), and who wrote the topics. A row from an index written before the
 * summary keeps its preview.
 */

import * as React from 'react';
import type { WorkshopSessionSummary } from '@messages';
import { workshopSessionChangesRowText } from '@shared/utils/workshopSessionChanges';
import { workshopMarkedSegments, workshopRowTopicsProvenance } from '@utils/workshop/workshopSessionSummaryView';

export interface WorkshopSessionRowSummaryProps {
  session: WorkshopSessionSummary;
  /** The browser's search, marked in the topics when the row was found by them. */
  query: string;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionRowSummary: React.FC<WorkshopSessionRowSummaryProps> = ({ session, query }) => {
  const topics = session.description?.topics;
  if (!topics && !session.changes) {
    return session.preview ? (
      <div className="pm-ws-session-row-preview" title={session.preview}>
        {session.preview}
      </div>
    ) : null;
  }
  const matched = session.matchedIn === 'summary';
  return (
    <div className="pm-ws-session-row-summary">
      {topics && (
        <p className={`pm-topics${matched ? ' pm-open' : ''}`} title={topics.text}>
          <i>Topics</i>
          {matched
            ? workshopMarkedSegments(topics.text, query).map((segment, index) => segment.marked
              ? <mark key={index}>{segment.text}</mark>
              : <React.Fragment key={index}>{segment.text}</React.Fragment>)
            : topics.text}
        </p>
      )}
      {session.changes && (
        <p className="pm-changes"><i>Changes</i>{workshopSessionChangesRowText(session.changes)}</p>
      )}
      <p className="pm-prov">{workshopRowTopicsProvenance(topics)}</p>
    </div>
  );
};
