# Epic: Fence the Stored-File Rewrite Against a Stalled Writer

**Status:** Slices 0–1 merged into `release/v2.18.0` on 2026-12-04: release PR #396, merge `245dbb6`, APPROVED at `cec8604` (sprint PRs #388, #391). Optional slice 2 waits for #405. Started 2026-12-04 by the 2.18 bundle orchestrator. Lane D2 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/stored-file-rewrite-fence`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Slices

| # | Slice | Note | Sprint branch | Waits for | State |
|---|---|---|---|---|---|
| 0 | Runway and ADR amendment | [note](../../tech-debt/2026-11-19-stored-file-rewrite-stalled-writer-fence.md) | `sprint/fence-00-runway` | — | Not started |
| 1 | The fence for Lightbox boards and project memory | same | `sprint/fence-01-fence` | slice 0 | Not started |
| 2 | Optional: bound legacy identity reads in to-do discovery | [note](../../tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) | `sprint/fence-02-todo-legacy-identities` | slice 1; the orchestrator's go (lane A1's slice 1 merged) | Not started |

## Defaults taken

| Where | Default | Why |
|---|---|---|
