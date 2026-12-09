/**
 * The Workshop's image files (ADR 2026-12-09 D5). One flat folder beside the
 * sessions, `prose-minion/sessions/assets/`, content-addressed:
 * `<asset>.<ext>` and `<asset>.thumb.webp`, where `<asset>` is the SHA-256 of
 * the stored image. A session file holds the reference; a Branch, a Save or
 * a restore copies nothing, because the reference is the file's name.
 *
 * - **The folder is the session store's.** It comes through the narrow
 *   `WorkshopImageAssetsFolderPort`, which `WorkshopSessionStore` (the only
 *   module that builds the sessions folder's path) implements. This module
 *   imports nothing of the sessions or the named-session lock: asset files
 *   are not session files, created once and never rewritten.
 * - **A write** is staged under a private temporary name and committed by a
 *   rename that never overwrites. A file already under the name is verified
 *   and reused (`created: false`). A file under the name that fails its
 *   digest is damaged; only then is it replaced, since the name says what
 *   its bytes must be.
 * - **Every read re-proves the reference:** a name built only from a 64-hex
 *   asset and a format in the closed table, a regular file directly in the
 *   folder (never a link), its size checked before it is read, its bytes
 *   hashing to its name, its leading bytes matching its format. Otherwise
 *   the answer is `missing` or `damaged`, never bytes.
 * - **The folder is the project's own** (PR #449 P3-6): no symbolic link
 *   stands between the workspace folder and it, checked before every read,
 *   write and removal, so a linked `sessions/assets` (or a linked parent)
 *   never sends one outside the project.
 * - **Removal** is the caller's decision (P10): only a pill removed before
 *   it was ever sent, whose stage created the file and which nothing else
 *   holds. A sent image is never deleted by Prose Minion.
 * - **Logs** carry formats, byte sizes and outcomes: never an asset's hash,
 *   a name or a path.
 */

import { createHash, randomUUID } from 'node:crypto';
import * as path from 'node:path';
import { FileType, type FileSystem, type LogSink } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  WORKSHOP_IMAGE_FORMAT_TABLE,
  isWorkshopImageAssetId,
  isWorkshopImageFormat,
  type WorkshopImageFormat
} from '@shared/constants/workshopImages';
import {
  checkWorkshopImageThumbnail,
  workshopImageFormatOf,
  type WorkshopImageCheckBounds
} from '@shared/utils/workshopImageHeader';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { fileSystemErrorCategory, isConfirmedMissingPathError } from '@/infrastructure/storage/fileSystemErrors';

const LOG = '[WorkshopImageAssets]';

/**
 * The assets folder's name inside the sessions folder. Its files are never
 * session files: a watcher or listing of sessions passes over it.
 */
export const WORKSHOP_IMAGE_ASSETS_FOLDER = 'assets';

/** Why there is no assets folder: no project folder open, or several (P11). */
export type WorkshopImageAssetsUnavailableReason = 'no-workspace' | 'multi-root';

export type WorkshopImageAssetsFolder =
  /** `root` is the workspace folder `directory` lies under: no link may stand between them (PR #449 P3-6). */
  | { available: true; directory: string; root: string }
  | { available: false; reason: WorkshopImageAssetsUnavailableReason };

/** Where the assets folder is; `WorkshopSessionStore` answers, live. */
export interface WorkshopImageAssetsFolderPort {
  imageAssetsFolder(): WorkshopImageAssetsFolder;
}

export interface WorkshopImageAssetWrite {
  format: WorkshopImageFormat;
  /** The image as it will be stored and sent; the caller has checked its header against its claim. */
  bytes: Uint8Array;
  /** Its WebP thumbnail. */
  thumbnail: Uint8Array;
}

export type WorkshopImageAssetWriteFault = WorkshopImageAssetsUnavailableReason | 'unreadable' | 'too-large' | 'failed';

export type WorkshopImageAssetWriteResult =
  | { ok: true; asset: string; created: boolean }
  | { ok: false; fault: WorkshopImageAssetWriteFault };

export type WorkshopImageAssetReadFault = WorkshopImageAssetsUnavailableReason | 'missing' | 'damaged';

export type WorkshopImageAssetRead = { ok: true; bytes: Uint8Array } | { ok: false; fault: WorkshopImageAssetReadFault };

export type WorkshopImageAssetRemoval = 'removed' | 'missing' | 'failed' | WorkshopImageAssetsUnavailableReason;

/** Attach image…'s file (D3): its bytes and the format they prove, or why not (`size` when it was too large). */
export type WorkshopPickedImageRead =
  | { ok: true; format: WorkshopImageFormat; bytes: Uint8Array }
  | { ok: false; fault: 'format' | 'unreadable' | 'too-large'; size?: number };

export interface WorkshopImageAssetStoreOptions {
  bounds?: WorkshopImageCheckBounds;
  mintStagingId?: () => string;
}

/** The SHA-256 of `bytes`, 64 lower-case hex: an image's asset id. */
export function workshopImageAssetId(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export class WorkshopImageAssetStore {
  private readonly bounds: WorkshopImageCheckBounds;
  private readonly mintStagingId: () => string;

  constructor(
    private readonly fileSystem: FileSystem,
    private readonly folders: WorkshopImageAssetsFolderPort,
    private readonly log: LogSink,
    options: WorkshopImageAssetStoreOptions = {}
  ) {
    this.bounds = options.bounds ?? PROMPT_BUDGETS.workshopImages;
    this.mintStagingId = options.mintStagingId ?? randomUUID;
  }

  /** Whether images can be kept in this window: exactly one project folder (P11). */
  availability(): WorkshopImageAssetsFolder {
    return this.folders.imageAssetsFolder();
  }

  /** Store an image and its thumbnail under the image's digest. */
  async write(input: WorkshopImageAssetWrite): Promise<WorkshopImageAssetWriteResult> {
    const folder = this.folders.imageAssetsFolder();
    if (!folder.available) {
      return { ok: false, fault: folder.reason };
    }
    if (input.bytes.length > this.bounds.storedBytes) {
      return this.refuseWrite(input, 'too-large');
    }
    if (!isWorkshopImageFormat(input.format) || workshopImageFormatOf(input.bytes) !== input.format
      || !checkWorkshopImageThumbnail(input.thumbnail, this.bounds).ok) {
      return this.refuseWrite(input, 'unreadable');
    }
    const asset = workshopImageAssetId(input.bytes);
    const imagePath = this.imagePath(folder.directory, asset, input.format);
    const thumbnailPath = this.thumbnailPath(folder.directory, asset);
    try {
      // Before the folder is made, and again once it is: nothing is created through a link.
      if (!(await this.ownFolder(folder))) {
        return this.refuseWrite(input, 'failed');
      }
      await this.fileSystem.createDirectory(folder.directory);
      if (!(await this.ownFolder(folder))) {
        return this.refuseWrite(input, 'failed');
      }
      const created = await this.commitImage(folder.directory, imagePath, asset, input);
      if (created === undefined) {
        return { ok: false, fault: 'failed' };
      }
      if (!(await this.commitThumbnail(folder.directory, thumbnailPath, input.thumbnail))) {
        if (created) {
          await this.deleteQuietly(imagePath);
        }
        return { ok: false, fault: 'failed' };
      }
      this.log.appendLine(`${LOG} Stored an image (format=${input.format}, bytes=${input.bytes.length}, `
        + `thumbnailBytes=${input.thumbnail.length}, outcome=${created ? 'created' : 'reused'})`);
      return { ok: true, asset, created };
    } catch (error) {
      this.log.appendLine(`${LOG} An image was not stored (format=${input.format}, error=${fileSystemErrorCategory(error)})`);
      return { ok: false, fault: 'failed' };
    }
  }

  /**
   * The writer's picked file, the one read of a file outside the folder
   * (D3): stat against `intakeBytes`, a bounded read, and the format its
   * leading bytes prove. Its bytes go to the webview for the pixel work and
   * come back to `write`; nothing of it is kept.
   */
  async readPicked(filePath: string): Promise<WorkshopPickedImageRead> {
    const limit = PROMPT_BUDGETS.workshopImages.intakeBytes;
    let stat;
    try {
      stat = await this.fileSystem.stat(filePath);
    } catch {
      return this.refusePick('unreadable');
    }
    // The writer chose this file through the host's picker: a link to a file reads as that file (PR #449 P3-6).
    if ((stat.type & ~FileType.SymbolicLink) !== FileType.File) {
      return this.refusePick('unreadable');
    }
    if (stat.size > limit) {
      return this.refusePick('too-large', stat.size);
    }
    let bytes: Uint8Array | 'too-large';
    try {
      const bounded = this.fileSystem.readFileBounded?.(filePath, limit);
      bytes = bounded ? await bounded : await this.fileSystem.readFile(filePath);
    } catch {
      return this.refusePick('unreadable');
    }
    if (bytes === 'too-large' || bytes.length > limit) {
      return this.refusePick('too-large', bytes === 'too-large' ? undefined : bytes.length);
    }
    const format = workshopImageFormatOf(bytes);
    if (!format) {
      return this.refusePick('format');
    }
    this.log.appendLine(`${LOG} Read a picked image (format=${format}, bytes=${bytes.length})`);
    return { ok: true, format, bytes };
  }

  /** The stored image's bytes, re-proved against its name. */
  async read(asset: string, format: WorkshopImageFormat): Promise<WorkshopImageAssetRead> {
    const folder = this.folders.imageAssetsFolder();
    if (!folder.available) {
      return { ok: false, fault: folder.reason };
    }
    if (!isWorkshopImageAssetId(asset) || !isWorkshopImageFormat(format)) {
      return { ok: false, fault: 'missing' };
    }
    if (!(await this.ownFolder(folder))) {
      return { ok: false, fault: 'damaged' };
    }
    const read = await this.readRegularFile(folder.directory, this.imagePath(folder.directory, asset, format), this.bounds.storedBytes);
    if (read === 'missing' || read === 'damaged') {
      return { ok: false, fault: read };
    }
    if (workshopImageAssetId(read) !== asset || workshopImageFormatOf(read) !== format) {
      return { ok: false, fault: 'damaged' };
    }
    return { ok: true, bytes: read };
  }

  /**
   * Where the stored image is, for Open in editor tab (D11, P3), once its
   * bytes re-prove the reference as a read does. Its path goes to the host's
   * shell, never to a log or the webview.
   */
  async locate(asset: string, format: WorkshopImageFormat): Promise<{ ok: true; path: string } | { ok: false; fault: WorkshopImageAssetReadFault }> {
    const read = await this.read(asset, format);
    if (!read.ok) {
      return read;
    }
    const folder = this.folders.imageAssetsFolder();
    return folder.available ? { ok: true, path: this.imagePath(folder.directory, asset, format) } : { ok: false, fault: folder.reason };
  }

  /** The stored thumbnail's bytes: WebP within its bounds. */
  async readThumbnail(asset: string): Promise<WorkshopImageAssetRead> {
    const folder = this.folders.imageAssetsFolder();
    if (!folder.available) {
      return { ok: false, fault: folder.reason };
    }
    if (!isWorkshopImageAssetId(asset)) {
      return { ok: false, fault: 'missing' };
    }
    if (!(await this.ownFolder(folder))) {
      return { ok: false, fault: 'damaged' };
    }
    const read = await this.readRegularFile(folder.directory, this.thumbnailPath(folder.directory, asset), this.bounds.thumbnailBytes);
    if (read === 'missing' || read === 'damaged') {
      return { ok: false, fault: read };
    }
    return checkWorkshopImageThumbnail(read, this.bounds).ok ? { ok: true, bytes: read } : { ok: false, fault: 'damaged' };
  }

  /**
   * Remove an image and its thumbnail. The caller has decided it may: a pill
   * removed before it was ever sent, whose stage created the file, held by
   * nothing else in this window (ADR 2026-12-09 P10).
   */
  async remove(asset: string, format: WorkshopImageFormat): Promise<WorkshopImageAssetRemoval> {
    const folder = this.folders.imageAssetsFolder();
    if (!folder.available) {
      return folder.reason;
    }
    if (!isWorkshopImageAssetId(asset) || !isWorkshopImageFormat(format)) {
      return 'missing';
    }
    if (!(await this.ownFolder(folder))) {
      this.log.appendLine(`${LOG} An unsent image was not removed: its folder is not the project's own (format=${format})`);
      return 'failed';
    }
    const image = await this.deleteFile(this.imagePath(folder.directory, asset, format));
    const thumbnail = await this.deleteFile(this.thumbnailPath(folder.directory, asset));
    const outcome: WorkshopImageAssetRemoval = image === 'failed' || thumbnail === 'failed'
      ? 'failed'
      : image === 'missing' ? 'missing' : 'removed';
    this.log.appendLine(`${LOG} Removed an unsent image (format=${format}, outcome=${outcome})`);
    return outcome;
  }

  /**
   * Whether the folder is the project's own (PR #449 P3-6): inside its
   * workspace folder, with no symbolic link on the way down from it. A
   * segment not there yet holds no link; one that can't be read is not
   * trusted.
   */
  private async ownFolder(folder: { directory: string; root: string }): Promise<boolean> {
    if (!isPathWithinRoot(folder.root, folder.directory)) {
      return false;
    }
    let current = folder.root;
    for (const segment of path.relative(folder.root, folder.directory).split(path.sep).filter(Boolean)) {
      current = path.join(current, segment);
      try {
        if (((await this.fileSystem.stat(current)).type & FileType.SymbolicLink) !== 0) {
          return false;
        }
      } catch (error) {
        return isConfirmedMissingPathError(error);
      }
    }
    return true;
  }

  private imagePath(directory: string, asset: string, format: WorkshopImageFormat): string {
    return path.join(directory, `${asset}.${WORKSHOP_IMAGE_FORMAT_TABLE[format].extension}`);
  }

  private thumbnailPath(directory: string, asset: string): string {
    return path.join(directory, `${asset}.thumb.webp`);
  }

  private refuseWrite(input: WorkshopImageAssetWrite, fault: 'unreadable' | 'too-large' | 'failed'): WorkshopImageAssetWriteResult {
    this.log.appendLine(`${LOG} An image was refused (format=${String(input.format)}, bytes=${input.bytes.length}, fault=${fault})`);
    return { ok: false, fault };
  }

  /** True when this write created the image, false when it reused or repaired one; undefined when it failed. */
  private async commitImage(
    directory: string,
    imagePath: string,
    asset: string,
    input: WorkshopImageAssetWrite
  ): Promise<boolean | undefined> {
    const standing = await this.read(asset, input.format);
    if (standing.ok) {
      return false;
    }
    if (standing.fault === 'damaged') {
      // The name says what its bytes must be, so the damaged file is replaced, and not by this write as a new file.
      const repaired = await this.stageAndRename(directory, imagePath, input.bytes, true);
      this.log.appendLine(`${LOG} Replaced a damaged image file (format=${input.format}, outcome=${repaired ? 'replaced' : 'failed'})`);
      return repaired ? false : undefined;
    }
    if (await this.stageAndRename(directory, imagePath, input.bytes, false)) {
      return true;
    }
    // Another writer took the name between the read and the rename: theirs is kept if it proves.
    return (await this.read(asset, input.format)).ok ? false : undefined;
  }

  private async commitThumbnail(directory: string, thumbnailPath: string, thumbnail: Uint8Array): Promise<boolean> {
    const standing = await this.readRegularFile(directory, thumbnailPath, this.bounds.thumbnailBytes);
    if (standing instanceof Uint8Array && checkWorkshopImageThumbnail(standing, this.bounds).ok) {
      return true;
    }
    if (standing === 'damaged') {
      return this.stageAndRename(directory, thumbnailPath, thumbnail, true);
    }
    if (await this.stageAndRename(directory, thumbnailPath, thumbnail, false)) {
      return true;
    }
    const raced = await this.readRegularFile(directory, thumbnailPath, this.bounds.thumbnailBytes);
    return raced instanceof Uint8Array && checkWorkshopImageThumbnail(raced, this.bounds).ok;
  }

  /** Stage under a name private to this write, then rename; false when the rename did not land. */
  private async stageAndRename(directory: string, finalPath: string, bytes: Uint8Array, overwrite: boolean): Promise<boolean> {
    const stagingPath = path.join(directory, `.staging-${this.mintStagingId()}`);
    if (!isPathWithinRoot(directory, stagingPath) || !isPathWithinRoot(directory, finalPath)) {
      return false;
    }
    await this.fileSystem.writeFile(stagingPath, bytes);
    try {
      await this.fileSystem.rename(stagingPath, finalPath, { overwrite });
      return true;
    } catch {
      await this.deleteQuietly(stagingPath);
      return false;
    }
  }

  /** A regular file directly in the folder, its size checked before it is read; never a link. */
  private async readRegularFile(directory: string, filePath: string, maximumBytes: number): Promise<Uint8Array | 'missing' | 'damaged'> {
    if (path.dirname(filePath) !== directory || !isPathWithinRoot(directory, filePath)) {
      return 'missing';
    }
    let stat;
    try {
      stat = await this.fileSystem.stat(filePath);
    } catch (error) {
      return isConfirmedMissingPathError(error) ? 'missing' : 'damaged';
    }
    if (stat.type !== FileType.File) {
      return 'damaged';
    }
    if (stat.size > maximumBytes) {
      return 'damaged';
    }
    try {
      const bounded = this.fileSystem.readFileBounded?.(filePath, maximumBytes);
      const bytes = bounded ? await bounded : await this.fileSystem.readFile(filePath);
      return bytes === 'too-large' || bytes.length > maximumBytes ? 'damaged' : bytes;
    } catch (error) {
      return isConfirmedMissingPathError(error) ? 'missing' : 'damaged';
    }
  }

  private refusePick(fault: 'format' | 'unreadable' | 'too-large', size?: number): WorkshopPickedImageRead {
    this.log.appendLine(`${LOG} A picked image was refused (fault=${fault}${size === undefined ? '' : `, bytes=${size}`})`);
    return { ok: false, fault, ...(size === undefined ? {} : { size }) };
  }

  private async deleteFile(filePath: string): Promise<'removed' | 'missing' | 'failed'> {
    try {
      await this.fileSystem.delete(filePath);
      return 'removed';
    } catch (error) {
      return isConfirmedMissingPathError(error) ? 'missing' : 'failed';
    }
  }

  private async deleteQuietly(filePath: string): Promise<void> {
    await this.deleteFile(filePath);
  }
}
