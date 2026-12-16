# C · File permissions

**2.21 · Small · PR open ([#502](https://github.com/okeylanders/prose-minion-vscode/pull/502))** · `fix/file-permissions` → `release/v2.21.0`

Files that Create makes, and saved reports, land `0600` (folders `0700`) because the hard-linked private stage keeps its mode. Give the public names the process's default modes; keep stages private.

[Tech debt note](../../archive/tech-debt/2026-12-16-new-files-and-reports-owner-only.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Order and acceptance

| Slice | Branch | Required evidence |
|---|---|---|
| 00 | `fix/file-permissions` (ADR commit first) | Amendment to ADR 2026-12-15 (exclusive file publication): the stage's mode set through the held descriptor before publication, public folders at the default mode, private folders `0700`, saved reports at the normal mode. |
| 01 | same branch | The fix and tests: published file and created folder modes match the umask defaults; the stage is unreadable to others before publication; Linux, and macOS through CI or a stated reason. |

## Defaults taken

| Implementation choice | Reason |
|---|---|
| How the default mode is read | The stage is created `0o666`, so the kernel applies the umask (or a default ACL). Its mode is recorded from the fd, narrowed to `0600` before any byte is written, and restored through the held fd just before the link. Not `process.umask()`: with no argument it races other threads (DEP0139). No probe file, so no second cleanup path. |
| Folders | No change: `ProjectFilePath`'s public `mkdir` already used the default mode; tests now pin it. Private folders stay `0700`. |
| `fchmod` refused by the volume | Fail closed: Create or the save is refused and the stage is cleaned up. Never publish with an unknown mode. |
| Windows | No `fchmod`; the stage opens `0o600` as before. Create already refuses win32. |

## Release notes

Fixed: "Files Workshop creates and saved reports now get your system's normal permissions instead of owner-only."
