# Feature #63: A Memory Board Tab (Sticky Notes by Category)

**Date Identified:** 2026-12-03
**Status:** Idea. Medium. M1–M4 open, with leans. Likely needs a design pass first.
**Priority:** Medium
**Origin:** Okey, 2026-12-03: "New tab: visualize memories: groups of post-its organized by memory category."

## What exists

- **Project memory notes** have a kind: `decision`, `canon`, `theme`, `idea`, `open-thread`, `preference` (`PROJECT_MEMORY_KINDS`, `shared/types/projectMemory.ts`). They also have a status (in effect, superseded, archived) and can be pinned.
- **Today they're seen** in the Memory manager modal (`WorkshopMemoryBrowserModal`, from the sessions menu and the settings Memory tab), as a list.
- **Full tabs exist** to build on: the Workshop and the Lightbox render through `FullTabShell`.
- **Writes have one path:** Project Memory's own (`WorkshopProjectMemoryHandler.saveWriterMemory` and the manager's routes).

## Idea

- **A full tab, "Memory board":** one column (or cluster) per kind, each note a sticky note showing its title and the start of its body.
  - Pinned notes are marked and sit first.
  - Superseded and archived notes stay behind a "Show older notes" toggle.
- **Opening a note** shows it whole, with the manager's actions (edit, pin, archive), all through Project Memory's existing write path. **No second way to write a note.**
- **Opened from** a command ("Open Memory Board"), the Memory manager, and the Workshop's sessions menu.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| M1 | Read-only first, or editable? | Read and act through the manager's existing actions (open, pin, archive); editing opens the manager's own sheet. |
| M2 | Drag a note to another kind's column to change its kind? | Later: it's an edit, and needs its own undo. |
| M3 | A design pass first? | Yes, a short one by Fable: the board's layout at narrow and wide widths, note colors per kind, and the empty state. |
| M4 | Pairs with [#49 memory maintenance](../feature-workshop-memory-maintenance/README.md)? | Yes. A board is where reviewing and tidying memories would feel natural. Design them together if both are picked up. |

## Completion criteria

To be written after the design pass.

## Related

- `packages/core/src/shared/types/projectMemory.ts`, `components/workshop/WorkshopMemoryBrowserModal.tsx`, `components/fulltab/FullTabShell.tsx`
- [#49 Memory maintenance](../feature-workshop-memory-maintenance/README.md), [#50 Memory modal settings link](../feature-workshop-memory-modal-settings-link/README.md)
