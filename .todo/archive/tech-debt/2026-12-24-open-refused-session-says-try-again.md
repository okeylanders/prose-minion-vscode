# Opening a session from a newer version says "Try again"

**Date:** 2026-12-24
**Status:** Resolved in 2.21.1 by [#522](https://github.com/okeylanders/prose-minion-vscode/pull/522) (merged 2026-12-25 as `e963353`). Archived.
**Priority:** Low to medium. It matters most right after a release that changes saved sessions, as 2.21.0 does.
**Found in:** the 2.21.0 installed smoke, with one invented field added to a copy of a made-up session

## Problem

Pressing **Open** on a session this version can't read shows a toast: "“…” couldn’t be opened. Try again." The room stays as it was, and no file changes. But when the file came from a newer version, trying again can't help, and nothing says what would.

The codec already knows the cause. A room's own restored checkpoint shows it in a banner ("inferenceCalls[0] contains unknown field servedProvider").

**Not checked:** when the session's index doesn't match its file, the session was missing from the Sessions menu. Whether the full session browser says anything about it wasn't checked.

## Fix

- When the refusal is an unknown field or an unsupported `schemaVersion`, say that the session may have been saved by a newer version of Prose Minion, and to update this installation. Keep "Try again" for faults a retry can fix, such as a busy or unreadable file.
- Saved reports and Lightbox boards that can't be read show only a count ("Unreadable reports left in place"). Use the same words there when the cause is the same.
- Check the session browser with a mismatched index, and say something there if it's silent.

## Completion criteria

- Opening a session with an unknown field names the likely cause and the remedy.
- A busy or unreadable file still says to try again.
- Tests cover both. Logs carry the closed reason only, never a title or a path.

## Resolution

- **Opening a session:** when its own file holds a field or a later format version this build doesn't know, the message says it may have been saved by a newer version of Prose Minion, and to update. Every other fault still says to try again. A damaged or deleted session is never blamed on a newer version because of another file in the folder.
- **Unreadable reports and boards:** their counts give a newer version as a possible cause. They don't tell causes apart.
- **The session browser** had a silent gap: a file with no index that fits, and that couldn't be read or was too large to try, was left out without a word. The browser now counts those files.
- **Logs** give a closed reason, with no file name, title or field.

The boards list's new words have a unit test only; nobody has seen them in the installed app.
