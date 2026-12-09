# A Directed Run's Press Skips the Session-File Check

**Date Identified**: 2026-12-09
**Status**: Identified
**Priority**: Low. Nothing is lost: the run's save meets the changed file, the tab's work is kept and the banner follows.
**Estimated Effort**: Medium (each press dispatches with nothing awaited after its room check; a check before it must not reopen that gap)

From the release review of [PR #445](https://github.com/okeylanders/prose-minion-vscode/pull/445) (P3-1), lane B's epic for #72. The release reviewer read it as a known limit, and [ADR 2026-12-09](../../docs/adr/2026-12-09-workshop-session-file-sync.md) D6 records it as built.

## Problem

Only a send and a guest invite run the pre-run file check (`sessionFileAllowsRun`). Four presses start a run without it:

- Run tool;
- an edit offer's press;
- Try again on a dropped trailer;
- a passage or category search's Send.

When a session file changes under one of these, the run goes ahead on the room as it was. Its commit makes the tab dirty. The save then meets the changed file, so it is refused, which starts a check (`addSessionFileSuspectListener`). The recovery copy keeps the work and the banner rises. The writer sees the banner after the reply rather than before it.

## Why It Was Left

Each press checks its room and dispatches with nothing awaited in between (ADR 2026-11-20 D19a, ADR 2026-12-04 D5, ADR 2026-11-10). An awaited file check there would let the room move between the press's own check and its dispatch. AGENTS.md says never to add one.

## Smallest Credible Improvement

Run the file check *before* the press's own room check, then repeat the press's checks against the room the file check left (as the guest invite now does, PR #445 P3-2). The dispatch itself stays synchronous after the final check. Each press needs its own test that the room it dispatches into is the one it checked.

## Related Files

- `packages/core/src/application/handlers/domain/workshop/WorkshopRoomHandler.ts` (`handleInviteGuest` is the pattern)
- `WorkshopPassageSearchHandler.ts` (`handleSend`), `WorkshopTrailerRetryHandler.ts`, the edit-offer press, the tool-run route
- `packages/core/src/application/handlers/domain/workshop/WorkshopSessionFileSyncHandler.ts` (`checkBeforeRun`)
