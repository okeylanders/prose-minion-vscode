/** Per-run admission, backoff and terminal accounting for the planned reads (ADR 2026-11-20). */
import type { TokenUsage } from '@messages';
import type { PassageSearchUnsearchedReason, PassageSearchUnsearchedReasons } from '@shared/types/messages/passageSearch';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ExecutionResult } from '@orchestration/AgentRunContracts';
import { AgentRunUnavailableError, type AgentRunEngine } from '@orchestration/AgentRunEngine';
import { classifyPassageSearchCallFailure } from '@services/search/passage/PassageSearchCallFailures';
import type { PassageSearchChunkOutcome, PassageSearchPlan, PassageSearchResult, PassageSearchResultFile } from '@services/search/passage/PassageSearchContracts';
import type { PassageSearchMerged } from '@services/search/passage/PassageSearchInstances';
import { PassageSearchReplyError } from '@services/search/passage/PassageSearchReplyCodec';

type RetryKind = 'rate-limited' | 'provider-unavailable' | 'reply';

interface FailedRead {
  reason: PassageSearchUnsearchedReason;
  fault: string;
  retry?: RetryKind;
  retryAfterSeconds?: number;
}

type Attempt = { outcome: 'answered'; cut: boolean } | { outcome: 'failed'; failure: FailedRead }
  | { outcome: 'cancelled' | 'tooLarge' | 'unsent'; reason: PassageSearchUnsearchedReason };

function providerFailure(error: unknown): FailedRead {
  if (error instanceof AgentRunUnavailableError) {
    if (error.reason === 'rate-limited' || error.reason === 'provider-unavailable') {
      return { reason: error.reason, fault: error.reason, retry: error.reason, retryAfterSeconds: error.retryAfterSeconds };
    }
    return { reason: 'provider-error', fault: error.reason };
  }
  return { reason: 'provider-error', fault: 'provider-error' };
}

export class PassageSearchReadRun {
  readonly reads: PassageSearchChunkOutcome[] = [];
  readonly usages: Array<TokenUsage | undefined> = [];
  readonly waits = new Map<RetryKind, number>();
  readonly faults = new Map<string, number>();
  retries = 0;
  keyChanged = false;
  providerFailed = false;
  limitReached = false;
  private failureStreak = 0;
  private throttled = false;
  private notBefore = 0;
  private inFlight = 0;
  private readonly waiting = new Set<() => void>();
  private readonly retired?: AbortSignal;

  constructor(private readonly engine: AgentRunEngine | undefined, private readonly signal?: AbortSignal) {
    this.retired = engine?.providerDetached;
  }

  providerRetired(): boolean {
    return !this.engine?.isProviderAvailable() || this.retired?.aborted === true;
  }

  async read(index: number, dispatch: (engine: AgentRunEngine) => Promise<ExecutionResult>, accept: (result: ExecutionResult) => boolean): Promise<void> {
    const bounds = PROMPT_BUDGETS.passageSearch;
    let nextAttempt = 0;
    let attempts = 0;
    let retriedReply = false;
    // Every pass rechecks admission in the same turn as dispatch, including after any wakeup.
    for (;;) {
      this.keyChanged ||= this.providerRetired();
      if (!this.engine || this.keyChanged || this.signal?.aborted || this.providerFailed || this.limitReached || this.notBefore === Infinity) {
        let reason: PassageSearchUnsearchedReason = 'not-sent';
        if (!this.keyChanged && this.signal?.aborted) {
          reason = 'stopped';
        } else if (!this.keyChanged && this.notBefore === Infinity) {
          reason = 'rate-limited';
        }
        this.reads[index] = { outcome: 'unsent', reason, admitted: attempts > 0, cut: false };
        return;
      }
      const delay = Math.max(this.notBefore, nextAttempt) - Date.now();
      if (delay > 0 || (this.throttled && this.inFlight > 0)) {
        await this.wait(delay > 0 ? delay : undefined);
        continue;
      }
      this.inFlight += 1;
      let result: Attempt;
      try {
        result = await this.attempt(this.engine, dispatch, accept);
      } finally {
        this.inFlight -= 1;
        this.waiting.forEach(wake => wake());
      }
      if (result.outcome !== 'tooLarge' && result.outcome !== 'unsent') {
        if (attempts > 0) {
          this.retries += 1;
        }
        attempts += 1;
      }
      if (result.outcome !== 'failed') {
        if (result.outcome === 'answered') {
          this.failureStreak = 0;
        }
        this.reads[index] = { ...result, cut: result.outcome === 'answered' && result.cut, admitted: attempts > 0 };
        return;
      }

      const { failure } = result;
      const retryAt = this.retryAt(failure, attempts, retriedReply);
      if (retryAt !== undefined) {
        nextAttempt = retryAt;
        retriedReply ||= failure.retry === 'reply';
        continue;
      }

      this.faults.set(failure.fault, (this.faults.get(failure.fault) ?? 0) + 1);
      if (failure.reason !== 'unreadable-reply') {
        this.failureStreak += 1;
        this.providerFailed ||= this.failureStreak >= bounds.failureStreak;
      }
      this.reads[index] = { outcome: 'failed', reason: failure.reason, admitted: true, cut: false };
      return;
    }
  }

  /** Once the reads settle, the priced inline pass also observes the provider's deadline. */
  async waitForOrganizing(): Promise<boolean> {
    if (this.notBefore === Infinity) {
      return false;
    }
    const delay = this.notBefore - Date.now();
    if (delay > 0 && !this.signal?.aborted && !this.providerRetired()) {
      await this.wait(delay);
    }
    return true;
  }

  private retryAt(failure: FailedRead, attempts: number, retriedReply: boolean): number | undefined {
    const kind = failure.retry;
    if (!kind) {
      return undefined;
    }
    const bounds = PROMPT_BUDGETS.passageSearch;
    // An explicit Retry-After is a minimum. A delay beyond our ceiling cannot be honored.
    const delay = failure.retryAfterSeconds !== undefined
      ? Math.max(0, failure.retryAfterSeconds * 1000)
      : Math.min(bounds.retryMaxWaitMs, bounds.retryBaseMs * 2 ** (attempts - 1) * (0.75 + Math.random() / 2));
    const deadline = delay > bounds.retryMaxWaitMs ? Infinity : Date.now() + delay;
    if (kind === 'rate-limited') {
      this.throttled = true;
      this.notBefore = Math.max(this.notBefore, deadline);
    }
    if (deadline === Infinity || attempts > bounds.retryAttempts || (kind === 'reply' && retriedReply)) {
      return undefined;
    }
    this.waits.set(kind, (this.waits.get(kind) ?? 0) + 1);
    return deadline;
  }

  /** A wakeup only asks a waiter to reconsider. The clock, all active calls and both stop conditions are checked again. */
  private wait(delay?: number): Promise<void> {
    return new Promise(resolve => {
      const wake = (): void => {
        clearTimeout(timer);
        this.waiting.delete(wake);
        this.signal?.removeEventListener('abort', wake);
        this.retired?.removeEventListener('abort', wake);
        resolve();
      };
      const timer = delay === undefined ? undefined : setTimeout(wake, Math.ceil(delay));
      this.waiting.add(wake);
      this.signal?.addEventListener('abort', wake, { once: true });
      this.retired?.addEventListener('abort', wake, { once: true });
    });
  }

  private async attempt(engine: AgentRunEngine, dispatch: (engine: AgentRunEngine) => Promise<ExecutionResult>, accept: (result: ExecutionResult) => boolean): Promise<Attempt> {
    let result: ExecutionResult;
    try {
      result = await dispatch(engine);
    } catch (error) {
      const failure = classifyPassageSearchCallFailure(error, this.signal?.aborted === true);
      if (failure === 'key-changed') {
        this.keyChanged = true;
        return { outcome: 'unsent', reason: 'not-sent' };
      }
      if (failure === 'too-large') {
        return { outcome: 'tooLarge', reason: 'too-large' };
      }
      this.usages.push(undefined);
      if (failure === 'stopped-in-flight') {
        return { outcome: 'cancelled', reason: 'stopped' };
      }
      return { outcome: 'failed', failure: providerFailure(error) };
    }
    this.usages.push(result.usage);
    if (result.cancelled) {
      return { outcome: 'cancelled', reason: 'stopped' };
    }
    try {
      return { outcome: 'answered', cut: accept(result) };
    } catch (error) {
      if (!(error instanceof PassageSearchReplyError)) {
        throw error;
      }
      return { outcome: 'failed', failure: {
        reason: 'unreadable-reply', fault: error.fault, ...(error.fault === 'too-long' ? {} : { retry: 'reply' })
      } };
    }
  }
}

export function passageSearchReadCounts(reads: readonly PassageSearchChunkOutcome[], dispatched: number): PassageSearchResult['calls'] {
  const calls = {
    planned: reads.length, answered: 0, failed: 0, cancelled: 0, unsent: 0, tooLarge: 0, cut: 0,
    dispatched
  };
  for (const read of reads) {
    calls[read.outcome] += 1;
    if (read.cut) {
      calls.cut += 1;
    }
  }
  return calls;
}

export function passageSearchReadCoverage(plan: PassageSearchPlan, files: PassageSearchMerged['files'], reads: readonly PassageSearchChunkOutcome[]): PassageSearchResultFile[] {
  const byFile = files.map(() => ({ planned: 0, admitted: 0, answered: 0, reasons: {} as PassageSearchUnsearchedReasons }));
  reads.forEach((read, index) => {
    const file = byFile[plan.chunks[index].file];
    file.planned += 1;
    if (read.admitted) {
      file.admitted += 1;
    }
    if (read.outcome === 'answered') {
      file.answered += 1;
    }
    if (read.reason) {
      file.reasons[read.reason] = (file.reasons[read.reason] ?? 0) + 1;
    }
  });
  return files.map((file, index) => {
    const { reasons, ...chunks } = byFile[index];
    const searched = chunks.answered >= chunks.planned ? 'full' : chunks.answered > 0 ? 'partial' : 'none';
    return { ...file, chunks, searched, ...(searched === 'full' ? {} : { reasons }) };
  });
}
