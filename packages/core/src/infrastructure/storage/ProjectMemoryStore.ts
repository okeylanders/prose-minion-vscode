/**
 * ProjectMemoryStore — the Workshop's project memories on disk (epic
 * 2026-11-04, Slice 1; the feature note's "Storage and concurrency"). One
 * Markdown file per memory (`ProjectMemoryCodec`, format 1) in
 * `prose-minion/memory/` of the workspace's one folder. Slice 2 builds it
 * once at the composition root, when it has a consumer.
 *
 * - **Where, read live.** One workspace folder keeps memory; none, or
 *   several, is unavailable, and says why (`availability()`, read on every
 *   operation). Memory has no session-only mode: unavailable means off.
 * - **No room state.** The store knows files, not rooms; what reaches a
 *   persona, and the accepted-workspace check, are Slice 2's. Every path is checked with
 *   `isPathWithinRoot` before it is written.
 * - **Ids, never paths.** `read`, `replace` and `delete` take a memory's
 *   id and resolve it through the folder's listing, so no caller (and no
 *   model) ever names a file.
 * - **The Lightbox board store's write discipline, shared, not copied.**
 *   Writes run through one queue, so they never interleave in this store.
 *   - A new memory is staged under a hidden name private to the write (a
 *     random id: another window's store never writes over it), the commit
 *     point (`beforeCommit`) runs with nothing awaited before the rename,
 *     and the rename never overwrites. A name another window took first is
 *     never reported as this write's: a new id is minted and tried again.
 *   - An edit, a pin or an archive is a rewrite in place
 *     under a claim (`commitStoredFileRewrite`): only a file that reads, and
 *     only the bytes that were read, are replaced, so a rewrite never
 *     brings back a memory another window deleted, and one that finds the
 *     file changed under it reads it again. One stalled past the lease lands
 *     nothing: `busy` if another window changed it meanwhile, else `failed`.
 *   - A delete claims the file too, and retires every earlier version a
 *     rewrite left beside it (`StoredFileClaims.deleteClaimed`), so nothing
 *     comes back after it. A file a live claim holds is busy.
 * - **Never a file it cannot read.** A file that does not decode is listed
 *   with its reason, and never rewritten or deleted. A write that would not
 *   read back is not written.
 * - **Owed writes.** Every write is owed until it settles; `shutDown`
 *   waits for every owed write, and for any started while it waits, as the
 *   Lightbox library's does (PR #183 F-03).
 * - **Logs** carry memory ids, counts, reasons and error categories
 *   (`fileSystemErrorCategory`: a code, never a message, which can carry a
 *   path), never a title, a summary, a body or a file name (a file name's
 *   slug is the title's).
 */

import { randomBytes, randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { FileSystem, LogSink, Workspace } from '@/platform';
import type { ProjectMemory } from '@shared/types/projectMemory';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { encodeProjectMemory, prepareProjectMemoryFile } from '@/infrastructure/storage/ProjectMemoryCodec';
import { StoredFileClaims, deleteStoredFileQuietly, storedFileExists } from '@/infrastructure/storage/StoredFileClaims';
import { fileSystemErrorCategory } from '@/infrastructure/storage/fileSystemErrors';
import { commitStoredFileRewrite, type StoredFileRewritePorts } from '@/infrastructure/storage/StoredFileRewrite';
import {
  PROJECT_MEMORY_CLAIM,
  PROJECT_MEMORY_DISPLAY_PATH,
  decodeProjectMemoryBytes,
  freeProjectMemoryFileName,
  projectMemoryFileName,
  projectMemoryLogName,
  readProjectMemoryFolder,
  type ProjectMemoryFile,
  type ProjectMemoryFolderRead
} from '@/infrastructure/storage/ProjectMemoryFiles';
import type {
  ProjectMemoryAvailability,
  ProjectMemoryCreateResult,
  ProjectMemoryDeleteResult,
  ProjectMemoryDraft,
  ProjectMemoryListing,
  ProjectMemoryRead,
  ProjectMemoryReplaceResult,
  ProjectMemoryStoreOptions,
  ProjectMemoryUpdate,
  ProjectMemoryWriteOptions,
  ProjectMemoryReplaceOptions,
  ProjectMemoryTargetOptions
} from '@/infrastructure/storage/ProjectMemoryStoreContracts';
import { projectMemoryFromDraft } from '@/infrastructure/storage/ProjectMemoryStoreContracts';

export * from '@/infrastructure/storage/ProjectMemoryStoreContracts';

const LOG = '[ProjectMemoryStore]';
/** A listing, a rewrite or a new file whose ground moves under it tries again, this many times at most. */
const ATTEMPTS = 3;
/** Fresh ids minted before a create gives up on finding one the folder does not hold. */
const ID_DRAWS = 16;
const encoder = new TextEncoder();

type Read = Extract<ProjectMemoryFolderRead, { kind: 'read' }>;
type Found =
  | { kind: 'found'; file: ProjectMemoryFile; filePath: string }
  | { kind: 'missing' | 'busy' | 'conflict' | 'unknown' };

export class ProjectMemoryStore {
  private queue: Promise<unknown> = Promise.resolve();
  private writeTransactions: Promise<unknown> = Promise.resolve();
  private readonly owed = new Set<Promise<unknown>>();
  private readonly now: () => Date;
  private readonly mintStagingId: () => string;
  private readonly mintMemoryId: () => string;
  private readonly claims: StoredFileClaims;
  private readonly rewritePorts: StoredFileRewritePorts;

  constructor(
    private readonly fileSystem: FileSystem,
    private readonly workspace: Workspace,
    private readonly log: LogSink,
    options: ProjectMemoryStoreOptions = {}
  ) {
    this.now = options.now ?? (() => new Date());
    this.mintStagingId = options.mintStagingId ?? randomUUID;
    this.mintMemoryId = options.mintMemoryId ?? (() => randomBytes(3).toString('hex'));
    this.claims = new StoredFileClaims(fileSystem, log, options.claimNow ?? this.now, {
      claimPattern: PROJECT_MEMORY_CLAIM,
      logPrefix: LOG,
      logName: projectMemoryLogName,
      formatError: fileSystemErrorCategory,
      // A claim beside a standing memory is a leftover only if it holds the same memory; otherwise it is restored, never removed.
      leftovers: {
        isEarlierVersion: (claimed, standing) => {
          const [older, newer] = [decodeProjectMemoryBytes(claimed), decodeProjectMemoryBytes(standing)];
          return older.kind === 'memory' && newer.kind === 'memory' && older.memory.id === newer.memory.id;
        },
        freeName: (folder, saved) => freeProjectMemoryFileName(fileSystem, folder, saved)
      }
    });
    this.rewritePorts = { fileSystem, claims: this.claims, log, logPrefix: LOG, noun: 'memory', mintStagingId: this.mintStagingId };
  }

  /** Where memory is kept now, read live. */
  availability(): ProjectMemoryAvailability {
    const folders = this.workspace.workspaceFolders();
    if (folders.length === 0) {
      return { available: false, reason: 'no-workspace' };
    }
    if (folders.length !== 1) {
      return { available: false, reason: 'multi-root' };
    }
    const rootPath = folders[0].path;
    return { available: true, rootPath, directory: path.join(rootPath, 'prose-minion', 'memory'), displayPath: PROJECT_MEMORY_DISPLAY_PATH };
  }

  /** The memory folder, made if it isn't there yet (the manager's Open memory folder; Slice 0d), or why there is none. */
  async ensureFolder(): Promise<ProjectMemoryAvailability> {
    const availability = this.availability();
    if (availability.available) {
      await this.fileSystem.createDirectory(availability.directory);
    }
    return availability;
  }

  /** Every memory file, decoded; unreadable ones with their reasons, and ones another window holds now. */
  list(): Promise<ProjectMemoryListing> {
    return this.enqueue(async () => {
      const where = this.availability();
      if (!where.available) {
        return { kind: 'unavailable', reason: where.reason };
      }
      return this.listNow(where.directory);
    });
  }

  /** The folder listed now, inside a queued task (a list, or a rewrite's `verify`: PR #212 F-03). */
  private async listNow(directory: string): Promise<ProjectMemoryListing> {
    const read = await this.settledRead(directory);
    if (read.kind === 'unknown') {
      return { kind: 'unknown' };
    }
    return {
      kind: 'listed',
      memories: [
        ...read.files.map(({ fileName, memory }) => ({ fileName, memory })),
        ...read.held.map(({ fileName, memory }) => ({ fileName, memory, busy: true as const }))
      ].sort((left, right) => (left.fileName < right.fileName ? -1 : left.fileName > right.fileName ? 1 : 0)),
      unreadable: read.unreadable,
      conflicts: read.conflicts
    };
  }

  /** The memory `id` names, resolved through the listing. */
  read(id: string): Promise<ProjectMemoryRead> {
    return this.enqueue(async () => {
      const where = this.availability();
      if (!where.available) {
        return { kind: 'unavailable', reason: where.reason };
      }
      const found = await this.find(where.directory, id);
      return found.kind === 'found'
        ? { kind: 'memory', entry: { fileName: found.file.fileName, memory: found.file.memory } }
        : { kind: found.kind };
    });
  }

  /** Save a new memory: its id and times minted here, staged, then committed by a rename that never overwrites. */
  create(draft: ProjectMemoryDraft, options: ProjectMemoryTargetOptions = {}): Promise<ProjectMemoryCreateResult> {
    const permitted = this.targeted(options);
    return this.owe(this.enqueue(async () => {
      const where = this.availability();
      if (!where.available) {
        return { kind: 'unavailable', reason: where.reason };
      }
      if (!permitted()) {
        return { kind: 'withdrawn' };
      }
      const read = await this.settledRead(where.directory);
      if (read.kind === 'unknown') {
        this.log.appendLine(`${LOG} The memory folder could not be read; nothing was saved.`);
        return { kind: 'failed' };
      }
      const taken = new Set([...read.files.map((file) => file.memory.id), ...read.held.map((held) => held.memory.id), ...read.conflicts.map((conflict) => conflict.id)]);
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const id = this.freshId(taken);
        if (!id) {
          break;
        }
        taken.add(id);
        const stamp = this.now().toISOString().replace(/\.\d{3}Z$/, 'Z');
        const memory = projectMemoryFromDraft(draft, id, stamp);
        const check = prepareProjectMemoryFile(memory);
        if (check.kind === 'invalid') {
          this.log.appendLine(`${LOG} A new memory would not read back as written (${check.reason}${check.key ? ` at ${check.key}` : ''}); it was not saved.`);
          return check.key ? { kind: 'invalid', reason: check.reason, key: check.key } : { kind: 'invalid', reason: check.reason };
        }
        const fileName = projectMemoryFileName(memory.title, id);
        const outcome = await this.writeNew(where.directory, fileName, encoder.encode(check.text), { beforeCommit: permitted });
        if (outcome === 'taken') {
          continue;
        }
        if (outcome === 'withdrawn' || outcome === 'failed') {
          return outcome === 'withdrawn' ? { kind: 'withdrawn' } : { kind: 'failed' };
        }
        this.log.appendLine(`${LOG} Saved ${id}.`);
        return { kind: 'created', entry: { fileName, memory: check.memory } };
      }
      this.log.appendLine(`${LOG} No free name was found for a new memory; nothing was saved.`);
      return { kind: 'failed' };
    }));
  }

  /**
   * Rewrite the memory `id` names in place (an edit, a pin, an archive; a
   * supersession is a new memory naming the old, never a rewrite of it): `update` gets the memory as it reads now and returns it
   * changed, or undefined to leave it. Its id and creation time cannot
   * change; its `updated` time is the caller's to set.
   */
  replace(id: string, update: ProjectMemoryUpdate, options: ProjectMemoryReplaceOptions = {}): Promise<ProjectMemoryReplaceResult> {
    const permitted = this.targeted(options);
    return this.owe(this.enqueue(async () => {
      const where = this.availability();
      if (!where.available) {
        return { kind: 'unavailable', reason: where.reason };
      }
      if (!permitted()) {
        this.log.appendLine(`${LOG} ${id} was not rewritten: the workspace changed before its turn.`);
        return { kind: 'withdrawn' };
      }
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const found = await this.find(where.directory, id);
        if (found.kind !== 'found') {
          return notFound(found.kind);
        }
        const { file, filePath } = found;
        const entry = { fileName: file.fileName, memory: file.memory };
        const next = update(file.memory);
        if (!next) {
          return { kind: 'unchanged', entry };
        }
        if (next.id !== file.memory.id || next.created !== file.memory.created) {
          return { kind: 'invalid', reason: 'identity-changed' };
        }
        const check = prepareProjectMemoryFile(next);
        if (check.kind === 'invalid') {
          this.log.appendLine(`${LOG} A rewrite of ${id} would not read back as written (${check.reason}${check.key ? ` at ${check.key}` : ''}); it was not written.`);
          return check.key ? { kind: 'invalid', reason: check.reason, key: check.key } : { kind: 'invalid', reason: check.reason };
        }
        const text = check.text;
        if (text === encodeProjectMemory(file.memory)) {
          return { kind: 'unchanged', entry };
        }
        const fresh = options.verify && await this.listNow(where.directory);
        if (options.verify && !options.verify(fresh && fresh.kind === 'listed' ? fresh.memories : undefined)) {
          this.log.appendLine(`${LOG} ${id} was not rewritten: the folder no longer held it as the rewrite expected.`);
          return { kind: 'withdrawn' };
        }
        const folder = path.dirname(filePath);
        const outcome = await commitStoredFileRewrite(this.rewritePorts, {
          filePath,
          label: id,
          read: file.bytes,
          written: encoder.encode(text),
          beforeCommit: permitted,
          onCommitted: () => undefined,
          fallbackPath: async () => path.join(folder, await freeProjectMemoryFileName(this.fileSystem, folder, file.fileName))
        });
        switch (outcome.kind) {
          case 'committed':
            return { kind: 'replaced', entry: { fileName: file.fileName, memory: check.memory } };
          case 'again':
            continue;
          case 'gone':
            if (outcome.state === 'present' || outcome.state === 'absent') {
              // Put back, or moved: look for it again by its id.
              continue;
            }
            return outcome.state === 'busy' ? { kind: 'busy' } : { kind: 'failed' };
          case 'lost':
            return outcome.changed ? { kind: 'busy' } : { kind: 'failed' };
          case 'withdrawn':
            return { kind: 'withdrawn' };
          case 'failed':
            return { kind: 'failed' };
        }
      }
      this.log.appendLine(`${LOG} ${id} kept changing while it was rewritten; it was left as another writer left it.`);
      return { kind: 'failed' };
    }));
  }

  /**
   * Delete the memory `id` names, under a claim; a file that does not read,
   * or conflicts, is never deleted, and neither is one that, once claimed,
   * no longer reads as this memory (`changed`: put back). Before anything
   * is removed, the folder must still be the one it read and
   * `beforeCommit` must allow it, else the file is put back (`withdrawn`,
   * PR #202 F01).
   */
  delete(id: string, options: ProjectMemoryTargetOptions = {}): Promise<ProjectMemoryDeleteResult> {
    const permitted = this.targeted(options);
    return this.owe(this.enqueue(async () => {
      const where = this.availability();
      if (!where.available) {
        return { kind: 'unavailable', reason: where.reason };
      }
      if (!permitted()) {
        this.log.appendLine(`${LOG} ${id} was not deleted: the workspace changed before its turn.`);
        return { kind: 'withdrawn' };
      }
      const found = await this.find(where.directory, id);
      if (found.kind !== 'found') {
        return notFound(found.kind);
      }
      // The claimed bytes must still be this memory, readable (PR #194 F-02): never another file put at its path.
      const folder = path.dirname(found.filePath);
      const deleted = await this.claims.deleteClaimed(found.filePath, id, this.mintStagingId(), {
        verify: (claimed) => {
          const decoded = decodeProjectMemoryBytes(claimed);
          return decoded.kind === 'memory' && decoded.memory.id === id;
        },
        // Refused bytes whose saved name another file took go under a free name, never left under the claim (the re-review).
        fallbackPath: async () => path.join(folder, await freeProjectMemoryFileName(this.fileSystem, folder, found.file.fileName)),
        stillPermitted: permitted
      });
      if (deleted === 'deleted') {
        this.log.appendLine(`${LOG} Deleted ${id}.`);
      }
      return { kind: deleted };
    }));
  }

  /**
   * A write's permission, from the folder it was asked for (the caller's, or
   * the one at this call, before the queue can wait; PR #202 F01): the
   * store's folder is still that one, and the caller's `beforeCommit` allows it.
   */
  private targeted(options: ProjectMemoryTargetOptions): () => boolean {
    const requested = this.availability();
    const target = options.directory ?? (requested.available ? requested.directory : undefined);
    return () => {
      const now = this.availability();
      return now.available && now.directory === target && (options.beforeCommit?.() ?? true);
    };
  }

  /** A room's list, budget check and commit share one turn with every other room in this window. */
  runWriteTransaction<T>(operation: () => Promise<T>): Promise<T> {
    // Transactions call list/create/replace, which acquire the separate filesystem queue.
    const write = this.writeTransactions.then(operation);
    this.writeTransactions = write.catch(() => undefined);
    return this.owe(write);
  }

  /** Settle every write owed, and any started while it waits (deactivation, PR #183 F-03). */
  async shutDown(): Promise<void> {
    while (this.owed.size > 0) {
      await Promise.allSettled([...this.owed]);
    }
  }

  /** The file holding `id`, found through the folder's listing. */
  private async find(directory: string, id: string): Promise<Found> {
    const read = await this.settledRead(directory);
    if (read.kind === 'unknown') {
      return { kind: 'unknown' };
    }
    const file = read.files.find((candidate) => candidate.memory.id === id);
    if (file) {
      const filePath = path.join(directory, file.fileName);
      return isPathWithinRoot(directory, filePath) ? { kind: 'found', file, filePath } : { kind: 'missing' };
    }
    if (read.conflicts.some((conflict) => conflict.id === id)) {
      return { kind: 'conflict' };
    }
    return { kind: read.held.some((held) => held.memory.id === id) ? 'busy' : 'missing' };
  }

  /**
   * The folder read, with its claims settled (a memory left mid-rewrite goes
   * back, a rewrite's leftover goes) and read again when that changed
   * anything, or when a file moved while it was read.
   */
  private async settledRead(directory: string): Promise<Read | { kind: 'unknown' }> {
    let read = await readProjectMemoryFolder(this.fileSystem, directory);
    for (let attempt = 1; attempt < ATTEMPTS && read.kind === 'read'; attempt++) {
      const settled = read.claimed && await this.claims.settleFolder(directory);
      if (!settled && !read.moved) {
        break;
      }
      read = await readProjectMemoryFolder(this.fileSystem, directory);
    }
    if (read.kind === 'unknown') {
      this.log.appendLine(`${LOG} The memory folder could not be read.`);
    }
    return read;
  }

  /** Stage `bytes` and commit them as `fileName`, never over anything: `taken` when another file has the name. */
  private async writeNew(
    directory: string,
    fileName: string,
    bytes: Uint8Array,
    options: ProjectMemoryWriteOptions
  ): Promise<'saved' | 'taken' | 'withdrawn' | 'failed'> {
    const finalPath = path.join(directory, fileName);
    const temporaryPath = path.join(directory, `.${fileName}.tmp-${this.mintStagingId()}`);
    if (!isPathWithinRoot(directory, finalPath) || !isPathWithinRoot(directory, temporaryPath)) {
      this.log.appendLine(`${LOG} Refused to write outside ${PROJECT_MEMORY_DISPLAY_PATH}.`);
      return 'failed';
    }
    try {
      await this.fileSystem.createDirectory(directory);
      await this.fileSystem.writeFile(temporaryPath, bytes);
    } catch (error) {
      this.log.appendLine(`${LOG} Could not stage a new memory: ${fileSystemErrorCategory(error)}`);
      await deleteStoredFileQuietly(this.fileSystem, temporaryPath);
      return 'failed';
    }
    // The commit point: nothing is awaited between it and the rename that commits.
    if (options.beforeCommit && !options.beforeCommit()) {
      await deleteStoredFileQuietly(this.fileSystem, temporaryPath);
      return 'withdrawn';
    }
    try {
      await this.fileSystem.rename(temporaryPath, finalPath, { overwrite: false });
      return 'saved';
    } catch (error) {
      const taken = await storedFileExists(this.fileSystem, finalPath);
      await deleteStoredFileQuietly(this.fileSystem, temporaryPath);
      if (taken) {
        return 'taken';
      }
      this.log.appendLine(`${LOG} Could not save a new memory: ${fileSystemErrorCategory(error)}`);
      return 'failed';
    }
  }

  /** An id no file of the folder holds, as far as this store knows; undefined after `ID_DRAWS` draws. */
  private freshId(taken: ReadonlySet<string>): string | undefined {
    for (let draw = 0; draw < ID_DRAWS; draw++) {
      const id = `mem-${this.mintMemoryId()}`;
      if (!taken.has(id)) {
        return id;
      }
    }
    return undefined;
  }

  private owe<T>(write: Promise<T>): Promise<T> {
    this.owed.add(write);
    const settle = () => {
      this.owed.delete(write);
    };
    write.then(settle, settle);
    return write;
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.queue.then(operation);
    this.queue = run.catch(() => undefined);
    return run;
  }
}

/** A memory not found, as a write answers it: a folder that could not be read failed the write. */
function notFound(kind: Exclude<Found['kind'], 'found'>): { kind: 'missing' | 'busy' | 'conflict' } | { kind: 'failed' } {
  return kind === 'unknown' ? { kind: 'failed' } : { kind };
}

/** The memory a draft makes, field by field, so nothing a caller added rides along. */
