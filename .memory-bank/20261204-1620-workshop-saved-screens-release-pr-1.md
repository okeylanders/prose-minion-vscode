# Workshop Saved-Item Screens: release PR 1 (slices 0–2)

**Date:** 2026-12-04 · **Lane:** A1 of the 2.18 bundle · **Epic:** [epic-workshop-saved-screens-2026-12-04](../.todo/epics/epic-workshop-saved-screens-2026-12-04/README.md) · **ADR:** [2026-12-04](../docs/adr/2026-12-04-workshop-saved-item-screens.md)

## Facts

- Slice 0 (runway, ADR) merged as PR #384; slice 1 (#68 To-dos screen) as PR #394; slice 2 (#69 Reactions tab, one screen with three tabs) as PR #402, merge commit `96124156`.
- The orchestrator split the epic into two release PRs: release PR 1 carries slices 0–2 now; slice 3 (`transcript.reactions`) follows in release PR 2 once lane A2's recall slice is in `release/v2.18.0`.
- The epic merged `release/v2.18.0` (through #398) before release PR 1.

## Decisions worth remembering

- `savedScreens/` holds one pager for every tab (`WorkshopSavedScreenPager`, a row port per tab) and the window's open-room directory (`WorkshopOpenRoomTodos`), the first core seam that acts in another tab's room; it is scoped to to-do status and revealing a turn.
- The reveal in another tab is one screen-wide route (`WORKSHOP_SAVED_SCREEN_REVEAL_AT`, with `part`), owned by the To-dos handler.
- R2–R4 decided by Okey; the Reactions design approved as drawn (Q1–Q4). Stated limits: a part lands only when drawn; the preview names the part under its heading; grouped by session, rows keep their session name (follow-ups on #69's note).

## Verification at release PR 1

- Full suite 1152 suites / 16262 tests; typecheck core, webview and extension; `npm run build`; lint 0 errors.
- Evidence: `docs/pr-reviews/evidence/epic-workshop-saved-screens/` (`todos/`, `reactions/`), dark and light at 760 and 1240.

## Open

- Slice 3 on `sprint/saved-screens-03-transcript-reactions`: `WorkshopRecallReactions`, `WorkshopLiveRoomReactions` and `WorkshopLiveRoomReactionReader` built and tested; the operation, codec, renderer and prompt grammar wait for A2.
- Live pass: `.todo/epics/epic-workshop-saved-screens-2026-12-04/live-pass.md`, slice 1 and slice 2 lines.
