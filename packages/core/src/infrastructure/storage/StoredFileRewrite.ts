/**
 * A stored file rewritten in place under a claim: the commit half of a
 * rewrite, shared by every store that rewrites a file another window may
 * also touch (extracted from `LightboxBoardRewrite` for Workshop Project
 * Memory Slice 1; the rules are Lightbox Slice 5A.1's and PR #164's). The
 * caller reads and checks the file and builds the bytes that replace it;
 * this stages, claims and commits them.
 *
 * - **Staged inside the claim's staging directory** (ADR 2026-11-04,
 *   addendum of 2026-12-04), `.<name>.staging-<claim id>/`, under a fresh
 *   hidden name, `.<name>.tmp-<staging id>` (PR #163 F-03), so another
 *   window's store never writes over it. Every recovery of the claim clears
 *   that directory before it moves the claim (`StoredFileClaims`), so a
 *   writer stalled past the lease whose claim was recovered has nothing
 *   left to publish: a rename resolves its source when it runs. A caller
 *   that fences by a lock of its own stages inside it instead
 *   (`stagingPath`, the pinned list: PR #204 F-01).
 * - **Claimed, then committed.** The saved file is renamed, never over
 *   anything, to a hidden name private to this write (`StoredFileClaims`).
 *   A file another writer deleted first cannot be claimed, so a rewrite
 *   never brings a deleted file back. The claimed bytes must be the bytes
 *   that were read, or the claim is put back and the caller reads again
 *   (`again`). The claim must still be this write's (one held past the
 *   lease may have been put back by another window: `lost`), then the
 *   commit point runs, the staged file takes the saved name, never over
 *   anything, and the staging and the claim are dropped.
 * - **Lost, never landed.** A claim taken back while the write waited, at
 *   the claim check or at a publish whose staged bytes are gone, is `lost`:
 *   nothing was written, and `changed` says whether the saved file still
 *   holds the bytes that were read.
 * - **Released, never lost.** A claim given back without a commit returns
 *   to its saved name, or, should a new file have taken that name
 *   meanwhile, to the caller's fallback name. Its staging goes first.
 * - **Logs** carry the caller's label for the file (its id) and reasons,
 *   with errors as the claims' `formatError` gives them, never the
 *   writer's text.
 */

import * as path from 'node:path';
import type { FileSystem, LogSink } from '@/platform';
import {
  deleteStoredFileQuietly,
  storedFileExists,
  type StoredFileClaimState,
  type StoredFileClaims
} from '@/infrastructure/storage/StoredFileClaims';

export interface StoredFileRewritePorts {
  readonly fileSystem: FileSystem;
  readonly claims: StoredFileClaims;
  readonly log: LogSink;
  readonly logPrefix: string;
  /** What the store keeps, for a log line ("board", "memory"). */
  readonly noun: string;
  readonly mintStagingId: () => string;
}

export interface StoredFileRewriteCommit {
  readonly filePath: string;
  /**
   * Where the new bytes are staged; inside the claim's staging directory by
   * default, which every recovery of the claim clears first. A store that
   * fences a stale writer by a lock of its own stages inside the lock, so a
   * takeover removes the source of the rename that commits (PR #204 F-01).
   */
  readonly stagingPath?: string;
  /** The file's id, for logs. */
  readonly label: string;
  /** The bytes the caller read and checked. */
  readonly read: Uint8Array;
  /** The bytes that replace them. */
  readonly written: Uint8Array;
  /**
   * Asked once the claim is confirmed, before the commit point: a check that
   * needs a read (a store's lock still being its own). `false` releases the
   * claim and withdraws, as `beforeCommit` does.
   */
  readonly confirm?: () => Promise<boolean>;
  /** The commit point: synchronous, immediately before the staged file takes the saved name. `false` withdraws. */
  readonly beforeCommit?: () => boolean;
  /** Called synchronously once the rewrite stands, before the claim is dropped. */
  readonly onCommitted: () => void;
  /** Where a released claim goes when a new file took its saved name meanwhile. */
  readonly fallbackPath: () => Promise<string>;
}

export type StoredFileRewriteOutcome =
  | { kind: 'committed' }
  /** The file changed or moved under the rewrite: read it again. */
  | { kind: 'again' }
  /** The file could not be claimed; what it is once its claims are settled. */
  | { kind: 'gone'; state: StoredFileClaimState }
  /**
   * The claim was taken back while the write waited (held past the lease,
   * and recovered by another window), and the staged bytes with it: nothing
   * was written. `changed` when the saved file no longer holds the bytes
   * that were read (deleted, held, or rewritten since).
   */
  | { kind: 'lost'; changed: boolean }
  | { kind: 'withdrawn' }
  | { kind: 'failed' };

/** Stage `commit.written`, claim the file, and commit the rewrite. Run inside the store's queue. */
export async function commitStoredFileRewrite(
  ports: StoredFileRewritePorts,
  commit: StoredFileRewriteCommit
): Promise<StoredFileRewriteOutcome> {
  const { fileSystem, claims, log, logPrefix } = ports;
  const { filePath, label } = commit;
  // The staging id, then the claim id: the order every store has always minted them in.
  const staging = stagingOf(ports, commit);
  const claimId = ports.mintStagingId();
  const stagingDirectory = staging.inClaim ? claims.stagingDirectoryOf(filePath, claimId) : undefined;
  const temporaryPath = stagingDirectory ? path.join(stagingDirectory, staging.name) : staging.name;
  const dropStaging = () => stagingDirectory
    ? deleteStoredDirectoryQuietly(fileSystem, stagingDirectory)
    : deleteStoredFileQuietly(fileSystem, temporaryPath);
  try {
    await fileSystem.writeFile(temporaryPath, commit.written);
  } catch (error) {
    log.appendLine(`${logPrefix} Could not stage a rewrite of ${label}: ${claims.formatError(error)}`);
    await dropStaging();
    return { kind: 'failed' };
  }
  // The claim: atomic, and never over anything. A file deleted since the read cannot be claimed, so it stays deleted.
  const claimPath = await claims.take(filePath, claimId);
  if (!claimPath) {
    await dropStaging();
    return { kind: 'gone', state: await claims.settle(filePath) };
  }
  // Read within the claims' bound, when they set one (PR #204 F-04): bytes over it never match.
  const claimed = await claims.readBytes(claimPath);
  // Another writer rewrote it between the read and the claim: put it back, and read it again.
  if (!claimed || !sameBytes(claimed, commit.read)) {
    await release(ports, claimPath, commit, dropStaging);
    return { kind: 'again' };
  }
  // Still this write's claim: one held past the lease may have been put back by another window, and is not written over.
  if (!(await storedFileExists(fileSystem, claimPath))) {
    await dropStaging();
    return lost(ports, commit);
  }
  if (commit.confirm && !(await commit.confirm())) {
    await release(ports, claimPath, commit, dropStaging);
    return { kind: 'withdrawn' };
  }
  // The commit point: nothing is awaited between it and the rename that commits.
  if (commit.beforeCommit && !commit.beforeCommit()) {
    await release(ports, claimPath, commit, dropStaging);
    return { kind: 'withdrawn' };
  }
  try {
    await fileSystem.rename(temporaryPath, filePath, { overwrite: false });
  } catch (error) {
    // Staged bytes gone: a recovery took the claim back while the write waited, and cleared its staging first (the fence).
    const fenced = !(await storedFileExists(fileSystem, temporaryPath));
    if (!fenced) {
      log.appendLine(`${logPrefix} Could not rewrite ${label}; it is left as it was: ${claims.formatError(error)}`);
    }
    await release(ports, claimPath, commit, dropStaging);
    return fenced ? lost(ports, commit) : { kind: 'failed' };
  }
  commit.onCommitted();
  // Should either fail, the claim is a leftover beside the rewritten file: removed once abandoned, or by a delete, never put back.
  await dropStaging();
  await deleteStoredFileQuietly(fileSystem, claimPath);
  log.appendLine(`${logPrefix} Rewrote ${label} in place.`);
  return { kind: 'committed' };
}

/** Where a write stages: the caller's path, or a fresh name inside the claim's staging directory. */
function stagingOf(ports: StoredFileRewritePorts, commit: StoredFileRewriteCommit): { inClaim: boolean; name: string } {
  return commit.stagingPath !== undefined
    ? { inClaim: false, name: commit.stagingPath }
    : { inClaim: true, name: `.${path.basename(commit.filePath)}.tmp-${ports.mintStagingId()}` };
}

/** The claim was taken back while the write waited: nothing was written; whether the saved file still holds the bytes read. */
async function lost(ports: StoredFileRewritePorts, commit: StoredFileRewriteCommit): Promise<StoredFileRewriteOutcome> {
  ports.log.appendLine(`${ports.logPrefix} ${commit.label} was not rewritten: its claim was taken back while the rewrite waited.`);
  const standing = await ports.claims.readBytes(commit.filePath);
  return { kind: 'lost', changed: !standing || !sameBytes(standing, commit.read) };
}

/**
 * Give the claim back without committing: the staged bytes are dropped
 * first, then the claimed file returns to its saved name (or, should a new
 * file have taken that name meanwhile, the fallback).
 */
async function release(
  ports: StoredFileRewritePorts,
  claimPath: string,
  commit: StoredFileRewriteCommit,
  dropStaging: () => Promise<boolean>
): Promise<void> {
  const { fileSystem } = ports;
  await dropStaging();
  for (const destination of [async () => commit.filePath, commit.fallbackPath]) {
    try {
      await fileSystem.rename(claimPath, await destination(), { overwrite: false });
      return;
    } catch {
      // Taken, or the claim is gone: try the next.
    }
  }
  // A claim another window already put back (held past the lease) is not this write's to report.
  if (await storedFileExists(fileSystem, claimPath)) {
    ports.log.appendLine(`${ports.logPrefix} A claimed ${ports.noun} could not be put back; it is kept as ${ports.claims.logName(path.basename(claimPath))}.`);
  }
}

/** Best effort, for a write's own staging directory: whether it was there to delete. */
async function deleteStoredDirectoryQuietly(fileSystem: FileSystem, directoryPath: string): Promise<boolean> {
  try {
    await fileSystem.delete(directoryPath, { recursive: true });
    return true;
  } catch {
    // Never made, already emptied by the publish, or cleared by a recovery.
    return false;
  }
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}
