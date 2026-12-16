/**
 * One look at every saved report, for the Workshop's Reports tab (ADR
 * 2026-12-15, addendum R3–R7). The host keeps it; the webview holds only its
 * key, the file keys and the rows' ids and revisions it was sent.
 *
 * - **Project storage:** the folders the store listed, in its order, read a
 *   page at a time under `PROMPT_BUDGETS.savedReportsBrowser`'s file, row and
 *   byte bounds. A page always reads at least one folder.
 * - **Session storage:** one page, every file this window's store holds.
 * - **Issued is the only authority.** Open, Delete and Open file accept a
 *   row or file this walk sent and nothing else; each resolves its address
 *   from the walk, never from the request.
 * - **A walk ends** when the store's workspace generation moves or its
 *   storage decision changes: every later use reads as expired.
 *
 * Holds host paths and session keys; none of them leaves through a page.
 */

import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type {
  WorkshopReportCoverage, WorkshopReportFile, WorkshopReportFileUnavailable, WorkshopReportRow,
  WorkshopReportSessionReason
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ReportSummary } from '@/infrastructure/storage/SavedReportFiles';
import type { SavedReportAddress, ReportTreeBrowse } from '@/infrastructure/storage/SavedReportStore';
import type { SavedReports } from './SavedReports';

type Standing = WorkshopReportRow['standing'];
type Ports = Pick<SavedReports, 'readTreeFolder' | 'reportFile' | 'sessionLabel' | 'treeAddress' | 'sessionAddress' | 'workspaceVersion'>;

interface WalkFile {
  /** The host file: an absolute path, or a provider's URI for a virtual session file. */
  readonly file: string;
  readonly target: { kind: 'project'; relativePath: string } | { kind: 'session'; key: string };
}

interface IssuedRow {
  readonly revision: string;
  readonly fileKey: string;
  readonly toolId: WorkshopReportRow['toolId'];
  readonly createdAt: string;
  readonly standing: Standing;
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

/** Open file's reason: a local file gone from its path, or a file this window can't open as a path. */
function unavailableReason(file: string): WorkshopReportFileUnavailable {
  return path.isAbsolute(file) ? 'missing' : 'not-openable';
}

export class SavedReportWalk {
  readonly key = randomUUID();
  private readonly generation: number;
  private next = 0;
  private readonly files = new Map<string, WalkFile>();
  private readonly rows = new Map<string, IssuedRow>();
  private filesRead = 0;
  private unreadable = 0;
  private recoveryNeeded = 0;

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
      done: this.next >= this.listed
    };
  }

  private async issue(file: string, target: WalkFile['target'], displayPath: string, entries: ReportSummary[]): Promise<WorkshopReportFile> {
    const facts = await this.reports.reportFile(file);
    const fileKey = randomUUID();
    this.files.set(fileKey, { file, target });
    const rows = entries.map((entry) => {
      const row = savedReportWalkRow(entry, fileKey, facts.standing(entry));
      this.rows.set(row.id, { revision: row.revision, fileKey, toolId: row.toolId, createdAt: row.createdAt, standing: row.standing });
      return row;
    });
    return { fileKey, displayPath, ...(!facts.openable && { unavailable: unavailableReason(file) }), rows };
  }

  /** The next page; `stopped` is checked between folders, and a stopped page answers nothing. */
  async page(stopped: () => boolean): Promise<SavedReportWalkPage | undefined> {
    if (!this.alive) { return { kind: 'expired' }; }
    const bounds = PROMPT_BUDGETS.savedReportsBrowser;
    const files: WorkshopReportFile[] = [];
    let rows = 0;
    let bytes = 0;
    if (this.browse.kind === 'session') {
      for (const { key, file, entries } of this.browse.files.slice(this.next)) {
        if (stopped()) { return undefined; }
        files.push(await this.issue(file, { kind: 'session', key }, this.reports.sessionLabel(file) ?? 'A file in this window', entries));
        rows += entries.length;
      }
      this.next = this.filesRead = this.browse.files.length;
      return this.alive ? { kind: 'page', files, coverage: this.coverage(), rows, bytes } : { kind: 'expired' };
    }
    const { workspace, root, listing } = this.browse;
    let read = 0;
    while (this.next < listing.folders.length
      && !(read > 0 && (read >= bounds.filesPerPage || rows >= bounds.pageRows || bytes >= bounds.pageBytes))) {
      if (stopped()) { return undefined; }
      const folder = await this.reports.readTreeFolder(workspace, root, listing.folders[this.next].name);
      if (!folder || !this.alive) { return { kind: 'expired' }; }
      this.next++;
      this.filesRead++;
      read++;
      this.unreadable += folder.unreadable;
      this.recoveryNeeded += folder.recoveryNeeded;
      bytes += folder.bytes;
      if (folder.relativePath !== undefined && folder.entries.length) {
        const file = path.join(root, ...folder.relativePath.split('/'));
        files.push(await this.issue(file, { kind: 'project', relativePath: folder.relativePath }, folder.relativePath, folder.entries));
        rows += folder.entries.length;
      }
    }
    return this.alive ? { kind: 'page', files, coverage: this.coverage(), rows, bytes } : { kind: 'expired' };
  }

  /** A row this walk issued at that revision: its address and file, or nothing. */
  row(id: string, revision: string): { address: SavedReportAddress; file: string; fileKey: string } | undefined {
    const issued = this.rows.get(id);
    const owner = issued?.revision === revision ? this.files.get(issued.fileKey) : undefined;
    if (!issued || !owner || !this.alive) { return undefined; }
    const address = this.addressOf(owner);
    return address && { address, file: owner.file, fileKey: issued.fileKey };
  }

  private addressOf({ target }: WalkFile): SavedReportAddress | undefined {
    const { browse } = this;
    if (target.kind === 'project') {
      return browse.kind === 'project' ? this.reports.treeAddress(browse.workspace, browse.root, target.relativePath) : undefined;
    }
    return this.reports.sessionAddress(browse.workspace, target.key);
  }

  /** The issued row of a row id, for the open sheet's words. */
  issued(id: string): IssuedRow | undefined { return this.rows.get(id); }

  /** The walk's newest current report of the same tool on the same file, other than `id`. */
  currentOf(id: string): string | undefined {
    const issued = this.rows.get(id);
    if (!issued) { return undefined; }
    let best: { id: string; createdAt: string } | undefined;
    for (const [other, row] of this.rows) {
      if (other !== id && row.fileKey === issued.fileKey && row.toolId === issued.toolId && row.standing === 'current'
        && (!best || row.createdAt > best.createdAt || (row.createdAt === best.createdAt && other > best.id))) {
        best = { id: other, createdAt: row.createdAt };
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

  /** Why Open file can't work on this walk's file. */
  static unavailableReason(file: string): WorkshopReportFileUnavailable { return unavailableReason(file); }
}
