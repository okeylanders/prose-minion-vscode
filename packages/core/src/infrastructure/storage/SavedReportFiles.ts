/** One immutable report per file. A corrupt version is counted and left where it is. */
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import { FileType, type FileSystem } from '@/platform';
import { isConfirmedMissingPathError } from './fileSystemErrors';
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
}

export function reportSummary({ report, revision }: ReportVersion): ReportSummary {
  const { markdown: _markdown, ...row } = report;
  return { ...row, revision };
}

export function savedReportFolder({ root, relativePath }: ProjectReportFile): string {
  const slug = path.posix.basename(relativePath).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'file';
  return path.join(root, 'prose-minion', 'reports', 'files', slug + '-' + reportDigest(relativePath));
}

export class SavedReportFiles {
  constructor(private readonly fs: FileSystem) {}

  /** Every existing component below the workspace must be a real directory. */
  private async directory(file: ProjectReportFile, create = false): Promise<string | undefined> {
    const folder = savedReportFolder(file);
    if (!isPathWithinRoot(file.root, folder)) { throw new Error('outside'); }
    let current = file.root;
    for (const segment of path.relative(current, folder).split(path.sep)) {
      current = path.join(current, segment);
      let stat;
      try {
        stat = await this.fs.stat(current);
      } catch (error) {
        if (!isConfirmedMissingPathError(error)) { throw error; }
        if (!create) { return undefined; }
        await this.fs.createDirectory(current);
        stat = await this.fs.stat(current);
      }
      if (stat.type !== FileType.Directory) { throw new Error('unsafe-directory'); }
    }
    return folder;
  }

  private async read(name: string, file: ProjectReportFile, id: string): Promise<ReportVersion | undefined> {
    const stat = await this.fs.stat(name);
    if (stat.type !== FileType.File || stat.size > MAX_REPORT_BYTES) { return undefined; }
    const bytes = await (this.fs.readFileBounded?.(name, MAX_REPORT_BYTES) ?? this.fs.readFile(name));
    if (bytes === 'too-large') { return undefined; }
    const report = decodeSavedReport(bytes, file.relativePath, id);
    return report ? { report, revision: reportDigest(bytes) } : undefined;
  }

  async list(file: ProjectReportFile): Promise<ReportListing> {
    const folder = await this.directory(file);
    const listing: ReportListing = { entries: [], unreadable: 0 };
    if (!folder) { return listing; }
    for (const [name, kind] of await this.fs.readDirectory(folder)) {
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

  /** A supporting adapter links exclusively. Other ports must honor the atomic no-overwrite rename contract. */
  private async publish(stage: string, destination: string): Promise<void> {
    if (this.fs.publishExclusive) {
      await this.fs.publishExclusive(stage, destination);
      await this.fs.delete(stage).catch(() => undefined);
    } else {
      await this.fs.rename(stage, destination, { overwrite: false });
    }
  }

  async save(file: ProjectReportFile, record: SavedReport, permitted: () => boolean): Promise<'saved' | 'withdrawn' | 'collision'> {
    const bytes = encodeSavedReport(record, file.relativePath);
    if (!bytes || !isReportId(record.id)) { throw new Error('invalid'); }
    if (!permitted()) { return 'withdrawn'; }
    const folder = await this.directory(file, true);
    if (!folder) { throw new Error('unavailable'); }
    const stage = path.join(folder, '.stage-' + randomUUID());
    const target = path.join(folder, record.id + '.json');
    if (this.fs.writePrivateFile) {
      await this.fs.writePrivateFile(stage, bytes);
    } else {
      await this.fs.writeFile(stage, bytes);
    }
    let published = false;
    try {
      if (!(await this.directory(file)) || !permitted()) { return 'withdrawn'; }
      try {
        await this.publish(stage, target);
        published = true;
        return 'saved';
      } catch (err) {
        const code = (err as { code?: unknown })?.code;
        if (code === 'EEXIST' || code === 'FileExists') { return 'collision'; }
        throw err;
      }
    } finally {
      if (!published && await this.directory(file)) {
        // A failed publish must never remove a replacement stage.
        const staged = await this.read(stage, file, record.id).catch(() => undefined);
        if (staged?.revision === reportDigest(bytes)) { await this.fs.delete(stage).catch(() => undefined); }
      }
    }
  }

  async delete(file: ProjectReportFile, id: string, revision: string, permitted: () => boolean): Promise<boolean> {
    const folder = isReportId(id) && await this.directory(file);
    if (!folder) { return false; }
    const name = path.join(folder, id + '.json');
    const claim = path.join(folder, '.' + id + '.claim-' + randomUUID());
    if ((await this.read(name, file, id))?.revision !== revision || !permitted()) { return false; }
    await this.fs.rename(name, claim, { overwrite: false });
    let deleted = false;
    try {
      if (!(await this.directory(file)) || (await this.read(claim, file, id))?.revision !== revision || !permitted()) {
        return false;
      }
      await this.fs.delete(claim);
      deleted = true;
      return true;
    } finally {
      // A competitor may have occupied the original name. In that case preserve the claim for recovery.
      if (!deleted && await this.directory(file)) { await this.publish(claim, name); }
    }
  }
}
