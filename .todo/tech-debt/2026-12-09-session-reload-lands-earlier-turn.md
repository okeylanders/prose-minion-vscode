# A Reload Doesn't Return to a Turn Read From the Earlier Pages

**Date Identified**: 2026-12-09
**Status**: Identified
**Priority**: Low. The reload still lands, at the end of the thread, the way any new room starts.
**Estimated Effort**: Small (one more branch in the landing, through the wrapped earlier-turns jump, plus an app test)

From the release review of [PR #445](https://github.com/okeylanders/prose-minion-vscode/pull/445) (P3-8), lane B's epic for #72.

## Problem

When a clean tab reloads its session file (ADR 2026-12-09 D4), the webview notes the turn at the top of the thread just before the room is replaced, then jumps back to it in the new room. The landing in `WorkshopApp` jumps only when the new snapshot's window holds that turn (`workshop.turns`).

A writer reading a long room's earlier turns (the run `useWorkshopEarlierTurns` loaded, outside the 200-turn window) loses that place. A new room drops the earlier-turns run, and the noted turn is not in the window, so the landing does nothing.

PR #445 added an app-level test for the turn in the window.

## Smallest Credible Improvement

When the noted turn is not in the window, take the earlier-turns jump (`loadThrough` with `targetTurnId`), as a bookmark outside the window does, announced as a return rather than a search or bookmark. The jump's own refusal (a turn more than `WORKSHOP_JUMP_TURNS` back, or gone from the room) lands nowhere, quietly.

## Related Files

- `packages/core/src/presentation/webview/WorkshopApp.tsx` (the reload landing's effect, `jumpToTurn`)
- `packages/core/src/presentation/webview/hooks/domain/workshop/useWorkshopEarlierTurns.ts`
- `packages/core/src/__tests__/presentation/webview/WorkshopApp.test.tsx` (the in-window landing test)
