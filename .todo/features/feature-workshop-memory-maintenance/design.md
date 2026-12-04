# The Helper Reviews Project Memory: On-screen Design

**Date:** 2026-12-03
**Status:** Design approved by Okey on 2026-12-03, with every recommendation in its questions table. No product code.
**Feature:** [README](README.md) (#49). MM1–MM4 are open; this design recommends on each.
**Mockups:** [`assets/`](assets/), built on the full tabs' own stylesheets.
**Companion:** [#63, the Memory board](../feature-memory-board-tab/design.md). This design sits on that board and in the Memory modal.

> **No longer provisional.** Okey asked for a design of "#47", which shipped in
> 2.17, and Ada read that as #49. Okey approved this design with the other five
> on 2026-12-03.

## Summary

- **One button, with its price:** "Review memories · ≈ $0.02". It lives in
  the Memory modal's footer and in the Memory board's header.
- **The result is a Review section above the memories,** the same in both
  places. On the board it is a lane above the bands, and the notes a
  proposal names are marked "In review".
- **Four kinds of card:** Merge, Tighten, Retitle and Drop. Each has its
  why, what is there now, what it would become, one line saying exactly
  what Apply does, and **Apply** and **Dismiss**.
- **A card that names a memory loaded in full says so,** with the manager's
  eye and "Loads in full".
- **An applied card folds to one line with Undo.** A dismissed one folds
  with **Bring back**.
- **Nothing changes without Apply,** and every Apply goes through Project
  Memory's own write path.

![The four kinds of proposal](assets/03-proposals.png)

## What the code does today

Read on `release/v2.18.0` and round three's branch, with #63.

| # | The note says | The code says |
|---|---|---|
| 1 | "Review notes", and "pinned". | On screen they are **memories**, and pinned is **Always load in full**, with a "Loaded in full" badge. This design says "Review memories" (Q1). |
| 2 | Merge "marks the originals superseded". | **Superseded is derived, never stored.** A memory is superseded while another readable memory lists it in `supersedes`. So a merge is one new file that names its originals, and the originals are never rewritten. That is the cleanest of the four changes. |
| 3 | "Superseded and archived notes can be restored, so a wrong Apply isn't lost." | True for Drop (archive, then Restore). **Not the same for the others:** undoing a merge means removing the combined memory (its `supersedes` is what holds the originals down), and a Tighten or Retitle rewrites a file in place, so the old text survives only as long as something keeps it (Q4). |
| 4 | A merge names "at least two". | A memory can supersede at most 8 (`PROJECT_MEMORY_LIST_ENTRIES.supersedes`). A merge of more than 8 can't be written. The decoder should hold a merge to 2–8. |
| 5 | A "Review notes" button in the Memory modal. | The modal is the shared saved-item browser. Its footer holds a note, **Open memory folder** and **New memory**; its `leading` slot already holds "Needs attention" above the list. The button goes in the footer and the review in the leading slot. |
| 6 | (Not mentioned.) | The manager marks a memory another window is editing as "Being edited" and holds its writes. A proposal for such a memory has to wait the same way. |
| 7 | (Not mentioned.) | Memory can be off (`proseMinion.workshop.projectMemory`). The manager still lets the writer edit and archive. Review should work too. |

## The button

| Part | Words |
|---|---|
| Label | **Review memories** · ≈ $0.02 |
| Accessible name | Review memories. About 2 cents, one call to {helper model}. |
| While the price is worked out | Review memories · pricing… |
| A model with no listed price | Review memories (no price shown; the name adds "No price is listed for this model.") |
| After a review | **Review again** · ≈ $0.02 |
| While it runs | **Reviewing…**, unavailable |

- **In the Memory modal** it is the first button in the footer, before Open
  memory folder (state 1).
- **On the board** it is in the header, between the search and New memory
  (state 13).
- **No confirmation** (MM3). The price is on the button, as it is on a
  Lightbox call's control.
- **The price is approximate, never a cap,** and follows the helper's model.
- **It is one review per window.** Started in the modal, it shows on the
  board too, and the other way round.

When it can't run it stays focusable (`aria-disabled`) and its reason is its
description, shown in the footer's note:

| Reason | Words |
|---|---|
| Fewer than two memories in effect | Nothing to review yet: there is one memory in effect. The helper compares memories with each other. |
| No API key | Add an OpenRouter key in Settings to review memories. |
| No folder, or several | The manager's own unavailable line. |
| Another write is in flight | Wait for the change in progress, then review. |

![Nothing to review yet](assets/11-nothing-to-review-yet.png)

## States

### 1. Before a review

![The button in the Memory modal](assets/01-review-button.png)

### 2. Running

![Running](assets/02-running.png)

| Part | Words |
|---|---|
| Heading | Reviewing memories… |
| Under it | The helper is reading 14 memories in effect. Nothing changes while it reads. |
| Progress line | Reading 14 memories… |
| Button | **Stop** |
| Stopped | Stopped. Nothing was changed. The call may still be charged. |

The list under the review stays usable. A memory edited while the review
runs makes any proposal for it stale (state 10).

### 3. The proposals

![The four kinds](assets/03-proposals.png)

| Part | Words |
|---|---|
| Heading | Review · 4 proposals |
| Under it | Nothing changes until you press Apply. Each change goes through Project Memory, and each can be undone here. |
| Button | **Close review** |

Every card has the same parts, in the same order:

1. **What it is:** a tag with an icon and a word (Merge 2 memories, Tighten,
   Retitle, Drop), then **Loads in full** when any memory it names is set
   to load in full (MM4).
2. **Why:** one line, the helper's.
3. **Now:** each memory it names, with its kind's icon, its title and its
   summary.
4. **After:** what it would become, with a green left edge and its own
   label.
5. **What Apply does:** one line, the host's fixed words.
6. **Apply**, **Dismiss**, **Edit first…** where there is text to edit, and
   **Show on the board**.

| Kind | After's label | What Apply does (the card's line) |
|---|---|---|
| Merge | Combined · {kind}, with "118 words → 64" | Apply saves the combined memory and marks the 2 originals superseded. They stay under older memories. |
| Tighten | Shorter, with "41 words" against "86 words" | Apply replaces this memory's text. Its title, summary and kind stay as they are. |
| Retitle | New title | Apply changes the title only. |
| Drop | (none) | Apply archives it. It stays under older memories and can be restored. Nothing is deleted. |

- **Merge and load in full.** When any original loads in full, the line
  adds: "One of these loads in full, so the combined memory will too."
  (or "Both originals load in full, …").
- **A merge's whole text** is behind **Show the whole text**, a disclosure
  on the card. Its title and summary always show.
- **Edit first…** (Merge and Tighten) opens the memory sheet with the
  proposed text. Saving there is the Apply; cancelling returns to the card
  unchanged.
- **Apply's accessible name says the change:** "Apply: merge 2 memories",
  "Apply: archive A second key under the glass table".
- **Before and after are plain text.** No diff coloring: a tightened
  paragraph is a rewrite, and a word-by-word diff of one is noise.
- **A memory is named by one proposal at most.** The decoder keeps the
  first and drops later ones, so applying one card never invalidates
  another (Q7).

### 4. Applied and dismissed

![Applied and dismissed](assets/04-applied-and-dismissed.png)

| Card | Its line | Its control |
|---|---|---|
| Merge, applied | Merged into **{new title}**. 2 originals are superseded. | **Undo** |
| Tighten, applied | Tightened **{title}**: 86 words → 41. | **Undo** |
| Retitle, applied | Retitled **{old}** to **{new}**. | **Undo** |
| Drop, applied | Archived **{title}**. | **Undo** |
| Dismissed | Dismissed: retitle **{title}** | **Bring back** |

- **The heading counts what is left:** "Review · 1 proposal left", then
  "Review · all settled".
- **Undo puts back exactly what the card held:** it removes the combined
  memory, writes the earlier text or title back, or restores the archived
  memory. It writes only when the memory is still as Apply left it.
  Otherwise: "Couldn't undo: this memory has changed since. Open it to
  change it by hand."
- **Undo lasts as long as the review is open in this window.** Close review
  says so first when anything was applied: "Close the review? Undo for 2
  applied changes goes with it. Merged and archived memories can still be
  restored from older memories. A tightened or retitled memory keeps its
  new text." with **Close review** and **Keep it open** (Q4).
- **While Apply or Undo runs** the card's buttons wait and its line reads
  "Saving…". A refused write shows the host's sentence on the card as an
  alert, and the card stays as it was.

### 5. Nothing to propose

![Nothing to propose](assets/05-nothing-to-propose.png)

> **Nothing to propose.** It found none to merge, tighten, retitle or drop.

Under "The helper read 14 memories in effect."

### 6 and 7. A large library, reviewed by kind

![Reviewed by kind, running](assets/06-by-kind-running.png)

| Part | Words |
|---|---|
| The button, before | Review memories · ≈ $0.11 (its name: "…About 11 cents, 6 calls to {model}, one for each kind.") |
| Heading, running | Reviewing memories, one kind at a time… |
| Under it | This library is large, so each kind is read by itself: 6 calls. |
| Progress line | Canon · 2 of 6 kinds · 3 proposals so far |

![Reviewed by kind, the result](assets/07-by-kind-result.png)

The result carries one note above the cards (MM2):

> This library is large, so it was reviewed one kind at a time. Overlaps
> between kinds weren't compared: a decision and a canon memory that say
> the same thing won't show here.

- A kind with fewer than two memories is skipped and not charged.
- A single kind too large for one call is read in parts, and the note adds:
  "Canon was read in 2 parts; overlaps between the parts weren't compared."

### 8. Failed

![Failed](assets/08-failed.png)

| Cause | Words |
|---|---|
| Provider error | The review didn't come back: the provider returned an error. Nothing was changed, and the call may still be charged. |
| Unreadable or cut-off reply | The review came back in a form that couldn't be read. Nothing was changed. The provider may charge for this call. |
| The key changed | The API key changed while the review was running. Nothing was changed. |
| Timed out | The review took too long and was stopped. Nothing was changed. The call may still be charged. |

**Try again** carries the price.

### 9. Some kinds didn't come back

![Some kinds failed](assets/09-some-kinds-failed.png)

The proposals that did arrive are shown, with: "4 of 6 kinds were reviewed.
Themes and Ideas didn't come back, and those calls may still be charged."
**Review the rest · ≈ $0.03** runs only the missing kinds.

### 10. A memory changed, and proposals left out

![Changed since, and left out](assets/10-changed-since-and-left-out.png)

- **A stale card:** "One of these memories changed since the review.
  Dismiss this, or review again." Its Apply is `aria-disabled`, described
  by that line. The card has a dashed border.
- **A memory another window is editing:** the same shape, with "This memory
  is being edited in another window. Try Apply again when it's done."
- **Proposals the decoder dropped** are counted in one note: "2 proposals
  were left out: each named a memory that is no longer in effect, or ran
  past a limit." No title or text of a dropped proposal is shown.

## On the board

![The review on the board](assets/12-board-review.png)

- **The lane sits above the bands,** with the same heading, cards and Close
  review. Cards fill the row, 320px at least each.
- **Each note a proposal names is marked:** a dashed outline and a tag in
  words, "In review: merge", "In review: drop". Its accessible name gains
  the same words.
- **"Show on the board"** scrolls to the first note the card names and
  focuses it. From a note, opening it shows a line under its title:
  "The review proposes to merge this memory." with **Show the proposal**.
- **Applying shows on the board at once.** A merge's combined memory
  appears in its band; the originals leave (or turn dashed, with older
  memories shown). The board's status line says it once: "Merged. 2
  memories are now superseded."
- **A kind turned off in the rail** still shows its proposals in the lane.
  A card whose notes are hidden says "Its memories are hidden: turn on
  Ideas to see them."

![The button on the board](assets/13-board-button.png)

**From the modal,** "Show on the board" opens the board with the review in
its lane and closes the modal.

## Narrow widths

![The modal in a 480px tab](assets/narrow-03-proposals-480.png)

One card per row. The footer's buttons wrap under its note.

![The board in a 760px tab](assets/narrow-12-board-review-760.png)

The lane keeps two cards per row down to about 720px, then one.

## Accessibility

- **The review is a labelled region** ("Review · 4 proposals"). Its cards
  are a list; each card's name is "Proposal: merge 2 memories".
- **Announcements, each once,** through one polite status line:
  "Reviewing 14 memories.", "Review ready. 4 proposals.", "Nothing to
  propose.", "Merged. 2 memories are now superseded.", "Undone.",
  "Dismissed." By kind, progress is announced per kind, not per count.
- **Failures are visible alerts** and aren't repeated by the status line.
- **Focus.** When the review arrives, focus moves to its heading. After
  Apply or Dismiss, focus moves to the folded card's Undo or Bring back.
  After Close review, to the Review button.
- **Disabled controls stay focusable** with their reason as their
  description: the Review button, and a stale card's Apply.
- **Not color alone.** Each kind of proposal has its icon and word. "After"
  has a thicker left edge and its own label. Applied and dismissed differ
  by icon (a check, a cross) and by their words. Stale is dashed and said.
- **Keyboard.** Tab moves through a card's controls in order: the
  disclosure, Apply, Dismiss, Edit first, Show on the board. Nothing is
  drag-only.
- **Reduced motion.** Cards fold without animation.

## Questions, decided

Okey, 2026-12-03: "You answered your questions (or at least gave leans on them); those sounded right." Each recommendation below is the decision. MM1–MM4 are folded in.

| # | Question | Decision |
|---|---|---|
| Q1 | "Review notes" or "Review memories"? | **"Review memories",** with #63's Q2: one word for the whole feature, and the modal already says "memories". |
| Q2 (MM1) | Do Merge and Drop delete, or supersede and archive? | **Supersede and archive.** A merge is one new file; a drop is an archive. Nothing is deleted by Apply. |
| Q3 (MM3) | Ask before running, or a price on the button? | **A price on the button,** and the by-kind price on the same button when the library is large. |
| Q4 | How long can a Tighten or Retitle be undone? | **While the review is open in this window, and the card says so on closing.** Those two rewrite a file in place, so nothing on disk keeps the old words. If that isn't enough, the alternative is to make Tighten a new memory that supersedes the old one; I'd not start there, since it doubles the older memories for a wording change. |
| Q5 (MM4) | Can a memory that loads in full be proposed for a change? | **Yes, marked "Loads in full".** A merge of one keeps the combined memory loading in full, and says so. |
| Q6 (MM2) | A library over the bound? | **By kind, with the note saying what wasn't compared,** and the price for all the calls on the button before the press. |
| Q7 | Can two proposals name the same memory? | **No.** The decoder keeps the first. Otherwise applying one card silently breaks another. |
| Q8 | Is the button a generic "Apply", or the verb (Merge, Archive)? | **"Apply", as the other proposal cards say,** with the card's last line and the button's accessible name saying exactly what it does. |
| Q9 | Does the review survive closing the modal or reloading the window? | **It survives closing the modal and switching to the board. It doesn't survive a reload.** Nothing is saved; a new review costs two cents. |
| Q10 | Is there an "Apply all"? | **No.** Each change to the writer's memory deserves its own press, and a merge wants reading. |
| Q11 | Does it review older memories? | **No, only memories in effect,** as the note says. Older ones are already out of the way. |
| Q12 | Can the helper propose a change of kind ("this idea is canon now")? | **Not in this build.** It is a fifth proposal, and a kind change deserves the same before-and-after care. Worth filing. |
| Q13 | Does Review run when memory is off? | **Yes.** The manager already lets the writer tidy with memory off. |
| Q14 | Where does the review show when both the modal and the board are open? | **Both, one state.** Applying in one updates the other. |

## What the mockups are

- `assets/memory-review.css` holds every proposed rule, scoped to the
  frame (`[data-pm-frame="fulltab"]`) because the cards show in two tabs.
- `assets/memory-review.html` links the full tabs' stylesheets, #63's
  proposed board rules and that file. `memory-review-frames.js` builds the
  frames; the board frames reuse #63's templates
  (`../feature-memory-board-tab/assets/memory-board.js`).
- `assets/render.js` renders one PNG per state at 2x, cropped to the modal
  or the tab. `--sheet` adds a full-page sheet, which git ignores.
- Frames 2 to 11 show the modal without its head, which doesn't change.
- The memories are *Alice*. The helper's model name, the prices and the
  word counts are made up.
