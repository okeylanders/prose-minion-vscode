# Epic: Workshop Saved-Item Screens (To-dos and Reactions)

**Status:** Started 2026-12-04 by the 2.18 bundle orchestrator. Lane A1 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/workshop-saved-screens`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Items

| # | Item | Note | State |
|---|---|---|---|
| 68 | A To-dos screen in the sessions menu; the Decisions widget retired | [note](../../features/feature-workshop-todos-screen/README.md), [design](../../features/feature-workshop-todos-screen/design.md) | Decided: T1–T6, design Q1–Q6. |
| 69 | A Reactions screen (a tab beside Bookmarks and To-dos), and `transcript.reactions` for personas | [note](../../features/feature-workshop-reactions-screen/README.md) | R1 decided. R2–R4 are leans put to Okey on 2026-12-04; slices 2 and 3 wait for his answer. |

## Slices

| # | Slice | Sprint branch | Waits for | State |
|---|---|---|---|---|
| 0 | Runway and ADR (new routes for the To-dos screen; the three-tab screen; the ADR 2026-11-07 D7 amendment and `transcript.reactions`, written with R2–R4 as leans and marked pending) | `sprint/saved-screens-00-runway` | — | Not started |
| 1 | #68: the To-dos screen, Complete / Dismiss / Reopen with Undo, Open session and Open at message, the Decisions widget retired, "tasks" → "to-dos" | `sprint/saved-screens-01-todos` | slice 0 | Not started |
| 2 | #69: the Reactions tab; the three menu items open one screen with three tabs | `sprint/saved-screens-02-reactions-screen` | slice 1; Okey's R2–R4 | Not started |
| 3 | #69: `transcript.reactions` for personas | `sprint/saved-screens-03-transcript-reactions` | slice 2; lane A2's recall slice merged into `release/v2.18.0` (see kickoff) | Not started |

## Defaults taken

| Where | Default | Why |
|---|---|---|

## Decisions added by the orchestrator

- **E1.** The optional fold-in ([to-do legacy overflow identities](../../tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md)) is not in this epic; lane D2 may take it after slice 1 merges.
