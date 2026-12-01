# Feature #51: Gesture Playground Can Skip the Gesture Dictionary

**Date Identified:** 2026-11-29
**Status:** Designed (Fable, 2026-11-30). **The design awaits Okey's approval; nothing is built before that.** Small to medium. A short addendum to the Conversation Widgets ADR (2026-07-22) for the menu-only call.
**Priority:** Medium
**Origin:** Okey, 2026-11-29: "Generate gesture runway flag. The gesture runway report can be a little slow; on the widget there should be a flag to turn it on and off."

## What "the gesture runway report" is (confirmed by Okey, 2026-11-30)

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

## Design first (Okey, 2026-11-30)

**Fable designs the toggle before anyone builds it,** and the build waits
for Okey's approval of that design. The design covers:
- where the toggle sits beside Generate, its words, accessible name and
  keyboard behavior;
- the states: on and off before a run, during a run (progress with and
  without the `dictionary` stage), the result with and without a
  dictionary, and "Include the dictionary in the commit" unavailable, with
  its reason;
- narrow widths, in the Gesture Playground modal's own styles;
- **a note beside the toggle** saying that generating the Gesture Dictionary
  takes longer but can be more helpful. Fable writes the exact words.

The design goes in this folder (`design.md` and `assets/`, per-state PNGs,
no full-page sheets), as #42's and #47's did.

## Design

[design.md](design.md) (2026-11-30) has the on-screen design: where the
checkbox sits, its words and note, every state with its copy and accessible
names, and nine open questions (Q1–Q9), each with a recommendation. It
proposes no product code.

- **The checkbox sits directly above the generate button:** "Write the
  Gesture Dictionary first", with the note "Takes longer, but can be more
  helpful. It's a craft scan of the beat, written before the alternatives."
- **Off,** "Include the full Gesture Dictionary for the room" stays in
  place, unavailable, and its reason says the run made alternatives only.
- **The code refuses a commit, and More gestures, without a dictionary
  today.** The build must change the modal's gates, the host's draft
  validation and the config codec, which is more than this note's Idea
  section says.

![Before a run, off](assets/2-off-before-run.png)

![Result, alternatives only](assets/6-result-alternatives-only.png)

## Decisions (Okey, 2026-11-30: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| GP1 | On or off by default, and remembered how? | On by default (today's behavior), remembered per window. |
| GP2 | Where does it sit? | Beside Generate, as a checkbox, with a note that generating the Gesture Dictionary takes longer but can be more helpful. Fable's design sets the exact words. |

## Completion Criteria

- [ ] Fable's design is approved by Okey before the build starts.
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
