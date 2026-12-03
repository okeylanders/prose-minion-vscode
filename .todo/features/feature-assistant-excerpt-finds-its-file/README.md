# Feature #65: A Pasted Excerpt Finds Its File

**Date Identified:** 2026-12-03
**Status:** Decided (Okey, 2026-12-03: Ada's leans on FS1–FS5: his item 3 with item 5's chooser, not item 4). Small to medium. In [Everyday Conveniences, round three](../../epics/epic-everyday-conveniences-round-three-2026-12-03/README.md), slice 15, after slice 13 (the context bot's source fix), added by its [addendum](../../epics/epic-everyday-conveniences-round-three-2026-12-03/addendum-13-16.md).
**Priority:** Medium
**Origin:** Okey, 2026-12-03:

> 3 > When pasting text into the analysis sidebar tab Assistant: I know that if I pasted from an open [file], it knows where it came from. But if it doesn't, it'd be nice if it just searched the Drafts/Manuscript files to see where it came from, and if it finds a single file, use that. Keep an "x" button to erase it. That'll help the context bot.
>
> 4 > When no file is specified, it'd be cool if the context bot would trigger a selection modal to indicate where the excerpt is from.
>
> OR 5 > instead of 3 and 4: the context bot could search for where the excerpt comes from, and if it finds a single hit, ask the user to confirm. If it finds multiple hits, let the user pick one OR none. And it can just use project files based on any content like it normally would.

## What exists (checked on `release/v2.18.0`)

- **A paste knows its file only when it matches the editor's selection.** `handleExcerptNativePaste` asks for the current selection (`requestSelectionVerify`). If the pasted text equals it, the source is applied; otherwise it's cleared (`useSelection.ts`).
- **The Paste button** takes the editor's selection with its source, or falls back to the clipboard with none.
- **The source shows as one line,** "Source: chapters/ch07.md" (`AnalysisTab.tsx`, `.excerpt-meta`). It has no clear button; emptying the excerpt clears it.
- **The source travels to every tool** as `sourceFileUri`. The context bot is meant to read the whole source file, but it never does: see the [tech debt](../../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md).
- **The writer's prose lives in two configured groups,** `chapters` and `manuscript` (`proseMinion.contextPaths.*`). Passage Search and the measures already list a group's files authoritatively (`ContextResourceResolver.listGroupFiles`).

## The three shapes

| Shape | When it searches | One match | Several | Trade-off |
|---|---|---|---|---|
| **3 + 4** | At paste | Applied, with × | Not covered; 4 has the context bot open a picker when there's no file | The bot would drive the interface, and only the context bot benefits from 4 |
| **5** | When the context bot runs | Asks to confirm | Pick one or none | A question in the middle of every context run; the other tools never get the source |
| **Lean: 3, with 5's chooser** | At paste, on the host, with no model | Applied, labeled "found", with × | "Found in 3 places · Choose": pick one or none | No extra click in the common case, one click to undo, and every tool gets the source before it runs |

## Idea (the lean)

1. **When an excerpt arrives with no source,** the webview asks the host to find it. That's a native paste that didn't match the selection, or the Paste button's clipboard fallback. The request is correlated by a webview-minted `requestId`, and only the latest answer is taken.
2. **The host searches `chapters` and `manuscript`** (FS1), with no model call.
   - It lists each group once (`listGroupFiles`) and reads within bounds in `PROMPT_BUDGETS`, as the measures do.
   - It looks for the excerpt as written, with line endings and runs of spaces folded (FS2).
   - Each match gives its file and its lines.
3. **What the writer sees:**
   - **one match, in a search that read every file:** "Source: chapters/ch07.md · lines 40–52 · found", with a × that clears it;
   - **one match in a search that couldn't read every file, or several matches:** "Found in 3 places · Choose…". Choosing lists each file and its lines, and **None**;
   - **no match:** nothing new. [#66](../feature-assistant-excerpt-choose-file/README.md)'s Choose file is beside it.
4. **The × is on every source,** the editor's too, and clears it.
5. **A found source is the same shape as an editor selection's:** file, display path and lines. So every tool gets it: the context bot (after the fix), Save's metadata, and [#64](../feature-scansion-report-diagnostic-first-and-lines/README.md)'s line numbers in Scansion.
6. **The context bot never opens anything** (Okey's item 4). The chooser is already beside the excerpt when the writer presses Generate context.
7. **Logs** carry counts only: files read, matches, outcome. Never the excerpt, a path or a line.

## Decisions (Okey, 2026-12-03: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| FS1 | Which groups are searched? | `chapters` and `manuscript`, the writer's own prose ("Drafts/Manuscript"). Not characters, locations or notes. |
| FS2 | How exact is a match? | Exact, with line endings and runs of whitespace folded. No case, quote or accent folding: text copied from a file matches itself. A light edit before pasting finds nothing, and Choose file is the way then. |
| FS3 | Is one match applied, or confirmed first (Okey's item 5)? | Applied, labeled "found", with ×. It's visible and one click undoes it. A search that couldn't read every file only offers it, since the excerpt might also be in a file it didn't read. |
| FS4 | Does editing the excerpt afterwards clear a found source? | No, as today for an editor source. A new paste replaces it, and emptying the excerpt clears it. |
| FS5 | Where's the host search? | A route beside the selection routes (`UIHandler` or `SourcesHandler`), reading through the same listing Passage Search reads. Never a path from the webview: the webview sends the excerpt and gets back a source the host found. |

## Completion criteria

- [ ] A paste with no source and one match in a fully read search gets the found source, with lines, and × clears it (tests).
- [ ] Several matches, or one in a partial search, offer Choose with each place and None (tests).
- [ ] No match changes nothing (test).
- [ ] An editor selection's source still wins, and the search isn't run (test).
- [ ] The context bot reads a found source's file (test; depends on the tech debt fix).
- [ ] Logs carry counts only (test).
- [ ] The help section on the Assistant tab explains it.

## Related files

- `packages/core/src/presentation/webview/components/tabs/AnalysisTab.tsx` (`handleExcerptNativePaste`, `.excerpt-meta`)
- `packages/core/src/presentation/webview/hooks/domain/useSelection.ts` (`requestSelectionVerify`)
- `packages/core/src/application/handlers/domain/UIHandler.ts`, `SourcesHandler.ts`
- `packages/core/src/infrastructure/context/` (`ContextResourceResolver.listGroupFiles`)
- [Tech debt: the context bot never reads its source](../../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md)
