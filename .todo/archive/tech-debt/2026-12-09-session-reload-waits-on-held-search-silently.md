# A Session Reload Waits on a Held Search Result Without Saying Why

**Date Identified**: 2026-12-09
**Reviewed**: 2026-12-09
**Status**: Resolved in 2.19 (`fix/reload-waits-on-held-search`, PR into `release/v2.19.0`); archived 2026-12-09
**Priority**: Low. Nothing is lost or overwritten. It needs a tab whose session file changed on disk while a persona's paid-search result sits unsent on a card.
**Estimated Effort**: Small (one banner line and its state, plus a test)

Found in the release review of #72 (lane B of 2.19, [PR #445](https://github.com/okeylanders/prose-minion-vscode/pull/445), [verdict at `0ed43a8`](https://github.com/okeylanders/prose-minion-vscode/pull/445#issuecomment-7541975162)). Ada asked the reviewer whether a held result could hold a reload back forever. The reviewer answered no, but filed this P3: before merge it needed a banner line or a note. Ada filed this note so the approved head could merge without another review round.

## Problem

A tab follows its session file on disk (#72), but a reload waits while a run is active. Since the review fix for P2-1, that includes a persona's paid search, running or holding an unsent result (ADR D6: "A result never sent or discarded keeps the reload waiting"). This is deliberate: a git pull must never cost the writer a paid search.

While it waits, nothing tells the writer why:

- `WorkshopSessionFileSync.changed` only logs that the reload is deferred until the run settles.
- No banner shows for a clean tab waiting this way.
- Meanwhile the tab's saves are refused against the changed file, and its work is kept as a recovery copy (D5). So the writer sees saves failing, with nothing pointing to the search card that holds the reload.

It clears on its own once the writer presses Send or Discard on the card. The card route settles, and the deferred check runs.

## Smallest Credible Improvement

While a reload is deferred on a held result, show the session-file banner with one line naming the cause and the way out, for example: "Send or discard the search results to follow the file on disk." Its accessibility follows the banner's rules after PR #445's P3-6: it announces once, and choices use `aria-disabled`.

Leave the wait itself as it is. Dropping a paid result to reload sooner is what D6 rules out.

A deferral behind the Context wizard or a running search ends on its own. A line for those cases is optional; the held result is the one that waits on the writer.

## Related Files

- `packages/core/src/application/services/workshop/sessionSync/WorkshopSessionFileSync.ts` (`changed` and its "deferred until the run settles" log lines)
- `packages/core/src/application/handlers/domain/workshop/WorkshopSessionFileSyncHandler.ts` (`runActive`, which counts held results since PR #445's P2 fix)
- The banner's hook and view: `presentation/webview/hooks/domain/workshop/useWorkshopSessionFileSync.ts`, `presentation/webview/utils/workshop/workshopSessionFileSync.ts`
- [ADR 2026-12-09: Workshop session-file sync](../../docs/adr/2026-12-09-workshop-session-file-sync.md) (D5, D6)
- `packages/core/resources/help/workshop.md`, the section on a tab following its file

## Completion Criteria

- [x] A tab whose reload waits on a held search result shows a banner line saying so and naming Send or Discard.
- [x] The line goes away when the result is sent or discarded and the reload runs.
- [x] A test holds both, and help mentions it.

## Resolution

The coordinator now holds the reload itself (ADR 2026-12-09 D6, "A held reload says why"). The room's sync handler registers a hold, `addReloadHold`, covering a paid search that is running or holds a result not yet sent. The coordinator applies it on every path that would replace a clean room: the watch's check, the load check and a send's check. A held check reads `held`, replaces nothing and leaves the room waiting. The banner's new `waiting` state shows "This session changed on disk. Send or discard the search results to follow it." with no choice. The card route's settle (Send or Discard) checks again, and the reload's `reloaded` clears the line. A dirty tab's Reload waits too; Save mine as a copy goes.

- Tests:
  - `WorkshopSessionFileSyncCoordinator.test.ts`: the hold on a named file and a rolling slot, and the load check.
  - `WorkshopSessionFileSyncBusyRoom.test.ts`: running, held, a send meanwhile, Discard, and a banner's Reload.
  - `useWorkshopSessionFileSync.test.ts` and `WorkshopApp.test.tsx`: the line, with no buttons.
- Screenshots: `docs/pr-reviews/evidence/workshop-tab-sync/held-search-waiting-*.png`.
