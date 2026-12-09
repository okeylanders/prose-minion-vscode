# A Stranded Save-Again Lock Has No Recover… Path

**Date Identified**: 2026-12-09
**Status**: Identified
**Priority**: Low. It needs a window to stop between taking the lock and releasing it, during a Save again on a removed file. Only that session's Save again is blocked; ordinary saves don't take this lock.
**Estimated Effort**: Small to medium (a row kind for the lock, and Recover…'s confirm and release for it)

From the release review of [PR #445](https://github.com/okeylanders/prose-minion-vscode/pull/445) (P3-5), lane B's epic for #72.

## Problem

Save again for a removed named session (ADR 2026-12-09 D7) holds two locks:

- the lock of the session's file name, `.<name>.lock`;
- around it, a lock of the session id, `.<id hash>.recreate.lock` (PR #444 P2-3).

Like every named-session lock, neither has a takeover (D6e). A window that stops while holding the id lock leaves it. The next Save again for that id first reads busy, then `recovery-required` once the lease has passed.

**Recover…** cannot clear it. `WorkshopNamedSessionLock.rowsIn` lists only locks whose name passes `isNamedSessionFileName`, and `<id hash>.recreate` never does. So the lock gets no row, and the writer has no way out except deleting the folder by hand.

The id lock never holds a session's bytes. Its staged `next.json` lives in the inner name lock, which Recover… already handles. Releasing a stranded id lock therefore loses nothing.

## Smallest Credible Improvement

Give the id lock its own row kind in the recovery listing ("Save again for this session was interrupted"), behind the same confirm as Recover… ("Close any other Prose Minion window on this workspace first…"). Its recovery releases the lock by the owner's three steps, with no copies, since the lock holds none. A test should strand the lock mid-Save-again and recover it.

## Related Files

- `packages/core/src/infrastructure/storage/WorkshopNamedSessionLock.ts` (`recreate`, `rowsIn`)
- `packages/core/src/infrastructure/storage/WorkshopNamedSessionRecovery.ts`
- `docs/adr/2026-12-09-workshop-session-file-sync.md` D7
