/**
 * A persona's saved-session link (ADR 2026-12-04 D13; #70's design): one
 * chip in the reply's footer row, where Go to message sits, and the line
 * under the row that says what a press came to.
 *
 * - **The writer presses it;** nothing opens by itself, and nothing asks
 *   first: no room is replaced.
 * - **Pressed, it keeps its place and focus,** dashed, "Opening …"; a
 *   second press does nothing. A chip that can't act stays focusable, with
 *   its line as its description.
 * - **An unsaved open tab's link** (ADR 2026-10-05, amendment 2026-12-29 T6)
 *   is the same chip: "Show the other tab".
 * - **Not color alone:** opened is a check; a problem is the alert icon and
 *   the words.
 */

import * as React from 'react';
import type { WorkshopOpenSavedSessionResultPayload, WorkshopTurn } from '@messages';
import { Icon } from '@components/shared/Icon';
import { workshopSavedSessionChipView } from '@utils/workshop/workshopSavedSessionOpenView';

export interface WorkshopSavedSessionOpenControls {
  /** The saved list's title for a session, when the webview holds it. */
  titleOf: (sessionId: string) => string | undefined;
  opening: ReadonlySet<string>;
  results: ReadonlyMap<string, WorkshopOpenSavedSessionResultPayload>;
  open: (turnId: string) => void;
}

/** The chip and its note; the footer draws the chip in its row and the note under it. */
export function workshopSavedSessionChipParts(
  turn: WorkshopTurn,
  controls: WorkshopSavedSessionOpenControls
): { chip: React.ReactNode; note: React.ReactNode } | undefined {
  const link = turn.goToSavedSession ?? turn.goToOpenTab;
  if (!link) {
    return undefined;
  }
  const view = workshopSavedSessionChipView({
    title: controls.titleOf(link.sessionId),
    tab: !turn.goToSavedSession,
    personaLabel: turn.personaLabel ?? '',
    atMessage: link.turnId !== undefined,
    opening: controls.opening.has(turn.id),
    result: controls.results.get(turn.id)
  });
  const noteId = `pm-ws-open-session-note-${turn.id}`;
  const inert = view.state === 'opening' || view.state === 'gone';
  const chip = (
    <button
      type="button"
      className={`pm-ws-offer pm-ws-open-session${view.state === 'opening' ? ' pm-ws-offer-asked' : ''}${view.state === 'opened' ? ' pm-ws-open-session-opened' : ''}`}
      aria-disabled={inert ? true : undefined}
      aria-label={view.label}
      title={view.state === 'opening' ? undefined : view.label}
      aria-describedby={view.note ? noteId : undefined}
      onClick={() => { if (!inert) { controls.open(turn.id); } }}
    >
      {view.state === 'opening'
        ? <><span className="pm-ws-offer-dot" aria-hidden="true" /><span>{view.tab ? 'Showing' : 'Opening'}</span>
          <span className="pm-ws-open-session-title">{quoted(view)}</span><span>…</span></>
        : <><Icon name={view.state === 'opened' ? 'check' : 'external'} size={12} /><span>{view.tab ? 'Show' : 'Open'}</span>
          <span className="pm-ws-open-session-title">{quoted(view)}</span>{!view.tab && <span>in a new tab</span>}
          {view.atMessage && <span className="pm-ws-open-session-at">· at this message</span>}</>}
    </button>
  );
  const note = view.note && (
    <p id={noteId} className={`pm-ws-open-session-note${view.note.warn ? ' pm-ws-open-session-note-warn' : ''}`} role="status">
      {view.note.warn && <Icon name="alert" size={13} />}
      <span>{view.note.text}</span>
    </p>
  );
  return { chip, note };
}

/** A known title between quotation marks; the fallback ("a saved session") plain. */
function quoted(view: { readonly title: string; readonly titled: boolean }): string {
  return view.titled ? `“${view.title}”` : view.title;
}
