# Sidebar tools run on an old copy of a chosen file, and the report quietly isn't saved

**Date:** 2026-12-29
**Status:** Resolved in 2.22.0 by [#532](https://github.com/okeylanders/prose-minion-vscode/pull/532), merged on 2026-12-29 as `fa7a702cf`
**Priority:** High
**Found by:** Okey, 2026-12-29:

> The side bar in file selection mode doesn't detect when a file changed; it should always reload the selected file (if it's a file) before running a tool. I discovered this b/c I didn't know why autosave didn't work and it was because the sha was off on the file. But it failed quietly. So we should at least reload the file.

## What happens

Read on `main` at 2.21.1.

1. **Choose file** reads the file once. The sidebar keeps that text (`useSelection`'s `selectedText`, with `excerptSource.wholeFile`), and keeps it across a restart.
2. The writer edits and saves the file. Nothing in the sidebar changes.
3. The writer runs a tool. **The old text is sent, and paid for.**
4. `SavedReports.capture` compares that text with the file on disk. They differ, so the report isn't saved. The only word of it is a line in Output: `outcome=not-saved reason=text-mismatch`.

So there are two faults: **the tool analyzes an old version,** and **not saving is silent.** Generate context sends the same held text.

**The Workshop is quiet too.** Its excerpt keeps versions on purpose, and **Re-read from file** updates it, so it shouldn't reload by itself. But a tool run on an earlier version takes the same path and says nothing.

## Fix

1. **Reload before every run.** When the excerpt is a whole chosen file that the writer hasn't edited in the box, the host reads it again before Dialogue, Prose, any writing tool or Generate context. What is shown, what is sent and what the report is saved against are the same text.
2. **Say when it changed:** one line, such as "alice-ch3.md changed, so it was reloaded."
3. **If it can't be read** (deleted, moved, too large, not text), nothing is sent or charged. The sidebar says why, and keeps the text. Clearing the source with × still lets the writer run on it.
4. **Say when a report wasn't saved, and why,** beside the result, in the sidebar and the Workshop. Pasted text has no file to save against, so it needs no warning.

## Choices to confirm in the fix

| Choice | Lean |
|---|---|
| The file is open with unsaved edits | Use the saved file, as Choose file does, and say so: "Unsaved changes in the editor aren't included." |
| An excerpt that is only some lines of a file | Don't reload. The lines may have moved. Run on what's shown, and item 4 says if it wasn't saved. |
| The writer edited the text in the box | It's no longer the file's text. Don't reload over the edit. |
| Show the change as soon as the file is saved | Not needed. Reloading at the run is enough. |

## Completion criteria

- [x] Choose a file, change it on disk, run each kind of tool: the request holds the new text, the box shows it, and the report is saved (tests).
- [x] The same after a restart (test).
- [x] An unreadable file sends nothing (test).
- [x] Text edited in the box is never replaced (test).
- [x] A Stop during the reload sends nothing (test).
- [x] A finished analysis that isn't saved says so, with its reason, in the sidebar and the Workshop (tests).
- [x] Help says a chosen file is reloaded at each run.

Related: `packages/core/src/presentation/webview/hooks/domain/useSelection.ts` and `useAssistantExcerptFile.ts`, `components/tabs/AnalysisTab.tsx`, `application/handlers/domain/AnalysisHandler.ts`, `ContextHandler.ts` and `UIHandler.ts` (`chooseExcerptFile`), `application/services/savedReports/SavedReports.ts` (`capture`, `notSaved`), ADR 2026-12-15 (saved reports)
