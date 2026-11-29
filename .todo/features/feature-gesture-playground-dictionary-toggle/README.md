# Feature #51: Gesture Playground Can Skip the Gesture Dictionary

**Date Identified:** 2026-11-29
**Status:** Idea. Small to medium. A short addendum to the Conversation Widgets ADR (2026-07-22) for the menu-only call.
**Priority:** Medium
**Origin:** Okey, 2026-11-29: "Generate gesture runway flag. The gesture runway report can be a little slow; on the widget there should be a flag to turn it on and off."

## What "the gesture runway report" is (Ada's reading; confirm)

Nothing in the code is called a runway. The Gesture Playground's **Generate**
makes one call that writes the **Gesture Dictionary** first, "a writer-facing
semantic scan generated before the menu in the same call", and then the
grouped menu (`WorkshopGesturePlaygroundDraft.dictionaryMarkdown`, `menu`).
- The menu waits for the dictionary. The progress stages are `requesting`,
  `dictionary`, `menu`, `validating`.
- So the dictionary is the slow part.

## Idea

1. **A toggle on the widget, beside Generate:** "Write the Gesture
   Dictionary first". On is today's behavior: slower, with the scan to read.
   Off asks for the menu only: faster and cheaper.
2. **Off sends a menu-only request:**
   - a prompt variant with no dictionary section;
   - a smaller output ceiling (`PROMPT_BUDGETS`);
   - progress that skips the `dictionary` stage.
3. **What changes with it off:**
   - the result has no dictionary, and the draft stores it empty (the host
     always writes the field, so the persisted config codec stays exact);
   - **"Include the dictionary in the commit"** is unavailable, and says
     why;
   - the recovery that keeps a valid dictionary when the menu fails doesn't
     apply. A failed menu-only call fails as one call.
4. **More gestures and Regenerate all** follow the toggle.
5. **It's remembered** as a per-window UI preference, like "Include selected
   text" (GP1).

## A trade-off to check

The dictionary is a scan that may make the menu better grounded. Before
shipping, compare menus with it on and off for a few passages, and say in
the toggle's note if the menu-only menu is thinner.

## Decisions to make

| # | Question | Ada's lean |
|---|---|---|
| GP1 | On or off by default, and remembered how? | On by default (today's behavior), remembered per window. |
| GP2 | Where does it sit? | Beside Generate, as a checkbox with a short note: "Slower; gives you the scan to read." |

## Completion Criteria

- [ ] With the toggle off, Generate sends the menu-only request, and the
      draft has an empty dictionary; with it on, nothing changes (tests).
- [ ] "Include the dictionary in the commit" is unavailable with no
      dictionary (test).
- [ ] More gestures and Regenerate all follow the toggle (tests).
- [ ] The menu-only prompt and its worked example decode through the
      production codec, held by a sync test.
- [ ] A live comparison of menus with the dictionary on and off is recorded
      in the PR.
- [ ] The Gesture Playground help section mentions the toggle.

## Related Files

- `packages/core/src/presentation/webview/components/workshop/widgets/gesturePlayground/WorkshopGesturePlaygroundModal.tsx`
- `packages/core/src/shared/types/messages/workshop/gesturePlayground.ts`
- `packages/core/src/infrastructure/api/services/widgets/GesturePlaygroundService.ts`
- `packages/core/src/application/handlers/domain/workshop/widgets/gesturePlayground/WorkshopGesturePlaygroundHandler.ts`
