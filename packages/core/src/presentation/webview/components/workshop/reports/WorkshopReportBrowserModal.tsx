/**
 * WorkshopReportBrowserModal — the Reports tab (#86 phase 1; ADR 2026-12-15
 * addendum). The other tabs' shape, through the full tabs'
 * `SavedItemBrowserModal`:
 *
 * - **Group by** File (the default), Date or Tool (D2). By file, each heading
 *   is the file's path with its counts and Open file; a file no longer at its
 *   path says so, its Open file off but focusable (D11).
 * - **Show** (Newest per tool, All versions) and **Version** (Any, Current,
 *   Earlier) are radio groups with counts (D3).
 * - **Search** (D9 as the addendum's R8 replaced it): file and tool names
 *   over the rows held, and report text on the host, over the whole
 *   listing, with its coverage and Search further; a hit shows its snippets.
 * - **Coverage:** files read of files listed, Load more, report files that
 *   didn't read counted, never named (D10, D12).
 * - **Session only** in #81's words (D13).
 * - **Delete** is the shared row's confirm, focus on Keep (D7).
 * - No "This conversation" section: a report belongs to a file (D8).
 *
 * Presentational: rows come through `useWorkshopReportBrowser`, and every
 * action is a callback.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { LoadingState } from '@components/shared/LoadingState';
import { SavedItemBrowserModal, type SavedItemGrouping } from '@components/fulltab/SavedItemBrowserModal';
import type { UseWorkshopReportBrowserReturn } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import {
  WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS,
  WORKSHOP_REPORT_SHOWS,
  WORKSHOP_REPORT_VERSIONS,
  groupReportsByDate,
  groupReportsByFile,
  groupReportsByTool,
  reportCounts,
  reportCoverageLine,
  reportEmptyText,
  reportFileCounts,
  reportItems,
  reportSearchCoverageNote,
  reportTextSearchLine,
  reportUnreadableLine,
  type WorkshopReportItem
} from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { SAVED_REPORT_SESSION_HINT } from '@utils/savedReportWords';
import { WorkshopReportBrowserRow, workshopReportWhen } from './WorkshopReportBrowserRow';
import { WorkshopReportChips } from './WorkshopReportChips';

export interface WorkshopReportBrowserModalProps {
  browser: Pick<UseWorkshopReportBrowserReturn,
    'savingOff' | 'openSavingSetting' | 'browserOpen' | 'files' | 'coverage' | 'durability' | 'sessionReason' | 'loading' | 'error' | 'refreshOffered' |
    'rowNotes' | 'expanded' | 'query' | 'show' | 'version' | 'setQuery' | 'setShow' | 'setVersion' | 'toggleEarlier' |
    'openReport' | 'deleteReport' | 'openFile' | 'loadMore' | 'refresh' | 'closeBrowser' | 'textSearch' | 'searchFurther'>;
  /** The screen's tab row. */
  tabs?: React.ReactNode;
  now?: Date;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopReportBrowserModal: React.FC<WorkshopReportBrowserModalProps> = ({ browser, tabs, now }) => {
  const { files, coverage, query, show, version, expanded, textSearch } = browser;
  // The host's hits count only for the query they answer.
  const textMatches = textSearch && textSearch.query === query ? textSearch.matches : undefined;
  const items = React.useMemo(() => reportItems(files, { show, version, query, expanded, ...(textMatches && { textMatches }) }),
    [files, show, version, query, expanded, textMatches]);
  const counts = React.useMemo(() => reportCounts(files, { show, version, query, ...(textMatches && { textMatches }) }),
    [files, show, version, query, textMatches]);
  const textLine = textSearch && textSearch.query === query && !textSearch.loading
    ? reportTextSearchLine(textSearch.coverage, textSearch.continueFrom !== undefined) : undefined;
  // The browser owns the grouping; it groups before it draws the headings and rows, which read this.
  const grouped = React.useRef<'file' | 'date' | 'tool'>('file');
  const groupings = React.useMemo<ReadonlyArray<SavedItemGrouping<WorkshopReportItem>>>(() => [
    { key: 'file', label: 'File', group: (list) => { grouped.current = 'file'; return groupReportsByFile(list); } },
    { key: 'date', label: 'Date', group: (list) => { grouped.current = 'date'; return groupReportsByDate(list, now); } },
    { key: 'tool', label: 'Tool', group: (list) => { grouped.current = 'tool'; return groupReportsByTool(list); } }
  ], [now]);
  const filesByKey = React.useMemo(() => new Map(files.map((file) => [file.fileKey, file])), [files]);
  const firstRead = browser.loading && files.length === 0 && !coverage;
  const coverageLine = reportCoverageLine(coverage);
  const unreadable = reportUnreadableLine(coverage);
  const searchNote = reportSearchCoverageNote(query, coverage);
  const canLoadMore = coverage?.done === false && !browser.loading;
  const filtered = show !== 'newest' || version !== 'any';
  const session = browser.durability === 'session';

  return (
    <SavedItemBrowserModal<WorkshopReportItem>
      open={browser.browserOpen}
      titleId="pm-ws-report-browser-title"
      closeLabel="Close saved reports"
      className="pm-ws-session-browser-modal pm-ws-reports-modal"
      eyebrow="Workshop · Saved reports"
      title="Saved reports"
      description="Every report Prose Minion has saved on your files, from the Assistant, the Workshop and batch runs. Open one, delete it, or open its file."
      headerAction={tabs}
      search={{
        label: 'Search saved reports',
        placeholder: 'Search file names, tools and report text…',
        scope: 'searches names and text',
        query,
        disabled: false,
        onChange: browser.setQuery
      }}
      groupLabel="Group reports by"
      groupings={groupings}
      renderGroupLabel={(group) => {
        if (grouped.current !== 'file') {
          return <div className="pm-ws-sessions-group-label">{group.label} <span>{group.items.length}</span></div>;
        }
        const file = filesByKey.get(group.key);
        if (!file) {
          return null;
        }
        const unavailable = file.unavailable ? WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS[file.unavailable] : undefined;
        return (
          <div className="pm-ws-report-file-head">
            <div className="pm-ws-report-file-title">
              <strong title={file.displayPath}>{file.displayPath}</strong>
              <span>{reportFileCounts(file)}{file.partial ? ' · more to read' : ''}</span>
            </div>
            <button
              className="pm-ws-session-secondary"
              type="button"
              aria-disabled={unavailable ? true : undefined}
              aria-label={`Open file ${file.displayPath}`}
              aria-describedby={unavailable ? `pm-ws-report-file-note-${file.fileKey}` : undefined}
              onClick={() => { if (!unavailable) { browser.openFile(file.fileKey); } }}
            >
              Open file
            </button>
            {unavailable && <p className="pm-ws-report-file-note" id={`pm-ws-report-file-note-${file.fileKey}`}>{unavailable}</p>}
          </div>
        );
      }}
      status={
        <>
          <div className="pm-ws-reports-filters">
            <WorkshopReportChips
              label="Show"
              groupLabel="Show reports"
              options={WORKSHOP_REPORT_SHOWS}
              value={show}
              counts={counts.show}
              counted={!firstRead}
              onChange={browser.setShow}
            />
            <WorkshopReportChips
              label="Version"
              groupLabel="Report version"
              options={WORKSHOP_REPORT_VERSIONS}
              value={version}
              counts={counts.version}
              counted={!firstRead}
              onChange={browser.setVersion}
            />
          </div>
          {session && (
            <div className="pm-ws-sessions-truncated" role="status">
              Session only. {SAVED_REPORT_SESSION_HINT[browser.sessionReason ?? 'folders']} Closing this window clears these reports.
            </div>
          )}
          {browser.savingOff && (
            <div className="pm-ws-sessions-truncated" role="status">
              Automatic saving is off. Only a batch of reports adds to this list.{' '}
              <button className="pm-ws-session-quiet" type="button" onClick={browser.openSavingSetting}>Open setting</button>
            </div>
          )}
          {coverageLine && <div className="pm-ws-bookmark-browser-coverage" role="status">{coverageLine}</div>}
          {browser.loading && files.length > 0 && <LoadingState className="pm-loading-state-compact">Reading saved reports…</LoadingState>}
          {browser.error && (
            <div className="pm-ws-sessions-unavailable" role="alert">
              <Icon name="x" size={14} /> {browser.error}
            </div>
          )}
          {unreadable && <div className="pm-ws-sessions-truncated" role="status">{unreadable}</div>}
          {browser.refreshOffered && (
            <div className="pm-ws-sessions-truncated" role="status">
              Reports changed since this list was read.{' '}
              <button className="pm-ws-session-quiet" type="button" onClick={browser.refresh}>Refresh</button>
            </div>
          )}
          {textSearch?.loading && textSearch.query === query && (
            <LoadingState className="pm-loading-state-compact">Searching report text…</LoadingState>
          )}
          {textSearch?.error && textSearch.query === query && (
            <div className="pm-ws-sessions-unavailable" role="alert">
              <Icon name="x" size={14} /> {textSearch.error}
            </div>
          )}
          {textLine && (
            <div className="pm-ws-sessions-truncated" role="status">
              {textLine}
              {textSearch?.continueFrom && (
                <>
                  {' '}
                  <button className="pm-ws-session-quiet" type="button" onClick={browser.searchFurther}>Search further</button>
                </>
              )}
            </div>
          )}
          {searchNote && (
            <div className="pm-ws-sessions-truncated" role="status">
              {searchNote}{' '}
              <button className="pm-ws-session-quiet" type="button" disabled={!canLoadMore} onClick={browser.loadMore}>
                Load more
              </button>
            </div>
          )}
        </>
      }
      section={{ id: 'pm-ws-report-files-heading', title: 'Reports', note: 'newest report first' }}
      emptyText={reportEmptyText(filtered, query, coverage)}
      loading={firstRead ? 'Reading saved reports…' : undefined}
      items={items}
      itemKey={(item) => item.key}
      itemTitle={(item) => `${workshopToolLabel(item.row.toolId)}, ${workshopReportWhen(item.row.createdAt)}`}
      renderRow={(item, controls) => (
        <WorkshopReportBrowserRow
          key={item.key}
          item={item}
          controls={controls}
          showsFile={grouped.current !== 'file'}
          expanded={expanded.has(item.row.id)}
          note={browser.rowNotes[item.row.id]}
          onOpen={(target) => browser.openReport(target.row.id)}
          onToggleEarlier={(target) => browser.toggleEarlier(target.row.id)}
          onOpenFile={(target) => browser.openFile(target.file.fileKey)}
        />
      )}
      footer={
        <>
          <span>Reports stay until you delete them. Deleting a report never changes your chapter.</span>
          {coverage?.done === false && (
            <button className="pm-ws-session-secondary" type="button" disabled={!canLoadMore} onClick={browser.loadMore}>
              {browser.loading ? 'Loading…' : 'Load more'}
            </button>
          )}
        </>
      }
      onRename={() => undefined}
      onDelete={(key) => browser.deleteReport(key)}
      onClose={browser.closeBrowser}
      returnFocus
    />
  );
};
