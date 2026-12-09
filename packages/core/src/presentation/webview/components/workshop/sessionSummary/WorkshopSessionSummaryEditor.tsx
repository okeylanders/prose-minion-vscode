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
 * - **Draft again** (or Suggest a draft) asks the helper for this saved
 *   session by id; the host reads the file. A draft beside the writer's own
 *   words is offered, never written over them.
 * - It posts nothing: Save summary hands the text to the browser, and the
 *   host decides who wrote it.
 */

import * as React from 'react';
import type { WorkshopSessionSummary } from '@messages';
import type { WorkshopSessionDraftAnswer } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import { useWorkshopSessionSheetDraft } from '@hooks/domain/workshop/controllers/useWorkshopSessionSheetDraft';
import { WorkshopSessionChangesList } from './WorkshopSessionChangesList';
import { WorkshopSessionTopicsField } from './WorkshopSessionTopicsField';
import { workshopTopicsCount, workshopTopicsOverSaveReason } from '@utils/workshop/workshopSessionSummaryView';
import { WORKSHOP_TOPICS_CONTROL_WORDS, workshopTopicsLine } from '@utils/workshop/workshopSessionDraftSheet';

/** A saved session's draft, by its id (ADR 2026-12-04 D7). */
export interface WorkshopSessionRowDraft {
  readonly answer?: WorkshopSessionDraftAnswer;
  ask: (sessionId: string) => string;
  stop: (sessionId: string) => void;
}

export interface WorkshopSessionSummaryEditorProps {
  session: WorkshopSessionSummary;
  /** The row's actions are off (a run, a pending action, or no saving). */
  disabled: boolean;
  saving: boolean;
  /** Draft again and Suggest a draft; absent, the editor offers neither. */
  draft?: WorkshopSessionRowDraft;
  onSave: (topics: string) => void;
  onCancel: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionSummaryEditor: React.FC<WorkshopSessionSummaryEditorProps> = ({
  session,
  disabled,
  saving,
  draft,
  onSave,
  onCancel
}) => {
  const held = session.description?.topics;
  const sessionId = session.sessionId;
  const sheet = useWorkshopSessionSheetDraft({
    open: true,
    fallbackName: session.title,
    heldTopics: held,
    askOnOpen: false,
    answer: draft?.answer,
    ask: React.useCallback(() => draft?.ask(sessionId) ?? '', [draft, sessionId]),
    stop: React.useCallback(() => draft?.stop(sessionId), [draft, sessionId])
  });
  const text = sheet.topics.text;
  const ids = { box: React.useId(), reason: React.useId() };
  const over = workshopTopicsCount(text).over;
  const unchanged = text.trim() === (held?.text ?? '');
  const blocked = disabled || saving || over > 0 || unchanged || sheet.topics.drafting;
  // The row's control sits with Save summary and Cancel (design "Editing a summary from its row").
  const control = draft ? workshopTopicsLine(sheet.topics, session.turnCount).control : undefined;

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
        <WorkshopSessionTopicsField
          state={sheet.topics}
          roomTurns={session.turnCount}
          disabled={saving}
          live
          autoFocus
          canDraft={false}
          onType={sheet.typeTopics}
          onDraft={sheet.draftTopics}
          onUseOffer={sheet.useOffer}
          onKeepOffer={sheet.keepOffer}
        />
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
            aria-describedby={over > 0 ? ids.reason : undefined}
            onClick={() => { if (!blocked) { onSave(text); } }}
          >
            {saving ? 'Saving…' : 'Save summary'}
          </button>
          <button className="pm-ws-session-secondary" type="button" disabled={saving} onClick={onCancel}>Cancel</button>
          {control && (
            <button className="pm-ws-session-link" type="button" disabled={saving || disabled} onClick={sheet.draftTopics}>
              {WORKSHOP_TOPICS_CONTROL_WORDS[control]}
            </button>
          )}
          {over > 0 && <span id={ids.reason} hidden>{workshopTopicsOverSaveReason(over)}</span>}
        </div>
      </section>
    </div>
  );
};
