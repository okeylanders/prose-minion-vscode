# E · Workshop tab recovery

**2.20 · Medium · Release review** · `epic/workshop-tab-recovery` → `release/v2.20.0`

Keep a Branch destination’s editable draft through a failed opening and give a primary room with a stale rolling claim an explicit way back to autosave.

[Tabs · 0b and 1](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-tab-recovery-00-adr` | Reconcile the Branch note with unsaved rooms. Record the destination consumption point and D6e recovery protocol. |
| 1 | `sprint/workshop-tab-recovery-01-branch` | 0b · Failed delivery and reopen restore composer and widget exactly once without changing the source. |
| 2 | `sprint/workshop-tab-recovery-02-recover` | 1 · Crash, reload, explicit confirmation, protected copy and fenced settlement restore primary autosave. |

**Owners and dependencies.** E owns the destination handoff, rolling claims and primary notice. Coordinate shared session keys and ADR 2026-11-19 with B. Only Medium items 0b and 1 are in scope.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Keep Branch unsaved and seed only its destination. | ADR 2026-11-25 and the current tabs integration test supersede the older named-branch description. |
| Keep `branchEdit` on the rolling destination envelope. Require interprocess exclusion for primary settlement. | A stale last check cannot stop a suspended owner from resuming a write. Prove the adapter with two processes before enabling settlement. |
| Keep the accepted edit in memory when a close cannot prove that a reopened slot still holds the edit or its receipt. | A replaced or deleted checkpoint leaves no durable copy even when the in-memory revision appears clean. |
| Use a stable per-slot lock through a pinned Node-API adapter. Fall back to copy-only recovery where unsupported. | A paused process must remain excluded during publication. The SQLite test lost exclusion after an unrelated descriptor closed. |
| Recover an interrupted first publication only under the recorded ownership protocol. Preserve undecodable and partial checkpoints. | The current checkpoint and a temporary name can point to the same file after an interruption. Ambiguous observations remain copy-only. |

## Progress

- [#469](https://github.com/okeylanders/prose-minion-vscode/pull/469) · Slice 00 merged into `epic/workshop-tab-recovery` at [`54868cb50`](https://github.com/okeylanders/prose-minion-vscode/commit/54868cb502769d33905df3827cd7411ac99cdc57).
- [#472](https://github.com/okeylanders/prose-minion-vscode/pull/472) · Slice 01 merged into `epic/workshop-tab-recovery` at [`4e492250c`](https://github.com/okeylanders/prose-minion-vscode/commit/4e492250cb1346063daeaea0f6ae0a5cbf543cbb).
- [#478](https://github.com/okeylanders/prose-minion-vscode/pull/478) · Slice 02 merged into `epic/workshop-tab-recovery` at [`1f7b48b73`](https://github.com/okeylanders/prose-minion-vscode/commit/1f7b48b736bca359cdabc510110d0a6f7880d8db).
- [#482](https://github.com/okeylanders/prose-minion-vscode/pull/482) · Release review at [`849564f65`](https://github.com/okeylanders/prose-minion-vscode/commit/849564f65d66c47beeaa348c1cb91134035d2f10).

## Integration with Draft Edit

The combined rehearsal of #480, #481 and #482 found three conflicts. Resolve them against the actual release head when Draft Edit lands.

- Preserve all five new route registrations. With just these heads, the handler total is 138. The boundary list has 143 owner pairs, 69 mutations and 74 direct calls. Recount if another lane has added routes.
- In `WorkshopSliceComposition.ts`, both recovery and file sync must check the room’s active run and the shared paid slot. Preserve the reload guard for pending search delivery. Use “paid run” in the recovery warning.
- Cover simultaneous recovery attempts while Draft Edit is preparing, after dispatch and after its receipt. The first two phases must refuse recovery. A finished run must release the slot.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
