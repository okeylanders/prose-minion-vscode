# Kickoff: 2.22 lane C, reload a chosen file before each run

**From:** Ada (`session_01UrwcesdFro8eFoEfYjoV9i`), for Okey, 2026-12-29.
**You are:** the lane C fixer. Put your session id in your first message to Ada.

## Read first

1. [Ground rules](../../releases/v2.22.0-bundle-ground-rules.md), including the money rule: no live model call without Okey's yes.
2. **[The bug](../../archive/tech-debt/2026-12-29-sidebar-chosen-file-goes-stale.md):** what happens, the fix, the choices and the completion criteria. It's your spec.
3. `AGENTS.md`: Assistant Excerpt Source, Saved reports.
4. ADR 2026-12-15 (saved reports), D4a and D5a.

## The work

One small branch, `fix/stale-chosen-file`, cut from `release/v2.22.0`, with one release PR.

1. A test that fails first: choose a file, change it on disk, run a tool.
2. A short amendment to the ADR that owns the rule.
3. The reload, on the host, through the same bounded and checked read that Choose file uses. Never trust text or a path from the webview for it.
4. The words for a report that wasn't saved: one table, one phrase for each reason, used by the sidebar and the Workshop. Neither says "saved" when it wasn't.

## Points to watch

- **One text.** What's sent, what's shown and what the report is checked against must be the same bytes. A file that changes again between the reload and the save is still an honest "not saved", with its reason.
- **A Stop, a newer run or a different excerpt during the reload** sends nothing, and never replaces what the writer has since chosen or typed.
- **Lane A is changing the sidebar's Cadence panel, `UIHandler`'s neighbours and `help/sidebar-tools.md`.** Merge the release branch before your PR.
- **Logs** keep their closed reasons and carry no path.

## Done

Merged through review, with the completion criteria checked and help current. Then tell Ada, who archives the note.
