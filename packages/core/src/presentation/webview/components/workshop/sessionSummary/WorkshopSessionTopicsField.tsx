/**
 * Topics discussed (design "Summary"): the box, its counter, the over-limit
 * error, the provenance line with its control, and a draft offered beside
 * the writer's own words (state 5). Shared by the Save sheet and a browser
 * row's summary editor.
 *
 * - **Labelled** "Topics discussed", described by the provenance line, the
 *   counter and, when over, the error (`role="alert"`, `aria-invalid`).
 * - **The provenance line speaks** only while a draft runs or has just
 *   settled, and only when the sheet lets it (`live`): when the name and the
 *   topics land from one call, the name line speaks.
 */

import * as React from 'react';
import {
  WORKSHOP_TOPICS_CONTROL_WORDS,
  workshopTopicsLine,
  type WorkshopTopicsFieldState
} from '@utils/workshop/workshopSessionDraftSheet';
import { workshopTopicsCount, workshopTopicsOverWords } from '@utils/workshop/workshopSessionSummaryView';

export interface WorkshopSessionTopicsFieldProps {
  state: WorkshopTopicsFieldState;
  /** The room's turns now, for a machine's "N turns since". */
  roomTurns: number;
  disabled: boolean;
  /** Whether the provenance line may speak (design "Accessibility"). */
  live: boolean;
  autoFocus?: boolean;
  /** Whether a draft can be asked for here; without it the line offers no control. */
  canDraft?: boolean;
  onType: (text: string) => void;
  onDraft: () => void;
  onUseOffer: () => void;
  onKeepOffer: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionTopicsField: React.FC<WorkshopSessionTopicsFieldProps> = ({
  state,
  roomTurns,
  disabled,
  live,
  autoFocus,
  canDraft = true,
  onType,
  onDraft,
  onUseOffer,
  onKeepOffer
}) => {
  const ids = { box: React.useId(), count: React.useId(), prov: React.useId(), error: React.useId() };
  const count = workshopTopicsCount(state.text);
  const over = count.over > 0;
  const shown = workshopTopicsLine(state, roomTurns);
  const line = canDraft ? shown : { ...shown, control: undefined };
  const speaks = live && state.announce;

  return (
    <div className="pm-ws-session-summary-part">
      <div className="pm-ws-session-summary-label">
        <label htmlFor={ids.box}>Topics discussed</label>
        <small id={ids.count} className={over ? 'pm-over' : undefined}>{count.label}</small>
      </div>
      <textarea
        id={ids.box}
        value={state.text}
        autoFocus={autoFocus}
        rows={3}
        placeholder={line.placeholder}
        disabled={disabled}
        aria-invalid={over ? true : undefined}
        aria-describedby={[line.words || line.control ? ids.prov : '', ids.count, over ? ids.error : ''].filter(Boolean).join(' ')}
        onChange={(event) => onType(event.target.value)}
      />
      {over && <p className="pm-ws-session-summary-error" id={ids.error} role="alert">{workshopTopicsOverWords(count.over)}</p>}
      {(line.words || line.control) && (
        <p className="pm-ws-session-summary-prov" id={ids.prov} role={speaks ? 'status' : undefined}>
          {line.words && <span>{line.words}</span>}
          {line.control && (
            <button className="pm-ws-session-link" type="button" disabled={disabled} onClick={onDraft}>
              {WORKSHOP_TOPICS_CONTROL_WORDS[line.control]}
            </button>
          )}
        </p>
      )}
      {state.offer && (
        <div className="pm-ws-session-summary-offer" role="group" aria-label="The helper’s draft of the topics">
          <strong>The helper’s draft</strong>
          {state.offer.text}
          <div>
            <button className="pm-ws-session-quiet" type="button" disabled={disabled} onClick={onUseOffer}>Use this draft</button>
            <button className="pm-ws-session-quiet" type="button" disabled={disabled} onClick={onKeepOffer}>Keep mine</button>
          </div>
        </div>
      )}
    </div>
  );
};
