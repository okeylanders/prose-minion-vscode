# The stored-file rewrite fence (2.18 bundle, lane D2)

**Date:** 2026-12-04. **Epic:** [stored-file rewrite fence](../.todo/epics/epic-stored-file-rewrite-fence-2026-12-04/README.md). **Decision:** [ADR 2026-11-04, addendum of 2026-12-04](../docs/adr/2026-11-04-workshop-project-memory.md#addendum-2026-12-04-the-rewrite-stages-inside-its-claim).

## Facts

- **The hazard was real, and wider than recorded.** Witnesses against the
  unfenced `commitStoredFileRewrite` showed that a board or memory rewrite
  paused between its claim check and its publish, past the 30-second lease,
  could do damage in two ways:
  - after another window recovered the claim and deleted the file, it
    reported `replaced` and brought the file back;
  - resumed inside the other window's own claim, its stale bytes took the
    saved name, and the other window's claimed bytes went to a fallback
    file.
- **The fence:** a rewrite stages inside its claim's staging directory,
  `.<name>.staging-<claim id>/.<name>.tmp-<id>`. `StoredFileClaims` clears
  that directory before it moves or removes a claim that is not its own
  (settle, set aside, a delete's retire). A rename resolves its source
  when it runs, so a recovered writer has nothing to publish.
- **Outcomes:** the shared rewrite returns `lost` with `changed`. Both
  stores answer `busy` when the file changed and `failed` when a recovery
  alone put it back, which the existing Lightbox control expects. The
  pinned list maps `lost` by its lock, as before.
- **"Gone" is confirmed by listing** when a delete's error isn't
  recognizably "missing". VS Code words it "Unable to delete nonexistent
  file", which `isMissingFileSystemPathError` doesn't match. Without the
  listing, every abandoned claim would read `busy` in the real host.

## Decisions

- No per-file lock for boards and memory. It would have to be held from
  before staging, which serializes rewrites and breaks the tested "last to
  commit keeps both changes".
- The claim stays a file under its old name. Older builds' recovery and
  every claim test are unchanged.

## Verification

- New: `LightboxBoardStalledWriterFence.test.ts` (6) and
  `ProjectMemoryStalledWriterFence.test.ts` (6), with promises held at the
  exact steps (`storedFileGates.ts` allows several gates on one method).
- Every existing storage, Lightbox board and architecture test passes
  unchanged.

## Follow-ups

- Slice 2 (to-do legacy identities) waits for the orchestrator's go.
- Stated limits: older builds in another window are unfenced, and a crash
  between staging and claiming leaves an orphan staging directory, as a
  `.tmp-` file was left before.
