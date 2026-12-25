/**
 * The Reports tab as drawn (ADR 2026-12-15 addendum; #86 D2–D5, D10–D13):
 * the rows the webview holds, filtered by Show, Version and the name search,
 * grouped by file, date or tool, with each newest row's earlier versions
 * beneath it when opened, and the tab's counts and coverage words.
 *
 * The search box matches a row by its file's path or its tool's name,
 * folded, plain substring, over the rows the webview holds (R12), or by
 * report text, which the host searched (R8): those rows' ids and snippets
 * come in `textMatches`. A version matched by text draws even when it is an
 * earlier one under Newest per tool, beneath its newest row.
 *
 * Pure: the clock is the caller's.
 */

import { newerVersionHint } from '@shared/constants/newerVersionWords';
import type { WorkshopReportCoverage, WorkshopReportFile, WorkshopReportRow, WorkshopReportSearchCoverage, WorkshopReportSnippet } from '@messages';
import { foldSearchText } from '@shared/utils/foldedTextSearch';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import { groupSavedItems, savedItemDateBucket, type SavedItemGroup } from '@utils/savedItemGroups';

export type WorkshopReportShow = 'newest' | 'all';
export type WorkshopReportVersion = 'any' | 'current' | 'earlier';

export const WORKSHOP_REPORT_SHOWS: ReadonlyArray<{ key: WorkshopReportShow; label: string }> = [
  { key: 'newest', label: 'Newest per tool' },
  { key: 'all', label: 'All versions' }
];

export const WORKSHOP_REPORT_VERSIONS: ReadonlyArray<{ key: WorkshopReportVersion; label: string }> = [
  { key: 'any', label: 'Any' },
  { key: 'current', label: 'Current' },
  { key: 'earlier', label: 'Earlier' }
];

/** One row as the list draws it. */
export interface WorkshopReportItem {
  key: string;
  row: WorkshopReportRow;
  file: WorkshopReportFile;
  /** An earlier version drawn beneath its newest row. */
  nested: boolean;
  /** Under Newest per tool: how many earlier versions of this tool the file holds. */
  earlier: number;
  /** The newest row this item is drawn under, for grouping: itself unless nested. */
  anchor: WorkshopReportRow;
  /** Where the host found the search in this report's text. */
  snippets?: readonly WorkshopReportSnippet[];
}

const newestFirst = (a: WorkshopReportRow, b: WorkshopReportRow) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

/** A later page's files merged into those held: a file read across pages keeps its key, rows merge by id. */
export function mergeReportFiles(
  held: readonly WorkshopReportFile[], incoming: readonly WorkshopReportFile[]
): WorkshopReportFile[] {
  const merged = new Map(held.map((file) => [file.fileKey, file]));
  for (const file of incoming) {
    const known = merged.get(file.fileKey);
    if (!known) {
      merged.set(file.fileKey, { ...file, rows: [...file.rows].sort(newestFirst) });
      continue;
    }
    const rows = new Map(known.rows.map((row) => [row.id, row]));
    for (const row of file.rows) {
      rows.set(row.id, row);
    }
    const { partial: _partial, unavailable: _unavailable, ...base } = known;
    merged.set(file.fileKey, {
      ...base,
      ...(file.unavailable && { unavailable: file.unavailable }),
      rows: [...rows.values()].sort(newestFirst),
      ...(file.partial && { partial: true as const })
    });
  }
  return [...merged.values()];
}

/** Earlier is "not current": from an earlier version, or from unsaved text. A row that couldn't be checked is neither. */
export function reportVersionMatches(row: WorkshopReportRow, version: WorkshopReportVersion): boolean {
  return version === 'any'
    || (version === 'current' ? row.standing === 'current' : row.standing === 'earlier' || row.standing === 'unsaved');
}

/** The name search: the file's path or the tool's name, folded. */
export function reportNameMatches(file: WorkshopReportFile, row: WorkshopReportRow, query: string): boolean {
  const folded = foldSearchText(query.trim());
  return folded.length === 0
    || foldSearchText(file.displayPath).includes(folded)
    || foldSearchText(workshopToolLabel(row.toolId)).includes(folded);
}

/** Per file and tool, the rows newest first. */
function byTool(file: WorkshopReportFile): WorkshopReportRow[][] {
  const tools = new Map<string, WorkshopReportRow[]>();
  for (const row of file.rows) {
    const list = tools.get(row.toolId) ?? [];
    list.push(row);
    tools.set(row.toolId, list);
  }
  return [...tools.values()].map((rows) => rows.sort(newestFirst));
}

export interface WorkshopReportFilters {
  show: WorkshopReportShow;
  version: WorkshopReportVersion;
  query: string;
  expanded: ReadonlySet<string>;
  /** The host's text hits for this query, by row id. */
  textMatches?: ReadonlyMap<string, readonly WorkshopReportSnippet[]>;
}

/** The rows the list draws, in order: each newest row, then its earlier versions when opened. */
export function reportItems(files: readonly WorkshopReportFile[], filters: WorkshopReportFilters): WorkshopReportItem[] {
  const items: WorkshopReportItem[] = [];
  const text = filters.textMatches;
  const item = (row: WorkshopReportRow, file: WorkshopReportFile, nested: boolean, earlier: number, anchor: WorkshopReportRow): WorkshopReportItem => {
    const snippets = text?.get(row.id);
    return { key: row.id, row, file, nested, earlier, anchor, ...(snippets && { snippets }) };
  };
  const matches = (file: WorkshopReportFile, row: WorkshopReportRow) =>
    reportNameMatches(file, row, filters.query) || !!text?.has(row.id);
  for (const file of files) {
    if (filters.show === 'all') {
      for (const row of file.rows) {
        if (reportVersionMatches(row, filters.version) && matches(file, row)) {
          items.push(item(row, file, false, 0, row));
        }
      }
      continue;
    }
    for (const [newest, ...rest] of byTool(file)) {
      const found = rest.filter((row) => text?.has(row.id) && reportVersionMatches(row, filters.version));
      if (!reportVersionMatches(newest, filters.version) || (!matches(file, newest) && found.length === 0)) {
        continue;
      }
      items.push(item(newest, file, false, rest.length, newest));
      const beneath = filters.expanded.has(newest.id) ? rest : found;
      items.push(...beneath.map((row) => item(row, file, true, 0, newest)));
    }
  }
  return items.sort((a, b) => newestFirst(a.anchor, b.anchor) || (a.nested === b.nested ? newestFirst(a.row, b.row) : a.nested ? 1 : -1));
}

export interface WorkshopReportCounts {
  show: Record<WorkshopReportShow, number>;
  version: Record<WorkshopReportVersion, number>;
}

/** Each chip's count: Show under the Version chosen; Version over every version held (the design's counts). */
export function reportCounts(files: readonly WorkshopReportFile[], filters: Omit<WorkshopReportFilters, 'expanded'>): WorkshopReportCounts {
  const top = (list: WorkshopReportItem[]) => list.filter((entry) => !entry.nested).length;
  const none = new Set<string>();
  const count = (show: WorkshopReportShow, version: WorkshopReportVersion) =>
    top(reportItems(files, { ...filters, show, version, expanded: none }));
  return {
    show: { newest: count('newest', filters.version), all: count('all', filters.version) },
    version: { any: count('all', 'any'), current: count('all', 'current'), earlier: count('all', 'earlier') }
  };
}

/** By file: one group per file, newest report first, its rows in list order. */
export function groupReportsByFile(items: readonly WorkshopReportItem[]): Array<SavedItemGroup<WorkshopReportItem>> {
  const order = new Map<string, number>();
  items.forEach((item, index) => { if (!order.has(item.file.fileKey)) { order.set(item.file.fileKey, index); } });
  return groupSavedItems(items, (item) => ({ key: item.file.fileKey, label: item.file.displayPath, order: order.get(item.file.fileKey) ?? 0 }));
}

/** By date: Today, This week, Earlier, by each newest row's time. */
export function groupReportsByDate(items: readonly WorkshopReportItem[], now?: Date): Array<SavedItemGroup<WorkshopReportItem>> {
  return groupSavedItems(items, (item) => savedItemDateBucket(Date.parse(item.anchor.createdAt), now));
}

/** By tool, in the order the tools first appear (newest first). */
export function groupReportsByTool(items: readonly WorkshopReportItem[]): Array<SavedItemGroup<WorkshopReportItem>> {
  const order = new Map<string, number>();
  items.forEach((item, index) => { if (!order.has(item.row.toolId)) { order.set(item.row.toolId, index); } });
  return groupSavedItems(items, (item) => ({ key: item.row.toolId, label: workshopToolLabel(item.row.toolId), order: order.get(item.row.toolId) ?? 0 }));
}

/** A file's heading count: "6 reports · 3 current", over every version held. */
export function reportFileCounts(file: WorkshopReportFile): string {
  const total = file.rows.length;
  const current = file.rows.filter((row) => row.standing === 'current').length;
  return `${total} ${total === 1 ? 'report' : 'reports'}${current ? ` · ${current} current` : ''}`;
}

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

/** The coverage line (#86 D10). */
export function reportCoverageLine(coverage: WorkshopReportCoverage | undefined): string | undefined {
  if (!coverage) {
    return undefined;
  }
  const { filesRead, filesListed, listingCut, done } = coverage;
  const listed = listingCut ? ` The first ${plural(filesListed, 'file', 'files')} found are listed.` : '';
  if (filesListed === 0) {
    return undefined;
  }
  return (done
    ? `Read all ${plural(filesListed, 'file', 'files')} with reports.`
    : `Read ${filesRead.toLocaleString('en-US')} of ${plural(filesListed, 'file', 'files')} with reports.`) + listed;
}

/** Report files that didn't read, counted, never named (#86 D12). */
export function reportUnreadableLine(coverage: WorkshopReportCoverage | undefined): string | undefined {
  if (!coverage) {
    return undefined;
  }
  const parts: string[] = [];
  if (coverage.unreadable > 0) {
    parts.push(`${plural(coverage.unreadable, 'report file', 'report files')} couldn’t be read and ${coverage.unreadable === 1 ? 'isn’t' : 'aren’t'} listed. ${coverage.unreadable === 1 ? 'It was' : 'They were'} left as ${coverage.unreadable === 1 ? 'it is' : 'they are'}. ${newerVersionHint(coverage.unreadable)}`);
  }
  if (coverage.foldersUnreadable > 0) {
    parts.push(`${plural(coverage.foldersUnreadable, 'file’s reports', 'files’ reports')} couldn’t be listed and ${coverage.foldersUnreadable === 1 ? 'isn’t' : 'aren’t'} shown.`);
  }
  if (coverage.notListed > 0) {
    parts.push(`${plural(coverage.notListed, 'older report', 'older reports')} on files with very long histories ${coverage.notListed === 1 ? 'isn’t' : 'aren’t'} listed.`);
  }
  if (coverage.recoveryNeeded > 0) {
    parts.push(`${plural(coverage.recoveryNeeded, 'delete was', 'deletes were')} interrupted. ${coverage.recoveryNeeded === 1 ? 'Its file was' : 'Their files were'} left in place.`);
  }
  return parts.length ? parts.join(' ') : undefined;
}

/** While files remain unread, names are matched only in those read (R12). */
export function reportSearchCoverageNote(query: string, coverage: WorkshopReportCoverage | undefined): string | undefined {
  return query.trim() && coverage && !coverage.done
    ? `File and tool names are matched in the ${plural(coverage.filesRead, 'file', 'files')} read so far.` : undefined;
}

/** What the host's text search covered (R8). */
export function reportTextSearchLine(coverage: WorkshopReportSearchCoverage | undefined, stoppedShort: boolean): string | undefined {
  if (!coverage || coverage.filesListed === 0) {
    return undefined;
  }
  const changed = coverage.changed > 0
    ? ` ${plural(coverage.changed, 'report', 'reports')} changed since this list was read and ${coverage.changed === 1 ? 'wasn’t' : 'weren’t'} searched.` : '';
  return (stoppedShort
    ? `Searched the reports on ${coverage.filesSearched.toLocaleString('en-US')} of ${plural(coverage.filesListed, 'file', 'files')}.`
    : `Searched the reports on all ${plural(coverage.filesListed, 'file', 'files')}.`) + changed;
}

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the reasons' kebab-case words. */
export const WORKSHOP_REPORT_FILE_UNAVAILABLE_WORDS = {
  missing: 'No file at this path now. Its reports are kept. Renames aren’t followed.',
  'not-openable': 'This file can’t be opened from here.'
} as const;
/* eslint-enable @typescript-eslint/naming-convention */

/** The empty list's words. */
export function reportEmptyText(filtered: boolean, query: string, coverage: WorkshopReportCoverage | undefined): string {
  if (query.trim()) {
    return coverage && !coverage.done ? 'No reports match in the files read so far.' : 'No reports match.';
  }
  if (filtered) {
    return 'No reports match these filters.';
  }
  return 'No saved reports yet. Reports from the Assistant, the Workshop and batch runs on your files appear here.';
}
