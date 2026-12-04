/**
 * A browser row's summary editor (ADR 2026-12-04 D5; design "Editing a
 * summary from its row"): Topics discussed, its counter and provenance, the
 * session's changes with their file names, and Save summary and Cancel.
 *
 * - **Leaving the box never saves** (design Q14): a paragraph is too much to
 *   commit by accident. Escape cancels and hands focus back to the row's
 *   button, without closing the browser.
 * - **Over the limit** the box is invalid and Save summary stays focusable,
 *   `aria-disabled`, described by why.
 * - It posts nothing: Save summary hands the text to the browser, and the
 *   host decides who wrote it.
 */

import * as React from 'react';
import type { WorkshopSessionSummary } from '@messages';
import { WorkshopSessionChangesList } from './WorkshopSessionChangesList';
import {
  workshopTopicsCount,
  workshopTopicsOverSaveReason,
  workshopTopicsOverWords,
  workshopTopicsProvenance
} from '@utils/workshop/workshopSessionSummaryView';

export interface WorkshopSessionSummaryEditorProps {
  session: WorkshopSessionSummary;
  /** The row's actions are off (a run, a pending action, or no saving). */
  disabled: boolean;
  saving: boolean;
  onSave: (topics: string) => void;
  onCancel: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionSummaryEditor: React.FC<WorkshopSessionSummaryEditorProps> = ({
  session,
  disabled,
  saving,
  onSave,
  onCancel
}) => {
  const held = session.description?.topics;
  const [text, setText] = React.useState(held?.text ?? '');
  const ids = { box: React.useId(), count: React.useId(), prov: React.useId(), error: React.useId(), reason: React.useId() };
  const count = workshopTopicsCount(text);
  const over = count.over > 0;
  const unchanged = text.trim() === (held?.text ?? '');
  const blocked = disabled || saving || over || unchanged;
  const provenance = held && text.trim() === held.text ? workshopTopicsProvenance(held, session.turnCount) : text.trim() ? 'Written by you.' : undefined;

  return (
    <div
      className="pm-ws-session-row-summary-edit"
      // A press inside the editor never opens the row.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <section className="pm-ws-session-summary" aria-label={`Summary of ${session.title}`}>
        <div className="pm-ws-session-summary-part">
          <div className="pm-ws-session-summary-label">
            <label htmlFor={ids.box}>Topics discussed</label>
            <small id={ids.count} className={over ? 'pm-over' : undefined}>{count.label}</small>
          </div>
          <textarea
            id={ids.box}
            value={text}
            autoFocus
            rows={3}
            placeholder="What was this session about? Optional."
            disabled={saving}
            aria-invalid={over ? true : undefined}
            aria-describedby={[provenance ? ids.prov : '', ids.count, over ? ids.error : ''].filter(Boolean).join(' ')}
            onChange={(event) => setText(event.target.value)}
          />
          {over && <p className="pm-ws-session-summary-error" id={ids.error} role="alert">{workshopTopicsOverWords(count.over)}</p>}
          {provenance && <p className="pm-ws-session-summary-prov" id={ids.prov}><span>{provenance}</span></p>}
        </div>
        <div className="pm-ws-session-summary-part" role="group" aria-labelledby={`${ids.box}-changes`}>
          <div className="pm-ws-session-summary-label">
            <span id={`${ids.box}-changes`}>Changes performed</span>
            <small>listed from this session’s records</small>
          </div>
          <WorkshopSessionChangesList changes={session.changes} />
        </div>
        <div className="pm-ws-session-row-summary-actions">
          <button
            className="pm-ws-session-primary"
            type="button"
            aria-disabled={blocked ? true : undefined}
            aria-describedby={over ? ids.reason : undefined}
            onClick={() => { if (!blocked) { onSave(text); } }}
          >
            {saving ? 'Saving…' : 'Save summary'}
          </button>
          <button className="pm-ws-session-secondary" type="button" disabled={saving} onClick={onCancel}>Cancel</button>
          {over && <span id={ids.reason} hidden>{workshopTopicsOverSaveReason(count.over)}</span>}
        </div>
      </section>
    </div>
  );
};
