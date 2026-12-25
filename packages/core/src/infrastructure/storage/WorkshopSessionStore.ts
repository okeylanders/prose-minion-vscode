/**
 * Workspace-file store for durable Workshop session envelopes (ADR 2026-07-14).
 *
 * This class deliberately owns only filesystem concerns: paths, tolerant reads,
 * bounded summaries/search, and atomic file replacement. It does not hydrate a
 * Workshop aggregate, import conversations, invoke a shell, or interpret IPC.
 * The application coordinator supplies complete `WorkshopPersistedSessionV2`
 * snapshots and owns those higher-level transactions.
 */

import * as path from 'path';
import { createWorkshopSessionIndexBackfillPort } from '@/infrastructure/storage/WorkshopSessionIndexBackfillPort';
import type { WorkshopSessionIndexBackfill, WorkshopSessionIndexBackfillPort } from '@/infrastructure/storage/WorkshopSessionIndexBackfill';
import { openWorkshopTodoCorpus } from '@/infrastructure/storage/WorkshopSessionStoreTodoCorpus';
import { createHash, randomUUID } from 'crypto';
import { PRIMARY_WORKSHOP_ROOM_ID, isNamedSessionFileName, roomIdFromWorkshopFile, workshopRoomFileName } from '@/application/services/workshop/WorkshopRoomSlot';
import { hasSameWorkshopRecoveryContent } from '@/application/services/workshop/WorkshopSessionRecoveryEquality';
import { hasWorkshopRoomWork, workshopUnsavedRoomPreview, type WorkshopUnsavedRoomStatus } from '@/application/services/workshop/WorkshopUnsavedRoom';
import { withoutRollingProvenance } from '@/application/services/workshop/WorkshopRollingCheckpoint';
import {
  decodeWorkshopPersistedSessionCheckpoint,
  WorkshopPersistedSessionCheckpointDecodeResult,
  WorkshopPersistedSessionV2,
  parseWorkshopPersistedSession,
  workshopArchiveContent
} from '@/application/services/workshop/WorkshopPersistedSession';
import { FileSystem, FileType, type LocalRollingClaim, LogSink, Workspace } from '@/platform';
import { isPathWithinRoot } from '@/infrastructure/storage/pathContainment';
import { formatByteLimit, WorkshopNamedSessionBusyError, WorkshopNamedSessionLock, WorkshopNamedSessionRecoveryRequiredError } from '@/infrastructure/storage/WorkshopNamedSessionLock';
import { recoverWorkshopNamedSession, type WorkshopNamedSessionRecoveryOutcome } from '@/infrastructure/storage/WorkshopNamedSessionRecovery';
import { withWorkshopNamedSessionLocks } from '@/infrastructure/storage/WorkshopNamedSessionLockRows';
import { WORKSHOP_IMAGE_ASSETS_FOLDER, type WorkshopImageAssetsFolder } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { PersistedFormatUnknownError, isRecord } from '@/application/services/workshop/persistedValidation';
import { NEWER_VERSION_CAUSE } from '@shared/constants/newerVersionWords';
import {
  assertPersistedJsonNestingDepth
} from '@/application/services/workshop/persistedJson';
import {
  buildWorkshopSessionSearchIndexV1,
  parseWorkshopSessionSearchIndexV1,
  workshopSessionSearchIndexFileName,
  workshopStoredSessionSummary,
  workshopStoredSummaryFromSearchIndex,
  workshopSessionSearchIndexSource,
  WorkshopSessionSearchIndexV1,
  WorkshopStoredSessionSummary
} from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import {
  isMissingFileSystemPathError
} from '@/infrastructure/storage/fileSystemErrors';
import { hasSameWorkshopCheckpoint } from '@/application/services/workshop/WorkshopSessionCheckpointEquality';
import {
  readWorkshopSessionPage,
  WorkshopSessionPage,
  WorkshopSessionPageRead,
  WorkshopSessionPageRequest
} from '@/infrastructure/storage/WorkshopSessionStorePage';
import {
  WORKSHOP_BOOKMARK_BROWSER_LIMITS,
  WorkshopBookmarkBrowserLimits
} from '@shared/constants/workshopBookmarkBrowser';

export type {
  WorkshopStoredSessionSummary
} from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
/** A search index is metadata, never a second full snapshot. */
const MAXIMUM_SEARCH_INDEX_BYTES = 64 * 1024;

export const WORKSHOP_SESSION_STORE_LIMITS = Object.freeze({
  /** Keep one noisy workspace directory from making browser open unbounded. */
  maximumFiles: 500,
  /** Session JSON is user-owned input; do not eagerly parse an arbitrary blob. */
  maximumFileBytes: 5 * 1024 * 1024,
  /**
   * Exact restore/open actions may exceed the browser preview bound, but must
   * never allocate an arbitrary workspace blob inside the extension host.
   */
  maximumExactFileBytes: 25 * 1024 * 1024,
  /** Bound the amount of serialized session text inspected for browser search. */
  maximumSearchCharacters: 250_000,
  /** A failed write must not spin forever on a hostile filesystem provider. */
  maximumNameCollisions: 100
});

export interface WorkshopSessionStoreLimits {
  maximumFiles: number;
  maximumFileBytes: number;
  maximumExactFileBytes: number;
  maximumSearchCharacters: number;
  maximumNameCollisions: number;
}

/** What a tab following its rolling slot finds there (ADR 2026-12-09 D3). */
export type WorkshopRollingSlotSyncRead =
  | { state: 'unchanged' | 'busy' | 'removed' | 'unreadable' }
  | { state: 'changed'; checkpoint: WorkshopPersistedSessionCheckpointDecodeResult; revision: string };

export type WorkshopSessionStoreUnavailableReason = 'no-workspace' | 'multi-root';

export type WorkshopSessionStoreAvailability =
  | {
      available: true;
      rootPath: string;
      sessionsDirectory: string;
      currentPath: string;
    }
  | {
      available: false;
      reason: WorkshopSessionStoreUnavailableReason;
    };

/** An index whose session file no longer has the length it recorded (amendment 2026-12-09 B2). */
export class WorkshopSessionSearchIndexStaleError extends Error {
  constructor() {
    super('search index describes other bytes than its session file (stale)');
    this.name = 'WorkshopSessionSearchIndexStaleError';
  }
}

export class WorkshopSessionStoreUnavailableError extends Error {
  constructor(readonly reason: WorkshopSessionStoreUnavailableReason) {
    super(
      reason === 'no-workspace'
        ? 'Workshop sessions require an open workspace folder.'
        : 'Workshop sessions require a single-root workspace. Choose one workspace folder before saving sessions.'
    );
    this.name = 'WorkshopSessionStoreUnavailableError';
  }
}

export class WorkshopNamedSessionNotFoundError extends Error {
  constructor(sessionId: string) {
    super(`Named Workshop session ${sessionId} was not found.`);
    this.name = 'WorkshopNamedSessionNotFoundError';
  }
}

export class WorkshopNamedSessionIdentityConflictError extends Error {
  constructor(sessionId: string) {
    super(`A named Workshop session already uses id ${sessionId}.`);
    this.name = 'WorkshopNamedSessionIdentityConflictError';
  }
}

export class WorkshopNamedSessionChangedError extends Error {
  constructor() {
    super('The saved Workshop session changed on disk. Reopen the session to load the saved version before saving again.');
    this.name = 'WorkshopNamedSessionChangedError';
  }
}

export class WorkshopRollingCheckpointConflictError extends Error {
  constructor(message = 'Another window changed this tab’s rolling checkpoint. The existing file was kept.') {
    super(message);
    this.name = 'WorkshopRollingCheckpointConflictError';
  }
}

export class WorkshopRollingCheckpointBusyError extends WorkshopRollingCheckpointConflictError {
  constructor() {
    super('Another window is writing this rolling checkpoint. The existing file was kept. Try again in a moment.');
    this.name = 'WorkshopRollingCheckpointBusyError';
  }
}

export class WorkshopRollingCheckpointRecoveryRequiredError extends WorkshopRollingCheckpointConflictError {
  constructor() {
    super('The rolling checkpoint has an expired write claim. The existing file was kept. Use Reopen Closed Workshop Room… to open a recovery copy.');
    this.name = 'WorkshopRollingCheckpointRecoveryRequiredError';
  }
}

interface WorkshopRoomCheckpointRow {
  roomId: string;
  title: string;
  updatedAt: string;
  recoveryToken?: string;
}

/** A revision is bound to one slot and workspace. Unreadable/claimed files have no deletion authority. */
export interface WorkshopUnsavedRoomRow extends WorkshopRoomCheckpointRow {
  revision: string;
  preview: string;
}

export class WorkshopSessionFileReadError extends Error {
  constructor(
    readonly fileName: string,
    details: string
  ) {
    super(`Could not read Workshop session ${fileName}: ${details}`);
    this.name = 'WorkshopSessionFileReadError';
  }
}

/**
 * A session file holding a field or version this build doesn't know. Its message is what the writer reads, so
 * whatever shows or logs it names no file, title or field. Recall matches it by name.
 */
export class WorkshopSessionNewerVersionError extends WorkshopSessionFileReadError {
  /** `sessionId` is the file's own, read past what wouldn't decode, so one session is never refused for another's file. */
  constructor(fileName: string, readonly sessionId?: string) {
    super(fileName, 'newer-version');
    this.name = 'WorkshopSessionNewerVersionError';
    this.message = `This session ${NEWER_VERSION_CAUSE}`;
  }
}

export interface WorkshopSessionListResult {
  /** The rolling workspace checkpoint, when it exists and passed envelope validation. */
  current?: WorkshopStoredSessionSummary;
  sessions: WorkshopStoredSessionSummary[];
  /** True when a safety bound prevented the browser from considering every file. */
  truncated: boolean;
  /**
   * True when at least one otherwise-discoverable session could not be fully
   * content-searched within the browser's byte/character bounds. The result
   * list is still valid for metadata matches; it is not a complete grep.
   */
  searchTruncated: boolean;
  /** Session files with no usable search index that wouldn't decode or are too large to, so no row stands for them. */
  unreadable: number;
}

/**
 * Small, schema-versioned browser index beside a full session snapshot.
 * The snapshot remains the only durable authority; this is deliberately
 * enough to list/reveal/manage a long session without parsing its transcript.
 */
interface BrowserFullRead {
  session?: WorkshopPersistedSessionV2;
  /** The browser chose not to parse this valid-looking large file. */
  limited: boolean;
  /** The file is there and no session came of it: it wouldn't decode, or is past the bound. */
  unreadable?: true;
}

interface StoredNamedSession {
  filePath: string;
  fileName: string;
  session: WorkshopPersistedSessionV2;
  migrations: WorkshopPersistedSessionCheckpointDecodeResult['migrations'];
  normalizations: WorkshopPersistedSessionCheckpointDecodeResult['normalizations'];
  recoveryNotices: WorkshopPersistedSessionCheckpointDecodeResult['recoveryNotices'];
}

interface CachedNamedSessionPath {
  filePath: string;
  fileName: string;
}

/**
 * `current.json` and named checkpoint persistence, through host-agnostic ports.
 * The injected clock makes collision behavior deterministic in tests and keeps
 * filename generation out of UI code.
 */
export class WorkshopSessionStore {
  private readonly currentFileName: string;
  /** Exact revisions accepted by this view. Browser previews and read-back checks never advance them. */
  private readonly rollingRevisions = new Map<string, string>();
  /** A named file's bytes the coordinator accepted as what its tab holds (ADR 2026-12-09 D3): a check's fast path. */
  private readonly namedRevisions = new Map<string, string>();
  constructor(
    private readonly fileSystem: FileSystem,
    private readonly workspace: Workspace,
    private readonly log: LogSink,
    private readonly now: () => Date = () => new Date(),
    private readonly limits: WorkshopSessionStoreLimits = WORKSHOP_SESSION_STORE_LIMITS,
    /** The Bookmarks screen's page bounds (ADR 2026-11-05 D8). */
    private readonly pageLimits: WorkshopBookmarkBrowserLimits = WORKSHOP_BOOKMARK_BROWSER_LIMITS,
    roomId = PRIMARY_WORKSHOP_ROOM_ID,
    /** Room views share immutable named paths resolved by this store. */
    private readonly namedSessionPaths = new Map<string, CachedNamedSessionPath>(),
    private readonly ensuredStorageDirectories = new Set<string>(),
    private readonly roomWorkspace?: WorkshopSessionStoreAvailability,
    /** The window's index backfill, shared by every room view (amendment 2026-12-09 B5). */
    private readonly indexHooks: { backfill?: Pick<WorkshopSessionIndexBackfill, 'ask' | 'status'> } = {}
  ) {
    this.currentFileName = workshopRoomFileName(roomId);
  }

  /** Room views share the named catalog and retain their own rolling path. */
  forRoom(roomId: string): WorkshopSessionStore {
    return new WorkshopSessionStore(this.fileSystem, this.workspace, this.log, this.now, this.limits,
      this.pageLimits, roomId, this.namedSessionPaths, this.ensuredStorageDirectories, this.roomWorkspace ?? this.availability(),
      this.indexHooks);
  }

  /** Only rolling files can select a restore slot. A damaged or large file remains available for recovery. */
  async listRoomCheckpoints(): Promise<WorkshopRoomCheckpointRow[]> {
    const paths = this.availability();
    if (!paths.available) { return []; }
    let entries: Array<[string, FileType]>;
    try {
      entries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) { return []; }
      throw error;
    }
    const directories = new Set(entries.filter(([, type]) => type === FileType.Directory).map(([name]) => name));
    const rooms: WorkshopRoomCheckpointRow[] = [];
    for (const [name, type] of entries) {
      const roomId = roomIdFromWorkshopFile(name);
      if (type !== FileType.File || !roomId) { continue; }
      const currentPath = path.join(paths.sessionsDirectory, name);
      // Keep every file reopenable while limiting how many previews one picker can parse.
      const summary = rooms.length < this.limits.maximumFiles
        ? (await this.readCurrentForBrowser({ ...paths, currentPath }, undefined)).summary
        : undefined;
      const claim = directories.has(`.${name}.lock`) ? await this.named.rollingClaim(currentPath) : undefined;
      rooms.push({
        roomId, title: summary?.title ?? name, updatedAt: summary?.updatedAt ?? '',
        ...(claim?.state === 'recovery-required' && { recoveryToken: claim.token })
      });
    }
    return rooms.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.roomId.localeCompare(b.roomId));
  }

  /** Enumerate rolling files directly, including index-less files from previous versions. */
  async listUnsavedRooms(): Promise<WorkshopUnsavedRoomRow[]> {
    if (!this.availability().available) { return []; }
    const paths = this.requireAvailability();
    let entries: Array<[string, FileType]>;
    try {
      entries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) { return []; }
      throw error;
    }
    const rolling = entries.filter(([name, type]) => {
      const roomId = roomIdFromWorkshopFile(name);
      return type === FileType.File && roomId && roomId !== PRIMARY_WORKSHOP_ROOM_ID;
    });
    if (!rolling.length) { return []; }
    // A bounded sidecar can locate a named candidate, but only the complete named contents prove a match.
    // Index once per listing so a library of unsaved sessions does not rescan every named file per row.
    const named = new Map<string, string | null>();
    for (const [name, type] of entries) {
      if (type !== FileType.File || !isNamedSessionFileName(name)) { continue; }
      const indexName = workshopSessionSearchIndexFileName(name);
      const index = await this.readSearchIndexForBrowser(path.join(paths.sessionsDirectory, indexName), indexName, name);
      let id = index?.sessionId;
      if (!id) {
        try { id = (await this.readSessionFileExact(path.join(paths.sessionsDirectory, name), name))?.session.sessionId; }
        catch (error) { this.skipFailed(name, error); }
      }
      if (id) { named.set(id, named.has(id) ? null : name); }
    }
    const locks = new Set(entries.filter(([, type]) => type === FileType.Directory).map(([name]) => name));
    const rows: WorkshopUnsavedRoomRow[] = [];
    for (const [name] of rolling) {
      const roomId = roomIdFromWorkshopFile(name)!;
      const filePath = path.join(paths.sessionsDirectory, name);
      const claim = locks.has(`.${name}.lock`) ? await this.named.rollingClaim(filePath) : undefined;
      let row: WorkshopUnsavedRoomRow = { roomId, title: name, updatedAt: '', preview: '', revision: '' };
      try {
        const observed = await this.observeRolling(filePath, name);
        if (!observed) { continue; }
        const { decoded, revision } = observed;
        const session = decoded.session;
        const protectedFile = (claim && claim.state !== 'none') || needsCheckpointRecovery(decoded);
        row = { roomId, title: session.title, updatedAt: session.updatedAt, preview: workshopUnsavedRoomPreview(session.workshop),
          revision: protectedFile ? '' : revision };
        if (!protectedFile) {
          if (!hasWorkshopRoomWork(session)) { continue; }
          const candidate = named.get(session.sessionId);
          if (candidate && !locks.has(`.${candidate}.lock`)) {
            const saved = await this.readSessionFileExact(path.join(paths.sessionsDirectory, candidate), candidate);
            if (saved && !needsCheckpointRecovery(saved) && hasSameWorkshopRecoveryContent(session, saved.session)) { continue; }
          }
        }
      } catch (error) {
        this.skipFailed(name, error);
      }
      if (claim?.state === 'recovery-required') { row.recoveryToken = claim.token; }
      rows.push(row);
    }
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.roomId.localeCompare(b.roomId));
  }

  /** The same content test for a retained in-memory room and a closed disk checkpoint. */
  async classifyRoomContents(session: WorkshopPersistedSessionV2): Promise<WorkshopUnsavedRoomStatus> {
    if (!hasWorkshopRoomWork(session)) { return 'empty'; }
    if (!this.availability().available) { return 'unsaved'; }
    try {
      const named = await this.findNamedSession(session.sessionId, this.requireAvailability(), { ignoreUnreadable: true });
      if (named && !needsCheckpointRecovery(named) && hasSameWorkshopRecoveryContent(session, named.session)) {
        const claim = await this.named.rollingClaim(named.filePath);
        if (claim.state === 'none') { return 'saved'; }
      }
    } catch (error) { this.skip(session.title, errorMessage(error)); }
    return 'unsaved';
  }

  async roomCheckpointStatus(roomId: string): Promise<{ status: WorkshopUnsavedRoomStatus; revision: string } | undefined> {
    const slot = this.forRoom(roomId);
    const paths = slot.requireAvailability();
    if ((await this.named.rollingClaim(paths.currentPath)).state !== 'none') {
      throw new WorkshopRollingCheckpointConflictError();
    }
    const observed = await this.observeRolling(paths.currentPath, slot.currentFileName);
    if (!observed) { return undefined; }
    if (needsCheckpointRecovery(observed.decoded)) { throw new Error('The checkpoint requires recovery.'); }
    return { status: await slot.classifyRoomContents(observed.decoded.session), revision: observed.revision };
  }

  private async observeRolling(filePath: string, fileName: string) {
    let revision = '';
    const decoded = await this.readSessionFileExact(filePath, fileName, bytes => {
      if (bytes) { revision = createHash('sha256').update(filePath).update('\0').update(bytes).digest('hex'); }
    });
    return decoded && { decoded, revision };
  }

  /** Final mutation checks belong inside the rolling write claim, including the live-room generation guard. */
  async deleteUnsavedRoom(roomId: string, revision: string, stillClosed: () => boolean,
    expectedStatus?: 'empty' | 'saved'): Promise<void> {
    if (roomId === PRIMARY_WORKSHOP_ROOM_ID || !revision) { throw new Error('This Workshop checkpoint is protected.'); }
    const slot = this.forRoom(roomId);
    const paths = slot.requireAvailability();
    const changed = () => new Error('The Workshop checkpoint changed. Refresh the unsaved sessions list.');
    await this.named.withRollingLock(paths.currentPath, roomId, async () => {
      const observed = await this.observeRolling(paths.currentPath, slot.currentFileName);
      if (!observed || observed.revision !== revision || needsCheckpointRecovery(observed.decoded)) { throw changed(); }
      const session = observed.decoded.session;
      const remove = async () => {
        const final = await this.observeRolling(paths.currentPath, slot.currentFileName);
        slot.requireAvailability();
        if (final?.revision !== revision || !stillClosed()) { throw changed(); }
        await this.fileSystem.delete(paths.currentPath, { useTrash: expectedStatus === undefined });
        try {
          await this.deleteSearchIndexIfPresent(paths, slot.currentFileName);
        } catch (error) {
          // Only the authoritative snapshot owns the row. An orphaned search index cannot reopen it.
          this.skip(slot.currentFileName, `checkpoint removed; could not remove search index: ${errorMessage(error)}`);
        }
      };
      if (expectedStatus === 'saved') {
        const found = await this.requireNamedSession(session.sessionId, paths);
        await this.named.withCheckpointLock(found.filePath, session.sessionId, async () => {
          const latest = await this.readSessionFileExact(found.filePath, found.fileName);
          if (!latest || needsCheckpointRecovery(latest) || !hasSameWorkshopRecoveryContent(session, latest.session)) { throw changed(); }
          await remove();
        });
      } else {
        const status = await slot.classifyRoomContents(session);
        if (status !== (expectedStatus ?? 'unsaved')) { throw changed(); }
        await remove();
      }
    });
  }

  /**
   * Keep a room an Open is about to load over as a closed room (#74 U3): its
   * checkpoint goes to a fresh rolling slot that no tab owns, through the
   * same claimed rolling write every slot uses, so it lists under Unsaved
   * Sessions and reopens whole. Returns the new slot's room id.
   */
  async keepClosedRoom(session: WorkshopPersistedSessionV2): Promise<string> {
    const roomId = randomUUID();
    await this.forRoom(roomId).writeCurrent(withoutRollingProvenance(session));
    return roomId;
  }

  /** The writer chose to recover this expired claim into a new independent room. The source is read-only. */
  async recoverRollingRoom(roomId: string, recoveryToken: string, stillClosed: () => boolean = () => true): Promise<string> {
    const source = this.forRoom(roomId);
    const paths = source.requireAvailability();
    const checkClaim = async () => {
      const claim = await this.named.rollingClaim(paths.currentPath);
      if (claim.state === 'busy') {
        throw new WorkshopRollingCheckpointBusyError();
      }
      if (claim.state !== 'recovery-required' || claim.token !== recoveryToken || this.requireAvailability().rootPath !== paths.rootPath) {
        throw new Error('The Workshop checkpoint or workspace changed. Reopen the closed-room picker.');
      }
    };
    await checkClaim();
    let baseline: string | undefined;
    const decoded = await this.readSessionFileExact(paths.currentPath, source.currentFileName, bytes => { baseline = rollingRevision(bytes); });
    if (!decoded) {
      throw new Error('The rolling checkpoint is no longer available to copy.');
    }
    const newRoomId = randomUUID();
    const replacement = this.forRoom(newRoomId);
    const snapshot = { ...withoutRollingProvenance(decoded.session), sessionId: randomUUID() };
    await checkClaim();
    await replacement.writeCurrent(snapshot, {
      canCommit: stillClosed,
      beforeCommit: async () => {
        await checkClaim();
        if (await this.readRollingRevision(paths.currentPath) !== baseline || !stillClosed()) {
          throw new Error('The Workshop checkpoint changed during recovery. Reopen the closed-room picker.');
        }
      }
    });
    return newRoomId;
  }

  /** The rolling slot's file name, which a tab with no named session follows (ADR 2026-12-09 D2). */
  rollingFileName(): string {
    return this.currentFileName;
  }

  /** A named session's file name as this store last resolved it (immutable for the id), for the window watch. */
  namedFileNameOf(sessionId: string): string | undefined {
    const paths = this.availability();
    return paths.available ? this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId))?.fileName : undefined;
  }

  /**
   * The rolling slot as a tab that follows it finds it now (ADR 2026-12-09 D3): its bytes against the
   * revision this view last read or wrote. Expected absence found absent is unchanged; removed is only
   * bytes this view knew, now gone with no claim. A held claim is busy; a file that won't decode, unreadable.
   */
  async readRollingForSync(): Promise<WorkshopRollingSlotSyncRead> {
    const paths = this.requireAvailability();
    const expected = this.rollingRevisions.get(paths.currentPath) ?? 'absent';
    try {
      // Unchanged bytes need nothing else: no claim listing, no decode.
      if (await this.readRollingRevision(paths.currentPath) === expected) { return { state: 'unchanged' }; }
      let revision = 'absent';
      const checkpoint = await this.readSessionFileExact(paths.currentPath, this.currentFileName, bytes => { revision = rollingRevision(bytes); });
      if (revision === expected) { return { state: 'unchanged' }; }
      // The claim is read after the decode read, so a slot another writer moved aside between the two reads is
      // busy, never removed (PR #445 release review P3-4).
      if ((await this.named.rollingClaim(paths.currentPath)).state !== 'none') { return { state: 'busy' }; }
      if (!checkpoint) { return { state: 'removed' }; }
      return { state: 'changed', checkpoint, revision };
    } catch {
      return { state: 'unreadable' };
    }
  }

  /**
   * The followed file's bytes as they stand now, as a revision: a banner's evidence (ADR 2026-12-09 D5, D7; PR #444
   * Astra P2-2). `absent` when there is no file. The rolling slot's own; a named session's known file, else the file
   * that holds the id wherever it now is (`elsewhere:` and its revision).
   */
  async rollingRevisionNow(): Promise<string> {
    return this.readRollingRevision(this.requireAvailability().currentPath);
  }

  async namedRevisionNow(sessionId: string): Promise<string> {
    const paths = this.requireAvailability();
    const cached = this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId));
    const known = cached ? await this.readRollingRevision(cached.filePath) : 'absent';
    if (known !== 'absent') { return known; }
    const found = await this.findNamedSession(sessionId, paths, { ignoreUnreadable: true });
    return found ? `elsewhere:${await this.readRollingRevision(found.filePath)}` : 'absent';
  }

  /** Whether a named session's file holds exactly the bytes this view last wrote or accepted for it: no decode. */
  async namedBytesUnchanged(sessionId: string): Promise<boolean> {
    const paths = this.availability();
    const cached = paths.available ? this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId)) : undefined;
    const expected = cached && this.namedRevisions.get(cached.filePath);
    if (!cached || !expected) { return false; }
    return this.readRollingRevision(cached.filePath).then((revision) => revision === expected, () => false);
  }

  /** A named read with the revision of the bytes it decoded, when they came from the session's known file. */
  async readNamedWithRevision(sessionId: string): Promise<{ checkpoint: WorkshopPersistedSessionCheckpointDecodeResult; revision?: string } | undefined> {
    const paths = this.requireAvailability();
    const cached = this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId));
    if (cached) {
      let revision: string | undefined;
      const decoded = await this.readSessionFileExact(cached.filePath, cached.fileName, bytes => { revision = bytes ? rollingRevision(bytes) : undefined; });
      if (decoded?.session.sessionId === sessionId) { return { checkpoint: decoded, ...(revision ? { revision } : {}) }; }
    }
    const checkpoint = await this.readNamedWithRecovery(sessionId);
    return checkpoint && { checkpoint };
  }

  /** The coordinator accepted bytes (a compared read, or its own write) as what its tab holds. */
  acceptNamedRevision(sessionId: string, revision: string | undefined): void {
    const paths = this.availability();
    const cached = paths.available ? this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId)) : undefined;
    if (!cached) { return; }
    if (revision) { this.namedRevisions.set(cached.filePath, revision); } else { this.namedRevisions.delete(cached.filePath); }
  }

  /**
   * Save again for a removed named session (ADR 2026-12-09 D7): at its own recorded file name only, under that
   * name's lock, never over anything and never under another name. Found anywhere already, it is `changed`.
   */
  async recreateNamed(
    sessionId: string,
    session: WorkshopPersistedSessionV2,
    wrote?: (revision: string) => void
  ): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const cached = this.namedSessionPaths.get(this.namedSessionCacheKey(paths, sessionId));
    const decoded = this.validateSessionForWrite(withoutRollingProvenance(session));
    if (!cached || decoded.sessionId !== sessionId) { throw new WorkshopNamedSessionChangedError(); }
    if (await this.findNamedSession(sessionId, paths, { ignoreUnreadable: true })) { throw new WorkshopNamedSessionChangedError(); }
    await this.ensureStorageDirectory(paths);
    const written = await this.named.recreate({
      sessionId, filePath: cached.filePath, session: decoded,
      readExact: () => this.readSessionFileExact(cached.filePath, cached.fileName),
      // Read again under the session's own lock: another window may remember another name for this id.
      absentById: async () => !(await this.findNamedSession(sessionId, paths, { ignoreUnreadable: true }))
    });
    wrote?.(rollingRevision(written));
    await this.writeSearchIndexAfterCommit(paths, cached.fileName, decoded, written);
    return workshopStoredSessionSummary(decoded, cached.fileName);
  }

  /** Adopt the slot's bytes a reload installed as this view's expected revision; returns the one it replaced. */
  acceptRollingRevision(revision: string): string {
    const paths = this.requireAvailability();
    const previous = this.rollingRevisions.get(paths.currentPath) ?? 'absent';
    if (revision === 'absent') { this.rollingRevisions.delete(paths.currentPath); } else { this.rollingRevisions.set(paths.currentPath, revision); }
    return previous;
  }

  /** Every replace or remove of a named file holds its lock (ADR 2026-11-19 D6a, D6b). */
  private readonly named = new WorkshopNamedSessionLock(this.fileSystem, this.log, this.now, this.limits.maximumExactFileBytes,
    { changed: () => new WorkshopNamedSessionChangedError(), missing: (id) => new WorkshopNamedSessionNotFoundError(id) });

  availability(): WorkshopSessionStoreAvailability {
    const folders = this.workspace.workspaceFolders();
    if (folders.length === 0) {
      return { available: false, reason: 'no-workspace' };
    }
    if (folders.length !== 1) {
      return { available: false, reason: 'multi-root' };
    }
    const rootPath = folders[0].path;
    const sessionsDirectory = path.join(rootPath, 'prose-minion', 'sessions');
    return {
      available: true,
      rootPath,
      sessionsDirectory,
      currentPath: path.join(sessionsDirectory, this.currentFileName)
    };
  }

  /**
   * The image assets folder beside the sessions (ADR 2026-12-09 D5), live:
   * this store stays the only module that builds the sessions folder's path,
   * and `WorkshopImageAssetStore` reads its folder from here. Without exactly
   * one workspace folder there is none, as there are no saved sessions.
   */
  imageAssetsFolder(): WorkshopImageAssetsFolder {
    const paths = this.availability();
    return paths.available
      ? { available: true, directory: path.join(paths.sessionsDirectory, WORKSHOP_IMAGE_ASSETS_FOLDER), root: paths.rootPath }
      : { available: false, reason: paths.reason };
  }

  hasAcceptedRollingFile(): boolean {
    const paths = this.requireAvailability();
    return (this.rollingRevisions.get(paths.currentPath) ?? 'absent') !== 'absent';
  }

  async readCurrent(): Promise<WorkshopPersistedSessionV2 | undefined> {
    return (await this.readCurrentWithRecovery())?.session;
  }

  async readCurrentWithRecovery(): Promise<
    WorkshopPersistedSessionCheckpointDecodeResult | undefined
  > {
    const paths = this.requireAvailability();
    return this.readSessionFileExact(paths.currentPath, this.currentFileName, bytes => {
      if (!this.rollingRevisions.has(paths.currentPath)) {
        this.rollingRevisions.set(paths.currentPath, rollingRevision(bytes));
      }
    });
  }

  /**
   * @param options.beforeCommit Runs after the temporary snapshot is written,
   * immediately before it replaces current.json. A throw leaves current.json
   * as it was and removes the temporary file.
   */
  async writeCurrent(
    session: WorkshopPersistedSessionV2,
    options: { beforeCommit?: () => Promise<void>; canCommit?: () => boolean } = {}
  ): Promise<void> {
    const paths = this.requireAvailability();
    if (session.branchEdit && session.branchEdit.roomId !== roomIdFromWorkshopFile(this.currentFileName)) {
      throw new WorkshopRollingCheckpointConflictError();
    }
    const decoded = this.validateSessionForWrite(session);
    const expected = this.rollingRevisions.get(paths.currentPath) ?? 'absent';
    try {
      await this.named.withRollingLock(paths.currentPath, session.sessionId, async replace => {
        const verify = async () => {
          await options.beforeCommit?.();
          const latest = await this.readRollingRevision(paths.currentPath);
          if (latest !== expected || options.canCommit?.() === false) { throw new WorkshopRollingCheckpointConflictError(); }
        };
        const written = await this.writeSnapshotWithSearchIndex(
          paths, paths.currentPath, this.currentFileName, decoded, expected !== 'absent', verify, replace
        );
        this.rollingRevisions.set(paths.currentPath, rollingRevision(written));
      });
    } catch (error) {
      if (error instanceof WorkshopNamedSessionBusyError) {
        throw new WorkshopRollingCheckpointBusyError();
      }
      if (error instanceof WorkshopNamedSessionRecoveryRequiredError) {
        throw new WorkshopRollingCheckpointRecoveryRequiredError();
      }
      if (isDestinationExistsError(error)) {
        throw new WorkshopRollingCheckpointConflictError();
      }
      throw error;
    }
  }

  private async readRollingRevision(filePath: string): Promise<string> {
    try {
      const stat = await this.fileSystem.stat(filePath);
      if (stat.size > this.limits.maximumExactFileBytes) { throw new WorkshopRollingCheckpointConflictError(); }
      const bytes = await this.fileSystem.readFile(filePath);
      if (bytes.length > this.limits.maximumExactFileBytes) { throw new WorkshopRollingCheckpointConflictError(); }
      return rollingRevision(bytes);
    } catch (error) {
      if (isMissingFileError(error)) { return 'absent'; }
      throw error;
    }
  }

  /** Allocate a named file with immutable identity/path. The caller supplies a fresh id. */
  async saveNamed(session: WorkshopPersistedSessionV2): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const decoded = this.validateSessionForWrite(withoutRollingProvenance(session));
    if (await this.findNamedSession(decoded.sessionId, paths, { ignoreUnreadable: true })) {
      throw new WorkshopNamedSessionIdentityConflictError(decoded.sessionId);
    }

    const initialSlug = titleSlug(decoded.title);
    for (let attempt = 0; attempt < this.limits.maximumNameCollisions; attempt += 1) {
      const fileName = this.namedFileName(initialSlug, attempt);
      const filePath = this.namedPath(paths, fileName);
      try {
        await this.writeSnapshotWithSearchIndex(paths, filePath, fileName, decoded, false);
        this.rememberNamedSessionPath(paths, decoded.sessionId, fileName, filePath);
        return workshopStoredSessionSummary(decoded, fileName);
      } catch (error) {
        if (!isDestinationExistsError(error)) {
          throw error;
        }
      }
    }
    throw new Error('Could not allocate a collision-free Workshop session filename.');
  }

  /**
   * Replace one named checkpoint in place without changing its durable identity or path. `wrote` hears the
   * revision of the bytes landed, at once, before anything else is awaited: only the caller that wrote them
   * can accept them as what its tab holds (ADR 2026-12-09 D3; PR #445 release review P3-3).
   */
  async updateNamed(
    sessionId: string,
    session: WorkshopPersistedSessionV2,
    expected: WorkshopPersistedSessionV2,
    wrote?: (revision: string) => void
  ): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const found = await this.requireNamedSession(sessionId, paths);
    if (!hasSameWorkshopCheckpoint(found.session, expected)) {
      throw new WorkshopNamedSessionChangedError();
    }
    const decoded = this.validateSessionForWrite(withoutRollingProvenance(session));
    if (decoded.sessionId !== sessionId) {
      throw new Error('Updated Workshop session identity does not match its target.');
    }
    const written = await this.named.replace({ sessionId, filePath: found.filePath, readExact: () => this.readSessionFileExact(found.filePath, found.fileName), session: decoded, expected });
    // The lock's replace returns exactly the bytes it wrote.
    wrote?.(rollingRevision(written));
    await this.writeSearchIndexAfterCommit(paths, found.fileName, decoded, written);
    this.rememberNamedSessionPath(
      paths,
      decoded.sessionId,
      found.fileName,
      found.filePath
    );
    return workshopStoredSessionSummary(decoded, found.fileName);
  }

  /** Load a named checkpoint by durable identity; a caller-supplied path is never accepted. */
  async readNamed(sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined> {
    return (await this.readNamedWithRecovery(sessionId))?.session;
  }

  async readNamedWithRecovery(sessionId: string): Promise<
    WorkshopPersistedSessionCheckpointDecodeResult | undefined
  > {
    const paths = this.requireAvailability();
    const found = await this.findNamedSession(sessionId, paths);
    return found
      ? {
          session: found.session,
          migrations: found.migrations,
          normalizations: found.normalizations,
          recoveryNotices: found.recoveryNotices
        }
      : undefined;
  }

  async list(query?: string, signal?: AbortSignal, unwrittenCurrent?: WorkshopPersistedSessionV2): Promise<WorkshopSessionListResult> {
    const paths = this.requireAvailability();
    const normalized = normalizedQuery(query);
    const entries = await this.readNamedBrowserSessions(paths, normalized, signal);
    throwIfAborted(signal);
    const current = unwrittenCurrent
      ? this.browserSummaryForSession(unwrittenCurrent, this.currentFileName, normalized)
      : await this.readCurrentForBrowser(paths, normalized, signal);
    return {
      ...(current.summary ? { current: current.summary }
        : {}),
      sessions: (await withWorkshopNamedSessionLocks(entries.sessions, await this.named.rowsIn(paths.sessionsDirectory), normalized, this.readLocked)).sort(compareSummariesNewestFirst),
      truncated: entries.truncated,
      searchTruncated: entries.searchTruncated || current.searchTruncated,
      unreadable: entries.unreadable
    };
  }

  /** A to-do call has one allowance for every snapshot read, including legacy discovery. */
  openTodoCorpus(byteBudget: number, check: () => void) {
    const paths = this.requireAvailability();
    return openWorkshopTodoCorpus({
      fs: this.fileSystem, directory: paths.sessionsDirectory, byteBudget, check,
      maximumFiles: this.limits.maximumFiles, maximumFileBytes: this.limits.maximumFileBytes,
      maximumExactFileBytes: this.limits.maximumExactFileBytes,
      index: async fileName => {
        const indexPath = this.namedPath(paths, workshopSessionSearchIndexFileName(fileName));
        const index = await this.readSearchIndex(indexPath, fileName).catch(() => undefined);
        if (!index?.source) { this.noteIndexNeeded(fileName); }
        return index && workshopStoredSummaryFromSearchIndex(index);
      },
      indexStatus: () => this.indexHooks.backfill?.status() ?? { pending: false, unindexable: 0 },
      decode: (bytes, fileName) => decodeSessionFile(bytes, fileName).session
    });
  }

  /** Built once per window in `extension.ts`; every room view shares it. */
  attachIndexBackfill(backfill: Pick<WorkshopSessionIndexBackfill, 'ask' | 'status'>): void {
    this.indexHooks.backfill = backfill;
  }

  /** The backfill's port: named files and their index states, whole reads, and the index writer (B2–B5). */
  indexBackfillPort(): WorkshopSessionIndexBackfillPort {
    return createWorkshopSessionIndexBackfillPort({
      fileSystem: this.fileSystem,
      folder: () => { const paths = this.availability(); return paths.available ? paths.sessionsDirectory : undefined; },
      maximumFileBytes: this.limits.maximumExactFileBytes,
      state: async (directory, fileName) => {
        try {
          const index = await this.readSearchIndex(path.join(directory, workshopSessionSearchIndexFileName(fileName)), fileName);
          return index.source ? { state: 'fresh', sha256: index.source.sha256 } : { state: 'unverified' };
        } catch (error) {
          return { state: isMissingFileError(error) ? 'missing' : error instanceof WorkshopSessionSearchIndexStaleError ? 'stale' : 'unreadable' };
        }
      },
      rebuild: async (fileName, bytes) => {
        const paths = this.requireAvailability();
        let session: WorkshopPersistedSessionV2;
        try { session = decodeSessionFile(bytes, fileName).session; } catch { return 'undecodable'; }
        await this.writeSearchIndex(paths, fileName, session, bytes);
        return 'written';
      }
    });
  }

  /** A listing met an index that is missing, unreadable, stale or names no source: ask for a run (B5). */
  private noteIndexNeeded(fileName: string): void {
    if (isNamedSessionFileName(fileName)) { this.indexHooks.backfill?.ask(); }
  }

  /** Saved filenames retain their creation date, so the three most recently updated rooms can be anywhere in the directory. */
  async listRecentNamed(signal?: AbortSignal): Promise<WorkshopStoredSessionSummary[]> {
    if (!this.availability().available) { return []; }
    const paths = this.requireAvailability();
    throwIfAborted(signal);
    let entries: Array<[string, FileType]>;
    try {
      entries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) { return []; }
      throw error;
    }
    const recent: WorkshopStoredSessionSummary[] = [];
    for (const [name, type] of entries) {
      if (type !== FileType.File || !isNamedSessionFileName(name)) { continue; }
      throwIfAborted(signal);
      // This reader prefers a bounded index, supports legacy files, and never sets the authoritative path for an id.
      const entry = await this.readPageEntry(paths, name, signal);
      if (entry.kind !== 'read' || !entry.summary) { continue; }
      const candidate = entry.summary;
      const previous = recent.findIndex(row => row.sessionId === candidate.sessionId);
      if (previous >= 0) {
        if (compareSummariesNewestFirst(candidate, recent[previous]) >= 0) { continue; }
        recent.splice(previous, 1);
      }
      recent.push(candidate);
      recent.sort(compareSummariesNewestFirst);
      if (recent.length > 3) { recent.pop(); }
    }
    throwIfAborted(signal);
    const current = this.availability();
    return current.available && current.rootPath === paths.rootPath ? recent : [];
  }

  /**
   * One page of every named session file, read-only and uncapped by the
   * browser's 200 (ADR 2026-11-05 D8): the walk is WorkshopSessionStorePage's.
   * It never writes the exact-read path cache (PR #216 F-01), and reads only
   * the page's own files within its budget (F-03): recall checks ids across
   * the walk.
   */
  async listPage(request: WorkshopSessionPageRequest, signal?: AbortSignal): Promise<WorkshopSessionPage> {
    const paths = this.requireAvailability();
    let directoryEntries: Array<[string, FileType]>;
    try {
      directoryEntries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) {
        return { entries: [], remaining: 0 };
      }
      throw error;
    }
    const names = directoryEntries
      .filter(([name, type]) => type === FileType.File && isNamedSessionFileName(name))
      .map(([name]) => name);
    return readWorkshopSessionPage(names, request, (fileName) => this.readPageEntry(paths, fileName, signal), signal, this.pageLimits);
  }

  /**
   * A page's session, read from the file the page named (its cursor), by the
   * exact read's bounds, and only if that file holds `sessionId`. Page-local:
   * it neither reads nor writes the exact-read path cache (PR #216 F-01).
   */
  async readPagedSession(cursor: string, sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined> {
    const paths = this.requireAvailability();
    if (!isNamedSessionFileName(cursor) || cursor !== path.basename(cursor) || cursor.includes('..')) {
      return undefined;
    }
    const decoded = await this.readSessionFileExact(this.namedPath(paths, cursor), cursor);
    return decoded?.session.sessionId === sessionId ? decoded.session : undefined;
  }

  async renameNamed(sessionId: string, title: string): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const found = await this.requireNamedSession(sessionId, paths);
    this.assertNamedSessionNeedsNoRecoveryBeforeMutation(found);
    const nextTitle = title.trim();
    if (!nextTitle) {
      throw new Error('Workshop session title cannot be blank.');
    }
    const updated: WorkshopPersistedSessionV2 = {
      ...found.session,
      title: nextTitle,
      updatedAt: this.now().toISOString()
    };
    const decoded = this.validateSessionForWrite(updated);
    return this.updateNamed(sessionId, decoded, found.session);
  }

  /**
   * Replace a saved session's description in place (ADR 2026-12-04 D5),
   * through the named-session lock as `renameNamed` is: the file is read
   * under the lock, and a changed, busy or recovery-required file refuses.
   */
  async describeNamed(
    sessionId: string,
    describe: (current: WorkshopPersistedSessionV2) => WorkshopPersistedSessionV2['description']
  ): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const found = await this.requireNamedSession(sessionId, paths);
    this.assertNamedSessionNeedsNoRecoveryBeforeMutation(found);
    const { description: _previous, ...rest } = found.session;
    const description = describe(found.session);
    const updated: WorkshopPersistedSessionV2 = {
      ...rest,
      ...(description ? { description } : {}),
      updatedAt: this.now().toISOString()
    };
    const decoded = this.validateSessionForWrite(updated);
    return this.updateNamed(sessionId, decoded, found.session);
  }

  /**
   * Persist a coordinator-created duplicate. The store intentionally does not
   * manufacture aggregate identity: it only ensures the supplied snapshot is
   * distinct from the named source and all existing named checkpoint ids.
   */
  async duplicateNamed(
    sourceSessionId: string,
    duplicate: WorkshopPersistedSessionV2
  ): Promise<WorkshopStoredSessionSummary> {
    const paths = this.requireAvailability();
    const source = await this.requireNamedSession(sourceSessionId, paths);
    this.assertNamedSessionNeedsNoRecoveryBeforeMutation(source);
    if (duplicate.sessionId === sourceSessionId) {
      throw new Error('A duplicated Workshop session must have a fresh session id.');
    }
    return this.saveNamed(duplicate);
  }

  /** Explicit recovery of a session left mid-save (ADR 2026-11-19 D6e); the coordinator runs it on its queue. */
  async recoverNamed(sessionId: string): Promise<WorkshopNamedSessionRecoveryOutcome> {
    const paths = this.requireAvailability();
    const existing = async (id: string) => { const found = await this.findNamedSession(id, paths, { ignoreUnreadable: true }); return found && workshopStoredSessionSummary(found.session, found.fileName); };
    const ports = { fileSystem: this.fileSystem, lock: this.named, log: this.log, read: this.readLocked, saveNamed: (copy: WorkshopPersistedSessionV2) => this.saveNamed(copy), existing, now: () => this.now().toISOString() };
    return recoverWorkshopNamedSession(ports, paths.sessionsDirectory, sessionId);
  }

  private readonly readLocked = async (filePath: string, fileName: string) => (await this.readSessionFileExact(filePath, fileName))?.session;

  async deleteNamed(sessionId: string): Promise<void> {
    const paths = this.requireAvailability();
    const found = await this.requireNamedSession(sessionId, paths);
    await this.named.remove(found.filePath, sessionId);
    await this.deleteSearchIndexIfPresent(paths, found.fileName);
    this.namedSessionPaths.delete(this.namedSessionCacheKey(paths, sessionId));
  }

  /** Resolve a user-visible file action without exposing or accepting raw IPC paths. */
  async resolveRevealPath(sessionId: string | 'current'): Promise<string> {
    const paths = this.requireAvailability();
    if (sessionId === 'current') {
      return paths.currentPath;
    }
    return (await this.requireNamedSession(sessionId, paths)).filePath;
  }

  private requireAvailability(): Extract<WorkshopSessionStoreAvailability, { available: true }> {
    const availability = this.availability();
    const bound = this.roomWorkspace;
    if (bound && (bound.available
      ? !availability.available || bound.rootPath !== availability.rootPath
      : availability.available || bound.reason !== availability.reason)) {
      throw new Error('The Workshop workspace changed after this room was attached.');
    }
    if (!availability.available) {
      throw new WorkshopSessionStoreUnavailableError(availability.reason);
    }
    return availability;
  }

  private async requireNamedSession(
    sessionId: string,
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>
  ): Promise<StoredNamedSession> {
    const found = await this.findNamedSession(sessionId, paths);
    if (!found) {
      throw new WorkshopNamedSessionNotFoundError(sessionId);
    }
    return found;
  }

  private async findNamedSession(
    sessionId: string,
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    options: { ignoreUnreadable?: boolean; underLock?: boolean } = {}
  ): Promise<StoredNamedSession | undefined> {
    if (!sessionId.trim()) {
      return undefined;
    }
    const cacheKey = this.namedSessionCacheKey(paths, sessionId);
    const cached = this.namedSessionPaths.get(cacheKey);
    if (cached) {
      let decoded: WorkshopPersistedSessionCheckpointDecodeResult | undefined;
      let replaced = false;
      try {
        decoded = await this.readSessionFileExact(cached.filePath, cached.fileName);
      } catch (error) {
        // Another session's file, from a newer version, now has this name.
        replaced = error instanceof WorkshopSessionNewerVersionError && error.sessionId !== undefined && error.sessionId !== sessionId;
        if (!replaced) { throw error; }
      }
      if (decoded?.session.sessionId === sessionId) {
        return { ...cached, ...decoded };
      }
      // Replaced by another session: resolve afresh. Missing: keep the name, the lock a missing read takes (D6e).
      if (decoded || replaced) { this.namedSessionPaths.delete(cacheKey); }
    }
    // Exact actions are not browser listing/search: scan all named files so an
    // existing session beyond the browser's safety window cannot be shadowed
    // by a duplicate id or become impossible to open/delete.
    // Existence probes (a fresh id, a room's classification) keep the index's word; an exact read must not end in "missing" on it.
    const entries = await this.readNamedSessions(paths, sessionId, !options.ignoreUnreadable);
    const matches = entries.sessions.filter((entry) => entry.session.sessionId === sessionId);
    if (matches.length > 1) {
      // A durable identity must select exactly one full authoritative file.
      // Never let directory enumeration choose arbitrarily.
      throw new WorkshopNamedSessionIdentityConflictError(sessionId);
    }
    const found = matches[0];
    if (found) {
      this.rememberNamedSessionPath(
        paths,
        sessionId,
        found.fileName,
        found.filePath
      );
    }
    if (!found && !options.ignoreUnreadable && !options.underLock) { // D6e: missing only on a read under the lock.
      return this.named.decideMissing(paths.sessionsDirectory, sessionId, cached?.fileName, () => this.findNamedSession(sessionId, paths, { ...options, underLock: true }));
    }
    if (!found && entries.failures.length > 0 && !options.ignoreUnreadable) {
      // A malformed file may own the requested durable id. Exact operations
      // cannot honestly report "not found" until every named envelope was read.
      // A newer version is the reason only for the session's own file. Another file's says nothing about this one.
      const own = entries.failures.find(failure => failure instanceof WorkshopSessionNewerVersionError && failure.sessionId === sessionId);
      const other = entries.failures.find(failure => !(failure instanceof WorkshopSessionNewerVersionError));
      throw own ?? other ?? new WorkshopSessionFileReadError('file', 'another saved session couldn’t be read, so this one couldn’t be confirmed.');
    }
    return found;
  }

  private namedSessionCacheKey(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    sessionId: string
  ): string {
    return `${paths.sessionsDirectory}\u0000${sessionId}`;
  }

  private rememberNamedSessionPath(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    sessionId: string,
    fileName: string,
    filePath: string
  ): void {
    this.namedSessionPaths.set(
      this.namedSessionCacheKey(paths, sessionId),
      { fileName, filePath }
    );
  }

  private async readNamedSessions(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    requestedSessionId: string,
    verifyMissing: boolean
  ): Promise<{
    sessions: StoredNamedSession[];
    truncated: boolean;
    failures: WorkshopSessionFileReadError[];
  }> {
    let directoryEntries: Array<[string, FileType]>;
    try {
      directoryEntries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) {
        return { sessions: [], truncated: false, failures: [] };
      }
      throw error;
    }

    const names = directoryEntries
      .filter(([name, type]) => type === FileType.File && isNamedSessionFileName(name))
      .map(([name]) => name)
      // Timestamp-prefixed names sort chronologically. Bound from the newest
      // end so a busy workspace never hides its recent sessions in favor of
      // the oldest files.
      .sort((left, right) => right.localeCompare(left));
    const sessions: StoredNamedSession[] = [];
    const failures: WorkshopSessionFileReadError[] = [];
    // Files ruled out by an index that names no source: unverified (amendment 2026-12-09 B2).
    const ruledOutUnverified: string[] = [];
    const decodeInto = async (fileName: string): Promise<void> => {
      const filePath = this.namedPath(paths, fileName);
      try {
        const decoded = await this.readSessionFileExact(filePath, fileName);
        if (decoded) {
          sessions.push({ filePath, fileName, ...decoded });
        }
      } catch (error) {
        const failure = error instanceof WorkshopSessionFileReadError
          ? error
          : new WorkshopSessionFileReadError(fileName, errorMessage(error));
        failures.push(failure);
        this.skipFailed(fileName, failure);
      }
    };
    for (const fileName of names) {
      const indexFileName = workshopSessionSearchIndexFileName(fileName);
      const searchIndex = await this.readSearchIndexForBrowser(
        this.namedPath(paths, indexFileName),
        indexFileName,
        fileName
      );
      // Modern checkpoints can be ruled out from their bounded index (a stale one reads as
      // none). Only the requested match (or a legacy/index-less file) needs a full parse.
      if (searchIndex && searchIndex.sessionId !== requestedSessionId) {
        if (!searchIndex.source) { ruledOutUnverified.push(fileName); }
        continue;
      }
      await decodeInto(fileName);
    }
    // An index never alone makes a "missing" verdict (B2): before answering that no file holds
    // the session, read the files an unverified index ruled out.
    if (verifyMissing && !sessions.some((entry) => entry.session.sessionId === requestedSessionId)) {
      for (const fileName of ruledOutUnverified) {
        await decodeInto(fileName);
      }
    }
    return {
      sessions,
      truncated: false,
      failures
    };
  }

  /** Browser-only enumeration. Search indexes make large, valid checkpoints discoverable. */
  private async readNamedBrowserSessions(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    query: string | undefined,
    signal?: AbortSignal
  ): Promise<{
    sessions: WorkshopStoredSessionSummary[];
    truncated: boolean;
    searchTruncated: boolean;
    unreadable: number;
  }> {
    let directoryEntries: Array<[string, FileType]>;
    try {
      directoryEntries = await this.fileSystem.readDirectory(paths.sessionsDirectory);
    } catch (error) {
      if (isMissingFileError(error)) {
        return { sessions: [], truncated: false, searchTruncated: false, unreadable: 0 };
      }
      throw error;
    }

    const names = directoryEntries
      .filter(([name, type]) => type === FileType.File && isNamedSessionFileName(name))
      .map(([name]) => name)
      .sort((left, right) => right.localeCompare(left));
    const boundedNames = names.slice(0, this.limits.maximumFiles);
    const sessions: WorkshopStoredSessionSummary[] = [];
    let searchTruncated = false;
    let unreadable = 0;

    for (const fileName of boundedNames) {
      throwIfAborted(signal);
      const searchIndex = await this.readSearchIndexForBrowser(
        this.namedPath(paths, workshopSessionSearchIndexFileName(fileName)),
        workshopSessionSearchIndexFileName(fileName),
        fileName
      );
      const filePath = this.namedPath(paths, fileName);
      const candidate = await this.browserSummaryForFile(
        filePath,
        fileName,
        searchIndex,
        query,
        signal
      );
      if (candidate.summary) {
        sessions.push(candidate.summary);
        this.rememberNamedSessionPath(
          paths,
          candidate.summary.sessionId,
          fileName,
          filePath
        );
      }
      searchTruncated ||= candidate.searchTruncated;
      unreadable += candidate.unreadable ? 1 : 0;
    }

    return {
      sessions,
      truncated: names.length > boundedNames.length,
      searchTruncated,
      unreadable
    };
  }

  /**
   * One file of a page: its browser summary, and what it costs the page (its
   * size once with a search index, twice without, since the summary then
   * takes a full read; nothing when too large to summarize). Never remembered
   * for exact reads (PR #216 F-01, F-03).
   */
  private async readPageEntry(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    fileName: string,
    signal?: AbortSignal
  ): Promise<WorkshopSessionPageRead> {
    const filePath = this.namedPath(paths, fileName);
    let bytes: number;
    try {
      bytes = (await this.fileSystem.stat(filePath)).size;
    } catch (error) {
      if (isMissingFileError(error)) {
        return { kind: 'gone' };
      }
      this.skip(fileName, errorMessage(error));
      return { kind: 'read', bytes: 0 };
    }
    const indexFileName = workshopSessionSearchIndexFileName(fileName);
    const searchIndex = await this.readSearchIndexForBrowser(this.namedPath(paths, indexFileName), indexFileName, fileName);
    const { summary } = await this.browserSummaryForFile(filePath, fileName, searchIndex, undefined, signal);
    const cost = searchIndex ? bytes : bytes <= this.limits.maximumFileBytes ? 2 * bytes : 0;
    return { kind: 'read', bytes: cost, ...(summary ? { summary } : {}) };
  }

  private async readCurrentForBrowser(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    query: string | undefined,
    signal?: AbortSignal
  ): Promise<{ summary?: WorkshopStoredSessionSummary; searchTruncated: boolean }> {
    const fullPath = paths.currentPath;
    if (!(await this.fileExists(fullPath))) {
      // An orphan current searchIndex must never invent a live session.
      return { searchTruncated: false };
    }
    const fileName = path.basename(fullPath);
    const searchIndex = await this.readSearchIndexForBrowser(
      this.namedPath(paths, workshopSessionSearchIndexFileName(fileName)),
      workshopSessionSearchIndexFileName(fileName),
      fileName
    );
    return this.browserSummaryForFile(fullPath, fileName, searchIndex, query, signal);
  }

  /**
   * Favor a valid searchIndex for no-query/metadata matches. A content query must
   * still inspect the authoritative full payload within its defensive bound.
   */
  private async browserSummaryForFile(
    fullPath: string,
    fileName: string,
    searchIndex: WorkshopSessionSearchIndexV1 | undefined,
    query: string | undefined,
    signal?: AbortSignal
  ): Promise<{ summary?: WorkshopStoredSessionSummary; searchTruncated: boolean; unreadable?: true }> {
    throwIfAborted(signal);
    if (searchIndex) {
      const summary = workshopStoredSummaryFromSearchIndex(searchIndex);
      if (!query || summaryMatches(summary, query)) {
        return { summary: query ? withMatchedIn(summary, query) : summary, searchTruncated: false };
      }
      const full = await this.readSessionFileForBrowser(fullPath, fileName);
      throwIfAborted(signal);
      if (!full.session) {
        return { searchTruncated: full.limited };
      }
      const match = fullSessionMatches(full.session, query, this.limits.maximumSearchCharacters);
      return {
        ...(match.matches ? { summary } : {}),
        searchTruncated: match.truncated
      };
    }

    // Pre-searchIndex/legacy files retain their bounded full-parse fallback.
    const full = await this.readSessionFileForBrowser(fullPath, fileName);
    throwIfAborted(signal);
    if (!full.session) {
      // With no index to list it from, a file that won't decode, or is too large to try, would be missing without a word.
      return { searchTruncated: full.limited && query !== undefined, ...(full.unreadable && { unreadable: true as const }) };
    }
    return this.browserSummaryForSession(full.session, fileName, query);
  }

  private browserSummaryForSession(session: WorkshopPersistedSessionV2, fileName: string, query?: string) {
    const summary = workshopStoredSessionSummary(session, fileName);
    if (!query) {
      return { summary, searchTruncated: false };
    }
    const match = fullSessionMatches(session, query, this.limits.maximumSearchCharacters);
    return {
      ...(match.matches ? { summary: withMatchedIn(summary, query) } : {}),
      searchTruncated: match.truncated
    };
  }

  /**
   * Identity-sensitive reads use a larger bound than browser enumeration, but
   * remain bounded because workspace files are untrusted Marketplace input.
   */
  private async readSessionFileExact(
    filePath: string,
    displayName: string,
    observed?: (bytes: Uint8Array | undefined) => void
  ): Promise<WorkshopPersistedSessionCheckpointDecodeResult | undefined> {
    try {
      const stat = await this.fileSystem.stat(filePath);
      this.assertExactFileSize(stat.size, displayName);
    } catch (error) {
      if (isMissingFileError(error)) {
        observed?.(undefined);
        return undefined;
      }
      if (error instanceof WorkshopSessionFileReadError) {
        throw error;
      }
      throw new WorkshopSessionFileReadError(displayName, errorMessage(error));
    }
    let bytes: Uint8Array;
    try {
      bytes = await this.fileSystem.readFile(filePath);
    } catch (error) {
      if (isMissingFileError(error)) {
        observed?.(undefined);
        return undefined;
      }
      throw new WorkshopSessionFileReadError(displayName, errorMessage(error));
    }
    try {
      this.assertExactFileSize(bytes.byteLength, displayName);
      observed?.(bytes);
      const decoded = decodeSessionFile(bytes, displayName);
      if (decoded.session.branchEdit && decoded.session.branchEdit.roomId !== roomIdFromWorkshopFile(displayName)) {
        throw new Error('The Workshop branch edit belongs to another slot.');
      }
      return decoded;
    } catch (error) {
      if (error instanceof WorkshopSessionFileReadError) {
        throw error;
      }
      if (error instanceof PersistedFormatUnknownError) {
        throw new WorkshopSessionNewerVersionError(displayName, rawSessionId(bytes));
      }
      throw new WorkshopSessionFileReadError(displayName, errorMessage(error));
    }
  }

  /** Tolerant bounded read used only to populate/search the session browser. */
  private async readSessionFileForBrowser(
    filePath: string,
    displayName: string
  ): Promise<BrowserFullRead> {
    try {
      const stat = await this.fileSystem.stat(filePath);
      if (stat.size > this.limits.maximumFileBytes) {
        this.skip(displayName, `file exceeds ${this.limits.maximumFileBytes} byte browser bound`);
        return { limited: true, unreadable: true };
      }
      const bytes = await this.fileSystem.readFile(filePath);
      if (bytes.byteLength > this.limits.maximumFileBytes) {
        this.skip(displayName, `file exceeds ${this.limits.maximumFileBytes} byte browser bound`);
        return { limited: true, unreadable: true };
      }
      return {
        session: decodeWorkshopPersistedSessionCheckpoint(
          JSON.parse(decoder.decode(bytes))
        ).session,
        limited: false
      };
    } catch (error) {
      if (isMissingFileError(error)) {
        return { limited: false };
      }
      this.skipFailed(displayName, error);
      return { limited: false, unreadable: true };
    }
  }

  /** Search indexes are browser indexes only: bounded, strict, and never authoritative. */
  private async readSearchIndexForBrowser(
    filePath: string,
    displayName: string,
    expectedFullFileName: string
  ): Promise<WorkshopSessionSearchIndexV1 | undefined> {
    try {
      const index = await this.readSearchIndex(filePath, expectedFullFileName);
      if (!index.source) { this.noteIndexNeeded(expectedFullFileName); }
      return index;
    } catch (error) {
      if (!isMissingFileError(error)) {
        this.skipIndex(error);
      }
      this.noteIndexNeeded(expectedFullFileName);
      return undefined;
    }
  }

  private async readSearchIndex(filePath: string, expectedFullFileName: string): Promise<WorkshopSessionSearchIndexV1> {
    const stat = await this.fileSystem.stat(filePath);
    if (stat.size > MAXIMUM_SEARCH_INDEX_BYTES) {
      throw new Error(`search index exceeds ${MAXIMUM_SEARCH_INDEX_BYTES} byte browser bound`);
    }
    const bytes = await this.fileSystem.readFile(filePath);
    if (bytes.byteLength > MAXIMUM_SEARCH_INDEX_BYTES) {
      throw new Error(`search index exceeds ${MAXIMUM_SEARCH_INDEX_BYTES} byte browser bound`);
    }
    const index = parseWorkshopSessionSearchIndexV1(JSON.parse(decoder.decode(bytes)), expectedFullFileName);
    // An index names the bytes it describes (ADR 2026-10-05, amendment 2026-12-09 B2): one whose
    // file no longer has that length is stale and read as no index, never trusted.
    if (index.source) {
      const session = await this.fileSystem.stat(path.join(path.dirname(filePath), expectedFullFileName));
      if (session.size !== index.source.bytes) {
        throw new WorkshopSessionSearchIndexStaleError();
      }
    }
    return index;
  }

  private async writeSearchIndex(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    fullFileName: string,
    session: WorkshopPersistedSessionV2,
    written: Uint8Array
  ): Promise<void> {
    const searchIndex = buildWorkshopSessionSearchIndexV1(session, fullFileName, workshopSessionSearchIndexSource(written));
    // Re-validate the exact compact contract before it reaches disk; a search index
    // cannot become a permissive parallel session format by accident.
    const decoded = parseWorkshopSessionSearchIndexV1(searchIndex, fullFileName);
    await this.writeJsonAtomically(
      this.namedPath(paths, workshopSessionSearchIndexFileName(fullFileName)),
      decoded,
      true,
      MAXIMUM_SEARCH_INDEX_BYTES,
      'Workshop session search index'
    );
  }

  private async deleteSearchIndexIfPresent(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    fullFileName: string
  ): Promise<void> {
    const searchIndexPath = this.namedPath(paths, workshopSessionSearchIndexFileName(fullFileName));
    try {
      await this.fileSystem.delete(searchIndexPath);
    } catch (error) {
      if (!isMissingFileError(error)) {
        throw error;
      }
    }
  }

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      const stat = await this.fileSystem.stat(filePath);
      return stat.type === FileType.File;
    } catch (error) {
      if (isMissingFileError(error)) {
        return false;
      }
      throw error;
    }
  }

  /**
   * The full snapshot is authoritative; the compact search index is derived.
   * If index replacement fails after the snapshot commits, remove any stale
   * index so browser reads fall back to the authoritative file.
   */
  private async writeSnapshotWithSearchIndex(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    targetPath: string,
    fileName: string,
    session: WorkshopPersistedSessionV2,
    overwrite: boolean,
    beforeCommit?: () => Promise<void>,
    replace?: LocalRollingClaim['replace']
  ): Promise<Uint8Array> {
    await this.ensureStorageDirectory(paths);
    const bytes = await this.writeAtomically(targetPath, session, overwrite, beforeCommit, replace);
    await this.writeSearchIndexAfterCommit(paths, fileName, session, bytes);
    return bytes;
  }

  private async writeSearchIndexAfterCommit(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    fileName: string,
    session: WorkshopPersistedSessionV2,
    written: Uint8Array
  ): Promise<void> {
    try {
      await this.writeSearchIndex(paths, fileName, session, written);
    } catch (error) {
      try {
        await this.deleteSearchIndexIfPresent(paths, fileName);
      } catch (cleanupError) {
        this.skip(
          workshopSessionSearchIndexFileName(fileName),
          `index write failed (${errorMessage(error)}); stale-index cleanup also failed ` +
          `(${errorMessage(cleanupError)})`
        );
        return;
      }
      this.skip(
        workshopSessionSearchIndexFileName(fileName),
        `index write failed after snapshot commit; removed stale index (${errorMessage(error)})`
      );
    }
  }

  private async ensureStorageDirectory(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>
  ): Promise<void> {
    if (this.ensuredStorageDirectories.has(paths.sessionsDirectory)) {
      return;
    }
    await this.fileSystem.createDirectory(paths.sessionsDirectory);
    const gitignorePath = this.namedPath(paths, '.gitignore');
    if (!(await this.fileExists(gitignorePath))) {
      await this.fileSystem.writeFile(gitignorePath, encoder.encode('*\n!.gitignore\n'));
    }
    this.ensuredStorageDirectories.add(paths.sessionsDirectory);
  }

  private async writeAtomically(
    targetPath: string,
    session: WorkshopPersistedSessionV2,
    overwrite: boolean,
    beforeCommit?: () => Promise<void>,
    replace?: LocalRollingClaim['replace']
  ): Promise<Uint8Array> {
    return this.writeJsonAtomically(
      targetPath,
      session,
      overwrite,
      this.limits.maximumExactFileBytes,
      'Workshop session',
      beforeCommit,
      replace
    );
  }

  private async writeJsonAtomically(
    targetPath: string,
    value: WorkshopPersistedSessionV2 | WorkshopSessionSearchIndexV1,
    overwrite: boolean,
    maximumBytes: number,
    description: string,
    beforeCommit?: () => Promise<void>,
    replace?: LocalRollingClaim['replace']
  ): Promise<Uint8Array> {
    const bytes = this.named.encode(value, description, maximumBytes);
    const temporaryPath = `${targetPath}.tmp-${randomUUID()}`;
    try {
      await this.fileSystem.writeFile(temporaryPath, bytes);
      await beforeCommit?.();
      if (overwrite && replace) {
        await replace(temporaryPath);
      } else {
        await this.fileSystem.rename(temporaryPath, targetPath, { overwrite });
      }
    } catch (error) {
      try {
        await this.fileSystem.delete(temporaryPath);
      } catch {
        // Best effort only: the next write uses a new unique temp name.
      }
      throw error;
    }
    return bytes;
  }

  private namedPath(
    paths: Extract<WorkshopSessionStoreAvailability, { available: true }>,
    fileName: string
  ): string {
    const candidate = path.join(paths.sessionsDirectory, fileName);
    if (!isPathWithinRoot(paths.sessionsDirectory, candidate)) {
      throw new Error('Workshop session filename escaped its storage directory.');
    }
    return candidate;
  }

  private namedFileName(initialSlug: string, collision: number): string {
    const stamp = formatFilenameTimestamp(this.now());
    return `${stamp}-${initialSlug}${collision === 0 ? '' : `-${collision + 1}`}.json`;
  }

  private validateSessionForWrite(
    session: WorkshopPersistedSessionV2
  ): WorkshopPersistedSessionV2 {
    return parseWorkshopPersistedSession(session);
  }

  /**
   * Recovery commits only through intentional session hydration and its later
   * save. Browser metadata operations must never silently rewrite writer data.
   */
  private assertNamedSessionNeedsNoRecoveryBeforeMutation(
    session: StoredNamedSession
  ): void {
    if (session.recoveryNotices.length > 0) {
      throw new Error(
        'Open this Workshop session before renaming or duplicating it so its saved configuration can be recovered deliberately.'
      );
    }
  }

  private assertExactFileSize(size: number, displayName: string): void {
    if (size > this.limits.maximumExactFileBytes) {
      throw new WorkshopSessionFileReadError(
        displayName,
        `file exceeds the ${formatByteLimit(this.limits.maximumExactFileBytes)} ` +
        'exact-read bound. Move or remove this checkpoint before reopening Workshop.'
      );
    }
  }

  /** A newer version's file is skipped by its closed reason: its name carries a title, and the decoder's words a field. */
  private skipFailed(fileName: string, error: unknown): void {
    if (error instanceof PersistedFormatUnknownError || error instanceof WorkshopSessionNewerVersionError) {
      this.log.appendLine('[WorkshopSessionStore] Skipped a saved session: newer-version');
      return;
    }
    this.skip(fileName, errorMessage(error));
  }

  /** An index is rebuilt, so its log needs only why it was passed over: its name carries a title, and the parser's words a field. */
  private skipIndex(error: unknown): void {
    const reason = error instanceof WorkshopSessionSearchIndexStaleError ? 'stale'
      : error instanceof PersistedFormatUnknownError ? 'newer-version' : 'unreadable';
    this.log.appendLine(`[WorkshopSessionStore] Skipped a search index: ${reason}`);
  }

  private skip(fileName: string, reason: string): void {
    this.log.appendLine(`[WorkshopSessionStore] Skipped ${fileName}: ${reason}`);
  }
}

/** The id a session file claims, though the rest of it wouldn't decode. */
function rawSessionId(bytes: Uint8Array): string | undefined {
  const value: unknown = JSON.parse(decoder.decode(bytes));
  return isRecord(value) && typeof value.sessionId === 'string' ? value.sessionId : undefined;
}

function decodeSessionFile(bytes: Uint8Array, displayName: string): WorkshopPersistedSessionCheckpointDecodeResult {
  const text = decoder.decode(bytes);
  assertPersistedJsonNestingDepth(text, `Workshop session ${displayName}`);
  return decodeWorkshopPersistedSessionCheckpoint(JSON.parse(text));
}

function compareSummariesNewestFirst(left: WorkshopStoredSessionSummary, right: WorkshopStoredSessionSummary): number {
  const byUpdatedAt = Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
  if (byUpdatedAt !== 0) {
    return byUpdatedAt;
  }
  return left.sessionId.localeCompare(right.sessionId);
}

function normalizedQuery(query: string | undefined): string | undefined {
  const normalized = query?.trim().toLocaleLowerCase();
  return normalized || undefined;
}

function labelsMatch(summary: WorkshopStoredSessionSummary, query: string): boolean {
  return [
    summary.title,
    summary.hostPersonaId,
    ...summary.participantPersonaIds,
    summary.excerptLabel ?? '',
    summary.excerptIdentity ?? '',
    summary.preview ?? ''
  ].join('\n').toLocaleLowerCase().includes(query);
}

/** The topics are searched too (ADR 2026-12-04 D5), so an index match needs no full parse. */
function topicsMatch(summary: WorkshopStoredSessionSummary, query: string): boolean {
  return summary.description?.topics.text.toLocaleLowerCase().includes(query) ?? false;
}

function summaryMatches(summary: WorkshopStoredSessionSummary, query: string): boolean {
  return labelsMatch(summary, query) || topicsMatch(summary, query);
}

/** A row found by its topics and not its title or labels says so: "Matched in summary". */
function withMatchedIn(summary: WorkshopStoredSessionSummary, query: string): WorkshopStoredSessionSummary {
  return !labelsMatch(summary, query) && topicsMatch(summary, query) ? { ...summary, matchedIn: 'summary' } : summary;
}

function fullSessionMatches(
  session: WorkshopPersistedSessionV2,
  query: string,
  maximumCharacters: number
): { matches: boolean; truncated: boolean } {
  if (summaryMatches(workshopStoredSessionSummary(session, 'ignored.json'), query)) {
    return { matches: true, truncated: false };
  }
  // Transcript, excerpt, and archive-only memory remain host-side. Walk only
  // the bounded amount of text the browser is allowed to inspect instead of
  // serializing the full unbounded session and slicing afterward.
  const bounded = boundedSearchText(
    [session.workshop, session.conversations.map(workshopArchiveContent)],
    maximumCharacters
  );
  return {
    matches: bounded.text.toLocaleLowerCase().includes(query),
    truncated: bounded.truncated
  };
}

function boundedSearchText(
  roots: readonly unknown[],
  maximumCharacters: number
): { text: string; truncated: boolean } {
  const stack = [...roots].reverse();
  const chunks: string[] = [];
  let length = 0;
  let truncated = false;

  const append = (value: string): boolean => {
    const chunk = chunks.length === 0 ? value : `\n${value}`;
    const remaining = Math.max(0, maximumCharacters - length);
    if (chunk.length > remaining) {
      chunks.push(chunk.slice(0, remaining));
      length += remaining;
      truncated = true;
      return false;
    }
    chunks.push(chunk);
    length += chunk.length;
    return true;
  };

  while (stack.length > 0) {
    const value = stack.pop();
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      if (!append(String(value))) {
        break;
      }
      continue;
    }
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push(value[index]);
      }
      continue;
    }
    if (isRecord(value)) {
      const entries = Object.entries(value);
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        const [key, nested] = entries[index];
        stack.push(nested);
        stack.push(key);
      }
    }
  }

  return {
    text: chunks.join(''),
    truncated: truncated || stack.length > 0
  };
}

function titleSlug(title: string): string {
  const slug = title
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'untitled-session';
}

function formatFilenameTimestamp(date: Date): string {
  const pad = (value: number) => value.toString().padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
}

function isMissingFileError(error: unknown): boolean {
  return isMissingFileSystemPathError(error);
}

function isDestinationExistsError(error: unknown): boolean {
  return /EEXIST|already exists|destination exists/i.test(errorMessage(error));
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    const error = new Error('Workshop session search was superseded.');
    error.name = 'AbortError';
    throw error;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function needsCheckpointRecovery(decoded: WorkshopPersistedSessionCheckpointDecodeResult): boolean {
  // Routine legacy defaults, migrated room offsets and unverified history marks do not drop
  // writer content. Never prune a checkpoint whose widget, bookmark, or reaction had to be discarded.
  return decoded.recoveryNotices.length > 0 || decoded.normalizations.some(change =>
    change === 'dropped-dangling-bookmarks' || change === 'dropped-dangling-reactions' ||
    change === 'discarded-nonpersona-widget-recommendation' || change === 'dropped-duplicate-pending-lightbox-tiles');
}

function rollingRevision(bytes: Uint8Array | undefined): string {
  return bytes ? createHash('sha256').update(bytes).digest('hex') : 'absent';
}
