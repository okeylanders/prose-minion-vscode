# C · File permissions

**2.21 · Small · Planned** · `fix/file-permissions` → `release/v2.21.0`

Files that Create makes, and saved reports, land `0600` (folders `0700`) because the hard-linked private stage keeps its mode. Give the public names the process's default modes; keep stages private.

[Tech debt note](../../tech-debt/2026-12-16-new-files-and-reports-owner-only.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Order and acceptance

| Slice | Branch | Required evidence |
|---|---|---|
| 00 | `fix/file-permissions` (ADR commit first) | Amendment to ADR 2026-12-15 (exclusive file publication): the stage's mode set through the held descriptor before publication, public folders at the default mode, private folders `0700`, saved reports at the normal mode. |
| 01 | same branch | The fix and tests: published file and created folder modes match the umask defaults; the stage is unreadable to others before publication; Linux, and macOS through CI or a stated reason. |

## Defaults taken

| Implementation choice | Reason |
|---|---|
