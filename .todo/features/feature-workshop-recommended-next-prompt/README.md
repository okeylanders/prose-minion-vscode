# Feature #75: Recommended Next Prompt

**Date Identified:** 2026-12-08
**Status:** **Built for 2.19** (2026-12-09, epic `epic/workshop-next-prompt`: [ADR addendum](../../../docs/adr/2026-12-04-workshop-trailer-repair.md#addendum-2026-12-09--recommended-next-prompt-75) #423, host #425, composer #428); release PR [#435](https://github.com/okeylanders/prose-minion-vscode/pull/435) approved and merged into `release/v2.19.0` 2026-12-09 (`7e9b142`); awaiting Okey's [live pass](../../epics/epic-workshop-next-prompt-2026-12-09/live-pass.md). Decided for 2.19 (Okey, 2026-12-08: ghost text that Tab accepts, one suggestion, 2.19). Small to medium; an addendum to [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md) (the trailer family), no new ADR. Leans R1–R7, revised for ghost text, are **confirmed as written** (Okey, 2026-12-08: "keep the leans as written, confirmed").
**Follow-up (Okey, 2026-12-09):** once the rest of 2.19 has merged, this feature's setting and prompt section become the second entry of #45's optional-instructions table ([drawings D9](../feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09)).
**Priority:** Medium
**Origin:** Okey, 2026-12-08: "Recommended Next Prompt: if the model wants to pre-populate the suggested text in the compose box it can choose to."

## The idea

When a persona can see an obvious next step, it can end its reply with a suggested next message. The suggestion shows in the empty composer as ghost text. **Tab** makes it the draft, ready to edit or send; typing anything else ignores it. The persona chooses whether to write one; most replies won't. Ghost text is never sent: only text the writer accepted or typed is.

## Decisions (Okey, 2026-12-08)

| # | Question | Decision |
|---|---|---|
| Q1 | Real draft text, or ghost text? | **Ghost text that Tab accepts.** Words the writer didn't write can't be sent by accident. |
| Q2 | One suggestion or several? | **One.** |
| Q3 | Which release? | **2.19** (the next round). |

## What exists (checked on `release/v2.18.0`)

- **The composer already takes text from outside, through one seam.** `useWorkshopRoom.seedComposerDraft(text, keepDraft?)` hands the composer a one-shot `draftSeed`, and `workshopComposerDraftAfterSeed` (`utils/workshop/workshopComposerDraft.ts`) decides the result:
  - a starter chip, or a widget or tool "ask" prefill, **replaces** the draft;
  - a text the host gives back (`keepDraft`: a refused send, Rewind's or Branch's restore) fills an empty composer, and otherwise goes **ahead of** what the writer typed, with a blank line between (PR #264 P2-1: a restore never loses newer typing).

  Ghost text doesn't need this seam: Tab accepts only into an empty composer, so the draft simply becomes the suggestion.
- **Starters are code-owned** (`WorkshopOpenChatStart`, `WORKSHOP_OPEN_CHAT_STARTERS`) and generic. Nothing a model writes reaches the composer today.
- **The closest precedent is the widget recommendation chip.** A persona recommends a widget, the chip draws in the reply's footer (`WorkshopTurnFoot`), and pressing it seeds an ask into the composer.
- **Reply trailers are one family** (`utils/workshopReplyControls.ts`, `extractWorkshopReplyControls`): memory proposals, file edits, edit offers, reactions, to-do status, locations, passage and category search, highlights, go-to-turn, split. Each kind is found in one pass, stripped from retained history, counted on `trailerOutcomes` (ADR 2026-11-17 D13–D15), and covered by ADR 2026-12-04's dropped-trailer warning, misspelled-tag drops and Try again (D1–D5).
- **A reply made only of trailers gets a host line** (`workshopTrailersOnlyReplyLine`, e.g. "Updated to-dos.").
- **The composer's keys already have rules** (Everyday Conveniences round two, item G): while an `@` option is active, Enter and Tab pick it, and nothing acts during an IME composition. Tab otherwise moves focus, as the browser does.

## Leans R1–R7 (Ada's, revised for ghost text; confirmed by Okey, 2026-12-08)

| # | Question | Lean |
|---|---|---|
| R1 | How does a persona suggest? | A new trailer, `<prose-minion-next-prompt>`, holding plain text: **at most one per reply**, from host and guest replies alike. Never in an edit offer's answer or a search-results delivery: those runs have fixed formats. Bounds go in `PROMPT_BUDGETS.workshopNextPrompt`; the lean is 600 characters, at most 4 lines. An over-bound, empty or second frame is dropped and counted, never cut. |
| R2 | When does the ghost show? | **Derived, never an event:** while the composer's text is empty, the room's latest turn is a persona reply holding a suggestion, and the message would go to that persona (the chat target is the suggester). So it survives a reload and follows Rewind, and it comes back if the writer empties the draft again. It goes once the writer sends anything, since the latest turn is then the writer's. Staged attachments don't hide it. |
| R3 | How does it draw? | As the composer's placeholder, in place of the usual one, so a screen reader reads it as a placeholder. A slim hint beneath: "Tab to use Jill's suggestion · Esc to dismiss". |
| R4 | The keys | **Tab** in an empty composer with a ghost showing makes the suggestion the draft, with the caret at its end. Anywhere else Tab is unchanged: an active `@` option still takes it, and with a draft or no ghost it moves focus. **Escape** dismisses the ghost for that reply (webview state, not persisted), so the next Tab moves focus. Nothing acts during an IME composition. **Enter** in an empty composer sends nothing, as now: the ghost is never sent. |
| R5 | A setting? | `proseMinion.workshop.nextPrompt.suggestions`: on (default) or off. Off leaves out the prompt section and drops a stray trailer, counted. A mid-room change takes effect from the next turn, through the system-prompt rebuild (as the memory suggestion level does). |
| R6 | What's stored, and who hears about it? | An optional, exact turn field, `nextPrompt` (the text, already bounded), with no `schemaVersion` bump (ADR 2026-07-30). Retained history strips the trailer, as it does every trailer. The persona isn't told whether the writer used it: the writer's next message speaks for itself. `trailerOutcomes` gains a `nextPrompt` side (kept or dropped, with a closed reason), so ADR 2026-12-04's warning and Try again cover it for free. A reply of nothing else reads "Suggested a next message." |
| R7 | What does the prompt teach? | Suggest **only** when there's a clear next step the writer is likely to want, never as a habit. Write it as the writer would send it: first person, addressed to the persona or the room. Never instructions to yourself, never frame markers. A sync test holds the prompt to the budgets and the tag, as other trailers' tests do. |

**Dropped with ghost text:** the "Use suggestion" chip and the fill-only-if-empty seed mode in the first draft of this note. The ghost comes back whenever the composer is empty again, so nothing needs a chip.

### The stated tradeoff

A keyboard user who tabs through an empty composer while a ghost is showing accepts the suggestion instead of moving on. Escape, then Tab, moves on, and the hint says so. The ghost shows only right after a persona's reply, and only when that persona is the chat target, which keeps this rare.

### Safety and privacy

- **Model text in the placeholder is untrusted.** It is neutralized like any persona text (reserved frame markers encoded, control characters stripped) and clipped to the bound. Once accepted and sent, it is the writer's message and framed as one.
- **Logs** carry the reply's turn id, counts and drop reasons, never the suggestion's text.
- **Transcript export and recall omit it**, as an explicit include decision with a test: it's a UI aid, not part of the conversation.

## Completion criteria

- [x] A persona reply can end with one `<prose-minion-next-prompt>`, bounded, from host or guest (tests: kept, over-bound, empty, second frame, wrong run).
- [x] The ghost shows exactly while R2's conditions hold: after a reload and a Rewind; not after the writer sends, while the draft holds text, or while another participant is the chat target (tests).
- [x] Tab accepts into an empty composer; an active `@` option still takes Tab; with a draft or no ghost, Tab moves focus; Escape dismisses for that reply; IME and Enter behave as now (tests).
- [x] The placeholder and the hint are read by a screen reader (test of the accessible name or description).
- [x] `proseMinion.workshop.nextPrompt.suggestions` gates the prompt section and the ghost; the manifest and help tables are regenerated.
- [x] `nextPrompt` on a turn is optional and exact; a pre-feature session fixture keeps reading.
- [x] `trailerOutcomes` counts the kind; retained history, transcript export and recall leave the text out (tests).
- [x] The prompt section's sync test holds its bounds and tag to the codec.
- [x] The help section explains it (`packages/core/resources/help/workshop.md`, mapped in `help/index.json`), and AGENTS.md gets a short section.
- [x] Logs carry ids, counts and reasons only.

## Related files

- `packages/core/src/utils/workshopReplyControls.ts` (the trailer pass, the host lines)
- `packages/core/src/utils/workshopReplyTrailerFrames.ts`
- `packages/core/src/utils/workshopPromptFrames.ts` (reserved frame markers)
- `packages/core/src/application/services/workshop/WorkshopRunCompletion.ts`
- `packages/core/src/application/services/workshop/trailerOutcomes/` (the record, the drop reasons)
- `packages/core/src/presentation/webview/components/workshop/WorkshopComposer.tsx` (placeholder, Tab, Escape)
- `packages/core/src/presentation/webview/hooks/domain/workshop/controllers/useWorkshopComposerMentions.ts` (the `@` list's Tab rule)
- `packages/core/src/shared/constants/promptBudgets.ts`
- `packages/core/resources/system-prompts/workshop-personas/` (a new prompt section)
- `docs/adr/2026-12-04-workshop-trailer-repair.md` (the addendum)
