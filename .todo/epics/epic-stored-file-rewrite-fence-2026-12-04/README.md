# Epic: Fence the Stored-File Rewrite Against a Stalled Writer

**Status:** Slices 0–1 merged into `release/v2.18.0` on 2026-12-04: release PR #396, merge `245dbb6`, APPROVED at `cec8604` (sprint PRs #388, #391). Optional slice 2 deferred to 2.19 on 2026-12-05 (D2's assessment, agreed by the orchestrator: it needs an ADR slice and a background index writer; the note has the scope). **Lane D2 is complete;** there is no second release PR. Started 2026-12-04 by the 2.18 bundle orchestrator. Lane D2 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/stored-file-rewrite-fence`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Slices

| # | Slice | Note | Sprint branch | Waits for | State |
|---|---|---|---|---|---|
| 0 | Runway and ADR amendment | [note](../../tech-debt/2026-11-19-stored-file-rewrite-stalled-writer-fence.md); [runway](runway.md) | `sprint/fence-00-runway` | — | Merged: #388 (`931a070`) |
| 1 | The fence for Lightbox boards and project memory | same | `sprint/fence-01-fence` | slice 0 | Merged: #391 (`c5456b8`) |
| 2 | Optional: bound legacy identity reads in to-do discovery | [note](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) | `sprint/fence-02-todo-legacy-identities` | slice 1; the orchestrator's go (lane A1's slice 1 merged) | Deferred to 2.19 (2026-12-05) |

## Defaults taken

| Where | Default | Why |
|---|---|---|
| The fence's shape (slice 0) | Stage inside a directory belonging to the claim, `.<name>.staging-<claim id>/`, which every recovery clears before it moves the claim. The claim itself stays a file under its old name. No per-file lock. | This is the kickoff's lean, "stage inside the claim, so a writer whose claim was recovered has nothing left to publish". The note's per-file lock fences only if every rewrite and delete holds it from before staging, which serializes rewrites. That breaks the tested "the last to commit keeps both changes". Keeping the claim a file keeps its format, older builds' recovery and every claim test as they are. ([runway](runway.md), options) |
| What a fenced writer reports (slice 0) | A new shared outcome, `lost`. The stores answer `busy` when the file changed meanwhile (deleted, held or rewritten), and `failed` when a recovery alone put it back. | `busy` is both stores' word for "another window is changing this": the kickoff's "a conflict, never success". `failed` for recovery alone is what the existing Lightbox control already expects, and the kickoff keeps existing tests unchanged. |
| The pinned list (slice 0) | It keeps its own fence, `stagingPath` inside its lock, and maps `lost` as it maps a failed commit now. | It was never exposed (PR #204 F-01; ADR 2026-11-19 D6d's check). Leaving it as it is keeps its proven behavior and tests. |
| A staging directory confirmed gone (slice 1) | Gone when its delete succeeds, or its error says the path is missing. Otherwise it is listed, and is gone when it holds nothing. If it can't be listed, it is gone only when its `stat` confirms it missing (`isConfirmedMissingPathError`: the classifier's words, `ENOENT`, or VS Code's `FileNotFound` code). Any other outcome keeps the claim, which reads `busy` (PR #396, P3-1 and the re-review). | `isMissingFileSystemPathError` reads messages, and VS Code's file service words a missing path "Unable to delete nonexistent file". Without the listing, every abandoned claim would stay `busy` in the real host. An unreadable directory is no evidence of cleanup, so it fails closed while it still stands. Witnesses pin both cases. |
| The note (slice 1) | Marked resolved where it is, not moved to `.todo/archive/`. | The bundle's kickoff and `.todo/features/README.md` link it by path, and this lane doesn't edit either. |
| The ADR addendum's status (release review, P3-2) | It stays Proposed until the live pass, then becomes Accepted, and says so. | The project memory ADR itself was accepted after its live pass. The fence's checks in the Extension Development Host are in `live-pass.md`. |
