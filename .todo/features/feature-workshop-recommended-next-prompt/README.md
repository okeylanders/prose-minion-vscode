# Feature #75: Recommended Next Prompt

**Date Identified:** 2026-12-08
**Status:** Idea, filed with leans (R1–R7). Not decided, not scheduled. Small to medium; an addendum to [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md) (the trailer family), no new ADR.
**Priority:** Medium
**Origin:** Okey, 2026-12-08: "Recommended Next Prompt: if the model wants to pre-populate the suggested text in the compose box it can choose to."

## The idea

When a persona can see an obvious next step, it can end its reply with a suggested next message. The suggestion lands in the composer as ordinary draft text, ready to edit or send. The persona chooses whether to write one; most replies won't. Nothing is ever sent without the writer pressing Enter.

## What exists (checked on `release/v2.18.0`)

- **The composer already takes text from outside, through one seam.** `useWorkshopRoom.seedComposerDraft(text, keepDraft?)` hands the composer a one-shot `draftSeed`, and `workshopComposerDraftAfterSeed` (`utils/workshop/workshopComposerDraft.ts`) decides the result:
  - a starter chip, or a widget or tool "ask" prefill, **replaces** the draft;
  - a text the host gives back (`keepDraft`: a refused send, Rewind's or Branch's restore) fills an empty composer, and otherwise goes **ahead of** what the writer typed, with a blank line between (PR #264 P2-1: a restore never loses newer typing).
- **Starters are code-owned** (`WorkshopOpenChatStart`, `WORKSHOP_OPEN_CHAT_STARTERS`) and generic. Nothing a model writes reaches the composer today.
- **The closest precedent is the widget recommendation chip.** A persona recommends a widget, the chip draws in the reply's footer (`WorkshopTurnFoot`), and pressing it seeds an ask into the composer. That chip seeds through the replacing path.
- **Reply trailers are one family** (`utils/workshopReplyControls.ts`, `extractWorkshopReplyControls`): memory proposals, file edits, edit offers, reactions, to-do status, locations, passage and category search, highlights, go-to-turn, split. Each kind is found in one pass, stripped from retained history, counted on `trailerOutcomes` (ADR 2026-11-17 D13–D15), and covered by ADR 2026-12-04's dropped-trailer warning, misspelled-tag drops and Try again (D1–D5).
- **A reply made only of trailers gets a host line** (`workshopTrailersOnlyReplyLine`, e.g. "Updated to-dos.").

## Leans (Ada's, for Okey to decide)

| # | Question | Lean |
|---|---|---|
| R1 | How does a persona suggest? | A new trailer, `<prose-minion-next-prompt>`, holding plain text: **at most one per reply**, from host and guest replies alike. Never in an edit offer's answer or a search-results delivery: those runs have fixed formats. Bounds go in `PROMPT_BUDGETS.workshopNextPrompt`; the lean is 600 characters, at most 4 lines. An over-bound, empty or second frame is dropped and counted, never cut. |
| R2 | When does it fill the composer? | **Only an empty composer, only on the reply's live arrival in its own room.** It is skipped when the writer has typed since sending (anything in the composer, or an IME composition in progress). It never fills on reload, restore, Open, Rewind, Branch, or in another tab. It never replaces typing, keeping PR #264's rule. It's ordinary draft text: editable, and sent only by the writer's Enter. |
| R3 | How does the writer know where it came from? | A slim line above the composer, "Suggested by Jill · Clear", that stays until the draft is sent, cleared or edited away. Clear (or Escape in an untouched suggestion) empties it. The text gets no special styling, so editing it feels like editing any draft. |
| R4 | What if the composer wasn't empty, or the writer cleared it? | A **Use suggestion** chip in the reply's footer (`WorkshopTurnFoot`, the row that holds edit offers and the widget chip), on **the latest persona reply only**, so old suggestions don't pile up. Pressing it uses the `keepDraft` rule: it fills an empty composer, or goes ahead of the writer's text with a blank line. It never replaces. |
| R5 | A setting? | `proseMinion.workshop.nextPrompt`: `fill` (default, as Okey asked), `chip` (the chip only, never a fill) or `off`. With `off`, the prompt section isn't added and a stray trailer is dropped and counted. A mid-room change takes effect from the next turn, through the system-prompt rebuild (as the memory suggestion level does). |
| R6 | What's stored, and who hears about it? | An optional, exact turn field, `nextPrompt` (the text, already bounded), with no `schemaVersion` bump (ADR 2026-07-30), so the chip survives a reload. Retained history strips the trailer, as it does every trailer. The persona isn't told whether the writer used it: the writer's next message speaks for itself. `trailerOutcomes` gains a `nextPrompt` side (kept or dropped, with a closed reason), so ADR 2026-12-04's warning and Try again cover it for free. A reply of nothing else reads "Suggested a next message." |
| R7 | What does the prompt teach? | Suggest **only** when there's a clear next step the writer is likely to want, never as a habit. Write it as the writer would send it: first person, addressed to the persona or the room. Never instructions to yourself, never frame markers. The first-pass target is "rarely": a sync test holds the prompt to the budgets and to the tag, as other trailers' tests do. |

### Safety and privacy

- **Model text entering the composer is untrusted.** It is neutralized like any persona text (reserved frame markers encoded, control characters stripped) and clipped to the bound. It is never sent on its own; once sent, it is the writer's message and framed as one.
- **Logs** carry the reply's turn id, counts and drop reasons, never the suggestion's text.
- **Transcript export and recall omit it**, as an explicit include decision with a test: it's a UI aid, not part of the conversation.

### The likely seams (to confirm at build time)

- `workshopComposerDraftAfterSeed` gains a third mode, **fill only if empty**, beside replace and `keepDraft`. The composer applies it in the same functional update it uses now, so a keystroke racing the fill wins.
- **Live arrival:** fill when the reply's own completion message reaches the panel (likely the `WORKSHOP_TURN` post for that turn), checked against the room revision on screen. A session-state snapshot never fills.
- **The chip** joins `WorkshopTurnFoot`, so a bubble gains no row (ADR 2026-11-10's footer rule).

## Open questions

1. **Real draft text, or ghost text?** The alternative is placeholder-style text that Tab accepts and any typing replaces, which rules out an accidental send of words the writer didn't write. **Lean: real text,** as Okey asked, with R2's empty-only rule and R3's line.
2. **Several options?** A persona could offer two or three suggestions as chips. **Lean: one for now;** options can follow if one feels thin.
3. **Which release?** 2.18 is at release prep. **Lean: the next round (2.19),** unless Okey wants it in 2.18 as one small slice.

## Completion criteria

- [ ] A persona reply can end with one `<prose-minion-next-prompt>`, bounded, from host or guest (tests: kept, over-bound, empty, second frame, wrong run).
- [ ] On live arrival, an empty composer fills with the suggestion. Typing since the send, an IME composition, a reload, a restore, Rewind, Branch or another tab never fills (tests).
- [ ] The "Suggested by …" line shows and Clear empties it (test).
- [ ] The latest reply's chip fills an empty composer or goes ahead of typing, never replacing it (tests).
- [ ] `proseMinion.workshop.nextPrompt` (`fill`, `chip`, `off`) gates the prompt section and the fill; the manifest and help tables are regenerated.
- [ ] `nextPrompt` on a turn is optional and exact; a pre-feature session fixture keeps reading.
- [ ] `trailerOutcomes` counts the kind; retained history, transcript export and recall leave the text out (tests).
- [ ] The prompt section's sync test holds its bounds and tag to the codec.
- [ ] The help section explains it (`packages/core/resources/help/workshop.md`, mapped in `help/index.json`), and AGENTS.md gets a short section.
- [ ] Logs carry ids, counts and reasons only.

## Related files

- `packages/core/src/utils/workshopReplyControls.ts` (the trailer pass, the host lines)
- `packages/core/src/utils/workshopReplyTrailerFrames.ts`
- `packages/core/src/utils/workshopPromptFrames.ts` (reserved frame markers)
- `packages/core/src/application/services/workshop/WorkshopRunCompletion.ts`
- `packages/core/src/application/services/workshop/trailerOutcomes/` (the record, the drop reasons)
- `packages/core/src/presentation/webview/utils/workshop/workshopComposerDraft.ts`
- `packages/core/src/presentation/webview/components/workshop/WorkshopComposer.tsx`
- `packages/core/src/presentation/webview/hooks/domain/workshop/useWorkshopRoom.ts` (`seedComposerDraft`)
- `packages/core/src/presentation/webview/components/workshop/editOffers/WorkshopTurnFoot.tsx`
- `packages/core/src/shared/constants/promptBudgets.ts`
- `packages/core/resources/system-prompts/workshop-personas/` (a new prompt section)
- `docs/adr/2026-12-04-workshop-trailer-repair.md` (the addendum)
