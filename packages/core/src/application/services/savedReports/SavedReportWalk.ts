/**
 * One look at every saved report, for the Workshop's Reports tab (ADR
 * 2026-12-15, addendum R3–R7). The host keeps it; the webview holds only its
 * key, the file keys and the rows' ids and revisions it was sent.
 *
 * - **Project storage:** the folders the store listed, in its order. When the
 *   walk first reaches a folder it keeps that folder's record names (its
 *   snapshot), and reads records one at a time from a position inside the
 *   folder. A page stops strictly before the record that would cross
 *   `PROMPT_BUDGETS.savedReportsBrowser`'s row or byte bound, or start a file
 *   past its file bound, and always reads at least one record, so it always
 *   moves. A file read across pages is `partial` and keeps its key.
 * - **Session storage:** one page, every file this window's store holds.
 * - **Issued is the only authority.** Open, Delete and Open file accept a row
 *   or file this walk sent and nothing else; each resolves its address from
 *   the walk, never from the request.
 * - **A walk ends** when the store's workspace generation moves or its
 *   storage decision changes: every later use reads as expired.
 *
 * Holds host paths and session keys; none of them leaves through a page.
 */

import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type {
  WorkshopReportCoverage, WorkshopReportFile, WorkshopReportRow, WorkshopReportSearchCoverage,
  WorkshopReportSessionReason, WorkshopReportSnippet
} from '@messages';
import { findFoldedMatches } from '@shared/utils/foldedTextSearch';
import { foldedSnippet } from '@shared/utils/foldedSnippet';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import type { ReportSummary } from '@/infrastructure/storage/SavedReportFiles';
import type { SavedReportAddress, ReportTreeBrowse } from '@/infrastructure/storage/SavedReportStore';
import type { ReportFolderSnapshot } from '@/infrastructure/storage/SavedReportTree';
import type { SavedReports } from './SavedReports';

type Standing = WorkshopReportRow['standing'];
type Ports = Pick<SavedReports,
  | 'snapshotTreeFolder' | 'readTreeRecord' | 'reportFile' | 'sessionLabel' | 'treeAddress' | 'sessionAddress' | 'workspaceVersion'
  | 'readReportBody'>;
type Facts = Awaited<ReturnType<SavedReports['reportFile']>>;

interface WalkFile {
  /** The host file: an absolute path, or a provider's URI for a virtual session file. */
  readonly file: string;
  readonly target: { kind: 'project'; relativePath: string } | { kind: 'session'; key: string };
  readonly displayPath: string;
  readonly facts: Facts;
}

/** A project folder as the walk holds it once reached. */
interface FolderState {
  readonly snapshot: ReportFolderSnapshot;
  /** The next record a page reads. */
  pageIndex: number;
  fileKey?: string;
  /** What became of each record read, by page or search; each is counted once. */
  readonly outcomes: Map<string, 'kept' | 'unreadable' | 'gone'>;
}

export type SavedReportWalkSearch =
  | {
    kind: 'search';
    matches: Array<{ id: string; snippets: WorkshopReportSnippet[] }>;
    files: WorkshopReportFile[];
    coverage: WorkshopReportSearchCoverage;
    continueFrom?: string;
    bytes: number;
  }
  | { kind: 'expired' }
  /** A `continueFrom` this walk didn't issue for this query. */
  | { kind: 'refused' };

/** Where a search stands: a folder (or session file) and a record within it. */
interface SearchPosition {
  folder: number;
  record: number;
}

export type SavedReportWalkPage =
  | { kind: 'page'; files: WorkshopReportFile[]; coverage: WorkshopReportCoverage; rows: number; bytes: number }
  | { kind: 'expired' };

/** The tab's row from a stored summary: no Markdown, digest or path. */
export function savedReportWalkRow(summary: ReportSummary, fileKey: string, standing: Standing): WorkshopReportRow {
  const { id, revision, createdAt, origin, toolId, selection, model, costUsd, charges } = summary;
  return {
    id, revision, fileKey, createdAt, origin, toolId, standing,
    model: model.servedModelIds.join(', ') || model.requestedModelId,
    ...(selection && { selection: { startLine: selection.startLine, endLine: selection.endLine } }),
    ...(costUsd !== undefined && { costUsd }),
    // The host's words from the stored charges (#88; ADR 2026-11-29 D6e), priced now: never stored.
    ...(charges && { cost: describeInferenceCharges(charges, catalogInferenceRates) })
  };
}

const newestFirst = (a: WorkshopReportRow, b: WorkshopReportRow) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export class SavedReportWalk {
  readonly key = randomUUID();
  private readonly generation: number;
  /** The folder a page is in (project storage), or how many session files were sent. */
  private pageFolder = 0;
  private readonly folders = new Map<string, FolderState>();
  private readonly files = new Map<string, WalkFile>();
  private readonly rows = new Map<string, WorkshopReportRow>();
  /**
   * Rows a page or a search actually sent. Only these carry authority: a
   * search reads records it never sends, and their rows stay a cache
   * (PR #504 review).
   */
  private readonly sent = new Set<string>();
  private filesRead = 0;
  private unreadable = 0;
  private recoveryNeeded = 0;
  /** Pages and searches take turns, so a folder is reached and a record issued once. */
  private turn: Promise<unknown> = Promise.resolve();
  /** The one search that can be continued, by its token. */
  private continuation?: { token: string; query: string; position: SearchPosition };
  private notListed = 0;
  private foldersUnreadable = 0;

  constructor(private readonly reports: Ports, private readonly browse: ReportTreeBrowse) {
    this.generation = reports.workspaceVersion;
  }

  get durability(): 'project' | 'session' { return this.browse.kind; }

  get sessionReason(): WorkshopReportSessionReason | undefined {
    return this.browse.kind === 'session' ? this.browse.reason : undefined;
  }

  /** The walk still describes this window's store. */
  get alive(): boolean { return this.reports.workspaceVersion === this.generation; }

  private get listed(): number {
    return this.browse.kind === 'project' ? this.browse.listing.folders.length : this.browse.files.length;
  }

  private coverage(): WorkshopReportCoverage {
    return {
      filesRead: this.filesRead,
      filesListed: this.listed,
      listingCut: this.browse.kind === 'project' && this.browse.listing.cut,
      unreadable: this.unreadable,
      recoveryNeeded: this.recoveryNeeded,
      notListed: this.notListed,
      foldersUnreadable: this.foldersUnreadable,
      done: this.pageFolder >= this.listed
    };
  }

  private async issueFile(file: string, target: WalkFile['target'], displayPath: string): Promise<string> {
    const fileKey = randomUUID();
    this.files.set(fileKey, { file, target, displayPath, facts: await this.reports.reportFile(file) });
    return fileKey;
  }

  private issueRow(summary: ReportSummary, fileKey: string): WorkshopReportRow {
    const owner = this.files.get(fileKey);
    const row = savedReportWalkRow(summary, fileKey, owner ? owner.facts.standing(summary) : 'unavailable');
    this.rows.set(row.id, row);
    return row;
  }

  private fileView(fileKey: string, rows: WorkshopReportRow[], partial: boolean): WorkshopReportFile {
    const owner = this.files.get(fileKey);
    const displayPath = owner?.displayPath ?? '';
    for (const row of rows) { this.sent.add(row.id); }
    return {
      fileKey, displayPath,
      ...(owner?.facts.unavailable && { unavailable: owner.facts.unavailable }),
      rows: [...rows].sort(newestFirst),
      ...(partial && { partial: true as const })
    };
  }

  /** A project folder's state, its record names listed once, the first time the walk reaches it. */
  private async reach(name: string): Promise<FolderState | undefined> {
    const known = this.folders.get(name);
    if (known || this.browse.kind !== 'project') { return known; }
    const listed = await this.reports.snapshotTreeFolder(this.browse.workspace, this.browse.root, name);
    if (!listed || !this.alive) { return undefined; }
    // A folder that couldn't be listed is counted and passed over, never an ended walk (PR #503 P2-1).
    const snapshot = listed === 'failed' ? { ids: [], strays: 0, recoveryNeeded: 0, notListed: 0 } : listed;
    const state: FolderState = { snapshot, pageIndex: 0, outcomes: new Map() };
    this.folders.set(name, state);
    if (listed === 'failed') { this.foldersUnreadable++; }
    this.unreadable += snapshot.strays;
    this.recoveryNeeded += snapshot.recoveryNeeded;
    this.notListed += snapshot.notListed;
    return state;
  }

  /**
   * One record of a reached folder, read at most once per walk: its issued row,
   * or nothing (unreadable or gone, counted once). `over` when it doesn't fit
   * `maxBytes`; nothing was read and nothing counted.
   */
  private async record(
    name: string, state: FolderState, id: string, maxBytes: number
  ): Promise<{ row?: WorkshopReportRow; bytes: number } | 'over' | 'expired'> {
    const issued = this.rows.get(id);
    if (issued) { return { row: issued, bytes: 0 }; }
    if (state.outcomes.has(id)) { return { bytes: 0 }; }
    if (this.browse.kind !== 'project') { return 'expired'; }
    const { workspace, root } = this.browse;
    const read = await this.reports.readTreeRecord(workspace, root, name, id, maxBytes);
    if (!read || !this.alive) { return 'expired'; }
    if (read.kind === 'over') { return 'over'; }
    if (read.kind === 'gone') {
      state.outcomes.set(id, 'gone');
      return { bytes: 0 };
    }
    if (read.kind === 'unreadable') {
      state.outcomes.set(id, 'unreadable');
      this.unreadable++;
      return { bytes: read.bytes };
    }
    state.fileKey ??= await this.issueFile(path.join(root, ...read.relativePath.split('/')),
      { kind: 'project', relativePath: read.relativePath }, read.relativePath);
    if (!this.alive) { return 'expired'; }
    state.outcomes.set(id, 'kept');
    return { row: this.issueRow(read.summary, state.fileKey), bytes: read.bytes };
  }

  /** The next page; `stopped` is checked between records, and a stopped page answers nothing. */
  async page(stopped: () => boolean): Promise<SavedReportWalkPage | undefined> {
    return this.exclusive(async () => {
      if (!this.alive) { return { kind: 'expired' }; }
      return this.browse.kind === 'session' ? this.sessionPage(stopped) : this.projectPage(stopped);
    });
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.turn.then(operation, operation);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private async sessionPage(stopped: () => boolean): Promise<SavedReportWalkPage | undefined> {
    if (this.browse.kind !== 'session') { return { kind: 'expired' }; }
    const files: WorkshopReportFile[] = [];
    let rows = 0;
    for (const { key, file, entries } of this.browse.files.slice(this.pageFolder)) {
      if (stopped()) { return undefined; }
      const fileKey = await this.issueFile(file, { kind: 'session', key }, this.reports.sessionLabel(file) ?? 'A file in this window');
      files.push(this.fileView(fileKey, entries.map((entry) => this.issueRow(entry, fileKey)), false));
      rows += entries.length;
    }
    this.pageFolder = this.filesRead = this.browse.files.length;
    return this.alive ? { kind: 'page', files, coverage: this.coverage(), rows, bytes: 0 } : { kind: 'expired' };
  }

  private async projectPage(stopped: () => boolean): Promise<SavedReportWalkPage | undefined> {
    if (this.browse.kind !== 'project') { return { kind: 'expired' }; }
    const bounds = PROMPT_BUDGETS.savedReportsBrowser;
    const folders = this.browse.listing.folders;
    const pageFiles = new Map<string, WorkshopReportRow[]>();
    const touched = new Set<string>();
    let rows = 0;
    let bytes = 0;
    let moved = false;
    while (this.pageFolder < folders.length) {
      const { name } = folders[this.pageFolder];
      // A new folder past the file bound waits for the next page.
      if (moved && !touched.has(name) && touched.size >= bounds.filesPerPage) { break; }
      if (stopped()) { return undefined; }
      const state = await this.reach(name);
      if (!state) { return { kind: 'expired' }; }
      touched.add(name);
      if (state.pageIndex >= state.snapshot.ids.length) {
        this.pageFolder++;
        this.filesRead++;
        moved = true;
        continue;
      }
      if (moved && rows >= bounds.pageRows) { break; }
      const read = await this.record(name, state, state.snapshot.ids[state.pageIndex], moved ? bounds.pageBytes - bytes : Infinity);
      if (read === 'expired') { return { kind: 'expired' }; }
      if (read === 'over') { break; }
      state.pageIndex++;
      moved = true;
      bytes += read.bytes;
      if (read.row) {
        const list = pageFiles.get(read.row.fileKey) ?? [];
        list.push(read.row);
        pageFiles.set(read.row.fileKey, list);
        rows++;
      }
    }
    // A file this page finished, though its last records sent nothing, still gets its terminal update (PR #503 P3-3).
    for (const name of touched) {
      const fileKey = this.folders.get(name)?.fileKey;
      if (fileKey && !pageFiles.has(fileKey)) { pageFiles.set(fileKey, []); }
    }
    const files = [...pageFiles].map(([fileKey, list]) => this.fileView(fileKey, list, this.partialFile(fileKey)));
    return this.alive ? { kind: 'page', files, coverage: this.coverage(), rows, bytes } : { kind: 'expired' };
  }

  /**
   * The text search (addendum R8): the walk's whole listing in its order,
   * from the start or from the position `continueFrom` names, reading each
   * record whole and stopping strictly before the record that would cross
   * `searchReports` or `searchBytes`. A hit in a record nothing has sent
   * comes back with its row and file; a record without one sends nothing.
   */
  async search(folded: string, continueFrom: string | undefined, stopped: () => boolean): Promise<SavedReportWalkSearch | undefined> {
    return this.exclusive(async () => {
      if (!this.alive) { return { kind: 'expired' }; }
      let position: SearchPosition = { folder: 0, record: 0 };
      if (continueFrom !== undefined) {
        const held = this.continuation;
        if (!held || held.token !== continueFrom || held.query !== folded) { return { kind: 'refused' }; }
        position = { ...held.position };
      }
      this.continuation = undefined;
      const bounds = PROMPT_BUDGETS.savedReportsBrowser;
      const third = Math.floor(bounds.snippetCharacters / 3);
      const snippetBounds = { before: third, hit: third, after: bounds.snippetCharacters - 2 * third };
      const matches: Array<{ id: string; snippets: WorkshopReportSnippet[] }> = [];
      const sending = new Map<string, WorkshopReportRow[]>();
      let reports = 0;
      let bytes = 0;
      let changed = 0;
      let stop: WorkshopReportSearchCoverage['stopped'];
      while (position.folder < this.listed) {
        if (stopped()) { return undefined; }
        if (reports > 0 && reports >= bounds.searchReports) { stop = 'reports'; break; }
        const next = await this.searchRecord(position, reports > 0 ? bounds.searchBytes - bytes : Infinity);
        if (next === 'expired' || !this.alive) { return { kind: 'expired' }; }
        if (next === 'over') { stop = 'bytes'; break; }
        if (next === 'folder-done') {
          position.folder++;
          position.record = 0;
          continue;
        }
        position.record++;
        bytes += next.bytes;
        if (next.changed) { changed++; }
        if (next.body === undefined || !next.row) { continue; }
        reports++;
        const hits = findFoldedMatches(next.body, folded, bounds.snippetsPerReport);
        if (hits.length === 0) { continue; }
        matches.push({ id: next.row.id, snippets: hits.map((hit) => foldedSnippet(next.body!, hit, snippetBounds)) });
        if (!this.sent.has(next.row.id)) {
          const list = sending.get(next.row.fileKey) ?? [];
          list.push(next.row);
          sending.set(next.row.fileKey, list);
        }
      }
      const files = [...sending].map(([fileKey, list]) => this.fileView(fileKey, list, this.partialFile(fileKey)));
      let token: string | undefined;
      if (position.folder < this.listed) {
        token = randomUUID();
        this.continuation = { token, query: folded, position };
      }
      return {
        kind: 'search', matches, files, bytes,
        coverage: { filesSearched: position.folder, filesListed: this.listed, reportsSearched: reports, changed, ...(stop && { stopped: stop }) },
        ...(token && { continueFrom: token })
      };
    });
  }

  /** Whether some of a file's records are still for a page to read. */
  private partialFile(fileKey: string): boolean {
    if (this.browse.kind === 'session') { return false; }
    const state = [...this.folders.values()].find((candidate) => candidate.fileKey === fileKey);
    return !!state && state.pageIndex < state.snapshot.ids.length;
  }

  /**
   * The record at a search's position, read whole: its body and issued row,
   * or that the folder is done, or that it doesn't fit the bytes left.
   */
  private async searchRecord(position: SearchPosition, maxBytes: number): Promise<
    | { body?: string; row?: WorkshopReportRow; bytes: number; changed?: true }
    | 'folder-done' | 'over' | 'expired'
  > {
    if (this.browse.kind === 'session') {
      const entry = this.browse.files[position.folder];
      const summary = entry?.entries[position.record];
      if (!entry || !summary) { return 'folder-done'; }
      let fileKey = [...this.files].find(([, owner]) => owner.target.kind === 'session' && owner.target.key === entry.key)?.[0];
      if (!fileKey) {
        fileKey = await this.issueFile(entry.file, { kind: 'session', key: entry.key }, this.reports.sessionLabel(entry.file) ?? 'A file in this window');
      }
      const row = this.rows.get(summary.id) ?? this.issueRow(summary, fileKey);
      const address = this.reports.sessionAddress(this.browse.workspace, entry.key);
      const read = address && await this.reports.readReportBody(address, summary.id);
      if (!read || read.revision !== row.revision) { return { bytes: 0, changed: true }; }
      const size = new TextEncoder().encode(read.report.markdown).byteLength;
      if (size > maxBytes) { return 'over'; }
      return { body: read.report.markdown, row, bytes: size };
    }
    const { workspace, root, listing } = this.browse;
    const name = listing.folders[position.folder].name;
    const state = await this.reach(name);
    if (!state) { return 'expired'; }
    const id = state.snapshot.ids[position.record];
    if (id === undefined) { return 'folder-done'; }
    const issued = this.rows.get(id);
    const read = await this.reports.readTreeRecord(workspace, root, name, id, maxBytes);
    if (!read || !this.alive) { return 'expired'; }
    if (read.kind === 'over') { return 'over'; }
    if (read.kind === 'gone') {
      if (!state.outcomes.has(id)) { state.outcomes.set(id, 'gone'); }
      return { bytes: 0, ...(issued && { changed: true as const }) };
    }
    if (read.kind === 'unreadable') {
      if (!state.outcomes.has(id)) {
        state.outcomes.set(id, 'unreadable');
        this.unreadable++;
      }
      return { bytes: read.bytes, ...(issued && { changed: true as const }) };
    }
    if (issued) {
      return issued.revision === read.summary.revision
        ? { body: read.markdown, row: issued, bytes: read.bytes }
        : { bytes: read.bytes, changed: true };
    }
    state.fileKey ??= await this.issueFile(path.join(root, ...read.relativePath.split('/')),
      { kind: 'project', relativePath: read.relativePath }, read.relativePath);
    if (!this.alive) { return 'expired'; }
    state.outcomes.set(id, 'kept');
    return { body: read.markdown, row: this.issueRow(read.summary, state.fileKey), bytes: read.bytes };
  }

  /** A row this walk issued at that revision: its address and file, or nothing. */
  row(id: string, revision: string): { address: SavedReportAddress; file: string; row: WorkshopReportRow } | undefined {
    const issued = this.sent.has(id) ? this.rows.get(id) : undefined;
    const owner = issued?.revision === revision ? this.files.get(issued.fileKey) : undefined;
    if (!issued || !owner || !this.alive) { return undefined; }
    const address = this.addressOf(owner);
    return address && { address, file: owner.file, row: issued };
  }

  private addressOf({ target }: WalkFile): SavedReportAddress | undefined {
    const { browse } = this;
    if (target.kind === 'project') {
      return browse.kind === 'project' ? this.reports.treeAddress(browse.workspace, browse.root, target.relativePath) : undefined;
    }
    return this.reports.sessionAddress(browse.workspace, target.key);
  }

  /** The walk's newest sent current report of the same tool on the same file, other than `id`. */
  currentOf(id: string): string | undefined {
    const issued = this.rows.get(id);
    if (!issued) { return undefined; }
    let best: WorkshopReportRow | undefined;
    for (const row of this.rows.values()) {
      if (row.id !== id && this.sent.has(row.id) && row.fileKey === issued.fileKey && row.toolId === issued.toolId && row.standing === 'current'
        && (!best || newestFirst(row, best) < 0)) {
        best = row;
      }
    }
    return best?.id;
  }

  /** Stop issuing a deleted row. */
  forget(id: string): void {
    this.rows.delete(id);
    this.sent.delete(id);
  }

  /** The host file behind a file key this walk sent. */
  file(fileKey: string): string | undefined {
    return this.alive ? this.files.get(fileKey)?.file : undefined;
  }
}
