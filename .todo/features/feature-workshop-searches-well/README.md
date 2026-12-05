# Feature #57: A "Searched" Well Beside "Read In"

**Date Identified:** 2026-12-01
**Status:** Done: in `release/v2.18.0` (release PR #397, merge 6c58e35), lane C of the 2.18 bundle. Built in the [epic](../../epics/epic-workshop-searched-well-2026-12-04/README.md) (slice 1). Decided by Okey, 2026-12-01 (S1–S4).
**Epic:** [epic-workshop-searched-well-2026-12-04](../../epics/epic-workshop-searched-well-2026-12-04/README.md) (2.18 bundle, 2026-12-04).
**Merged:** into `release/v2.18.0` on 2026-12-04, PR #397 (merge `6c58e35`), APPROVED at `5a2962f`. Measures stay a later step (S1).
**Priority:** Low
**Origin:** Okey, 2026-12-01: "we should have another well below the read in, that lists the searches the model has done. … passage search, session search, and (maybe) the deterministic tool calls that we are doing now. Not file/catalog searches."

## What exists

- **The Read in well** (`WorkshopReadInPanel.tsx`, `WorkshopReadInLines.tsx`) lists what each persona read, from the room's manifest: file reads and file history. Each row has its time and a "superseded" mark when a later read replaced it.
- **Searches don't appear there:**
  - Passage Search and Category Search are cards in the thread;
  - `transcript.search` and the `measure.*` results are capability cards in their turn;
  - measures add no manifest row (Persona Measures ADR).

## Idea

- **A "Searched" well under Read in, with one row per search a persona ran:**
  - its kind: Passage Search, Category Search, Session search, or a measure;
  - what it asked (the question, the category or the query) and its scope;
  - when, by whom ("by Jill"), and what it found (counts);
  - pressing a row jumps to its card or turn.
- **Not file or catalog searches** (`resource.search`, `resource.catalog`), as Okey said.
- **Read from the ledger,** like Read in: no new session field.

## Decisions (Okey, 2026-12-01: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| S1 | Which kinds? | Passage Search, Category Search and session search first; measures as a second step if the well stays useful. |
| S2 | Grouped by kind, or in time order? | Time order, like Read in. Each row shows its kind. |
| S3 | Does a paid search the writer never ran (a card left un-run) appear? | No. Only searches that ran. |
| S4 | Show what it asked in full, or a short form? | One line, cut with an ellipsis; the full text is on the card. |

## Completion criteria

- [x] A Searched well under Read in lists each Passage Search, Category Search and session search a persona ran, in time order, with kind, a one-line ask, when, by whom and counts (tests).
- [x] A card left un-run doesn't appear; file and catalog searches never do (tests).
- [x] Pressing a row reaches its card or turn (test).
- [x] It's read from the ledger, with no new session field. An older session shows its searches (test with a pre-feature fixture).
- [ ] Measures join it only as a second step, once the well has proved useful.
- [x] The help section describes the well.

## Related files

- `packages/core/src/presentation/webview/components/workshop/WorkshopReadInPanel.tsx`, `WorkshopReadInLines.tsx`
- `packages/core/src/application/services/workshop/passageSearch/`, `recall/`, `measure/`
