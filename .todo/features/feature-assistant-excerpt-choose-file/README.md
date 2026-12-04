# Feature #66: Choose a Whole File as the Assistant's Excerpt

**Date Identified:** 2026-12-03
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 16 ([#377](https://github.com/okeylanders/prose-minion-vscode/pull/377), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Decisions below stand as recorded.
**Priority:** Medium
**Origin:** Okey, 2026-12-03: "On the analysis sidebar tab Assistant, add a choose file button for the excerpt, and the user can pick a whole file."

## What exists (checked on `release/v2.18.0`)

- **The excerpt's header has one button, Paste** (`AnalysisTab.tsx`): the editor's selection, or the clipboard.
- **To analyze a whole chapter,** the writer opens it, selects all and pastes.
- **The excerpt holds up to 100,000 characters.** A longer paste is silently cut (`handleExcerptNativePaste`, `MAX_EXCERPT_LENGTH`). Each tool then applies its own limit; Scansion reads up to 2,000 words, for example.
- **The Lightbox already picks a file two ways:** the shared project picker, which lists configured groups, and "Explore project folders…", VS Code's own file dialog (`LightboxProjectPicker`, `LIGHTBOX_PICK_SOURCE_FILE`).

## Idea

1. **A "Choose file" button beside Paste,** with the accessible name "Choose a file for the excerpt".
2. **It opens a picker** (C1). The chosen file's whole text becomes the excerpt, and its source is the file, lines 1 to the end, the same shape as an editor selection's. So the context bot (after [its fix](../../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md)), Save and [#64](../feature-scansion-report-diagnostic-first-and-lines/README.md)'s lines all get it.
3. **The host reads the file.** The webview names it by catalog key, or the host's dialog returns it. The webview never sends a path.
   - The host reads only text files inside the workspace.
   - It refuses one over the excerpt's limit in words, and never cuts it silently (C2).
4. **The excerpt is replaced,** as Paste replaces it (C3).
5. **Logs** carry counts and outcomes, never a path or the text.

## Decisions (Okey, 2026-12-03: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| C1 | Which picker? | The Lightbox's pair: the shared project picker (configured groups), with "Explore project folders…" for any other text file in the workspace. It's one way of choosing a file across the app. If the shared picker can't be shown in the sidebar, use VS Code's file dialog alone, opened at the workspace. |
| C2 | A file over 100,000 characters? | Refused in words: "This file is about 31,000 words, more than the excerpt holds. Select a scene and use Paste." It's never cut, since the cut text would read as the whole file. |
| C3 | Confirm before replacing an excerpt the writer typed? | No, as Paste doesn't. The source line shows what replaced it. |

## Completion criteria

- [ ] Choose file puts the whole file in the excerpt with its source and lines (test).
- [ ] A file over the limit is refused in words, and the excerpt is unchanged (test).
- [ ] The webview never sends a path, and a file outside the workspace is refused (tests).
- [ ] The help section on the Assistant tab mentions it.

## Related files

- `packages/core/src/presentation/webview/components/tabs/AnalysisTab.tsx`
- `packages/core/src/presentation/webview/components/fulltab/ProjectResourcePickerModal.tsx`
- `packages/core/src/presentation/webview/components/lightbox/LightboxProjectPicker.tsx` (the pattern)
- `packages/core/src/application/handlers/domain/UIHandler.ts`, `SourcesHandler.ts`
- [#65 A pasted excerpt finds its file](../feature-assistant-excerpt-finds-its-file/README.md)
