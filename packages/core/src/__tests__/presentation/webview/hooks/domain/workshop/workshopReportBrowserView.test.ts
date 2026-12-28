/**
 * The Reports tab as drawn (#86 D2–D5, D9–D12; ADR 2026-12-15 addendum):
 * Newest per tool with earlier versions, Version, the folded name search with
 * regex characters read literally, counts, groupings, and the coverage words.
 */

import type { WorkshopReportFile, WorkshopReportRow } from '@messages';
import {
  groupReportsByDate, groupReportsByFile, groupReportsByTool, mergeReportFiles, reportCounts, reportCoverageLine,
  reportEmptyText, reportFileCounts, reportItems, reportSearchCoverageNote, reportTextSearchLine, reportUnreadableLine
} from '@hooks/domain/workshop/reportBrowser/workshopReportBrowserView';

const row = (id: string, fileKey: string, toolId: WorkshopReportRow['toolId'], createdAt: string, standing: WorkshopReportRow['standing'] = 'current'): WorkshopReportRow =>
  ({ id, revision: 'r'.repeat(64), fileKey, toolId, origin: 'batch', createdAt, model: 'reader', standing });

const tea: WorkshopReportFile = {
  fileKey: 'tea', displayPath: 'chapters/07-a-mad-tea-party.md', rows: [
    row('t1', 'tea', 'fresh', '2026-12-15T14:06:00.000Z'),
    row('t2', 'tea', 'fresh', '2026-12-11T19:18:00.000Z', 'earlier'),
    row('t3', 'tea', 'dialogue', '2026-12-14T09:42:00.000Z', 'unsaved')
  ]
};
const cafe: WorkshopReportFile = {
  fileKey: 'cafe', displayPath: 'chapters/Café [draft].md', unavailable: 'missing', rows: [
    row('c1', 'cafe', 'scansion', '2026-12-01T11:02:00.000Z', 'unavailable')
  ]
};
const none = new Set<string>();

describe('workshopReportBrowserView', () => {
  it('shows the newest per tool with its earlier versions beneath it once opened', () => {
    const items = reportItems([tea], { show: 'newest', version: 'any', query: '', expanded: none });
    expect(items.map((item) => [item.row.id, item.earlier, item.nested])).toEqual([['t1', 1, false], ['t3', 0, false]]);
    const open = reportItems([tea], { show: 'newest', version: 'any', query: '', expanded: new Set(['t1']) });
    expect(open.map((item) => [item.row.id, item.nested])).toEqual([['t1', false], ['t2', true], ['t3', false]]);
    expect(groupReportsByFile(open)[0].items.map((item) => item.row.id)).toEqual(['t1', 't2', 't3']);
  });

  it('reads Earlier as earlier or unsaved, never a report that could not be checked', () => {
    const ids = (version: 'current' | 'earlier') =>
      reportItems([tea, cafe], { show: 'all', version, query: '', expanded: none }).map((item) => item.row.id);
    expect(ids('current')).toEqual(['t1']);
    expect(ids('earlier')).toEqual(['t3', 't2']);
    expect(reportCounts([tea, cafe], { show: 'newest', version: 'any', query: '' })).toEqual({
      show: { newest: 3, all: 4 }, version: { any: 4, current: 1, earlier: 2 }
    });
  });

  it('searches file and tool names folded, with regex characters read literally', () => {
    const ids = (query: string) => reportItems([tea, cafe], { show: 'all', version: 'any', query, expanded: none }).map((item) => item.row.id);
    expect(ids('CAFE')).toEqual(['c1']);
    expect(ids('[draft]')).toEqual(['c1']);
    expect(ids('.*')).toEqual([]);
    expect(ids('dialogue')).toEqual(['t3']);
  });

  it('merges a file read across pages by key, rows by id, the newest answer deciding partial', () => {
    const first = { ...tea, rows: tea.rows.slice(0, 2), partial: true as const };
    const merged = mergeReportFiles([first], [{ ...tea, rows: [tea.rows[1], tea.rows[2]] }]);
    expect(merged).toHaveLength(1);
    expect(merged[0].rows.map((entry) => entry.id)).toEqual(['t1', 't3', 't2']);
    expect(merged[0].partial).toBeUndefined();
  });

  it('groups by date and by tool', () => {
    const items = reportItems([tea, cafe], { show: 'all', version: 'any', query: '', expanded: none });
    expect(groupReportsByTool(items).map((group) => group.label)).toEqual(['Fresh', 'Dialogue & Beats', 'Scansion']);
    expect(groupReportsByDate(items, new Date('2026-12-15T18:00:00.000Z')).map((group) => group.key)).toEqual(['today', 'week', 'earlier']);
  });

  it('words a file’s counts, coverage, files that didn’t read, and the empty list', () => {
    expect(reportFileCounts(tea)).toBe('3 reports · 1 current');
    expect(reportCoverageLine({ filesRead: 40, filesListed: 112, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: false }))
      .toBe('Read 40 of 112 files with reports.');
    expect(reportCoverageLine({ filesRead: 12, filesListed: 12, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: true }))
      .toBe('Read all 12 files with reports.');
    expect(reportUnreadableLine({ filesRead: 1, filesListed: 1, listingCut: false, unreadable: 2, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: true }))
      .toBe('2 report files couldn’t be read and aren’t listed. They were left as they are. They may have been saved by a newer version of Prose Minion. If so, update to open them.');
    expect(reportSearchCoverageNote('pepper', { filesRead: 40, filesListed: 112, listingCut: false, unreadable: 0, recoveryNeeded: 0, notListed: 0, foldersUnreadable: 0, done: false }))
      .toBe('File and tool names are matched in the 40 files read so far.');
    expect(reportEmptyText(false, '', undefined)).toMatch(/No saved reports yet/);
  });

  it('draws a text hit on an earlier version beneath its newest row, with its snippets', () => {
    const textMatches = new Map([['t2', [{ before: '', hit: 'spoons', after: '' }]]]);
    const items = reportItems([tea], { show: 'newest', version: 'any', query: 'spoons', expanded: none, textMatches });
    expect(items.map((item) => [item.row.id, item.nested, !!item.snippets])).toEqual([['t1', false, false], ['t2', true, true]]);
    expect(reportItems([tea], { show: 'newest', version: 'any', query: 'spoons', expanded: none })).toEqual([]);
  });

  it('words the text search’s coverage', () => {
    expect(reportTextSearchLine({ filesSearched: 64, filesListed: 112, reportsSearched: 500, changed: 1, stopped: 'reports' }, true))
      .toBe('Searched the reports on 64 of 112 files. 1 report changed since this list was read and wasn’t searched.');
    expect(reportTextSearchLine({ filesSearched: 12, filesListed: 12, reportsSearched: 40, changed: 0 }, false))
      .toBe('Searched the reports on all 12 files.');
  });
});
