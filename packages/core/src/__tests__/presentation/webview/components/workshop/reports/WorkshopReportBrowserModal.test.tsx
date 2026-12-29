/** @jest-environment jsdom */

/**
 * The Reports tab as drawn (#86 D1–D13; ADR 2026-12-15 addendum R5–R7, R10):
 * rows with no Rename, Delete's confirm with focus on Keep, a moved file's
 * Open file off but focusable, a row's own file line by date, the session-only
 * sentence, coverage and unread counts, and the opened report's sheet.
 */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { WorkshopReportFile, WorkshopReportRow } from '@messages';
import type { UseWorkshopReportBrowserReturn } from '@hooks/domain/workshop/useWorkshopReportBrowser';
import { WorkshopReportBrowserModal } from '@components/workshop/reports/WorkshopReportBrowserModal';
import { WorkshopReportSheet } from '@components/workshop/reports/WorkshopReportSheet';
import { WorkshopSavedScreenTabs } from '@components/workshop/savedScreens/WorkshopSavedScreenTabs';

const row = (id: string, fileKey: string, createdAt: string, standing: WorkshopReportRow['standing'] = 'current'): WorkshopReportRow =>
  ({ id, revision: 'r'.repeat(64), fileKey, toolId: 'fresh', origin: 'batch', createdAt, model: 'reader', standing, costUsd: 0.04 });

const tea: WorkshopReportFile = { fileKey: 'tea', displayPath: 'chapters/07-tea.md', rows: [
  row('t1', 'tea', '2026-12-15T14:06:00.000Z'), row('t2', 'tea', '2026-12-11T19:18:00.000Z', 'earlier')
] };
const race: WorkshopReportFile = { fileKey: 'race', displayPath: 'chapters/03-race.md', unavailable: 'missing', rows: [
  row('r1', 'race', '2026-11-20T08:12:00.000Z', 'unavailable')
] };

function browser(overrides: Partial<UseWorkshopReportBrowserReturn> = {}) {
  return {
    browserOpen: true, files: [tea, race], loading: false, refreshOffered: false, rowNotes: {}, expanded: new Set<string>(),
    query: '', show: 'newest', version: 'any',
    coverage: { filesRead: 2, filesListed: 2, listingCut: false, unreadable: 2, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: true },
    durability: 'project',
    setQuery: jest.fn(), setShow: jest.fn(), setVersion: jest.fn(), toggleEarlier: jest.fn(), openReport: jest.fn(),
    deleteReport: jest.fn(), openFile: jest.fn(), loadMore: jest.fn(), refresh: jest.fn(), closeBrowser: jest.fn(),
    ...overrides
  } as unknown as UseWorkshopReportBrowserReturn;
}

describe('WorkshopReportBrowserModal', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('draws files with counts, rows without Rename, and Delete through the shared confirm with focus on Keep', () => {
    const props = browser();
    render(<WorkshopReportBrowserModal browser={props} />);
    expect(screen.getByText('chapters/07-tea.md')).toBeTruthy();
    expect(screen.getByText('2 reports · 1 current')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Rename/ })).toBeNull();
    expect(screen.getByRole('button', { name: '1 earlier version' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('2 report files couldn’t be read and aren’t listed. They were left as they are. They may have been saved by a newer version of Prose Minion. If so, update to open them.')).toBeTruthy();
    expect(screen.getByText('Read all 2 files with reports.')).toBeTruthy();
    // The browser focuses its search once open; the confirm takes focus after that.
    act(() => { jest.runOnlyPendingTimers(); });
    const [remove] = screen.getAllByRole('button', { name: /^Delete Fresh/ });
    fireEvent.click(remove);
    const keep = screen.getAllByRole('button', { name: /^Keep Fresh/ })[0];
    expect(document.activeElement).toBe(keep);
    fireEvent.click(screen.getAllByRole('button', { name: /^Confirm delete Fresh/ })[0]);
    expect(props.deleteReport).toHaveBeenCalledWith('t1');
  });

  it('keeps a moved file’s reports with Open file off but focusable, and says why', () => {
    const props = browser();
    render(<WorkshopReportBrowserModal browser={props} />);
    const open = screen.getByRole('button', { name: 'Open file chapters/03-race.md' });
    expect(open.getAttribute('aria-disabled')).toBe('true');
    expect((open as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(open);
    expect(props.openFile).not.toHaveBeenCalled();
    expect(screen.getByText('No file at this path now. Its reports are kept. Renames aren’t followed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open file chapters/07-tea.md' }));
    expect(props.openFile).toHaveBeenCalledWith('tea');
  });

  it('names each row’s file by date, and opens by the row id', () => {
    const props = browser();
    render(<WorkshopReportBrowserModal browser={props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Date' }));
    expect(screen.getAllByText('chapters/07-tea.md').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /^Open Fresh on chapters\/07-tea\.md/ }));
    expect(props.openReport).toHaveBeenCalledWith('t1');
  });

  it('says Session only in #81’s words', () => {
    render(<WorkshopReportBrowserModal browser={browser({ durability: 'session', sessionReason: 'remote' })} />);
    expect(screen.getByText(/Session only\. Remote workspaces keep reports in this window\. Closing this window clears these reports\./)).toBeTruthy();
  });

  it('says once that automatic saving is off, with the way to its setting', () => {
    const openSavingSetting = jest.fn();
    const { rerender } = render(<WorkshopReportBrowserModal browser={browser({ savingOff: true, openSavingSetting })} />);
    expect(screen.getByText(/Automatic saving is off\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open setting' }));
    expect(openSavingSetting).toHaveBeenCalledTimes(1);
    rerender(<WorkshopReportBrowserModal browser={browser()} />);
    expect(screen.queryByText(/Automatic saving is off/)).toBeNull();
  });

  it('offers Load more while files remain, and covers a name search by the files read', () => {
    const props = browser({ query: 'tea', coverage: { filesRead: 40, filesListed: 112, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: false } });
    render(<WorkshopReportBrowserModal browser={props} />);
    expect(screen.getByText(/File and tool names are matched in the 40 files read so far\./)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Load more' })[0]);
    expect(props.loadMore).toHaveBeenCalled();
  });

  it('shows a text hit’s snippet, what the search covered, and Search further', () => {
    const props = browser({
      query: 'spoons',
      textSearch: {
        query: 'spoons', loading: false, continueFrom: 'token',
        matches: new Map([['t1', [{ before: '…Alice counts four ', hit: 'spoons', after: ' for three guests…' }]]]),
        coverage: { filesSearched: 1, filesListed: 2, reportsSearched: 500, changed: 0, stopped: 'reports' }
      },
      searchFurther: jest.fn()
    } as Partial<UseWorkshopReportBrowserReturn>);
    render(<WorkshopReportBrowserModal browser={props} />);
    expect(screen.getByText('spoons').tagName).toBe('MARK');
    expect(screen.getByText(/Searched the reports on 1 of 2 files\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Search further' }));
    expect(props.searchFurther).toHaveBeenCalled();
  });

  it('adds Reports to the tab row', () => {
    render(<WorkshopSavedScreenTabs active="reports" onSelect={jest.fn()} />);
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Bookmarks', 'To-dos', 'Reactions', 'Reports']);
  });
});

describe('WorkshopReportSheet', () => {
  it('shows a report read-only, says an earlier version is earlier, and offers the current one', () => {
    const actions = { onClose: jest.fn(), onCopy: jest.fn(), onOpenFile: jest.fn(), onDelete: jest.fn(), onShowCurrent: jest.fn() };
    render(<WorkshopReportSheet {...actions} sheet={{
      row: tea.rows[1], displayPath: tea.displayPath, markdown: '## Fresh\n\nAlice counts four spoons.', loading: false, currentId: 't1'
    }} />);
    expect(screen.getByText('Alice counts four spoons.')).toBeTruthy();
    expect(screen.getByText(/From an earlier version\. The file has changed since this report ran\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show the current one' }));
    expect(actions.onShowCurrent).toHaveBeenCalledWith('t1');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(actions.onCopy).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(document.activeElement?.textContent).toBe('Keep');
    fireEvent.click(screen.getByRole('button', { name: 'Delete report' }));
    expect(actions.onDelete).toHaveBeenCalledWith('t2');
  });
});
