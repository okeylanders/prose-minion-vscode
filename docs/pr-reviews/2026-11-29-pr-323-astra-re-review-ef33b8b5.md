# PR #323: Astra 6.2 re-review

Reviewed `ef33b8b5f10e04c3445c4b8261e0355471461e3f` against `main` at `be91faf87a88e1857714110a81840203b44f99f3`, focusing on the three commits since the prior review. **Hold for the Workshop progress regression below.**

## Previous findings

The source-routing P2 is fixed: `ScopeBox.tsx:119–123` records every source request before notifying the optional callback. The new routing tests drive two actual scope boxes and the router, rather than populating both ledger entries by hand. The earlier stale-model estimate fix remains in place. The sidebar progress bar switches between indeterminate and known progress and keeps the existing live status line.

## P2: The Workshop progress bar stays indeterminate on local runs

In `packages/core/src/presentation/webview/components/workshop/passageSearch/WorkshopPassageSearchCard.tsx:95,112`, the bar receives a share only while the turn has no busy action. But `hooks/domain/workshop/useWorkshopPassageSearch.ts:156–166,215–246` keeps `busy='run'` from pressing Run through all intermediate progress messages. A local run therefore displays text such as “Reading 7 of 23” with a bar that never fills. The new card test supplies an empty busy map for counted progress and manually injects a `'stop'` value that the real hook does not set (Stop posts beside Run).

Use the available fraction during a normal run. If stopping should be indeterminate, track the pending stop explicitly rather than inferring it from ordinary Run busy state. Add a test that presses Run, delivers a real routed progress message, and checks the bar in the same state the hook produces; cover the actual Stop and terminal transitions too.

## Verification

[CI #2798](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46208785651) passed on the reviewed revision (typecheck, tests, lint, both bundles). Review includes source tracing of the asynchronous state and the focused tests; no native Extension Development Host run. This does not change session codec or release readiness.
