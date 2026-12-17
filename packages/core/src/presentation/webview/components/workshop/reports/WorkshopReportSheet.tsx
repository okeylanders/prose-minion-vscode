/**
 * A saved report, opened from the Reports tab (#86 D6; ADR 2026-12-15
 * addendum R5): read-only, in the Workshop's text sheet chrome, its Markdown
 * through the shared sanitized renderer. Copy, Open file, Delete and Close.
 *
 * - **An earlier version says so** and offers the walk's current one, when
 *   the walk holds it (`currentId`).
 * - **Open file** is off but focusable for a file no longer at its path.
 * - **Delete** asks first, focus on Keep, as the list's rows do (D7).
 *
 * Presentational: the report and every action come in as props.
 */

import * as React from 'react';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { LoadingState } from '@components/shared/LoadingState';
import { WorkshopModalShell } from '@components/workshop/WorkshopModalShell';
import type { WorkshopReportSheet as SheetState } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import { WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS } from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { countWords } from '@/utils/textUtils';
import { SAVED_REPORT_ORIGIN_WORDS, savedReportCostWords, savedReportSpanWords } from '@utils/savedReportWords';

const TITLE_ID = 'pm-ws-report-sheet-title';
const stamp = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const STANDING_NOTE: Readonly<Record<'earlier' | 'unsaved' | 'unavailable', string>> = {
  earlier: 'From an earlier version. The file has changed since this report ran.',
  unsaved: 'From unsaved text. The file as saved differs from what this report read.',
  unavailable: 'The saved file couldn’t be checked, so this report isn’t marked current.'
};

export interface WorkshopReportSheetProps {
  sheet: SheetState | null;
  onClose: () => void;
  onCopy: () => void;
  onOpenFile: (fileKey: string) => void;
  onDelete: (rowId: string) => void;
  onShowCurrent: (rowId: string) => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReportSheet: React.FC<WorkshopReportSheetProps> = ({ sheet, onClose, onCopy, onOpenFile, onDelete, onShowCurrent }) => {
  const [confirming, setConfirming] = React.useState(false);
  const keepRef = React.useRef<HTMLButtonElement>(null);
  const deleteRef = React.useRef<HTMLButtonElement>(null);
  const rowId = sheet?.row.id;
  React.useEffect(() => { setConfirming(false); }, [rowId]);
  React.useEffect(() => { if (confirming) { keepRef.current?.focus(); } }, [confirming]);
  if (!sheet) {
    return null;
  }
  const { row } = sheet;
  const tool = workshopToolLabel(row.toolId);
  const unavailable = sheet.fileUnavailable ? WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS[sheet.fileUnavailable] : undefined;
  const words = sheet.markdown ? countWords(sheet.markdown) : 0;
  const standingNote = row.standing === 'current' ? undefined : STANDING_NOTE[row.standing];
  return (
    <WorkshopModalShell open titleId={TITLE_ID} closeLabel="Close saved report" className="pm-ws-text-sheet pm-ws-report-sheet" onClose={onClose}>
      <div className="pm-ws-session-sheet-head">
        <div>
          <div className="pm-ws-eyebrow">Saved report · {stamp.format(new Date(row.createdAt))}</div>
          <h2 id={TITLE_ID}>{tool}</h2>
          <p>{sheet.displayPath}</p>
          <p className="pm-ws-report-sheet-meta">
            {[savedReportSpanWords(row.selection), SAVED_REPORT_ORIGIN_WORDS[row.origin], row.model, savedReportCostWords(row.costUsd)].join(' · ')}
          </p>
        </div>
        <WorkshopModalShell.CloseButton />
      </div>
      <div className="pm-ws-text-sheet-body">
        {standingNote && !sheet.loading && !sheet.error && (
          <div className={`pm-ws-text-sheet-notice pm-ws-report-standing-note pm-ws-report-standing-${row.standing}`} role="note">
            <span>{standingNote}</span>
            {sheet.currentId && (
              <button className="pm-ws-session-secondary" type="button" onClick={() => onShowCurrent(sheet.currentId!)}>
                Show the current one
              </button>
            )}
          </div>
        )}
        {sheet.error && <div className="pm-ws-text-sheet-notice" role="alert">{sheet.error}</div>}
        {sheet.loading ? (
          <LoadingState className="pm-ws-browser-loading">Opening the report…</LoadingState>
        ) : sheet.markdown !== undefined ? (
          <div className="pm-ws-text-sheet-pane pm-ws-text-sheet-pane-on">
            <div className="pm-ws-text-sheet-preview" tabIndex={0} aria-label={`${tool} report`}>
              <MarkdownRenderer content={sheet.markdown} />
            </div>
          </div>
        ) : null}
        {confirming && (
          <div className="pm-ws-report-sheet-confirm" role="group" aria-label="Confirm report deletion">
            <span>Delete this {tool} report? Your chapter and other versions stay as they are.</span>
            <button ref={keepRef} className="pm-ws-session-secondary" type="button"
              onClick={() => { setConfirming(false); deleteRef.current?.focus(); }}>Keep</button>
            <button className="pm-ws-session-secondary pm-ws-report-delete" type="button" onClick={() => onDelete(row.id)}>Delete report</button>
          </div>
        )}
      </div>
      <footer className="pm-ws-session-sheet-foot">
        <span>Read-only{words ? ` · ${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}` : ''}{unavailable ? ` · ${unavailable}` : ''}</span>
        <button className="pm-ws-session-secondary" type="button" disabled={!sheet.markdown} onClick={onCopy}>Copy</button>
        <button
          className="pm-ws-session-secondary"
          type="button"
          aria-disabled={unavailable ? true : undefined}
          title={unavailable}
          onClick={() => { if (!unavailable) { onOpenFile(row.fileKey); } }}
        >
          Open file
        </button>
        <button ref={deleteRef} className="pm-ws-session-secondary pm-ws-report-delete" type="button" disabled={confirming} onClick={() => setConfirming(true)}>
          Delete
        </button>
        <button className="pm-ws-session-secondary" type="button" onClick={onClose}>Close</button>
      </footer>
    </WorkshopModalShell>
  );
};
