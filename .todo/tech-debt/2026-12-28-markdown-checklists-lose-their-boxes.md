# Checklists in rendered Markdown lose their checkboxes

**Date:** 2026-12-28
**Status:** Identified. Not caused by [#524](https://github.com/okeylanders/prose-minion-vscode/pull/524), whose review confirmed it.
**Priority:** Low. The text is all there, but done and not-done items look the same.
**Found in:** #524's release review

## Problem

`- [x] Name the guest` and `- [ ] Move the teapot` both draw as a plain bullet. Marked writes a disabled `<input type="checkbox">` for each, and `sanitizeMarkdownHtml` removes every input. So wherever a reply or report uses a checklist, its state is lost. Copy and Save keep the Markdown, so nothing is lost there.

The HTML transcript export should be checked too.

## Fix

Draw the state as text before the sanitizer runs: `☑` and `☐` in place of the bullet, with "done" and "not done" for a screen reader. Keep inputs forbidden in the sanitizer.

While there, consider a different bullet for each level of a nested list. #524 draws the same dot at every level.

## Completion criteria

- A checklist shows which items are done, in the sidebar, the Workshop and the HTML export.
- No `<input>` reaches the page from model or file text.
- Tests cover both states.

Related: `packages/core/src/presentation/webview/components/shared/MarkdownRenderer.tsx`, `packages/core/src/presentation/webview/index.css`
