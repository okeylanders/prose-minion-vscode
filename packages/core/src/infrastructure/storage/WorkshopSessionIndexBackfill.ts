/**
 * The background writer of named sessions' search indexes (ADR 2026-10-05,
 * amendment 2026-12-09 B1–B5). It rebuilds an index that is missing,
 * unreadable or stale, upgrades one that names no source, and once per
 * window verifies the digest of indexes that look fresh by size. It writes
 * only `<name>.summary.json`, through the store's own index writer, and
 * never a session file.
 *
 * - **No lock (B4).** An index names the bytes it describes, so freshness
 *   comes from that record and a re-stat before each write, never from
 *   excluding writers. A named autosave never meets this writer.
 * - **Every case ends (B3).** A session file it cannot index is terminal for
 *   its revision (name, size, modified time) and counted, never requeued
 *   until it changes. So is one whose read, stat or index write throws; a
 *   write that throws also ends the run, since a folder that refuses one
 *   index write refuses the next (PR #443 review P2-1). A run never rejects.
 * - **Pending is what the last run left** (PR #443 review P2-2). An ask
 *   schedules a run but says nothing of work; only before the first run is
 *   an ask counted as work to come. Files only terminal revisions remain for
 *   read as not pending, so the to-do page can say they couldn't be read.
 * - **Bounded (B5).** One run at a time, at most `filesPerRun` files and
 *   `bytesPerRun` bytes; a run with work left schedules the next. Stateless
 *   resume: each run lists the folder afresh.
 * - **Logs** carry counts, states and milliseconds; never a file name, which
 *   carries a title slug.
 *
 * Recall never constructs, calls or imports this module.
 */
import { createHash } from 'crypto';
import type { LogSink } from '@/platform';

export interface WorkshopSessionIndexBackfillLimits {
  readonly debounceMs: number;
  readonly pauseMs: number;
  readonly filesPerRun: number;
  readonly bytesPerRun: number;
  readonly rememberedRevisions: number;
}

export const WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS: WorkshopSessionIndexBackfillLimits = Object.freeze({
  /** Asks within this window coalesce into one run. */
  debounceMs: 2_000,
  /** Between runs while work is left. */
  pauseMs: 5_000,
  filesPerRun: 25,
  bytesPerRun: 32 * 1024 * 1024,
  /** Revisions remembered as verified or unindexable this window. */
  rememberedRevisions: 5_000
});

/** What an index is, against its session file (B2). */
export type WorkshopSessionIndexState = 'missing' | 'unreadable' | 'stale' | 'unverified' | 'fresh';

export interface WorkshopSessionIndexFile {
  readonly fileName: string;
  readonly state: WorkshopSessionIndexState;
  readonly size: number;
  readonly mtime: number;
  /** The digest a fresh index records. */
  readonly sha256?: string;
}

export type WorkshopSessionIndexRead =
  | { readonly kind: 'read'; readonly bytes: Uint8Array; readonly size: number; readonly mtime: number }
  | { readonly kind: 'gone' }
  | { readonly kind: 'unreadable' };

/** The store's side, implemented over its own reader, decoder and index writer. */
export interface WorkshopSessionIndexBackfillPort {
  /** The sessions folder this store writes now; undefined when unavailable. */
  folder(): string | undefined;
  /** Every named session file with its index's state, newest file name first. */
  files(): Promise<readonly WorkshopSessionIndexFile[]>;
  /** The whole file, or why not; never more than `maximumBytes`. */
  read(fileName: string): Promise<WorkshopSessionIndexRead>;
  stat(fileName: string): Promise<{ readonly size: number; readonly mtime: number } | undefined>;
  /** Decode `bytes` and write their index with its source; `undecodable` when they are not a session. */
  rebuild(fileName: string, bytes: Uint8Array): Promise<'written' | 'undecodable'>;
}

/** What the to-do corpus says while indexes are being built (B3). */
export interface WorkshopSessionIndexStatus {
  /** The backfill has files it can still index. */
  readonly pending: boolean;
  /** Files it could not index, at their current revision. */
  readonly unindexable: number;
}

type Timer = ReturnType<typeof setTimeout>;

export class WorkshopSessionIndexBackfill {
  private timer: Timer | undefined;
  private running: Promise<void> | undefined;
  private readonly abort = new AbortController();
  /** Revisions that could not be indexed: terminal until the file changes. */
  private readonly unindexable = new Set<string>();
  /** Revisions whose digest this window has checked. */
  private readonly verified = new Set<string>();
  private current: WorkshopSessionIndexStatus = { pending: false, unindexable: 0 };
  private ranOnce = false;
  private askedAgain = false;

  constructor(
    private readonly port: WorkshopSessionIndexBackfillPort,
    private readonly log: LogSink,
    private readonly limits: WorkshopSessionIndexBackfillLimits = WORKSHOP_SESSION_INDEX_BACKFILL_LIMITS,
    private readonly timers: { set(run: () => void, ms: number): Timer; clear(timer: Timer): void } = {
      set: (run, ms) => setTimeout(run, ms), clear: (timer) => clearTimeout(timer)
    }
  ) {}

  /** A listing met an index that needs work. Fire and forget; debounced and coalesced. */
  ask(): void {
    if (this.abort.signal.aborted) { return; }
    if (!this.ranOnce) { this.current = { ...this.current, pending: true }; }
    if (this.running) { this.askedAgain = true; return; }
    this.schedule(this.limits.debounceMs);
  }

  status(): WorkshopSessionIndexStatus {
    return this.current;
  }

  /** Stop at once and wait for the file in hand: one bounded read and one index write (B5). */
  async shutDown(): Promise<void> {
    this.abort.abort();
    if (this.timer) { this.timers.clear(this.timer); this.timer = undefined; }
    await this.running?.catch(() => undefined);
  }

  /** One run now, for tests and the scheduler. */
  runOnce(): Promise<void> {
    if (!this.running) {
      this.running = this.run().catch((error: unknown) => {
        // Unreachable by design: run() catches each port call. Never leave a rejection unhandled.
        this.log.appendLine(`[WorkshopSessionIndexBackfill] run failed: ${errorKind(error)}`);
        this.current = { ...this.current, pending: false };
      }).finally(() => {
        this.running = undefined;
        this.ranOnce = true;
        if (this.abort.signal.aborted) { return; }
        if (this.current.pending || this.askedAgain) {
          this.askedAgain = false;
          this.schedule(this.limits.pauseMs);
        }
      });
    }
    return this.running;
  }

  private schedule(ms: number): void {
    if (this.timer || this.abort.signal.aborted) { return; }
    this.timer = this.timers.set(() => {
      this.timer = undefined;
      void this.runOnce();
    }, ms);
  }

  private async run(): Promise<void> {
    const started = Date.now();
    const folder = this.port.folder();
    if (!folder) { this.current = { pending: false, unindexable: 0 }; return; }
    const holds = () => !this.abort.signal.aborted && this.port.folder() === folder;
    let files: readonly WorkshopSessionIndexFile[];
    try {
      files = await this.port.files();
    } catch (error) {
      this.log.appendLine(`[WorkshopSessionIndexBackfill] listing failed: ${errorKind(error)}`);
      this.current = { ...this.current, pending: false };
      return;
    }
    const revision = (file: { fileName: string; size: number; mtime: number }) => `${file.fileName}\u0000${file.size}\u0000${file.mtime}`;
    const needsIndex = files.filter((file) => file.state === 'missing' || file.state === 'unreadable' || file.state === 'stale');
    const work = [
      ...needsIndex,
      ...files.filter((file) => file.state === 'unverified'),
      ...files.filter((file) => file.state === 'fresh' && !this.verified.has(revision(file)))
    ].filter((file) => !this.unindexable.has(revision(file)));
    const counts = { written: 0, verified: 0, changed: 0, unindexable: 0, gone: 0, failed: 0 };
    const failures = new Set<string>();
    let writeFailed = false;
    let done = 0;
    let bytesRead = 0;
    const failed = (file: WorkshopSessionIndexFile, step: 'read' | 'stat' | 'write', error: unknown) => {
      this.remember(this.unindexable, revision(file));
      counts.failed += 1;
      failures.add(`${step}:${errorKind(error)}`);
    };
    for (const file of work) {
      if (!holds() || writeFailed) { break; }
      if (done >= this.limits.filesPerRun || bytesRead >= this.limits.bytesPerRun) { break; }
      done += 1;
      let read: WorkshopSessionIndexRead;
      try {
        read = await this.port.read(file.fileName);
      } catch (error) {
        failed(file, 'read', error);
        continue;
      }
      if (!holds()) { break; }
      if (read.kind === 'gone') { counts.gone += 1; continue; }
      if (read.kind === 'unreadable') { this.remember(this.unindexable, revision(file)); counts.unindexable += 1; continue; }
      bytesRead += read.bytes.byteLength;
      const read_ = { fileName: file.fileName, size: read.size, mtime: read.mtime };
      if (file.state === 'fresh' && file.sha256 === createHash('sha256').update(read.bytes).digest('hex')) {
        this.remember(this.verified, revision(read_));
        counts.verified += 1;
        continue;
      }
      // A save or a sync that landed during the read: write nothing now; the next run sees its bytes (B4).
      let now: { readonly size: number; readonly mtime: number } | undefined;
      try {
        now = await this.port.stat(file.fileName);
      } catch (error) {
        failed(file, 'stat', error);
        continue;
      }
      if (!holds()) { break; }
      if (!now || now.size !== read.size || now.mtime !== read.mtime) { counts.changed += 1; continue; }
      let rebuilt: 'written' | 'undecodable';
      try {
        rebuilt = await this.port.rebuild(file.fileName, read.bytes);
      } catch (error) {
        failed(file, 'write', error);
        writeFailed = true;
        continue;
      }
      if (rebuilt === 'undecodable') {
        this.remember(this.unindexable, revision(file));
        counts.unindexable += 1;
        continue;
      }
      this.remember(this.verified, revision(read_));
      counts.written += 1;
    }
    const left = work.length - done + counts.changed;
    // Counted against the listing this run read: a file that changed since is not counted until it fails again.
    const unindexable = files.filter((file) => this.unindexable.has(revision(file))).length;
    // A refused write ends the run with nothing pending: the next ask tries the next file once.
    this.current = { pending: holds() && !writeFailed && left > 0, unindexable };
    this.log.appendLine(
      `[WorkshopSessionIndexBackfill] run files=${files.length} needed=${needsIndex.length} handled=${done} ` +
      `written=${counts.written} verified=${counts.verified} changed=${counts.changed} unindexable=${counts.unindexable} ` +
      `gone=${counts.gone} failed=${counts.failed}${failures.size ? ` failures=${[...failures].join(',')}` : ''} bytes=${bytesRead} left=${Math.max(0, left)} stopped=${holds() ? 'no' : 'yes'} durationMs=${Date.now() - started}`
    );
  }

  private remember(set: Set<string>, key: string): void {
    if (set.size >= this.limits.rememberedRevisions) {
      const oldest = set.values().next().value;
      if (oldest !== undefined) { set.delete(oldest); }
    }
    set.add(key);
  }
}

/** A thrown value's closed kind: its system code or its name, never its message (which can name a path). */
function errorKind(error: unknown): string {
  if (!(error instanceof Error)) { return 'error'; }
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,30}$/.test(code)) { return code; }
  return /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'error';
}
