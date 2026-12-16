/** One immutable report per file. A corrupt version is counted and left where it is. */
import * as path from 'node:path';
import { FileType, type FileSystem } from '@/platform';
import { fileSystemErrorCategory } from './fileSystemErrors';
import { isPathWithinRoot } from './pathContainment';
import {
  decodeSavedReport, encodeSavedReport, isReportId, MAX_REPORT_BYTES, reportDigest,
  type SavedReport
} from './SavedReportCodec';

export interface ProjectReportFile {
  readonly root: string;
  readonly relativePath: string;
}
export type ReportVersion = { report: SavedReport; revision: string };
export type ReportSummary = Omit<SavedReport, 'markdown'> & { revision: string };
export interface ReportListing {
  entries: ReportSummary[];
  unreadable: number;
  recoveryNeeded: number;
}

export function reportSummary({ report, revision }: ReportVersion): ReportSummary {
  const { markdown: _markdown, ...row } = report;
  return { ...row, revision };
}

export function savedReportFolder({ root, relativePath }: ProjectReportFile): string {
  const slug = path.posix.basename(relativePath).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'file';
  return path.join(root, 'prose-minion', 'reports', 'files', slug + '-' + reportDigest(relativePath));
}

export async function checkReportRoot(fs: FileSystem, root: string): Promise<void> {
  for (let dir = root; path.dirname(dir) !== dir; dir = path.dirname(dir)) {
    if ((await fs.stat(dir)).type !== FileType.Directory) { throw new Error('unsafe-root'); }
  }
}

/**
 * A regular file within the record bound, read whole; anything else reads as
 * nothing. With `limit` below the record bound, a file past it is `over`: not
 * read when its stat says so, and refused when it grew between the stat and
 * the read, so a caller's byte budget binds the read itself (PR #503 P2-2).
 */
export async function readBoundedReport(fs: FileSystem, name: string, limit = MAX_REPORT_BYTES): Promise<Uint8Array | 'over' | undefined> {
  const stat = await fs.stat(name);
  if (stat.type !== FileType.File || !Number.isSafeInteger(stat.size) || stat.size < 1 || stat.size > MAX_REPORT_BYTES) { return undefined; }
  const cap = Math.min(limit, MAX_REPORT_BYTES);
  if (stat.size > cap) { return 'over'; }
  const bytes = await (fs.readFileBounded?.(name, cap) ?? fs.readFile(name));
  if (bytes === 'too-large' || bytes.byteLength > cap) { return cap < MAX_REPORT_BYTES ? 'over' : undefined; }
  return bytes.byteLength === stat.size ? bytes : undefined;
}

export class SavedReportFiles {
  constructor(private readonly fs: FileSystem) {}

  /** The root, its ancestors and the report tree must all be real directories. */
  private async directory(file: ProjectReportFile, create = false): Promise<string | undefined> {
    const folder = savedReportFolder(file);
    if (!isPathWithinRoot(file.root, folder)) { throw new Error('outside'); }
    await checkReportRoot(this.fs, file.root);
    let current = file.root;
    for (const segment of path.relative(current, folder).split(path.sep)) {
      current = path.join(current, segment);
      let stat;
      try {
        stat = await this.fs.stat(current);
      } catch (error) {
        const code = fileSystemErrorCategory(error);
        if (code !== 'ENOENT' && code !== 'FileNotFound') { throw error; }
        if (!create) { return undefined; }
        await this.fs.createDirectory(current);
        stat = await this.fs.stat(current);
      }
      if (stat.type !== FileType.Directory) { throw new Error('unsafe-directory'); }
    }
    return folder;
  }

  private async bounded(name: string): Promise<Uint8Array | undefined> {
    const bytes = await readBoundedReport(this.fs, name);
    return bytes instanceof Uint8Array ? bytes : undefined;
  }

  private async read(name: string, file: ProjectReportFile, id: string): Promise<ReportVersion | undefined> {
    const bytes = await this.bounded(name);
    if (!bytes) { return undefined; }
    const report = decodeSavedReport(bytes, file.relativePath, id);
    return report ? { report, revision: reportDigest(bytes) } : undefined;
  }

  async list(file: ProjectReportFile): Promise<ReportListing> {
    const folder = await this.directory(file);
    const listing: ReportListing = { entries: [], unreadable: 0, recoveryNeeded: 0 };
    if (!folder) { return listing; }
    for (const [name, kind] of await this.fs.readDirectory(folder)) {
      if (name.startsWith('.claim-') && kind === FileType.Directory) {
        const ids = name.slice('.claim-'.length).split('.json-');
        if (ids.length === 2 && ids.every(isReportId)) { listing.recoveryNeeded++; }
        continue;
      }
      if (!name.endsWith('.json')) { continue; }
      const id = name.slice(0, -5);
      if (kind === FileType.File && isReportId(id)) {
        const record = await this.read(path.join(folder, name), file, id).catch(() => undefined);
        if (record) {
          listing.entries.push(reportSummary(record));
          continue;
        }
      }
      listing.unreadable++;
    }
    return listing;
  }

  async get(file: ProjectReportFile, id: string): Promise<ReportVersion | undefined> {
    const folder = isReportId(id) && await this.directory(file);
    if (!folder) { return undefined; }
    return this.read(path.join(folder, id + '.json'), file, id);
  }

  /** Use a port with a pinned identity. A provider rename with overwrite:false can still replace a competing file. */
  private async change(
    file: ProjectReportFile, name: string, bytes: Uint8Array, action: 'publish' | 'delete', permitted: () => boolean
  ): Promise<'committed' | 'withdrawn' | 'collision'> {
    if (!this.fs.publishExclusive || !this.fs.preparePrivateFile) { throw new Error('unsupported-provider'); }
    const operation = await this.fs.preparePrivateFile(name, bytes, action);
    let committed = false;
    try {
      if (!(await this.directory(file)) || !permitted()) { return 'withdrawn'; }
      try {
        operation.commit();
        committed = true;
        return 'committed';
      } catch (error) {
        const code = fileSystemErrorCategory(error);
        if (action === 'publish' && (code === 'EEXIST' || code === 'FileExists')) { return 'collision'; }
        throw error;
      }
    } finally {
      // Cleanup failure after a known commit must never trigger a retry. Preserve a blocked claim for recovery.
      if (committed) { await operation.release().catch(() => undefined); }
      else { await operation.release(); }
    }
  }

  async save(file: ProjectReportFile, record: SavedReport, permitted: () => boolean): Promise<'saved' | 'withdrawn' | 'collision'> {
    const bytes = encodeSavedReport(record, file.relativePath);
    if (!bytes || !isReportId(record.id)) { throw new Error('invalid'); }
    if (!permitted()) { return 'withdrawn'; }
    if (!this.fs.publishExclusive || !this.fs.preparePrivateFile) { throw new Error('unsupported-provider'); }
    const folder = await this.directory(file, true);
    if (!folder) { throw new Error('unavailable'); }
    const result = await this.change(file, path.join(folder, record.id + '.json'), bytes, 'publish', permitted);
    return result === 'committed' ? 'saved' : result;
  }

  async delete(file: ProjectReportFile, id: string, revision: string, permitted: () => boolean): Promise<boolean> {
    const folder = isReportId(id) && await this.directory(file);
    if (!folder) { return false; }
    const name = path.join(folder, id + '.json');
    const bytes = await this.bounded(name);
    if (!bytes || reportDigest(bytes) !== revision || !decodeSavedReport(bytes, file.relativePath, id) || !permitted()) {
      return false;
    }
    return (await this.change(file, name, bytes, 'delete', permitted)) === 'committed';
  }
}
