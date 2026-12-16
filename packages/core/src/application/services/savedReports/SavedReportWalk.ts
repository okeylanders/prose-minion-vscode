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
  WorkshopReportCoverage, WorkshopReportFile, WorkshopReportRow,
  WorkshopReportSessionReason
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ReportSummary } from '@/infrastructure/storage/SavedReportFiles';
import type { SavedReportAddress, ReportTreeBrowse } from '@/infrastructure/storage/SavedReportStore';
import type { ReportFolderSnapshot } from '@/infrastructure/storage/SavedReportTree';
import type { SavedReports } from './SavedReports';

type Standing = WorkshopReportRow['standing'];
type Ports = Pick<SavedReports,
  'snapshotTreeFolder' | 'readTreeRecord' | 'reportFile' | 'sessionLabel' | 'treeAddress' | 'sessionAddress' | 'workspaceVersion'>;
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

export type SavedReportWalkPage =
  | { kind: 'page'; files: WorkshopReportFile[]; coverage: WorkshopReportCoverage; rows: number; bytes: number }
  | { kind: 'expired' };

/** The tab's row from a stored summary: no Markdown, digest or path. */
export function savedReportWalkRow(summary: ReportSummary, fileKey: string, standing: Standing): WorkshopReportRow {
  const { id, revision, createdAt, origin, toolId, selection, model, costUsd } = summary;
  return {
    id, revision, fileKey, createdAt, origin, toolId, standing,
    model: model.servedModelIds.join(', ') || model.requestedModelId,
    ...(selection && { selection: { startLine: selection.startLine, endLine: selection.endLine } }),
    ...(costUsd !== undefined && { costUsd })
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
  private filesRead = 0;
  private unreadable = 0;
  private recoveryNeeded = 0;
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
    if (!this.alive) { return { kind: 'expired' }; }
    return this.browse.kind === 'session' ? this.sessionPage(stopped) : this.projectPage(stopped);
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
    const files = [...pageFiles].map(([fileKey, list]) => {
      const state = [...this.folders.values()].find((candidate) => candidate.fileKey === fileKey);
      return this.fileView(fileKey, list, !!state && state.pageIndex < state.snapshot.ids.length);
    });
    return this.alive ? { kind: 'page', files, coverage: this.coverage(), rows, bytes } : { kind: 'expired' };
  }

  /** A row this walk issued at that revision: its address and file, or nothing. */
  row(id: string, revision: string): { address: SavedReportAddress; file: string; row: WorkshopReportRow } | undefined {
    const issued = this.rows.get(id);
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

  /** The walk's newest current report of the same tool on the same file, other than `id`. */
  currentOf(id: string): string | undefined {
    const issued = this.rows.get(id);
    if (!issued) { return undefined; }
    let best: WorkshopReportRow | undefined;
    for (const row of this.rows.values()) {
      if (row.id !== id && row.fileKey === issued.fileKey && row.toolId === issued.toolId && row.standing === 'current'
        && (!best || newestFirst(row, best) < 0)) {
        best = row;
      }
    }
    return best?.id;
  }

  /** Stop issuing a deleted row. */
  forget(id: string): void { this.rows.delete(id); }

  /** The host file behind a file key this walk sent. */
  file(fileKey: string): string | undefined {
    return this.alive ? this.files.get(fileKey)?.file : undefined;
  }
}
