import * as React from 'react';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { formatUsd } from '@shared/utils/inferenceCost';
import { SavedItemBrowserModal } from '@components/fulltab/SavedItemBrowserModal';
import type { SavedItemRowControls } from '@components/fulltab/SavedItemRow';
import { WorkshopModalShell } from '@components/workshop/WorkshopModalShell';
import { Icon } from '@components/shared/Icon';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { SAVED_REPORT_PAGE_SIZE, type SavedReportRow } from '@messages';
import type { SavedReportsController } from '@hooks/domain/useSavedReports';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const origins = { assistant: 'Assistant', workshop: 'Workshop', batch: 'Batch' };
const sessionHint = {
  folders: 'Open a single project folder to keep new reports on disk.',
  remote: 'Remote workspaces keep reports in this window.',
  linked: 'The project path contains a link. Open its real folder to keep new reports on disk.',
  volume: 'Prose Minion couldn’t verify safe storage on this drive.',
  provider: 'This workspace doesn’t support safe report storage.'
};
const standing = { current: 'Current', unsaved: 'From unsaved text', earlier: 'From an earlier version', unavailable: 'Saved source unavailable' };
const titleId = 'assistant-reports-title';
type Props = { reports: SavedReportsController };

function caption(row: SavedReportRow): string {
  const lines = row.selection;
  const location = !lines ? 'Whole file' : lines.startLine === lines.endLine
    ? 'Line ' + lines.startLine : 'Lines ' + lines.startLine + '–' + lines.endLine;
  return [date.format(new Date(row.createdAt)), origins[row.origin], location].join(' · ');
}

// An external replacement of a report must cancel any open confirmation.
function rowKey(row: SavedReportRow): string {
  return row.id + '-' + row.revision;
}

function reportTitle(row: SavedReportRow): string {
  return workshopToolLabel(row.toolId) + ' from ' + date.format(new Date(row.createdAt));
}

export const SavedReportsButton: React.FC<Props> = ({ reports }) => {
  const { status, source, bind, show } = reports;
  if (status === 'unavailable') {
    return <span className="report-note">File unavailable. Use Choose file to see saved reports.</span>;
  }
  return (
    <button className="report-trigger" type="button" aria-haspopup="dialog"
      disabled={status === 'loading'} onClick={status === 'failed' ? bind : show}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5" />
      </svg>
      {status === 'failed' ? 'Retry saved reports' : source ? 'Saved reports (' + source.total + ')' : 'Saved reports'}
    </button>
  );
};

export const ActiveFileReports: React.FC<Props> = ({ reports }) => {
  if (reports.status === 'unavailable') {
    return <p className="excerpt-meta report-note">No file is open. Use <strong>Choose file</strong> to see saved reports.</p>;
  }
  return (
    <div className="excerpt-meta assistant-excerpt-source reports-entry">
      {reports.source && <span>Active file · <strong>{reports.source.displayPath}</strong></span>}
      <SavedReportsButton reports={reports} />
    </div>
  );
};

/**
 * A row's cost (#88): the host's words from its stored charges, which say whose
 * key paid; a report saved before them reads its OpenRouter figure as before.
 */
function savedReportCost(row: SavedReportRow): string {
  if (row.cost) {
    return row.cost.text;
  }
  return row.costUsd === undefined ? INFERENCE_COST_WORDS.costUnavailable : formatUsd(row.costUsd);
}

function reportRow(reports: SavedReportsController, row: SavedReportRow, controls: SavedItemRowControls) {
  const title = reportTitle(row);
  const cost = savedReportCost(row);
  return (
    <article className="report-row">
      <div className="report-flex">
        <h3>{workshopToolLabel(row.toolId)}</h3>
        <span className={'report-state ' + row.standing}>{standing[row.standing]}</span>
      </div>
      <p>{caption(row)}</p>
      <p>{row.model} · {cost}</p>
      {controls.confirmingDelete ? <div className="report-confirm" role="group" aria-label="Confirm report deletion">
        <strong>Delete this {workshopToolLabel(row.toolId)} report?</strong>
        <p>This permanently deletes one saved report. Your chapter and other versions stay intact.</p>
        <div className="report-flex actions">
          <button type="button" ref={controls.keepButton} onClick={controls.cancelDelete}>Cancel</button>
          <button type="button" className="danger" onClick={controls.acceptDelete} aria-disabled={reports.busy}>Delete report</button>
        </div>
      </div> : <div className="report-flex actions">
        <button type="button" data-open-report={rowKey(row)} onClick={() => reports.actOn('open', row)} aria-disabled={reports.busy} aria-label={'Open ' + title}>
          <Icon name="book" size={14} /> Open
        </button>
        <button type="button" ref={controls.deleteButton} className="danger" aria-disabled={reports.busy}
          onClick={controls.beginDelete} aria-label={'Delete ' + title}>
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>}
    </article>
  );
}

// Keep the shared shell's Escape and opener handling. Limit Tab to this dialog or its confirmation.
function trapReportTab(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') { return; }
  const scope = event.currentTarget.querySelector('.report-confirm') ?? event.currentTarget;
  const controls = Array.from(scope.querySelectorAll<HTMLElement>('button:not([aria-disabled="true"]), pre[tabindex]'));
  const current = controls.findIndex(element => element === document.activeElement);
  event.preventDefault();
  const next = event.shiftKey ? (current <= 0 ? controls.length - 1 : current - 1) : (current + 1) % controls.length;
  controls[next]?.focus();
}

// aria-disabled lets a filter or page control keep keyboard focus while waiting for a refresh.
function blockUnavailable(event: React.MouseEvent<HTMLDivElement>) {
  if (event.target instanceof Element && event.target.closest('button[aria-disabled="true"]')) {
    event.preventDefault();
    event.stopPropagation();
  }
}

export const SavedReportsBrowser: React.FC<Props> = ({ reports }) => {
  const { source, page, detail, busy, notice, saveWarning, close } = reports;
  const container = React.useRef<HTMLDivElement>(null);
  const openedRow = React.useRef<string>();
  React.useEffect(() => {
    if (detail) {
      openedRow.current = rowKey(detail.entry);
    } else if (openedRow.current) {
      const buttons = container.current?.querySelectorAll<HTMLButtonElement>('[data-open-report]') ?? [];
      Array.from(buttons).find(button => button.dataset.openReport === openedRow.current)?.focus();
      openedRow.current = undefined;
    }
    // A background save can replace a focused row or close an obsolete confirmation.
    if (document.activeElement === document.body) { container.current?.querySelector('button')?.focus(); }
  });
  if (!source || !reports.open) { return null; }
  if (detail) {
    return <div className="assistant-reports" ref={container} onKeyDown={trapReportTab} onClickCapture={blockUnavailable}>
      <WorkshopModalShell open titleId={titleId} closeLabel="Back to saved reports" className="report-snapshot" onClose={close}>
        <div className="report-flex">
          <h2 id={titleId}>{workshopToolLabel(detail.entry.toolId)}</h2>
          <WorkshopModalShell.CloseButton />
        </div>
        <p>{source.displayPath}</p>
        <p>{caption(detail.entry)}</p>
        <p className={'report-state ' + detail.entry.standing}>{standing[detail.entry.standing]}</p>
        <pre tabIndex={0} aria-label="Saved report Markdown">{detail.markdown}</pre>
        <button type="button" onClick={close}>Back to list</button>
      </WorkshopModalShell>
    </div>;
  }
  const all = page?.all ?? false;
  const total = source.total;
  const session = source.durability === 'session';
  const count = total + (total === 1 ? ' report' : ' reports');
  const first = page ? (page.page - 1) * SAVED_REPORT_PAGE_SIZE + 1 : 0;
  return (
    <div className="assistant-reports" ref={container} onKeyDown={trapReportTab} onClickCapture={blockUnavailable}>
      <SavedItemBrowserModal<SavedReportRow> open titleId={titleId} closeLabel="Close saved reports"
        className="report-browser" eyebrow={count} title="Saved reports" description={source.displayPath}
        groupLabel="Report versions" groupings={[{ key: 'date', label: 'Newest first',
          group: items => [{ key: 'date', label: 'Reports', items: [...items] }] }]}
        section={{ id: 'assistant-reports-list', title: 'Reports', note: count }}
        status={<>
          {session && <p className="report-warning">Session only. {sessionHint[source.sessionReason ?? 'folders']}</p>}
          {saveWarning && <p className="report-warning">Couldn’t save the latest report. The analysis is still available.</p>}
          {!!page?.unreadable && <p className="report-warning">Unreadable reports left in place · {page.unreadable}</p>}
          {!!page?.recoveryNeeded && <p className="report-warning">Reports needing recovery · {page.recoveryNeeded}</p>}
          {notice && <p role="status">{notice}</p>}
          {page && total > 0 && <div className="report-flex" role="group" aria-label="Report versions">
            <button type="button" aria-pressed={!all} aria-disabled={busy} onClick={() => reports.list(false)}>Newest per tool</button>
            <button type="button" aria-pressed={all} aria-disabled={busy} onClick={() => reports.list(true)}>All versions</button>
            <span>Showing {page.pages > 1 ? first + '–' + (first + page.entries.length - 1) : page.entries.length} of {total}</span>
          </div>}
        </>}
        items={page?.entries ?? []} itemKey={rowKey} itemTitle={reportTitle}
        loading={!page && busy ? 'Reading saved reports…' : undefined}
        emptyText={page ? 'No saved reports for this file yet.' : ''}
        renderRow={(row, controls) => reportRow(reports, row, controls)}
        onDelete={key => {
          const row = page?.entries.find(entry => rowKey(entry) === key);
          if (row) { reports.actOn('delete', row); }
        }} returnFocus onClose={close}
        footer={<>
          {!page && !busy && <button type="button" onClick={() => reports.list(false)}>Try again</button>}
          {page && page.pages > 1 && <div className="report-flex">
            <button type="button" aria-disabled={busy || page.page === 1} onClick={() => reports.list(all, page.page - 1)}>Previous page</button>
            <span>Page {page.page} of {page.pages}</span>
            <button type="button" aria-disabled={busy || page.page === page.pages} onClick={() => reports.list(all, page.page + 1)}>Next page</button>
          </div>}
          <p>{total ? 'Current reports match the saved file or selected lines. Reports stay here until you delete them'
            + (session ? ' or end this session.' : '.')
            : 'With automatic saving on, run an Assistant analysis on this file or a selection to save a report here.'}</p>
        </>} />
    </div>
  );
};
