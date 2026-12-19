# Build kickoff · E · Writing tools: one registry

You build lane E of 2.21 as a Claude session (Opus). Read first:
- the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), including rule 4
- this lane's [README](README.md)
- [the spec](../../archive/tech-debt/2026-12-19-writing-tool-registry.md)
- `AGENTS.md` on `release/v2.21.0`, in particular Saved reports and Workshop report batches, and the Scansion writing tool

Work on one fix branch, `fix/writing-tool-registry`, cut from the latest `release/v2.21.0`. Commit the ADR first, then the change, then open a PR into `release/v2.21.0`.

## The constraint

Nothing changes but the description text. Ids, labels, file prefixes, the "Streaming …" labels and every saved format stay byte for byte as they are. Saved reports, sessions and report batches keep reading.
- Add a test that pins every derived value to what it is today, and diff that test's snapshot before and after.
- Any value you'd change besides a description goes to me first.

## Steps

1. **Before:** capture the Workshop tools palette and the sidebar's All tools list, in dark, light and High Contrast, at 760 px and 300 px. Save them in `docs/pr-reviews/evidence/writing-tool-registry/before/`.
2. **The ADR.** Write it, or an addendum to the ADR that owns the Assistant tools, setting out the table, what derives from it and what doesn't move.
3. **The table.** Add one `WRITING_TOOL_DEFINITIONS`, declared `satisfies Record<WritingToolsFocus, …>`. Derive these from it:
   - `isWritingToolsFocus`
   - `WORKSHOP_TOOL_CATALOG` and `isWorkshopToolId`
   - `AllToolsModal`'s list
   - `focusLabels`
   - `ASSISTANT_RESULT_FILE_PREFIXES`
   - `WORKSHOP_RESULT_TOOL_NAMES`, with no cast

   Keep the icon map's `Record` check. Leave the non-writing tools where they live if the spec says so.
4. **The descriptions.** Correct Placeholders, Decision Points, Style and Continuity against their prompts (`resources/system-prompts/writing-tools-assistant/focus/`) and the sidebar's copy. Check Gestures and Fresh too. Record each old and new text in the PR.
5. **Sync test.** Hold `analysis-capability.md`'s "Allowed tool ids" to the catalog.
6. **After:** capture the same set as in step 1, in `…/after/`. Update help if it repeats a description. Add an AGENTS.md line naming the table as the one place a writing tool is added.
7. **Before release:** run the full checks and `/code-review high`. Send me the PR URL and its full head SHA, and do the same for every new head.

## How to work with me

Report with `mcp__claude-code-remote__send_message` to `session_01Urwcesj9p5w7ZmMM8jsx6Q`.

Messages between sessions can lag. If you've waited about 20 minutes for an answer, go ahead on the spec's lean and say so in the PR.

If your own merge is refused, hand it to me.

Planning-note changes come to me; don't push to `main`. On GitHub use `gh api` REST only, and end each post with the Claude Code footer.
