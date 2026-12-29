# Rhythm reading opens its panel out of sight in a narrow sidebar

**Date:** 2026-12-29
**Status:** Resolved in 2.22.0 by [#542](https://github.com/okeylanders/prose-minion-vscode/pull/542). The panel comes into view when it opens. Progress, a failure and a stop already show inside the panel, just above **Start reading**.
**Priority:** Low
**Found by:** the read-aloud builder, trying [#541](https://github.com/okeylanders/prose-minion-vscode/pull/541) in a real VS Code window at 300 px

## What happens

Pressing **Rhythm reading** in the Cadence tab opens its panel below what's on screen, so the press looks like it did nothing. Read aloud had the same fault, and #541 fixes it there. The older panel (it was called Listen) was left alone.

## Fix

Bring the panel into view when it opens, the way read aloud's panel does after #541. Reuse that code rather than writing a second copy.

## Completion criteria

- [x] At 300 px, pressing Rhythm reading shows its panel without scrolling (test, and a look in a real VS Code window).
- [x] Progress, a failure and a stop show where the press was made.
