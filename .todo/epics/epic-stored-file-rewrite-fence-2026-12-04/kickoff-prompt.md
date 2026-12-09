# Kickoff prompt: Fence the Stored-File Rewrite Against a Stalled Writer

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

Subtle storage work: a writer paused past its claim's lease must never recreate a file another window deleted, or overwrite one another window rewrote. Work slowly, prove each race with a test that holds promises at the exact interleaving, and prefer a design already proven in this repo.

## Read first

- **[The note](../../tech-debt/2026-11-19-stored-file-rewrite-stalled-writer-fence.md)** and the [epic README](README.md).
- **`AGENTS.md`:** **Lightbox Saved Boards** (claims live or abandoned by age, rewrites in place, delete's second look), **Workshop Pinned Context** (staging inside the lock, takeover moves the lock aside: PR #204 F-01), **Workshop To-do Status** (named session files under `WorkshopNamedSessionLock`, no automatic takeover, release by detach-then-verify: ADR 2026-11-19 D6a–D6e).
- `packages/core/src/infrastructure/storage/StoredFileRewrite.ts`, `StoredFileClaims.ts`, `LightboxBoardRewrite.ts`, `ProjectMemoryStore.ts` and their tests.

## Slices

### 0. Runway and ADR amendment

`runway.md`: every caller of `commitStoredFileRewrite`, whether it passes a fencing `stagingPath`, and the exact interleaving each is open to. Then an amendment to the ADR that owns the shared rewrite (and to ADR 2026-10-19 D12 for boards, and the project-memory ADR, as they apply) choosing the fence. The lean: stage inside the claim under a fresh name per write, so a writer whose claim was recovered has nothing left to publish, as the pinned-context lock does. If a caller can't take that shape, say why and what it does instead.

### 1. The fence

Apply it to Lightbox boards and project memory. Tests hold promises at: a writer paused after its claim check and before its publish while another window recovers the claim and deletes the file; the same while another window rewrites it. Each must end with the other window's result standing and the paused writer reporting a conflict, never success. Existing claim, rewrite, delete and recovery tests pass unchanged. Close the note.

### 2. Optional: to-do legacy identities

Only when the orchestrator says lane A1's slice 1 has merged into `release/v2.18.0` (it reads the same corpus). Then take [the R9-1 note](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) as written: a bounded, resumable way to learn legacy saves' identities outside the read-only recall call, with the three tests it names.

## Done

Slices merged, the release PR APPROVED and merged with a merge commit, the notes closed, `AGENTS.md` current, `live-pass.md` complete.
