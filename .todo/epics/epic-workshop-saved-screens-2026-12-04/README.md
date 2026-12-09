# Epic: Workshop Saved-Item Screens (To-dos and Reactions)

**Status:** Complete 2026-12-05: in `release/v2.18.0` through release PRs #405 (slices 0–2, merge 611706a) and #415 (slice 3, merge d14bbcb). Started 2026-12-04 by the 2.18 bundle orchestrator. Lane A1 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/workshop-saved-screens`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Items

| # | Item | Note | State |
|---|---|---|---|
| 68 | A To-dos screen in the sessions menu; the Decisions widget retired | [note](../../features/feature-workshop-todos-screen/README.md), [design](../../features/feature-workshop-todos-screen/design.md) | Decided: T1–T6, design Q1–Q6. |
| 69 | A Reactions screen (a tab beside Bookmarks and To-dos), and `transcript.reactions` for personas | [note](../../features/feature-workshop-reactions-screen/README.md) | R1 decided. R2–R4 decided by Okey on 2026-12-04 (yes, as written). |

## Slices

| # | Slice | Sprint branch | Waits for | State |
|---|---|---|---|---|
| 0 | Runway and ADR (new routes for the To-dos screen; the three-tab screen; the ADR 2026-11-07 D7 amendment and `transcript.reactions`, written with R2–R4 as leans and marked pending) | `sprint/saved-screens-00-runway` | — | Merged (PR #384) |
| 1 | #68: the To-dos screen, Complete / Dismiss / Reopen with Undo, Open session and Open at message, the Decisions widget retired, "tasks" → "to-dos" | `sprint/saved-screens-01-todos` | slice 0 | Merged (PR #394) |
| 2 | #69: the Reactions tab; the three menu items open one screen with three tabs | `sprint/saved-screens-02-reactions-screen` | slice 1; Okey's R2–R4 | Merged (PR #402) |
| 3 | #69: `transcript.reactions` for personas | `sprint/saved-screens-03-transcript-reactions` | slice 2; lane A2's recall slice merged into `release/v2.18.0` (see kickoff) | Merged (PR #411) |

**Two release PRs** (orchestrator, 2026-12-04): release PR 1 carries slices 0–2 (#68, and #69's screen) into `release/v2.18.0` now. Slice 3 (`transcript.reactions`) follows in release PR 2 from this same epic, once lane A2's recall slice is in `release/v2.18.0` and slice 3 merges into the epic.

## Defaults taken

| Where | Default | Why |
|---|---|---|
| ADR D2 | The open room's to-do rows come from the snapshot, with no live-rows route. | The snapshot's `todos` is the whole list (unlike bookmarks' message window). |
| ADR D3 | The saved-session page reads the store's paged walk in a new `todoBrowser/` folder, not recall. | Recall's document strips the finding and original wording the design's Details shows. |
| ADR D4 | Undo restores the `closedBy` the screen's change cleared. | "Reverses the screen's own change": a persona's receipt Undo keeps matching. |
| Slice 1 | The host's error strings for malformed rail actions ("Task action must include an id") keep their wording. | Q1 renames what the rail shows; those strings are developer-facing, and tests pin them. |
| Slice 1 | Screenshots use dark and VS Code's light body class; the Workshop keeps its one warm-dark palette in both. | The Workshop has no light theme. |
| ADR D5 | A change to a session open in another tab goes through a window-level directory of open rooms. | T5 says "through that tab's room"; nothing in core reached another tab. |
| Slice 2 | `todoBrowser/` became `savedScreens/`: one pager for every tab, with a row port per tab; `CoreServices.workshopSavedScreens`. | Two tabs walk the same pages; a second pager would duplicate the walk tracker and scope checks. |
| Slice 2 | The reveal in another tab is one screen-wide route (`WORKSHOP_SAVED_SCREEN_REVEAL_AT`, with `part`) answered `{ revealed }`, owned by the To-dos handler. | The To-dos and Reactions tabs need the same reveal; the To-dos handler is already the room's actor. |
| Slice 2 | The Reactions preview names the part under its heading and shows the reply whole. | Labelling each part in the body needs the text sheet to draw parts; recorded as a follow-up on #69's note. |
| Slice 2 | The To-dos tab's Show chips moved to the shared `pm-ws-marks-filter`. | #69's design finding 6. |
| Slice 3 | `transcript.reactions` continues from a position (`<start>`), not a page. | A list the window cuts short would strand its cut rows under a fixed page; the next call starts at the first message left out (PR #411 review). |
| Slice 3 | A list is withheld from the room when any matching message, shown or not, is an open-room turn the room could not see. | Its total and positions count every match (PR #411 review). |
| Slice 3 | A list whose first message does not fit is refused as `recall-context-window`, with no next call. | A list that showed nothing would name its own position again (PR #411 re-review). |
| Slice 3 | Reactions are named by registry id or label, never a glyph; a reactor is `writer` or `persona`. | One vocabulary with the store and the palette (`WORKSHOP_REACTIONS`). |

## Decisions added by the orchestrator

- **E1.** The optional fold-in ([to-do legacy overflow identities](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md)) is not in this epic; lane D2 may take it after slice 1 merges.
