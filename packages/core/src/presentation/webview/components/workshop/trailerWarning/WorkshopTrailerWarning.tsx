/**
 * The warning under a reply whose trailers were dropped (ADR 2026-12-04 D1,
 * D2; #71's design, frames 1, 2, 7 and 8). Centered under its reply, shaped
 * like the thread's other host lines: one sentence in the host's words,
 * then Try again (frames 3 to 6: slice 2) and Dismiss.
 *
 * - **The words are the host's tables'** (`workshopTrailerWarningText`) over
 *   the view's codes and counts. Nothing here names a group, file or quote.
 * - **A status, announced once** when the reply settles, never an alert.
 * - **Try again keeps its place and focus while the persona is asked,** and
 *   reads "Asking Jill again…"; Dismiss waits beside it. Both stay focusable.
 * - **Dismissed, focus moves to the reply,** never to the page: the warning
 *   hands focus back as it leaves.
 */

import * as React from 'react';
import type { WorkshopTrailerWarningView, WorkshopTurn } from '@messages';
import {
  workshopTrailerRetryButtonLabel,
  workshopTrailerRetryPendingLabel,
  workshopTrailerWarningText
} from '@shared/constants/workshopTrailerWarningWords';
import { Icon } from '@components/shared/Icon';

/** What the thread hands a warning: Dismiss, and what it waits for or came back with. */
export interface WorkshopTrailerWarningControls {
  dismiss: (turnId: string) => void;
  dismissing: ReadonlySet<string>;
  retry: (turnId: string) => void;
  retrying: ReadonlySet<string>;
  feedback: ReadonlyMap<string, string>;
}

export interface WorkshopTrailerWarningProps {
  turn: WorkshopTurn;
  view: WorkshopTrailerWarningView;
  controls?: WorkshopTrailerWarningControls;
  /** The reply the warning belongs to, when it is drawn under another's bubble (a merged retry answer, D6). */
  warnedTurnId?: string;
}

const TURN_ID_ATTRIBUTE = 'data-turn-id';

export const WorkshopTrailerWarning: React.FC<WorkshopTrailerWarningProps> = ({ turn, view, controls, warnedTurnId }) => {
  const root = React.useRef<HTMLDivElement>(null);
  const persona = turn.personaLabel ?? 'The persona';
  const text = workshopTrailerWarningText(view, persona);
  const warned = warnedTurnId ?? turn.id;
  const asking = controls?.retrying.has(warned) ?? false;
  const waiting = asking || (controls?.dismissing.has(warned) ?? false);
  const refusal = controls?.feedback.get(warned);
  const after = refusal ?? text.note;

  // A warning that leaves while it holds focus hands it to its reply (the design's frame 8).
  React.useLayoutEffect(() => {
    const element = root.current;
    return () => {
      if (element && element.contains(document.activeElement)) {
        const reply = [...document.querySelectorAll<HTMLElement>(`[${TURN_ID_ATTRIBUTE}]`)]
          .find((candidate) => candidate.getAttribute(TURN_ID_ATTRIBUTE) === turn.id);
        reply?.focus();
      }
    };
  }, [turn.id]);

  return (
    <div ref={root} className="pm-ws-trailer-warning" role="group" aria-label={text.label}>
      <div className="pm-ws-trailer-warning-in">
        <p className="pm-ws-trailer-warning-text" role="status">
          <Icon name="alert" size={14} />
          <span>
            <b>{text.lead}</b>
            {text.why && <> {text.why}</>}
            {text.lines.length > 0 && (
              <ul>
                {text.lines.map((line) => <li key={line}>{line}</li>)}
              </ul>
            )}
            {after && <span className="pm-ws-trailer-warning-after">{after}</span>}
          </span>
        </p>
        <span className="pm-ws-trailer-warning-actions">
          {view.retry === 'offered' && (asking
            ? (
              <button type="button" className="pm-ws-trailer-warning-asked" aria-disabled="true">
                <span className="pm-ws-trailer-warning-dot" aria-hidden="true" />
                {workshopTrailerRetryPendingLabel(persona)}
              </button>
            )
            : (
              <button
                type="button"
                className="pm-ws-trailer-warning-retry"
                aria-label={workshopTrailerRetryButtonLabel(persona)}
                aria-disabled={waiting || undefined}
                onClick={() => {
                  if (!waiting) {
                    controls?.retry(warned);
                  }
                }}
              >
                Try again
              </button>
            ))}
          <button
            type="button"
            aria-disabled={waiting || undefined}
            onClick={() => {
              if (!waiting) {
                controls?.dismiss(warned);
              }
            }}
          >
            Dismiss
          </button>
        </span>
      </div>
    </div>
  );
};
