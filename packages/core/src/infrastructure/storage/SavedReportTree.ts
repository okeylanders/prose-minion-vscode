/**
 * The whole report tree, as the Workshop's Reports tab reads it (ADR
 * 2026-12-15, addendum R3): the file folders under
 * `prose-minion/reports/files/`, then a folder's record names once, and its
 * records one at a time.
 *
 * - **A folder is a file's only by its name's shape** (slug, `-`, 64 hex
 *   digits) and its kind: a real directory, never a link.
 * - **A record is decoded against the path it claims**, and kept only when
 *   `savedReportFolder` of that path is the folder it sits in. Since the
 *   folder's name holds the path's digest, every kept record of a folder
 *   names the same file.
 * - **Everything else is counted, never named and never touched:** a
 *   misplaced, corrupt, future-format or oversized record, a stray file
 *   named like a record, and a recovery claim (counted apart, as `list`
 *   counts it).
 *
 * Reads only. No path, name or record reaches a log from here.
 */

import * as path from 'node:path';
import { FileType, type FileSystem } from '@/platform';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { fileSystemErrorCategory } from './fileSystemErrors';
import { decodeSavedReport, isReportId, reportDigest } from './SavedReportCodec';
import { checkReportRoot, readBoundedReport, reportSummary, savedReportFolder, type ReportSummary } from './SavedReportFiles';

/** A file folder's name: the slug `savedReportFolder` writes, `-`, and the path's SHA-256. */
export const REPORT_FOLDER_NAME = /^[a-z0-9-]{1,48}-[0-9a-f]{64}$/;

const TREE = ['prose-minion', 'reports', 'files'] as const;

export interface ReportTreeFolder {
  readonly name: string;
  readonly mtime: number;
}

export interface ReportTreeListing {
  /** The folders kept, newest modification first, name as the tie-break. */
  readonly folders: ReportTreeFolder[];
  /** File folders found, kept or not. */
  readonly found: number;
  /** More folders were found than a walk keeps. */
  readonly cut: boolean;
}

/** A folder's record names, fixed when a walk first reaches it (addendum R3, What stays fixed). */
export interface ReportFolderSnapshot {
  /** Record ids, sorted. */
  readonly ids: string[];
  /** Files named like records that can't be one (a bad id, not a regular file): counted, never named. */
  readonly strays: number;
  /** Record names past the walk's bound for one folder: counted, never kept or read. */
  readonly notListed: number;
  readonly recoveryNeeded: number;
}

export type ReportRecordRead =
  /** `markdown` stays on the host: the text search reads it, a page drops it. */
  | { kind: 'kept'; relativePath: string; summary: ReportSummary; markdown: string; bytes: number }
  | { kind: 'unreadable'; bytes: number }
  /** Deleted since the snapshot. */
  | { kind: 'gone' }
  /** Its size would take the reader past the bytes it has left; nothing was read. */
  | { kind: 'over' };

/** The tree's directory when every segment is a real directory; undefined when it isn't there yet. */
async function treeDirectory(fs: FileSystem, root: string): Promise<string | undefined> {
  await checkReportRoot(fs, root);
  let current = root;
  for (const segment of TREE) {
    current = path.join(current, segment);
    let stat;
    try {
      stat = await fs.stat(current);
    } catch (error) {
      const code = fileSystemErrorCategory(error);
      if (code === 'ENOENT' || code === 'FileNotFound') { return undefined; }
      throw error;
    }
    if (stat.type !== FileType.Directory) { throw new Error('unsafe-directory'); }
  }
  return current;
}

/** List the file folders, keep at most `limit` (by name), and order the kept ones by modification time. */
export async function listReportTree(fs: FileSystem, root: string, limit: number): Promise<ReportTreeListing> {
  const directory = await treeDirectory(fs, root);
  if (!directory) { return { folders: [], found: 0, cut: false }; }
  const names = (await fs.readDirectory(directory))
    .filter(([name, kind]) => kind === FileType.Directory && REPORT_FOLDER_NAME.test(name))
    .map(([name]) => name)
    .sort();
  const folders: ReportTreeFolder[] = [];
  for (const name of names.slice(0, Math.max(0, limit))) {
    const stat = await fs.stat(path.join(directory, name)).catch(() => undefined);
    if (stat?.type === FileType.Directory) {
      folders.push({ name, mtime: Number.isFinite(stat.mtime) ? stat.mtime : 0 });
    }
  }
  folders.sort((a, b) => b.mtime - a.mtime || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { folders, found: names.length, cut: names.length > limit };
}

/** The relative path a record says it belongs to; nothing for bytes that aren't a JSON object with one. */
function claimedPath(bytes: Uint8Array): string | undefined {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const claimed = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as { relativePath?: unknown }).relativePath : undefined;
    return typeof claimed === 'string' && isSafeConfiguredResourcePath(claimed) ? claimed : undefined;
  } catch {
    return undefined;
  }
}

/** A file folder's directory, when the tree and the folder are real directories. */
async function folderDirectory(fs: FileSystem, root: string, name: string): Promise<string | undefined> {
  if (!REPORT_FOLDER_NAME.test(name)) { return undefined; }
  const directory = await treeDirectory(fs, root);
  if (!directory) { return undefined; }
  const folder = path.join(directory, name);
  const stat = await fs.stat(folder).catch(() => undefined);
  return stat?.type === FileType.Directory ? folder : undefined;
}

/**
 * List one folder's record names once, keeping at most `limit` (by name). A
 * folder gone since the listing is empty. The host's directory read still
 * returns every name before the bound applies: the stated limit.
 */
export async function snapshotReportFolder(fs: FileSystem, root: string, name: string, limit: number): Promise<ReportFolderSnapshot> {
  const folder = await folderDirectory(fs, root, name);
  if (!folder) { return { ids: [], strays: 0, recoveryNeeded: 0, notListed: 0 }; }
  const ids: string[] = [];
  let strays = 0;
  let recoveryNeeded = 0;
  for (const [entry, kind] of await fs.readDirectory(folder)) {
    if (entry.startsWith('.claim-') && kind === FileType.Directory) {
      const claim = entry.slice('.claim-'.length).split('.json-');
      if (claim.length === 2 && claim.every(isReportId)) { recoveryNeeded++; }
      continue;
    }
    if (!entry.endsWith('.json')) { continue; }
    const id = entry.slice(0, -5);
    if (kind === FileType.File && isReportId(id)) { ids.push(id); } else { strays++; }
  }
  ids.sort();
  const kept = Math.max(0, limit);
  return { ids: ids.slice(0, kept), strays, recoveryNeeded, notListed: Math.max(0, ids.length - kept) };
}

/**
 * One record of a snapshot, decoded against the path it claims and kept only
 * in that path's folder. Its size is checked against `maxBytes` before any
 * byte is read, so a reader never passes its bound.
 */
export async function readReportRecord(
  fs: FileSystem, root: string, name: string, id: string, maxBytes: number
): Promise<ReportRecordRead> {
  const folder = await folderDirectory(fs, root, name);
  if (!folder || !isReportId(id)) { return { kind: 'gone' }; }
  const file = path.join(folder, id + '.json');
  let bytes: Uint8Array | 'over' | undefined;
  try {
    bytes = await readBoundedReport(fs, file, maxBytes);
  } catch (error) {
    const code = fileSystemErrorCategory(error);
    if (code === 'ENOENT' || code === 'FileNotFound') { return { kind: 'gone' }; }
    return { kind: 'unreadable', bytes: 0 };
  }
  // Past what the reader has left: deferred, nothing counted (PR #503 P2-2).
  if (bytes === 'over') { return { kind: 'over' }; }
  if (!bytes) { return { kind: 'unreadable', bytes: 0 }; }
  const claimed = claimedPath(bytes);
  const report = claimed !== undefined && savedReportFolder({ root, relativePath: claimed }) === folder
    ? decodeSavedReport(bytes, claimed, id) : undefined;
  return report && claimed !== undefined
    ? {
      kind: 'kept', relativePath: claimed, summary: reportSummary({ report, revision: reportDigest(bytes) }),
      markdown: report.markdown, bytes: bytes.byteLength
    }
    : { kind: 'unreadable', bytes: bytes.byteLength };
}
