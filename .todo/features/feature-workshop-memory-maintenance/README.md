# Feature #49: The Helper Reviews Project Memory

**Date Identified:** 2026-11-29
**Status:** Designed on screen on 2026-12-03, provisionally (Ada is confirming with Okey that the "#47" he asked for is this feature); the design awaits Okey's approval. Medium. A helper task under ADR 2026-11-05 (one more policy, no engine change), with a short addendum for what Apply may write.
**Priority:** Medium
**Origin:** Okey, 2026-11-29

## In Okey's words

> Memory maintenance: a helper agent will scan through project memories to
> look for overlapping, redundant memories. Can also look for things like
> candidates for more concise wording, memories that don't seem worthwhile at
> all, etc.

## What exists

- **The helper agent runs tasks as policies** (`HELPER_TASK_POLICIES`:
  `memory-draft`, `project-locations`). A task brings its prompt section,
  input builder, exact decoder, bounds and a worked example. It proposes and
  never writes (ADR 2026-11-05).
- **The memory manager** (the sessions menu's **Memory…**,
  `WorkshopMemoryBrowserModal`) can toggle "load in full", delete, and open
  a note's file. A note is edited through the memory sheet. Project Memory's
  own write path is the only door (`saveWriterMemory` and the manager's
  actions).
- **Notes already have superseded and archived states** (the catalog counts
  them in `<more>`), so a change can be undone without a delete.

## Idea

1. **A "Review notes" button in the Memory modal** runs a new helper task,
   `memory-review`, over the notes in effect: id, kind, title, body, and
   whether each loads in full. It runs only on the press, like
   `project-locations`, so `helperDrafts` doesn't cover it.
2. **It proposes four kinds of change,** each with a one-line why:
   - **merge:** two or more notes that overlap, with a combined title and
     body;
   - **tighten:** a note that says the same in fewer words, with the
     shorter body;
   - **drop:** a note that doesn't seem worth keeping (stale, trivial, or
     already said elsewhere);
   - **retitle:** a title that doesn't say what the note holds.
3. **The decoder is exact.** Every id must be a note in effect, a merge
   names at least two, and text stays within `PROMPT_BUDGETS.helper.memoryReview`.
   A bad proposal is dropped and counted, never mended.
4. **The writer reviews each card and applies it, or doesn't.** Nothing
   applies itself.
   - **Merge:** writes the combined note (editable first) through Project
     Memory's write path, and marks the originals superseded by it.
   - **Tighten and Retitle:** show before and after, then save through the
     sheet's path.
   - **Drop:** archives the note.
   - Each card has Apply and Dismiss. Superseded and archived notes can be
     restored, so a wrong Apply isn't lost (MM1).
5. **A pinned note** ("load in full") can be proposed for any change, but its
   card says it's pinned (MM4).
6. **Price:** the button shows an approximate price on the helper's model
   ("Review notes · ≈ $0.02"), never a cap (MM3).
7. **Large libraries:** one call reviews up to a bound. Past it, notes are
   reviewed by kind, and the result says that overlaps across kinds weren't
   compared (MM2).
8. **Logs** carry counts and proposal kinds, never a title, a body or a why.

## Design

[On-screen design](design.md), provisional, as the [Memory board](../feature-memory-board-tab/design.md)'s companion. It awaits Okey's approval.

- **"Review memories · ≈ $0.02"** in the Memory modal's footer and the board's header. The result is a Review section above the memories; on the board, the notes a proposal names are marked "In review".
- **Four cards** (Merge, Tighten, Retitle, Drop), each with its why, now and after, one line saying what Apply does, and Apply and Dismiss. An applied card folds to a line with Undo.
- **What changes this note's plan:** superseded is derived, so a merge is one new file (its design.md, finding 2); and a Tighten or Retitle can be undone only while the review is open (its Q4).

![The four kinds of proposal](assets/03-proposals.png)

![The review on the board](assets/12-board-review.png)

## Decisions to make

| # | Question | Ada's lean |
|---|---|---|
| MM1 | Do Merge and Drop delete, or supersede and archive? | Supersede and archive, so every Apply can be undone. |
| MM2 | A library over the bound? | Review by kind, and say overlaps across kinds weren't compared. |
| MM3 | Ask before running, or show a price on the button? | A price on the button, no confirmation: the helper's model is cheap. |
| MM4 | Can a pinned note be proposed for a change? | Yes, marked as pinned on its card. |

## Completion Criteria

- [ ] `memory-review` is one more policy with its prompt section, exact
      decoder, bounds and a worked example held by a sync test; the engine is
      unchanged (`boundaries.test.ts`).
- [ ] Each kind of card applies only through Project Memory's write path:
      merges supersede, drops archive, tighten and retitle save (tests).
- [ ] Ids not in effect and over-bound text are dropped and counted (tests).
- [ ] Nothing changes without Apply; Dismiss changes nothing (tests).
- [ ] A help section explains Review notes.
- [ ] Logs carry counts and kinds only.

## Related Files

- `packages/core/src/infrastructure/api/services/helper/HelperTaskPolicies.ts` and `tasks/`
- `packages/core/src/shared/types/messages/workshop/projectMemoryManager.ts`
- `packages/core/src/presentation/webview/components/workshop/memory/WorkshopMemoryBrowserModal.tsx`
- `docs/adr/2026-11-05-helper-agent.md` and `docs/adr/2026-11-04-workshop-project-memory.md`
