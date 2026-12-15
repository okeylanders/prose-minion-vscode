# E · Workshop tab recovery

**2.20 · Medium · Branch retry only · Release review** · `epic/workshop-tab-recovery` → `release/v2.20.0`

Keep the editable draft in the destination when opening a Branch fails. Only item 0b ships in 2.20. Under [Okey’s updated decision](https://github.com/okeylanders/prose-minion-vscode/pull/482#issuecomment-7725345988), item 1 stays open in the [tabs follow-up](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md).

[Tabs · 0b in scope, 1 deferred](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-tab-recovery-00-adr` | Reconcile the Branch note with unsaved rooms. Record the destination consumption point and D6e recovery protocol. |
| 1 | `sprint/workshop-tab-recovery-01-branch` | 0b · Failed delivery and reopen restore composer and widget exactly once without changing the source. |
| 2 | `sprint/workshop-tab-recovery-02-recover` | Superseded. Item 1 reached the epic only. Its implementation must be removed before release review. |
| 3 | `sprint/workshop-tab-recovery-03-defer` | Keep #472 and #465, defer D9 and D9a, remove the guard, dependency, commands, help and packaging specific to #478. Verify the VSIX and D8 regressions. |

**Owners and dependencies.** E owns Branch seed handoff and acknowledgement. The sync includes Draft Edit, numbered reads and search. The release reviewer checks that combination. The existing copy-only behavior remains unchanged.

## Defaults taken

Finding numbers refer to the [2.20 design check](../../releases/v2.20.0-design-check.md).

| Implementation choice | Reason |
|---|---|
| D8 stands. Keep Branch unsaved and seed only its destination. | ADR 2026-11-25 and the current tabs integration test supersede the older named-branch description. |
| Keep `branchEdit` on the rolling destination envelope. | Pending delivery belongs to that room and must survive a restart. |
| Keep the accepted edit in memory when a close cannot prove that a reopened slot still holds the edit or its receipt. | A replaced or deleted checkpoint leaves no durable copy even when the in-memory revision appears clean. |
| P2-1 · [Okey’s updated decision](https://github.com/okeylanders/prose-minion-vscode/pull/482#issuecomment-7725345988) defers D9 and D9a. Remove the guard and `fs-native-extensions`. Keep D8. | Moving the claim directory alone allowed a late rename in one of 1,500 Linux trials. The proposed `.current.json.lock/<token>/next.json` alternative stays outside the release. |
| P2-2 · A and C use the shared exclusive publication operation. Defer the third use with item 1. | D8 owns no new file publication. A later recovery design must verify who may publish and preserve the current checkpoint. |
| P3-11 · Reconcile the shared lists against the actual release after every merge. | The [integration checks](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) cover route registration, native fields, prompts, session shapes, help and composition. |

## Progress

- [#469](https://github.com/okeylanders/prose-minion-vscode/pull/469) · Slice 00 merged into `epic/workshop-tab-recovery` at [`54868cb50`](https://github.com/okeylanders/prose-minion-vscode/commit/54868cb502769d33905df3827cd7411ac99cdc57).
- [#472](https://github.com/okeylanders/prose-minion-vscode/pull/472) · Slice 01 merged into `epic/workshop-tab-recovery` at [`4e492250c`](https://github.com/okeylanders/prose-minion-vscode/commit/4e492250cb1346063daeaea0f6ae0a5cbf543cbb).
- [#478](https://github.com/okeylanders/prose-minion-vscode/pull/478) · Slice 02 merged into `epic/workshop-tab-recovery` at [`1f7b48b73`](https://github.com/okeylanders/prose-minion-vscode/commit/1f7b48b736bca359cdabc510110d0a6f7880d8db).
- [#491](https://github.com/okeylanders/prose-minion-vscode/pull/491) · Slice 03 merged into `epic/workshop-tab-recovery` at [`e230fd86d`](https://github.com/okeylanders/prose-minion-vscode/commit/e230fd86d6c2aac4c2fa8dd9b91a76b9feed07b2).
- [#482](https://github.com/okeylanders/prose-minion-vscode/pull/482) · After #491, the release sync at [`e23b8751e`](https://github.com/okeylanders/prose-minion-vscode/commit/e23b8751e3f82d2909594b78c6759d9fc9f82ecb) includes #481 and #480. [PR CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49479583974) and [branch CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49479578771) passed. [Sent to Ada](https://github.com/okeylanders/prose-minion-vscode/pull/482#issuecomment-7726239563) for fresh review.

## Integration with Draft Edit

The [five-lane rehearsal](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) found 137 registered message types before batch. The Draft Edit actions and cancellation survived the recovery removal. Both full runs passed 17,629 tests with a Jest worker teardown warning. The integrated check with #481 and #480 passed 1,170 tests across 53 suites with open-handle detection and no warning. Confirm that the package contains no native guard dependency or shipped binary.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
