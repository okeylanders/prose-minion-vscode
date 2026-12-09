/** To-do recall's named-only, read-only walk. Listing a legacy snapshot and reading selected rows share one byte budget. */
import * as path from 'path';
import { FileType, type FileSystem } from '@/platform';
import { isNamedSessionFileName } from '@/application/services/workshop/WorkshopRoomSlot';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopRecallSessionSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type { WorkshopRecallTodoCorpus, WorkshopRecallTodoFileRead } from '@/application/services/workshop/recall/WorkshopRecallTodoCorpus';
import { workshopStoredSessionSummary } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { isMissingFileSystemPathError } from '@/infrastructure/storage/fileSystemErrors';

interface TodoFile {
  readonly fileName: string;
  readonly summary: WorkshopRecallSessionSummary;
  /** Reuse a legacy file decoded for its summary. */
  readonly session?: WorkshopPersistedSessionV2;
}

export async function openWorkshopTodoCorpus(options: {
  fs: FileSystem;
  directory: string;
  byteBudget: number;
  maximumFiles: number;
  maximumFileBytes: number;
  maximumExactFileBytes: number;
  check(): void;
  index(fileName: string): Promise<WorkshopRecallSessionSummary | undefined>;
  /** The window's index backfill, as the result labels coverage (amendment 2026-12-09 B3). */
  indexStatus(): { readonly pending: boolean; readonly unindexable: number };
  decode(bytes: Uint8Array, fileName: string): WorkshopPersistedSessionV2;
}): Promise<WorkshopRecallTodoCorpus> {
  const { fs, directory, check } = options;
  let parsedBytes = 0;
  let unreadableBytesCharged = 0;
  let unidentifiedByBudget = 0;
  let unidentifiedUnreadable = 0;
  let unindexedBeyondListing = 0;

  async function readFile(fileName: string, ceiling: number, expected?: WorkshopRecallSessionSummary): Promise<WorkshopRecallTodoFileRead> {
    check();
    const remaining = options.byteBudget - parsedBytes - unreadableBytesCharged;
    if (remaining <= 0) { return { kind: 'budget' }; }
    const file = path.join(directory, fileName);
    const stat = await fs.stat(file).catch(() => undefined);
    check();
    if (!stat || stat.type !== FileType.File || !Number.isSafeInteger(stat.size) || stat.size < 0) {
      return { kind: 'unreadable' };
    }
    if (expected && (stat.size > options.byteBudget || stat.size > ceiling)) { return { kind: 'unreadable' }; }
    if (stat.size > remaining) { return { kind: 'budget' }; }
    if (stat.size > ceiling) { return { kind: 'unreadable' }; }
    const bytes = await fs.readFile(file).catch(() => undefined);
    check();
    if (!bytes) {
      unreadableBytesCharged += stat.size;
      return { kind: 'unreadable' };
    }
    // workspace.fs only offers whole-file reads. Never parse or cache bytes that grew past admission.
    if (bytes.byteLength > remaining) {
      unreadableBytesCharged += remaining;
      return { kind: expected && bytes.byteLength > options.byteBudget ? 'unreadable' : 'budget' };
    }
    if (bytes.byteLength === stat.size) {
      try {
        const session = options.decode(bytes, fileName);
        if (!expected || (expected.sessionId === session.sessionId && expected.updatedAt === session.updatedAt)) {
          parsedBytes += bytes.byteLength;
          return { kind: 'loaded', session };
        }
      } catch {
        // A malformed or incompatible checkpoint is one unreadable source.
      }
    }
    unreadableBytesCharged += bytes.byteLength;
    return { kind: 'unreadable' };
  }

  let entries: Array<[string, FileType]>;
  try {
    entries = await fs.readDirectory(directory);
  } catch (error) {
    if (!isMissingFileSystemPathError(error)) { throw error; }
    entries = [];
  }
  // No caller-supplied path, rolling slot, lock copy, or unaccompanied index can belong to this corpus.
  const names = entries.filter(([name, type]) => type === FileType.File && isNamedSessionFileName(name) && !/[/\\]/.test(name))
    .map(([name]) => name).sort((a, b) => b.localeCompare(a));
  const present = new Set(names);
  for (const [name, type] of entries) {
    const locked = type === FileType.Directory && /^\.([^/\\]+\.json)\.lock$/.exec(name)?.[1];
    if (locked && isNamedSessionFileName(locked) && !present.has(locked)) { unidentifiedUnreadable++; }
  }
  const sessions: WorkshopRecallSessionSummary[] = [];
  const files = new Map<string, TodoFile | undefined>();
  for (const [position, fileName] of names.entries()) {
    const insideListing = position < options.maximumFiles;
    // An id in the listing must also be refused if an older file claims it. Only its
    // identity is inspected outside the browser bound, never admitted as a candidate.
    if (!insideListing && files.size === 0) { break; }
    check();
    let summary = await options.index(fileName);
    let session: WorkshopPersistedSessionV2 | undefined;
    // Past the listing a file's identity comes from a trusted index only; its bytes are never read (B6).
    if (!summary && !insideListing) {
      unindexedBeyondListing++;
      continue;
    }
    if (!summary) {
      const read = await readFile(fileName, options.maximumFileBytes);
      if (read.kind !== 'loaded') {
        if (read.kind === 'budget') {
          unidentifiedByBudget++;
        } else {
          unidentifiedUnreadable++;
        }
        continue;
      }
      session = read.session;
      summary = workshopStoredSessionSummary(session, fileName);
    }
    if (insideListing) {
      sessions.push(summary);
    }
    if (files.has(summary.sessionId)) {
      files.set(summary.sessionId, undefined);
    } else if (insideListing) {
      files.set(summary.sessionId, { summary, fileName, session });
    }
  }
  return {
    sessions, truncated: names.length > options.maximumFiles, unidentifiedByBudget, unidentifiedUnreadable,
    unindexedBeyondListing, indexing: options.indexStatus(),
    get parsedBytes() { return parsedBytes; },
    get unreadableBytesCharged() { return unreadableBytesCharged; },
    sourceOf(id) {
      const file = files.get(id);
      return file && { fileName: file.fileName, decodedForListing: file.session !== undefined };
    },
    async read(summary) {
      const source = files.get(summary.sessionId);
      if (!source || source.summary.updatedAt !== summary.updatedAt) { return { kind: 'unreadable' }; }
      return source.session ? { kind: 'loaded', session: source.session } : readFile(source.fileName, options.maximumExactFileBytes, summary);
    }
  };
}
