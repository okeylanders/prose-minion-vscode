# In a narrow sidebar, the title overlaps the OpenRouter balance

**Date:** 2026-12-28
**Status:** Identified. Not new in 2.21.1: the header's own rules are the same as in 2.20.0 (compared in the code, not run there).
**Priority:** Low. Cosmetic, and only near VS Code's narrowest sidebar.
**Found in:** 2.21.1's installed smoke, at about 300px

## Problem

At about 300px, "Prose" in the sidebar's title runs under the balance's status dot, and the subtitle wraps to one word a line. At 440px the header is fine.

`.app-header.pm-header` is a row of the brand and the balance. The brand can shrink (`min-width: 0`), but its title's words can't, and the balance doesn't give way.

`docs/pr-reviews/evidence/saved-reports/whole-dark-300.png` shows it too.

## Fix

Let the header wrap below about 360px, so the balance sits on its own line under the brand. Or drop the subtitle there.

## Completion criteria

- At 250, 300 and 360px nothing overlaps, with a balance shown and without.
- At 440px and wider nothing changes.

Related: `packages/core/src/presentation/webview/index.css` (`.app-header.pm-header`, `.pm-brand`, `.pm-balance-rows`)
