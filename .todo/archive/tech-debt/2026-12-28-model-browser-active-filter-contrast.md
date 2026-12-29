# The model browser's selected filter is hard to read in a light sidebar

**Date:** 2026-12-28
**Status:** Resolved in 2.22.0 by [#533](https://github.com/okeylanders/prose-minion-vscode/pull/533), released in [#541](https://github.com/okeylanders/prose-minion-vscode/pull/541). The selected filter now uses the theme's text colour and a check mark.
**Priority:** Low
**Found in:** #61's design work. The planning session measured it in a mockup that uses the product's stylesheet, not in the running product.

## Problem

The selected filter above the model list (`.mb-chip.active`) is coral text on a pale coral fill: about 2.2:1 in a light theme and 4.3:1 in a dark one. Our own text rule is 4.5:1.

Every model picker in the sidebar uses it.

## Fix

Give the selected filter ink that follows the theme, and keep the coral in its border and fill. #524 did the same for links, by mixing the accent with the text colour.

#61's slice 3 reuses this browser for voice models and already changes `followModeContrast.test.ts`, so it's a natural place to do it.

## Completion criteria

- The selected filter and its count reach 4.5:1 in light and dark themes, held by `followModeContrast.test.ts`.
- It still reads as selected without relying on colour alone.

Related: `packages/core/src/presentation/webview/index.css` (`.mb-chip`, `.mb-chip span`, `.mb-chip.active`), `components/shared/ModelBrowserModal.tsx`
