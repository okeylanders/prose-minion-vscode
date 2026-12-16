# New project files and saved reports are created owner-only (0600, folders 0700)

**Date:** 2026-12-16
**Status:** Resolved. Fixed in [PR #502](https://github.com/okeylanders/prose-minion-vscode/pull/502), merged into `release/v2.21.0` as `fea1fbc` on 2026-12-16 after release review. Ships in 2.21.0. Linux is tested in CI; macOS is checked in the [live pass](../../epics/epic-file-permissions-2026-12-16/live-pass.md). Archived 2026-12-16.
**Priority:** Low to medium
**Found in:** the 2.20.0 installed smoke test (`.memory-bank/20261216-0030-release-v2.20.0-installed-smoke.md` on `release/v2.20.0`), finding 1

## Problem

Files that #85's **Create** makes, and #81's saved reports, land with mode `0600` (owner read/write only). The folders Create makes are `0700`. A writer's other project files, and the session files, are `0644`.

The cause is the safe publish itself. The bytes are written in a private stage, opened `0600`, then published by hard link (`FileSystem.publishExclusive`). A hard link shares the stage's inode, so the public name keeps the private mode. Public folders are made `0700` the same way.

The places:
- `apps/vscode-extension/src/platform/vscode/fileCreation/publishProjectFile.ts` (the stage opened `0o600`)
- `fileCreation/ProjectFilePath.ts` (`mkdirSync(entry, { mode: 0o700 })` for the public folders Create makes)
- `prepareLocalFile.ts` and `reportStorage.ts` (saved reports' stage and probe files)

Nothing breaks for a single-user writer, and git records a file as `100644` whatever its mode. But it can surprise:
- a shared machine;
- a sync or backup tool running as another user;
- a web preview or build step reading the notes;
- anyone expecting new notes to look like the rest of the project.

## Recommendation

Keep the stage private, and give the public name the project's normal permissions.
- **Files:** before publishing, set the stage file's mode (through the held descriptor, `fchmod`) to `0o666 & ~umask`. The stage folder stays `0700`, so the bytes are never exposed early, and the published link then carries the normal mode.
- **Public folders** that Create makes: create them with the default mode (`0o777 & ~umask`, which is `mkdir`'s default). Private stage and remove folders stay `0700`.
- **Saved reports:** decide on purpose. They hold model output about the writer's chapters. Lean: the normal mode, like the session files, which hold the same kind of material at `0644`.
- **Tests:** a published file's and a created folder's modes match the process umask's defaults, and the stage is still unreadable to others before publication (Linux and macOS).

## Related Files

The four files above; `.todo/features/feature-workshop-persona-new-files/README.md` (#85) and `feature-file-datastore/README.md` (#81); ADR 2026-12-15 (exclusive file publication).

## Completion Criteria

- New files and saved reports get the process's default file mode, and created folders the default folder mode.
- Stages stay private until publication.
- Tests cover both, on Linux and macOS.
