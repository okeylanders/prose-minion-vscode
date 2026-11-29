# Feature #50: The Memory Meters in the Memory Modal

**Date Identified:** 2026-11-29
**Status:** Idea. Small. No ADR.
**Priority:** Low
**Origin:** Okey, 2026-11-29: "Include the memory graph in the sessions dropdown memory modal."

## What "the memory graph" is (Ada's reading; confirm)

Nothing in the code is called a memory graph. The likely match is the block
in the **Memory settings tab** under "At the start of each conversation"
(`WorkshopMemorySettingsPanel`):
- three meters, for full notes, the list, and titles only;
- chips with the counts;
- amber lines for what doesn't fit and where it went.

It's built from `workshopMemoryTabView`'s `load`
(`WorkshopMemoryMeterView`), over the host's estimate, read through
`ProjectMemoryListSize`. The sessions menu's **Memory…** opens the memory
manager (`WorkshopMemoryBrowserModal`), which doesn't show it.

## Idea

- **Show the same block at the top of the Memory modal,** read-only: the
  meters, chips and amber lines.
- **One component, one view.** Lift the block out of the settings panel into
  a shared component, so both draw it from the same `load` view. Nothing
  computes it twice, and the meters keep their `meter` roles and accessible
  names.
- **It updates as the writer works in the modal.** Pinning a note or
  deleting one moves the meters, as the listing refreshes.
- **"Change list size…"** links to the settings tab's control (G1).

## Decisions to make

| # | Question | Ada's lean |
|---|---|---|
| G1 | Put the list-size control in the modal too, or link to it? | Link to it. The modal stays about the notes. |

## Completion Criteria

- [ ] The Memory modal shows the same meters, chips and amber lines as the
      settings tab, from one shared component and view (tests).
- [ ] Pinning or deleting a note in the modal updates them (test).
- [ ] The meters keep their roles and accessible names (test).
- [ ] The help section on project memory mentions it.

## Related Files

- `packages/core/src/presentation/webview/components/workshop/settings/WorkshopMemorySettingsPanel.tsx` (`MemoryMeter`)
- `packages/core/src/presentation/webview/hooks/domain/workshop/memory/workshopMemoryTabView.ts`
- `packages/core/src/presentation/webview/components/workshop/memory/WorkshopMemoryBrowserModal.tsx`
