# Feature #50: The Memory Modal Opens the Memory Settings

**Date Identified:** 2026-11-29
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 4 ([#365](https://github.com/okeylanders/prose-minion-vscode/pull/365), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Decisions below stand as recorded.
**Priority:** Low
**Origin:** Okey, 2026-11-29

## In Okey's words

> Include the memory graph in the sessions dropdown memory modal.

Then, on seeing that the Memory settings tab opens the same modal:

> I'm thinking that the project memories modal just needs to have a button
> that launches the settings modal, and goes to the memory tab
> automatically. Of course if it's launched by the memory settings, it'll
> essentially just look like it closed.

"The memory graph" is the Memory settings tab's block "Memories loaded in
full first, then the most recent": the three meters (Loaded in full, Titles
and summaries, Titles only), with the counts and the token estimate.

## What exists

- **Two ways open the same modal.** The sessions menu's **Memory…** and the
  Memory settings tab's **Manage memories…** both call `openMemoryManager`
  (`WorkshopApp.tsx`), which opens `WorkshopMemoryBrowserModal`.
- **From settings, the modal opens over them,** and the settings keep their
  drafts underneath (`WorkshopConversationBehaviorModal`, `onOpenMemoryManager`).
- **The settings modal always opens on its first tab.** Its tab is internal
  state (`useState(FIRST_TAB)`), with no way to ask for another.

## The design

1. **A "Memory settings" button in the Memory modal's header,** with the
   accessible name "Open memory settings". Pressing it closes the Memory
   modal and leaves the writer on the settings' Memory tab, with its meters
   and list size.
2. **How the two paths differ:**
   - **Opened from the sessions menu:** the button opens the settings modal
     on its **Memory** tab, then closes the Memory modal.
   - **Opened from the settings' Memory tab:** the settings modal is
     already open underneath, on that tab, so the button only closes the
     Memory modal. It looks as if it just closed, with the drafts intact.
3. **The decision is WorkshopApp's,** from whether the settings modal is
   open (`behaviorModalOpen`). The Memory modal posts nothing and doesn't
   need to know how it was opened.
4. **The settings modal gains an optional tab to open on**
   (`WORKSHOP_CONVERSATION_SETTINGS_TABS`' `memory` id). Without it, it
   opens on its first tab as today.
5. **Focus:** after the press, focus lands on the settings' Memory tab
   button. When the button only closes the Memory modal, focus returns to
   **Manage memories…**, as closing the modal does today.

## Decisions

| # | Decision | By |
|---|---|---|
| G0 | **No meters in the Memory modal.** It gets a button to the Memory settings tab instead, which only closes the modal when settings are already open beneath. | Okey, 2026-11-29 |

## Completion Criteria

- [ ] From the sessions menu, the button opens the settings modal on its
      Memory tab and closes the Memory modal (test).
- [ ] From the settings' Memory tab, the button only closes the Memory
      modal; the settings and their drafts are unchanged (test).
- [ ] The settings modal opens on its first tab when no tab is asked for
      (test).
- [ ] Focus lands as described, and the button has its accessible name
      (tests).
- [ ] The help section on project memory mentions it.

## Related Files

- `packages/core/src/presentation/webview/components/workshop/memory/WorkshopMemoryBrowserModal.tsx`
- `packages/core/src/presentation/webview/components/workshop/WorkshopConversationBehaviorModal.tsx` (`tab`, `FIRST_TAB`)
- `packages/core/src/presentation/webview/WorkshopApp.tsx` (`openMemoryManager`, `behaviorModalOpen`)
- `packages/core/src/presentation/webview/components/workshop/settings/WorkshopMemorySettingsPanel.tsx`
