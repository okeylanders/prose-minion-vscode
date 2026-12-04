/** To-do recall's named-only, read-only walk. Listing a legacy snapshot and reading selected rows share one byte budget. */
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { FileType, type FileSystem } from '@/platform';
import { isNamedSessionFileName } from '@/application/services/workshop/WorkshopRoomSlot';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopRecallSessionSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type { WorkshopRecallTodoCorpus, WorkshopRecallTodoFileRead } from '@/application/services/workshop/recall/WorkshopRecallTodoCorpus';
import { workshopStoredSessionSummary } from '@/infrastructure/storage/WorkshopSessionSearchIndexV1';
import { isMissingFileSystemPathError } from '@/infrastructure/storage/fileSystemErrors';
import { legacyTodoEnvelopeId } from './legacyTodoEnvelopeId';

type CheckedRead<T> = { kind: 'loaded'; value: T } | { kind: 'unreadable' | 'budget' };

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
  decode(bytes: Uint8Array, fileName: string): WorkshopPersistedSessionV2;
}): Promise<WorkshopRecallTodoCorpus> {
  const { fs, directory, check } = options;
  let parsedBytes = 0;
  let unreadableBytesCharged = 0;
  let unidentifiedByBudget = 0;
  let unidentifiedUnreadable = 0;
  let uncheckedOverflowFiles = 0;

  async function readFile<T>(
    fileName: string, ceiling: number, parse: (bytes: Uint8Array) => T | undefined
  ): Promise<CheckedRead<T>> {
    check();
    const remaining = options.byteBudget - parsedBytes - unreadableBytesCharged;
    if (remaining <= 0 || ceiling <= 0) { return { kind: 'budget' }; }
    const file = path.join(directory, fileName);
    const stat = await fs.stat(file).catch(() => undefined);
    check();
    if (!stat || stat.type !== FileType.File || !Number.isSafeInteger(stat.size) || stat.size < 0) {
      return { kind: 'unreadable' };
    }
    if (stat.size > remaining) { return { kind: 'budget' }; }
    if (stat.size > ceiling) { return { kind: 'unreadable' }; }
    const maximum = Math.min(ceiling, remaining);
    const bytes = await (fs.readFileBounded?.(file, maximum) ?? fs.readFile(file)).catch(() => undefined);
    check();
    if (!bytes) {
      unreadableBytesCharged += stat.size;
      return { kind: 'unreadable' };
    }
    // A provider without a bounded read may return a file that grew after stat.
    if (bytes === 'too-large' || bytes.byteLength > maximum) {
      unreadableBytesCharged += maximum;
      return { kind: 'budget' };
    }
    if (bytes.byteLength === stat.size) {
      try {
        const value = parse(bytes);
        if (value !== undefined) {
          parsedBytes += bytes.byteLength;
          return { kind: 'loaded', value };
        }
      } catch {
        // A malformed or incompatible checkpoint is one unreadable source.
      }
    }
    unreadableBytesCharged += bytes.byteLength;
    return { kind: 'unreadable' };
  }

  async function readSession(fileName: string, ceiling: number, expected?: WorkshopRecallSessionSummary): Promise<WorkshopRecallTodoFileRead> {
    const read = await readFile(fileName, ceiling, bytes => {
      const session = options.decode(bytes, fileName);
      return !expected || (expected.sessionId === session.sessionId && expected.updatedAt === session.updatedAt) ? session : undefined;
    });
    return read.kind === 'loaded' ? { kind: 'loaded', session: read.value } : read;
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
  for (const fileName of names.slice(0, options.maximumFiles)) {
    check();
    let summary = await options.index(fileName);
    let session: WorkshopPersistedSessionV2 | undefined;
    if (!summary) {
      const read = await readSession(fileName, options.maximumFileBytes);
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
    sessions.push(summary);
    if (files.has(summary.sessionId)) {
      files.set(summary.sessionId, undefined);
    } else {
      files.set(summary.sessionId, { summary, fileName, session });
    }
  }
  // Older sidecars keep even large indexed archives usable. Up to one listing window
  // of small unindexed envelopes shares a separate allowance within readSourceBytes.
  const bounds = PROMPT_BUDGETS.workshopTranscriptRecall;
  const listingBytes = parsedBytes + unreadableBytesCharged;
  let legacyIdentities = 0;
  for (let i = options.maximumFiles; files.size > 0 && i < names.length; i++) {
    check();
    const fileName = names[i];
    const index = await options.index(fileName);
    let id = index?.sessionId;
    if (!id) {
      if (legacyIdentities >= options.maximumFiles) {
        uncheckedOverflowFiles = names.length - i;
        break;
      }
      legacyIdentities++;
      const remaining = bounds.todoIdentityTotalBytes - (parsedBytes + unreadableBytesCharged - listingBytes);
      const ceiling = Math.min(options.maximumFileBytes, bounds.todoIdentityFileBytes, remaining);
      const read = await readFile(fileName, ceiling, legacyTodoEnvelopeId);
      if (read.kind !== 'loaded') {
        // Unexamined identities could alias any listed id, even one already cached.
        uncheckedOverflowFiles = names.length - i;
        break;
      }
      id = read.value;
    }
    if (files.has(id)) { files.set(id, undefined); }
  }
  if (uncheckedOverflowFiles) { files.clear(); }
  return {
    ...(uncheckedOverflowFiles && { uncheckedOverflowFiles }),
    sessions, truncated: names.length > options.maximumFiles, unidentifiedByBudget, unidentifiedUnreadable,
    get parsedBytes() { return parsedBytes; },
    get unreadableBytesCharged() { return unreadableBytesCharged; },
    sourceOf(id) {
      const file = files.get(id);
      return file && { fileName: file.fileName, decodedForListing: file.session !== undefined };
    },
    async read(summary) {
      const source = files.get(summary.sessionId);
      if (!source || source.summary.updatedAt !== summary.updatedAt) { return { kind: 'unreadable' }; }
      return source.session ? { kind: 'loaded', session: source.session } : readSession(source.fileName, options.maximumExactFileBytes, summary);
    }
  };
}
