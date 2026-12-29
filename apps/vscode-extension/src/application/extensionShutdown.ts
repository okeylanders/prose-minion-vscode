/**
 * Deactivation: what the extension quiesces, then waits for, before VS Code
 * may end the extension host. `deactivate` hands its parts here, so the
 * order is tested over real handlers and a real store (PR #183 F-03).
 *
 * 1. Each tab's producers stop first. Disposing the Workshop's panel aborts
 *    or abandons its in-flight run, so the session coordinator's active-run
 *    guard cannot defer an earlier committed dirty revision past shutdown.
 *    Disposing the Lightbox's panel stops the runs its tab started, and each
 *    that landed readings queues its board's save then (ADR 2026-10-19 D12
 *    addendum). The Lightbox's `shutDown` also ends its source requests at
 *    once, so a source still being read or measured adopts nothing and
 *    starts no save after the wait (the re-review). A tab's own close keeps
 *    them: only deactivation ends them.
 * 2. Then what both owe is awaited, in the promise `deactivate` returns:
 *    VS Code awaits it, but disposes the context's subscriptions without
 *    awaiting them, so an async dispose would not hold the host. The
 *    Lightbox's drain is awaited even when the Workshop's flush fails.
 *    Project memory's owed writes (a save, an edit, a Forget the writer
 *    started; ADR 2026-11-04 D10) are drained beside the Lightbox's, and
 *    awaited whatever the flush does. So are pinned context's (the list's
 *    store; ADR 2026-11-04 D5), the same way, and the session index
 *    backfill's file in hand (ADR 2026-10-05 amendment 2026-12-09 B5). The
 *    backfill takes no lock, so it never holds up the flush; its `shutDown`
 *    aborts at once and only waits for one bounded read and index write.
 *
 * This module never imports `vscode`.
 */

import type { LogSink } from '@prose-minion/core';

/** The output channel may close while Workshop is still flushing checkpoints. */
export function workshopPersistenceLog(channel: LogSink): LogSink {
  return {
    appendLine(line) {
      try {
        channel.appendLine(line);
      } catch {
        // During teardown VS Code closes this channel before deactivate's writes settle.
        // A diagnostic must not reject the queue that retries the actual storage failure.
      }
    },
    show: preserveFocus => channel.show(preserveFocus),
    clear: () => channel.clear()
  };
}

export interface ExtensionShutdownParts {
  readonly workshopPanel: { dispose(): void } | undefined;
  readonly lightboxPanel: { dispose(): void } | undefined;
  readonly workshopSessions: { flush(): Promise<void> } | undefined;
  readonly savedReports?: { shutDown(): Promise<void> } | undefined;
  /** Sound being written when the window closes was paid for (ADR 2026-12-29 D6). */
  readonly audio?: { shutDown(): Promise<void> } | undefined;
  readonly lightboxBoards: { shutDown(): Promise<void> } | undefined;
  readonly projectMemory: { shutDown(): Promise<void> } | undefined;
  readonly pinnedContext: { shutDown(): Promise<void> } | undefined;
  readonly sessionIndexBackfill?: { shutDown(): Promise<void> } | undefined;
}

export async function shutDownExtension(parts: ExtensionShutdownParts): Promise<void> {
  parts.workshopPanel?.dispose();
  // Also a context subscription; disposing twice is a no-op.
  parts.lightboxPanel?.dispose();
  const reportsDrained = parts.savedReports?.shutDown();
  const audioDrained = parts.audio?.shutDown();
  const lightboxDrained = parts.lightboxBoards?.shutDown();
  const memoryDrained = parts.projectMemory?.shutDown();
  const pinnedDrained = parts.pinnedContext?.shutDown();
  const indexesDrained = parts.sessionIndexBackfill?.shutDown();
  try {
    await parts.workshopSessions?.flush();
  } finally {
    // Every drain settles before any one's failure is raised.
    const drained = await Promise.allSettled([lightboxDrained, memoryDrained, pinnedDrained, indexesDrained, reportsDrained, audioDrained]);
    for (const outcome of drained) {
      if (outcome.status === 'rejected') {
        throw outcome.reason;
      }
    }
  }
}
