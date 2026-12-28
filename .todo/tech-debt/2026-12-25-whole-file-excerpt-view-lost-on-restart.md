# After a restart, a whole-file excerpt is labelled with line numbers

**Date:** 2026-12-25
**Status:** In progress for 2.21.1 in [#525](https://github.com/okeylanders/prose-minion-vscode/pull/525) (Okey, 2026-12-28). Not caused by [#519](https://github.com/okeylanders/prose-minion-vscode/pull/519).
**Priority:** Low. Display only.
**Found in:** the fix session's live check of #519 in VS Code 1.151.1

## Problem

Choose a whole file as the Assistant's excerpt, then restart VS Code. The excerpt comes back as plain text with "Source: … · lines 1–6" instead of the whole-file view (the blurred text with the file's name over it).

`useSelection` keeps the view in `excerptIsWholeFile`, which its comment calls "view state only: never persisted", so it always starts false.

A report run on the restored excerpt should still save as a whole file, because `excerptSource` is persisted and carries its own `wholeFile` mark (from reading the code; not run).

## Fix

Start `excerptIsWholeFile` from the restored excerpt's `wholeFile` mark, if the text is still the file's unedited text. Editing the text already ends the view; check that it also clears the mark, so an edited excerpt can't come back as a whole file.

## Completion criteria

- An unedited whole-file excerpt looks the same after a restart.
- An edited one comes back as plain text.
- Tests cover both.

Related: `packages/core/src/presentation/webview/hooks/domain/useSelection.ts`, `packages/core/src/presentation/webview/components/tabs/AnalysisTab.tsx`
