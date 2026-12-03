# Cadence labels cannot tell two same-named files apart

**Date:** 2026-12-03
**Status:** Open
**Priority:** Medium
**Found in:** PR #360 (Astra re-review P2-1; release review F-06, rated P3)

## Problem

Cadence names a source by its file's base name (`VsCodeEditorContext`'s capture, then `CadenceSnapshots.describe`). Measure `draft-a/chapter-1.md` as a whole file, open `draft-b/chapter-1.md`, and the live source line and the frozen-measurement line both read "chapter-1.md · the whole file".

Two paid actions read the frozen measurement: **Listen** (since #355) and the **Scansion Report** button (#360). Either can be pressed with the editor on the other file, and the label gives no sign. The report that comes back does show which passage was read: Scansion opens with the host's Measured table, and Listen's cards quote sentences.

## Why it was not fixed in #360

The label is Cadence's own, shared by the source line, the measured header, Listen's quote, the pronunciation sheet, Copy and the packaged visual evidence. Changing it is a Cadence-wide change with its own evidence run, not a Scansion fix.

## Options

1. **A workspace-relative label, for display only.** `CadenceEditorCapture` gains a display path (relative to its workspace folder; the base name outside one). It never enters a provider request or a log.
2. **Warn by identity.** The live preview and the measurement each carry an opaque source identity; when they differ, the frozen line says "a different file from the one open now" and the paid buttons describe it.

Option 2 is smaller and also covers two unsaved documents; option 1 reads better day to day. They can be combined.

## Related files

- `apps/vscode-extension/src/platform/vscode/VsCodeEditorContext.ts`
- `packages/core/src/platform/CadenceEditor.ts`
- `packages/core/src/application/services/cadence/CadenceSnapshots.ts`
- `packages/core/src/presentation/webview/components/metrics/cadence/CadencePanel.tsx`

## Done when

- With two same-named files in different folders, the writer can tell before pressing Listen or Scansion Report which one the measurement froze.
- No absolute path reaches a provider request or a log.
- A test covers the same-name case for both buttons.
