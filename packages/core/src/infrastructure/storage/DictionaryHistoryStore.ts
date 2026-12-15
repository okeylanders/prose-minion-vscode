/**
 * Host-owned Dictionary lookup history (ADR 2026-10-14, D1, D3, D4, D7).
 *
 * Keeps the newest lookups in memory and persists them to
 * `prose-minion/history/dictionary.json` in a single-folder workspace. The
 * composition root builds ONE instance and shares it through `CoreServices`,
 * so the sidebar and the Workshop panel see the same ledger.
 *
 * Two promises shape the implementation:
 * - History never fails a lookup. Persistence problems are logged and degrade
 *   durability to `session`; `record` keeps the entry in memory and resolves.
 * - The store never destroys a file it could not read. An untrustworthy file
 *   is renamed aside (never overwritten); a file it can neither read nor set
 *   aside leaves the history session-only rather than clobbering it.
 *
 * Every operation runs through one promise chain, so the lazy load happens
 * once and writes never interleave. Logs carry ids, counts, and reasons only,
 * never the writer's words, context, or results.
 */

import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  DictionaryHistoryDurability,
  DictionaryHistoryEntry,
  DictionaryHistorySummary,
  DictionaryLookupRequest
} from '@messages';
import type { FileSystem, LogSink, Workspace } from '@/platform';
import { ListenerSet } from '@/utils/ListenerSet';
import {
  DICTIONARY_HISTORY_DISPLAY_PATH,
  DICTIONARY_HISTORY_LIMIT
} from '@shared/constants/dictionaryHistory';
import {
  copyDictionaryHistoryEntry,
  decodeDictionaryHistoryFile,
  encodeDictionaryHistoryFile,
  toDictionaryHistorySummary
} from '@/infrastructure/storage/dictionaryHistoryCodec';
import { fileSystemErrorCategory, isMissingFileSystemPathError } from '@/infrastructure/storage/fileSystemErrors';
import {
  DictionaryHistoryDefinitionSearch,
  searchDictionaryHistoryDefinitions
} from '@/infrastructure/storage/dictionaryHistorySearch';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
type HistoryReadMode = 'regular' | 'inspect';
const LOG_PREFIX = '[DictionaryHistoryStore]';

export interface DictionaryHistorySnapshot {
  /** Newest first. */
  entries: DictionaryHistorySummary[];
  durability: DictionaryHistoryDurability;
  limit: number;
}

export interface DictionaryHistoryRecordInput {
  origin?: 'workshop';
  request: DictionaryLookupRequest;
  modelIds: readonly string[];
  toolName: string;
  result: string;
}

export interface DictionaryHistoryRecordOptions {
  /**
   * The commit point of a lookup the writer can still cancel (Astra F-05).
   * Called synchronously, once, at the instant the entry would become history:
   * after the new ledger is staged in a temporary file and immediately before
   * that file replaces the history file (or at once, when the history is not
   * saved to a file). Returning `false` withdraws the entry. The history file
   * is never touched, memory is unchanged, nothing is emitted, and `record`
   * resolves `undefined`. Returning `true` commits. Because nothing awaits
   * between this call and the commit, a caller can close its cancel window
   * here atomically.
   */
  beforeCommit?: () => boolean;
}

/** How a staged write ended: withdrawn at the commit point, or committed. */
type DictionaryHistoryWriteOutcome = 'withdrawn' | 'committed';

export interface DictionaryHistoryStoreOptions {
  limit?: number;
  now?: () => Date;
  createId?: () => string;
}

/**
 * Resolved once per workspace, at first load: the history belongs to the folder it was read
 * from, so a later workspace change can never write it into another project.
 */
type DictionaryHistoryLocation =
  | { kind: 'project'; directory: string; filePath: string }
  | { kind: 'session'; reason: 'no-workspace' | 'multi-root' | 'provider' };

export class DictionaryHistoryStore {
  private readonly limit: number;
  private readonly now: () => Date;
  private readonly createId: () => string;
  private readonly changeListeners: ListenerSet<[]>;

  private entries: DictionaryHistoryEntry[] = [];
  private generation = 0;
  private scope?: string;
  private location: DictionaryHistoryLocation | undefined;
  /** The last write failed; cleared by the next successful one. */
  private lastWriteFailed = false;
  /** The existing file could be neither read nor set aside, so writing would destroy it. */
  private persistenceBlocked = false;
  private queue: Promise<unknown> = Promise.resolve();
  private temporaryWriteCounter = 0;

  constructor(
    private readonly fileSystem: FileSystem,
    private readonly workspace: Workspace,
    private readonly log: LogSink,
    options: DictionaryHistoryStoreOptions = {}
  ) {
    this.limit = options.limit ?? DICTIONARY_HISTORY_LIMIT;
    this.now = options.now ?? (() => new Date());
    this.createId = options.createId ?? (() => `dict-hist-${Date.now()}-${randomUUID()}`);
    this.changeListeners = new ListenerSet(`${LOG_PREFIX} Change listener`, log);
  }

  /** Capture before starting a lookup that might finish in another project. */
  get workspaceVersion(): number { return this.generation; }

  workspaceChanged(): void {
    // Invalidate queued and in-flight work immediately, even for A → B → A.
    // Reset on the same queue so a late read or rename cannot repopulate
    // the next workspace. Subsequent operations wait for this reset.
    const generation = ++this.generation;
    this.queue = this.queue.then(() => {
      if (generation !== this.generation) { return; }
      this.entries = [];
      this.location = undefined;
      this.scope = undefined;
      this.persistenceBlocked = false;
      this.lastWriteFailed = false;
      this.changeListeners.emit();
    });
  }

  /**
   * Subscribe to record, delete, clear and workspace changes. Returns the unsubscribe closure;
   * each DictionaryHandler owns its registration and releases it on dispose.
   */
  onDidChange(listener: () => void): () => void {
    return this.changeListeners.add(listener);
  }

  /** Workshop inspections never rename or replace unreadable history on a first read. */
  snapshot(mode?: HistoryReadMode): Promise<DictionaryHistorySnapshot> {
    return this.enqueue(async () => ({
      entries: this.entries.map(toDictionaryHistorySummary),
      durability: this.durability(),
      limit: this.limit
    }), mode);
  }

  get(id: string, mode?: HistoryReadMode): Promise<DictionaryHistoryEntry | undefined> {
    return this.enqueue(async () => {
      const entry = this.entries.find((candidate) => candidate.id === id);
      return entry ? copyDictionaryHistoryEntry(entry) : undefined;
    }, mode);
  }

  /**
   * The entries whose result holds `query`, newest first, each with a snippet
   * around its first hit (the 2026-11-14 search amendment). Reads every entry
   * held, at most the cap, and hands out no body.
   */
  searchDefinitions(query: string, mode?: HistoryReadMode): Promise<DictionaryHistoryDefinitionSearch> {
    return this.enqueue(async () => searchDictionaryHistoryDefinitions(this.entries, query), mode);
  }

  /** Insert newest first, evict past the limit, persist, and emit. Never rejects on a write failure. */
  record(input: DictionaryHistoryRecordInput): Promise<DictionaryHistoryEntry>;
  /**
   * The same, with a commit point the caller can decline (see
   * `beforeCommit`). The new ledger replaces the history file only after
   * `beforeCommit` agrees, so a withdrawal never needs a compensating write
   * and the file always holds committed history, across any write failure.
   */
  record(input: DictionaryHistoryRecordInput, options: DictionaryHistoryRecordOptions): Promise<DictionaryHistoryEntry | undefined>;
  record(
    input: DictionaryHistoryRecordInput,
    options: DictionaryHistoryRecordOptions = {}
  ): Promise<DictionaryHistoryEntry | undefined> {
    return this.enqueue(async current => {
      const entry = copyDictionaryHistoryEntry({
        id: this.createId(),
        ...(input.origin === 'workshop' && { origin: input.origin }),
        createdAt: this.now().toISOString(),
        request: input.request,
        modelIds: [...input.modelIds],
        toolName: input.toolName,
        result: input.result
      });
      const candidate = [entry, ...this.entries].slice(0, this.limit);
      const durabilityBefore = this.durabilityKey();

      const outcome = await this.writeLedger(candidate, () => current() && (options.beforeCommit?.() ?? true));
      if (!current()) { throw new Error('Dictionary history unavailable.'); }
      if (outcome === 'withdrawn') {
        // The list is unchanged, but a failed staging write still degrades
        // durability; tell the popup rather than return silently.
        if (this.durabilityKey() !== durabilityBefore) {
          this.changeListeners.emit();
        }
        return undefined;
      }
      this.entries = candidate;
      this.changeListeners.emit();
      return copyDictionaryHistoryEntry(entry);
    });
  }

  /** Persist and emit only when an entry was removed. */
  delete(id: string): Promise<boolean> {
    return this.enqueue(async current => {
      const remaining = this.entries.filter((entry) => entry.id !== id);
      if (remaining.length === this.entries.length) {
        return false;
      }
      await this.persist(remaining, current);
      return true;
    });
  }

  clear(): Promise<void> {
    return this.enqueue(current => this.persist([], current));
  }

  private workspaceScope(): string | undefined {
    const folders = this.workspace.workspaceFolders();
    if (folders.some(folder => folder.nonLocal && !folder.providerRoot)) { return undefined; }
    return JSON.stringify(folders.map(folder => [folder.path, !!folder.nonLocal, folder.providerRoot]));
  }

  /** Equal filesystem paths can belong to different remote authorities. */
  private observeWorkspace(): () => boolean {
    const generation = this.generation;
    const scope = this.workspaceScope();
    return () => generation === this.generation && scope !== undefined && scope === this.workspaceScope()
      && (this.scope === undefined || scope === this.scope);
  }

  private enqueue<T>(
    operation: (current: () => boolean) => Promise<T>, mode: HistoryReadMode = 'regular'
  ): Promise<T> {
    const current = this.observeWorkspace();
    const run = this.queue.then(async () => {
      if (!current()) { throw new Error('Dictionary history unavailable.'); }
      await this.ensureLoaded(mode, current);
      if (!current()) { throw new Error('Dictionary history unavailable.'); }
      if (mode === 'inspect' && this.persistenceBlocked && !this.entries.length) {
        throw new Error('Dictionary history unavailable.');
      }
      const result = await operation(current);
      if (!current()) { throw new Error('Dictionary history unavailable.'); }
      return result;
    });
    // Keep the chain alive past a failed operation; the caller still sees it.
    this.queue = run.catch(() => undefined);
    return run;
  }

  private durability(): DictionaryHistoryDurability {
    const location = this.location;
    if (!location) {
      throw new Error(`${LOG_PREFIX} durability read before the history loaded`);
    }
    if (location.kind === 'session') {
      return { kind: 'session', reason: location.reason };
    }
    return this.lastWriteFailed || this.persistenceBlocked
      ? { kind: 'session', reason: 'write-failed' }
      : { kind: 'project', displayPath: DICTIONARY_HISTORY_DISPLAY_PATH };
  }

  private resolveLocation(): DictionaryHistoryLocation {
    const folders = this.workspace.workspaceFolders();
    if (folders.length === 0) {
      return { kind: 'session', reason: 'no-workspace' };
    }
    if (folders.length !== 1) {
      return { kind: 'session', reason: 'multi-root' };
    }
    // The dictionary file adapter takes paths. A virtual URI's path alone
    // could target a namesake on the extension host's own filesystem.
    if (folders[0].nonLocal || folders[0].providerRoot) { return { kind: 'session', reason: 'provider' }; }
    const directory = path.join(folders[0].path, 'prose-minion', 'history');
    return { kind: 'project', directory, filePath: path.join(directory, 'dictionary.json') };
  }

  private async ensureLoaded(mode: HistoryReadMode, current: () => boolean): Promise<void> {
    if (this.location) {
      return;
    }
    const location = this.resolveLocation();
    this.scope = this.workspaceScope();
    if (location.kind === 'session') {
      this.location = location;
      this.log.appendLine(`${LOG_PREFIX} Session history only (${location.reason}).`);
      return;
    }

    let text: string;
    try {
      text = decoder.decode(await this.fileSystem.readFile(location.filePath));
    } catch (error) {
      const category = fileSystemErrorCategory(error);
      if (category === 'ENOENT' || category === 'FileNotFound'
        || (category === 'no error code' && isMissingFileSystemPathError(error))) {
        this.location = location;
        return;
      }
      if (mode === 'inspect') { throw new Error('Dictionary history unavailable.'); }
      this.location = location;
      this.persistenceBlocked = true;
      this.log.appendLine(
        `${LOG_PREFIX} Could not read ${DICTIONARY_HISTORY_DISPLAY_PATH}; it will not be overwritten and history lasts for this session only: ${fileSystemErrorCategory(error)}`
      );
      return;
    }

    if (!current()) { throw new Error('Dictionary history unavailable.'); }
    const decoded = decodeDictionaryHistoryFile(text);
    if (mode === 'inspect' && decoded.kind === 'invalid') { throw new Error('Dictionary history unavailable.'); }
    this.location = location;
    if (decoded.kind === 'invalid') {
      await this.setAsideInvalidFile(location, decoded.reason);
      return;
    }
    this.entries = decoded.entries.slice(0, this.limit);
    if (decoded.dropped > 0) {
      this.log.appendLine(`${LOG_PREFIX} Dropped ${decoded.dropped} invalid entr${decoded.dropped === 1 ? 'y' : 'ies'} while loading history.`);
    }
  }

  /** Rename an untrustworthy file aside, once, without overwriting anything, then start empty. */
  private async setAsideInvalidFile(
    location: Extract<DictionaryHistoryLocation, { kind: 'project' }>,
    reason: string
  ): Promise<void> {
    const stamp = this.now().toISOString().replace(/[:.]/g, '-');
    const quarantinePath = path.join(location.directory, `dictionary.invalid-${stamp}.json`);
    try {
      await this.fileSystem.rename(location.filePath, quarantinePath, { overwrite: false });
      this.log.appendLine(
        `${LOG_PREFIX} ${DICTIONARY_HISTORY_DISPLAY_PATH} was unreadable (${reason}); renamed it to ${path.basename(quarantinePath)} and started an empty history.`
      );
    } catch (error) {
      this.persistenceBlocked = true;
      this.log.appendLine(
        `${LOG_PREFIX} ${DICTIONARY_HISTORY_DISPLAY_PATH} was unreadable (${reason}) and could not be set aside; it will not be overwritten and history lasts for this session only: ${fileSystemErrorCategory(error)}`
      );
    }
  }

  /** Publish a delete or clear only if the original workspace is still active. */
  private async persist(entries: DictionaryHistoryEntry[], current: () => boolean): Promise<void> {
    await this.writeLedger(entries, current);
    if (!current()) { throw new Error('Dictionary history unavailable.'); }
    this.entries = entries;
    this.changeListeners.emit();
  }

  /**
   * Stage `entries` in a temporary sibling, then rename it over the history
   * file, so a crash never leaves a torn file. `beforeCommit` runs
   * synchronously at the commit point: after staging, immediately before the
   * rename, or at once when there is no file to write. Declining it deletes
   * the staged file and leaves the history file untouched.
   *
   * A write failure is logged and degrades durability to `session`; the
   * caller still commits to memory. A staging failure never touches the
   * history file, and a failed rename leaves it as it was, so the file only
   * ever holds committed history.
   */
  private async writeLedger(
    entries: DictionaryHistoryEntry[],
    beforeCommit?: () => boolean
  ): Promise<DictionaryHistoryWriteOutcome> {
    const commitPoint = (): DictionaryHistoryWriteOutcome =>
      beforeCommit && !beforeCommit() ? 'withdrawn' : 'committed';

    const location = this.location;
    if (location?.kind !== 'project' || this.persistenceBlocked) {
      return commitPoint();
    }
    const bytes = encoder.encode(encodeDictionaryHistoryFile(entries));
    const temporaryPath = `${location.filePath}.tmp-${this.now().getTime()}-${++this.temporaryWriteCounter}`;

    try {
      await this.fileSystem.createDirectory(location.directory);
      await this.fileSystem.writeFile(temporaryPath, bytes);
    } catch (error) {
      this.recordWriteFailure(error);
      await this.deleteTemporaryFile(temporaryPath);
      return commitPoint();
    }

    // Nothing awaits between the commit point and the rename that commits.
    if (commitPoint() === 'withdrawn') {
      await this.deleteTemporaryFile(temporaryPath);
      return 'withdrawn';
    }
    try {
      await this.fileSystem.rename(temporaryPath, location.filePath, { overwrite: true });
      if (this.lastWriteFailed) {
        this.log.appendLine(`${LOG_PREFIX} History saved again after an earlier write failure.`);
      }
      this.lastWriteFailed = false;
    } catch (error) {
      this.recordWriteFailure(error);
      await this.deleteTemporaryFile(temporaryPath);
    }
    return 'committed';
  }

  private recordWriteFailure(error: unknown): void {
    this.lastWriteFailed = true;
    this.log.appendLine(
      `${LOG_PREFIX} Could not save ${DICTIONARY_HISTORY_DISPLAY_PATH}; keeping history for this session: ${fileSystemErrorCategory(error)}`
    );
  }

  /** Best effort only: the write may have failed before the file existed. */
  private async deleteTemporaryFile(temporaryPath: string): Promise<void> {
    try {
      await this.fileSystem.delete(temporaryPath);
    } catch {
      // A leftover temporary file is never read as history.
    }
  }

  /** Durability as a comparable key, to notice a change within one operation. */
  private durabilityKey(): string {
    return JSON.stringify(this.durability());
  }
}
