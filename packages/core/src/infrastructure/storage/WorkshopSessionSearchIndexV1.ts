/**
 * Compact, schema-versioned browser index for Workshop session snapshots.
 *
 * The full session remains authoritative. This codec owns only the bounded
 * read model used to list and identify saved rooms without parsing transcripts.
 */

import { createHash } from 'crypto';
import {
  WorkshopPersistedSessionV2,
  WorkshopPersistedSummaryV1
} from '@/application/services/workshop/WorkshopPersistedSession';
import {
  WorkshopPersonaId,
  WorkshopSessionScope,
  isWorkshopSessionScope,
  type WorkshopSessionChanges,
  type WorkshopSessionDescription
} from '@messages';
import { parseWorkshopSessionDescription } from '@/application/services/workshop/session/WorkshopSessionDescription';
import { WORKSHOP_SESSION_CHANGES_FILE_NAMES, workshopSessionChanges } from '@shared/utils/workshopSessionChanges';
import { isWorkshopPersonaId } from '@shared/constants/workshopPersonas';
import {
  assertTimezone,
  exactKeys,
  isNonNegativeInteger,
  isRecord,
  isTimestamp,
  normalizeTimestamp
} from '@/application/services/workshop/persistedValidation';

export interface WorkshopStoredSessionSummary {
  /** Durable envelope identity; safe to send back in typed IPC. Never a path. */
  sessionId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  savedAt?: string;
  startedAt: string;
  timezone: string;
  hostPersonaId: WorkshopPersistedSessionV2['summary']['hostPersonaId'];
  participantPersonaIds: WorkshopPersistedSessionV2['summary']['participantPersonaIds'];
  turnCount: number;
  excerptWordCount: number;
  /** The session's scope (Sprint 13A); absent on rows written before it existed. */
  scope?: WorkshopPersistedSummaryV1['scope'];
  excerptLabel?: string;
  excerptIdentity?: string;
  preview?: string;
  /** The session's topics with their provenance (ADR 2026-12-04 D4); absent on rows from an index written before it. */
  description?: WorkshopSessionDescription;
  /** Changes performed, derived at the write (D3); absent on rows from an index written before it. */
  changes?: WorkshopSessionChanges;
  /** A browser search found this row by its topics, not its title or labels (D5). Never stored. */
  matchedIn?: 'summary';
  /** Storage identity for diagnostic display only; never an absolute path. */
  fileName: string;
  /** A lock beside the file (ADR 2026-11-19 D6e): the row reads busy or recovery-required. */
  lock?: 'busy' | 'recovery-required';
}

export interface WorkshopSessionSearchIndexV1 {
  schemaVersion: 1;
  fileName: string;
  sessionId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  savedAt?: string;
  startedAt: string;
  timezone: string;
  summary: WorkshopPersistedSummaryV1;
  /** Optional (D4): an index written before these keys reads as a row with neither; the next write rebuilds it. */
  description?: WorkshopSessionDescription;
  changes?: WorkshopSessionChanges;
  /**
   * The session file's byte length and SHA-256 when this index was built
   * (ADR 2026-10-05, amendment 2026-12-09 B2). Optional and forward-only: an
   * index without it reads as unverified; one whose length or digest no
   * longer matches its file is stale, read as no index.
   */
  source?: WorkshopSessionSearchIndexSource;
}

export interface WorkshopSessionSearchIndexSource {
  readonly bytes: number;
  readonly sha256: string;
}

/** The record an index keeps of the bytes it was built from. */
export function workshopSessionSearchIndexSource(bytes: Uint8Array): WorkshopSessionSearchIndexSource {
  return { bytes: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export function workshopStoredSessionSummary(
  session: WorkshopPersistedSessionV2,
  fileName: string
): WorkshopStoredSessionSummary {
  return workshopStoredSummaryFromSearchIndex(buildWorkshopSessionSearchIndexV1(session, fileName));
}

export function buildWorkshopSessionSearchIndexV1(
  session: WorkshopPersistedSessionV2,
  fileName: string,
  source?: WorkshopSessionSearchIndexSource
): WorkshopSessionSearchIndexV1 {
  return {
    schemaVersion: 1,
    fileName,
    sessionId: session.sessionId,
    title: session.title,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    ...(session.savedAt ? { savedAt: session.savedAt } : {}),
    startedAt: session.temporal.startedAt,
    timezone: session.temporal.timezone,
    summary: {
      hostPersonaId: session.summary.hostPersonaId,
      participantPersonaIds: [...session.summary.participantPersonaIds],
      turnCount: session.summary.turnCount,
      excerptWordCount: session.summary.excerptWordCount,
      ...(session.summary.scope !== undefined ? { scope: session.summary.scope } : {}),
      ...(session.summary.excerptLabel ? { excerptLabel: session.summary.excerptLabel } : {}),
      ...(session.summary.excerptIdentity ? { excerptIdentity: session.summary.excerptIdentity } : {}),
      ...(session.summary.preview ? { preview: session.summary.preview } : {})
    },
    ...(session.description ? { description: session.description } : {}),
    changes: workshopSessionChanges({
      turns: session.workshop.turns,
      todos: session.workshop.todos,
      startedAt: Date.parse(session.temporal.startedAt)
    }),
    ...(source ? { source: { bytes: source.bytes, sha256: source.sha256 } } : {})
  };
}

export function workshopStoredSummaryFromSearchIndex(
  searchIndex: WorkshopSessionSearchIndexV1
): WorkshopStoredSessionSummary {
  return {
    sessionId: searchIndex.sessionId,
    title: searchIndex.title,
    createdAt: searchIndex.createdAt,
    updatedAt: searchIndex.updatedAt,
    ...(searchIndex.savedAt ? { savedAt: searchIndex.savedAt } : {}),
    startedAt: searchIndex.startedAt,
    timezone: searchIndex.timezone,
    hostPersonaId: searchIndex.summary.hostPersonaId,
    participantPersonaIds: [...searchIndex.summary.participantPersonaIds],
    turnCount: searchIndex.summary.turnCount,
    excerptWordCount: searchIndex.summary.excerptWordCount,
    ...(searchIndex.summary.scope !== undefined ? { scope: searchIndex.summary.scope } : {}),
    ...(searchIndex.summary.excerptLabel ? { excerptLabel: searchIndex.summary.excerptLabel } : {}),
    ...(searchIndex.summary.excerptIdentity ? { excerptIdentity: searchIndex.summary.excerptIdentity } : {}),
    ...(searchIndex.summary.preview ? { preview: searchIndex.summary.preview } : {}),
    ...(searchIndex.description ? { description: searchIndex.description } : {}),
    ...(searchIndex.changes ? { changes: searchIndex.changes } : {}),
    fileName: searchIndex.fileName
  };
}

export function workshopSessionSearchIndexFileName(fullFileName: string): string {
  if (fullFileName === 'current.json') {
    return 'current.summary.json';
  }
  return `${fullFileName.slice(0, -'.json'.length)}.summary.json`;
}

export function parseWorkshopSessionSearchIndexV1(
  value: unknown,
  expectedFileName: string
): WorkshopSessionSearchIndexV1 {
  if (!isRecord(value)) {
    throw new Error('Workshop session search index must contain a JSON object.');
  }
  exactKeys(
    value,
    'Workshop session search index',
    [
      'schemaVersion',
      'fileName',
      'sessionId',
      'title',
      'createdAt',
      'updatedAt',
      'startedAt',
      'timezone',
      'summary'
    ],
    ['savedAt', 'description', 'changes', 'source']
  );
  if (value.schemaVersion !== 1) {
    throw new Error(
      `Unsupported Workshop session search-index schema: ${String(value.schemaVersion)}`
    );
  }
  if (value.fileName !== expectedFileName) {
    throw new Error('Workshop session search index belongs to a different snapshot.');
  }
  for (const key of ['sessionId', 'title', 'createdAt', 'updatedAt', 'startedAt', 'timezone'] as const) {
    if (typeof value[key] !== 'string' || value[key].trim().length === 0) {
      throw new Error(`Workshop session search index has an invalid ${key}.`);
    }
  }
  for (const key of ['createdAt', 'updatedAt', 'startedAt'] as const) {
    if (!isTimestamp(value[key])) {
      throw new Error(`Workshop session search index has an invalid ${key}.`);
    }
  }
  if (value.savedAt !== undefined && !isTimestamp(value.savedAt)) {
    throw new Error('Workshop session search index has an invalid savedAt.');
  }
  const sessionId = value.sessionId as string;
  const title = value.title as string;
  const createdAt = value.createdAt as string;
  const updatedAt = value.updatedAt as string;
  const startedAt = value.startedAt as string;
  const timezone = value.timezone as string;
  const savedAt = value.savedAt as string | undefined;
  assertTimezone(timezone);
  const summary = parseWorkshopSessionSearchIndexSummary(value.summary);
  return {
    schemaVersion: 1,
    fileName: expectedFileName,
    sessionId,
    title,
    createdAt: normalizeTimestamp(createdAt),
    updatedAt: normalizeTimestamp(updatedAt),
    ...(savedAt !== undefined ? { savedAt: normalizeTimestamp(savedAt) } : {}),
    startedAt: normalizeTimestamp(startedAt),
    timezone,
    summary,
    ...(value.description !== undefined ? { description: parseWorkshopSessionDescription(value.description) } : {}),
    ...(value.changes !== undefined ? { changes: parseWorkshopSessionChanges(value.changes) } : {}),
    ...(value.source !== undefined ? { source: parseWorkshopSessionSearchIndexSource(value.source) } : {})
  };
}

function parseWorkshopSessionSearchIndexSource(value: unknown): WorkshopSessionSearchIndexSource {
  if (!isRecord(value)) {
    throw new Error('Workshop session search index has an invalid source.');
  }
  exactKeys(value, 'Workshop session search index source', ['bytes', 'sha256'], []);
  if (!isNonNegativeInteger(value.bytes) || typeof value.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sha256)) {
    throw new Error('Workshop session search index has an invalid source.');
  }
  return { bytes: value.bytes, sha256: value.sha256 };
}

const INDEX_CHANGES = 'Workshop session search index changes';

function counts<K extends string>(value: unknown, label: string, keys: readonly K[]): Record<K, number> {
  if (!isRecord(value)) {
    throw new Error(`${INDEX_CHANGES} have invalid ${label}.`);
  }
  exactKeys(value, `${INDEX_CHANGES} ${label}`, keys, []);
  const read = {} as Record<K, number>;
  for (const key of keys) {
    if (!isNonNegativeInteger(value[key])) {
      throw new Error(`${INDEX_CHANGES} have an invalid ${label} ${key}.`);
    }
    read[key] = value[key] as number;
  }
  return read;
}

function parseWorkshopSessionChanges(value: unknown): WorkshopSessionChanges {
  if (!isRecord(value)) {
    throw new Error(`${INDEX_CHANGES} must be an object.`);
  }
  exactKeys(value, INDEX_CHANGES, ['fileEdits', 'todos', 'memory', 'searches'], []);
  const fileEdits = value.fileEdits;
  if (!isRecord(fileEdits)) {
    throw new Error(`${INDEX_CHANGES} have invalid file edits.`);
  }
  exactKeys(fileEdits, `${INDEX_CHANGES} file edits`, ['count', 'files', 'moreFiles'], []);
  if (!isNonNegativeInteger(fileEdits.count) || !isNonNegativeInteger(fileEdits.moreFiles)
    || !Array.isArray(fileEdits.files) || fileEdits.files.length > WORKSHOP_SESSION_CHANGES_FILE_NAMES
    || fileEdits.files.some((file) => typeof file !== 'string' || file.length === 0)) {
    throw new Error(`${INDEX_CHANGES} have invalid file edits.`);
  }
  return {
    fileEdits: { count: fileEdits.count, files: [...fileEdits.files] as string[], moreFiles: fileEdits.moreFiles },
    todos: counts(value.todos, 'to-dos', ['added', 'completed', 'dismissed'] as const),
    memory: counts(value.memory, 'memory', ['saved', 'updated'] as const),
    searches: counts(value.searches, 'searches', ['passage', 'category'] as const)
  };
}

function parseWorkshopSessionSearchIndexSummary(value: unknown): WorkshopPersistedSummaryV1 {
  if (!isRecord(value)) {
    throw new Error('Workshop session search index has an invalid summary.');
  }
  exactKeys(
    value,
    'Workshop session search index summary',
    ['hostPersonaId', 'participantPersonaIds', 'turnCount', 'excerptWordCount'],
    ['scope', 'excerptLabel', 'excerptIdentity', 'preview']
  );
  if (!isWorkshopPersonaId(value.hostPersonaId)) {
    throw new Error('Workshop session search index has an invalid host persona.');
  }
  if (!Array.isArray(value.participantPersonaIds) || value.participantPersonaIds.some(
    (personaId) => !isWorkshopPersonaId(personaId)
  )) {
    throw new Error('Workshop session search index has invalid participant personas.');
  }
  if (!isNonNegativeInteger(value.turnCount) || !isNonNegativeInteger(value.excerptWordCount)) {
    throw new Error('Workshop session search index has invalid counts.');
  }
  if (value.scope !== undefined && !isWorkshopSessionScope(value.scope)) {
    throw new Error('Workshop session search index has an invalid scope.');
  }
  for (const key of ['excerptLabel', 'excerptIdentity', 'preview'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'string') {
      throw new Error(`Workshop session search index has an invalid ${key}.`);
    }
  }
  return {
    hostPersonaId: value.hostPersonaId as WorkshopPersonaId,
    participantPersonaIds: [...value.participantPersonaIds] as WorkshopPersonaId[],
    turnCount: value.turnCount,
    excerptWordCount: value.excerptWordCount,
    ...(value.scope !== undefined ? { scope: value.scope as WorkshopSessionScope } : {}),
    ...(typeof value.excerptLabel === 'string' ? { excerptLabel: value.excerptLabel } : {}),
    ...(typeof value.excerptIdentity === 'string' ? { excerptIdentity: value.excerptIdentity } : {}),
    ...(typeof value.preview === 'string' ? { preview: value.preview } : {})
  };
}
