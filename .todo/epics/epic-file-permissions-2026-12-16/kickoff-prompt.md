# Build kickoff · C · File permissions

You build lane C of 2.21. You are a Claude session (Opus). Read: the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), this epic's [README](README.md), the [tech-debt note](../../archive/tech-debt/2026-12-16-new-files-and-reports-owner-only.md), `docs/adr/2026-12-15-exclusive-file-publication.md`, and `AGENTS.md` on `release/v2.21.0` (Saved reports; Workshop Persona File Edits' New files; the provider-limits paragraph under Workshop To-do Status).

This lane is one fix branch, `fix/file-permissions`, cut from the latest `release/v2.21.0` (cut it yourself and push it if it doesn't exist). There are no sprints: commit the ADR amendment first, then the fix, then open the PR into `release/v2.21.0`.

## The fix

- **Files:** before publishing, set the stage file's mode through the held descriptor (`fchmod`) to `0o666 & ~umask`. Read the umask without changing it for other threads (the safe read on Node is `process.umask()` with no argument where available, or a probe file; state which and why). The stage folder stays `0700`, so the bytes are never exposed early.
- **Public folders Create makes:** created with the default mode (`mkdir`'s default, `0o777 & ~umask`). Private stage and remove folders stay `0700`.
- **Saved reports:** the normal file mode, like session files (the note's lean). Their stage and probe files stay private.
- **Places:** `apps/vscode-extension/src/platform/vscode/fileCreation/publishProjectFile.ts`, `fileCreation/ProjectFilePath.ts`, `prepareLocalFile.ts`, `reportStorage.ts`. Find any other caller of `publishExclusive` and make it consistent.
- **Windows:** modes don't apply; make sure nothing there changes or throws.

These files are shared with lane A (the Reports tab): you go first. Tell the orchestrator when your PR is open and when it merges.

## Tests

A published file's mode and a created folder's mode equal the umask defaults; under a restrictive umask (e.g. `0o077`) they follow it; the stage is unreadable to others until publication (check the mode before the link); an existing private stage folder stays `0700`. On Linux in CI; macOS if CI runs it, otherwise say so in the PR and add the check to the live pass.

## Before release

Run the full checks and `/code-review high` on the diff, open the PR into `release/v2.21.0`, and send the orchestrator its URL and full head SHA. Repeat on every new head. Then update the tech-debt note's status in your report to the orchestrator (planning notes go to `main` through the orchestrator).
