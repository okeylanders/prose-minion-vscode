/**
 * One row of the Reports tab (#86 D2–D7; ADR 2026-12-15 addendum R4–R7),
 * through the shared `SavedItemRow` with `noRename`: the tool's name, its
 * standing badge in #81's words, a meta line (date, time, origin, span,
 * model, cost), and Open. Delete is the shared row's utility and confirm.
 *
 * - **Newest per tool:** a newest row with earlier versions has an "N earlier
 *   versions" toggle; the versions draw beneath it (`nested`).
 * - **By date and by tool,** each row names its file and has its own Open
 *   file (D2); by file, the group heading has it.
 *
 * The cost words come from `savedReportCostWords`, the one formatter of a
 * saved report's cost (#88).
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { SavedItemRow, type SavedItemRowControls } from '@components/fulltab/SavedItemRow';
import type { WorkshopReportItem } from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';
import { WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS } from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import {
  SAVED_REPORT_ORIGIN_WORDS, SAVED_REPORT_STANDING_WORDS, savedReportCostWords, savedReportSpanWords
} from '@utils/savedReportWords';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** "15 Dec 2026 at 14:06", for names. */
export function workshopReportWhen(createdAt: string): string {
  const date = new Date(createdAt);
  return `${day.format(date)} at ${time.format(date)}`;
}

/** The meta line's parts: date, time, origin, span, model, cost. */
export function workshopReportMetaParts(item: Pick<WorkshopReportItem, 'row'>): string[] {
  const { row } = item;
  const date = new Date(row.createdAt);
  return [
    day.format(date), time.format(date), SAVED_REPORT_ORIGIN_WORDS[row.origin], savedReportSpanWords(row.selection),
    row.model, savedReportCostWords(row)
  ];
}

export interface WorkshopReportBrowserRowProps {
  item: WorkshopReportItem;
  controls: SavedItemRowControls;
  /** By date or by tool: the row names its file and opens it (#86 D2). */
  showsFile: boolean;
  expanded: boolean;
  note?: string;
  onOpen: (item: WorkshopReportItem) => void;
  onToggleEarlier: (item: WorkshopReportItem) => void;
  onOpenFile: (item: WorkshopReportItem) => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReportBrowserRow: React.FC<WorkshopReportBrowserRowProps> = ({
  item, controls, showsFile, expanded, note, onOpen, onToggleEarlier, onOpenFile
}) => {
  const { row, file } = item;
  const tool = workshopToolLabel(row.toolId);
  const parts = workshopReportMetaParts(item);
  const name = `${tool} on ${file.displayPath}, ${workshopReportWhen(row.createdAt)}`;
  const unavailable = file.unavailable ? WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS[file.unavailable] : undefined;
  const rowElement = (
    <SavedItemRow
      title={item.nested ? `${tool}, ${workshopReportWhen(row.createdAt)}` : tool}
      disabled={false}
      noRename
      glyph={<span className="pm-ws-report-glyph" aria-hidden="true"><Icon name="doc" size={16} /></span>}
      badges={<span className={`pm-ws-report-badge pm-ws-report-badge-${row.standing}`}>{SAVED_REPORT_STANDING_WORDS[row.standing]}</span>}
      metaTitle={parts.join(' · ')}
      meta={parts.flatMap((part, index) => (index === 0 ? [<span key={index}>{part}</span>]
        : [<span key={`dot-${index}`} aria-hidden="true">·</span>, <span key={index}>{part}</span>]))}
      extra={
        <>
          {showsFile && (
            <div className="pm-ws-report-row-file">
              <span title={file.displayPath}>{file.displayPath}</span>
              <button
                className="pm-ws-session-quiet"
                type="button"
                aria-disabled={unavailable ? true : undefined}
                aria-label={`Open file ${file.displayPath}`}
                title={unavailable}
                onClick={() => { if (!unavailable) { onOpenFile(item); } }}
              >
                Open file
              </button>
            </div>
          )}
          {!item.nested && item.earlier > 0 && (
            <button
              className="pm-ws-session-quiet pm-ws-report-earlier-toggle"
              type="button"
              aria-expanded={expanded}
              onClick={() => onToggleEarlier(item)}
            >
              <Icon name={expanded ? 'x' : 'list'} size={12} />
              {` ${item.earlier} earlier ${item.earlier === 1 ? 'version' : 'versions'}`}
            </button>
          )}
          {item.snippets?.map((snippet, index) => (
            <p className="pm-ws-report-snippet" key={index}>
              {snippet.before}<mark>{snippet.hit}</mark>{snippet.after}
            </p>
          ))}
          {note && <p className="pm-ws-report-row-note" role="status">{note}</p>}
        </>
      }
      renameLabel="Rename report"
      primary={
        <button
          className={item.nested ? 'pm-ws-session-secondary' : 'pm-ws-session-primary'}
          type="button"
          aria-label={`Open ${name}`}
          onClick={() => onOpen(item)}
        >
          Open
        </button>
      }
      controls={controls}
      onOpen={() => onOpen(item)}
    />
  );
  return item.nested
    ? <div className="pm-ws-report-nested">{rowElement}</div>
    : rowElement;
};
