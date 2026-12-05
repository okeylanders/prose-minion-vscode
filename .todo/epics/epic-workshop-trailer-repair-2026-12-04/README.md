# Epic: Dropped Trailers Show, the Helper Repairs Requests, and a Persona Opens a Saved Session

**Status:** Slices 0–4 merged into the epic (2026-12-05); slice 5 deferred to a [follow-up](../../features/feature-helper-persona-asks-repair/README.md). Complete 2026-12-05: in `release/v2.18.0` through release PR #417 (merge 4cf5e96, APPROVED at deb30f8, carried to 94f0e0a). Started 2026-12-04 by the 2.18 bundle orchestrator. Lane B of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/workshop-trailer-repair`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Items

| # | Item | Note | State |
|---|---|---|---|
| 71 | A dropped trailer shows in the thread; the helper repairs failed requests | [note](../../features/feature-helper-repairs-tool-calls/README.md) | H1a, H1b decided; H7 in flight elsewhere (`fix/workshop-trailer-host-line`, not this epic). H2–H10 decided by Okey on 2026-12-04 (yes; H3 keeps the door open for a future confidence-scored auto). Slice 3 deferred to a follow-up. |
| 70 | A persona opens a saved session in a new tab, at a message | [note](../../features/feature-workshop-persona-opens-saved-session/README.md) | O1 decided; O2–O5 decided by Okey on 2026-12-04 (yes). |

## Slices

| # | Slice | Sprint branch | Waits for | State |
|---|---|---|---|---|
| 0 | Runway and ADR (the trailer warning's display view; Dismiss on the turn; the third directed-run kind; the `tool-call-repair` helper policy and its setting; the engine seam; #70's saved ref kinds on `<prose-minion-go-to-turn>` and their drop reasons) | `sprint/trailer-repair-00-runway` | — | Merged: PR #387 (`0277b06`); [runway](runway.md), [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md) |
| 1 | #71 slice 1a: the centered warning under a reply with dropped trailers, Dismiss, misspelled tags as drops | `sprint/trailer-repair-01-warning` | slice 0; H7 (PR #383) merged into `release/v2.18.0`; the card-button tokens (lane D1, PR #389). The [design](../../features/feature-helper-repairs-tool-calls/design.md) is approved. | Merged: PR #401 (`ef58259`; D1–D3; D4 moved to slice 2) |
| 2 | #71 slice 1b: Try again as a directed run, with the helper's checked suggestion and host "Did you mean…" names; a trailer-only retry draws into the original bubble | `sprint/trailer-repair-02-try-again` | slice 1 (H2–H10 decided) | Merged: PR #408 (`83cb72e`; D4–D8; the helper's check covers Passage and Category Search) |
| 3 | #71 slice 2: a rejected capability call's correction carries a checked corrected call; a trailer written as a call gets that trailer's form | `sprint/trailer-repair-03-call-repair` | slice 2 | Merged: PR #413 (`b1d6589`; D9, D10) |
| 4 | #70: a saved ref on the go-to trailer draws Open in a new tab (at the message) | `sprint/trailer-repair-04-open-saved-session` | slice 3 (O2–O5 decided; the [design](../../features/feature-workshop-persona-opens-saved-session/design.md) is approved) | Merged: PR #416 (`8940270`; D12, D13) |
| 5 | #71 slice 3: the persona asks the helper (H5) | — | — | Deferred (Okey, 2026-12-04) to a follow-up after the live pass: [follow-up note](../../features/feature-helper-persona-asks-repair/README.md) |

## Defaults taken

| Where | Default | Why |
|---|---|---|
| ADR D4 | The dropped frames' text is kept on the reply turn, host-only and bounded (`droppedTrailerFrames`), built in slice 2 (moved from slice 1, which has no reader for it) | The text is kept nowhere today (counts only, trailers stripped from the turn and retained history), and Try again must still have it after a reload while the reply is the latest. |
| ADR D5 | A retry carries no `<workshop-trailer-outcomes>` line, reaction invite or edit-offer reminder | Its own frame says what was dropped; a press carries none either. |
| ADR D8 | The helper's repair call is not added to the reply's `usage` or `inferenceCalls` | It is the helper's call on its own model, as a memory draft is; the correction seam carries no usage today. The alternative (a nested-usage return) is named in the ADR for Okey. |
| ADR D12 | A new go-to reason `ambiguous-session`, and an optional `saved` mark on the go-to outcome side | Recall's `savedTurn` returns `ambiguous-session`; the #70 design's warning says "link to a saved session", which the record must know. |
| ADR D13 | The press reads the session before any tab opens, and checks ownership again after the read | The #70 design opens no tab when the session can't open; another tab may open the session during the read. |
| ADR D12 | Recall's saved search hits and saved bookmarks print `message {sessionId}/{turnId}`, so a persona copies the note's saved ref exactly | No recall result prints a turn ref today (the note assumed one did). Named `message`, not `ref`, so it can't be mistaken for a bookmark's ref. |
| ADR D1 | Highlights don't warn for a set the writer declined at the highlight prompt (`skipped`) | It's the writer's own choice, not a drop; found while building slice 1. |
| ADR D2 | Dismiss isn't refused while a run is going | No run reads the dismissal; only a session save or replacement blocks it. |
| ADR D8 (as built) | The helper is asked for Passage and Category Search frames only; other kinds retry with the reason, the frame and any names | H2 needs the kind's settlement run outside a commit, which only the paid searches have today. |
| ADR D7 (as built) | "Did you mean…" names come for search frames only, within a third of the written name's length | Only search frames name a group or file a listing answers; a fixed bound of 4 made every short group "near". |
| ADR D8 (as built) | A checked correction's own frame markers are written plainly in the retry frame; everything else in it is neutralized | The persona is asked to resend it; escaped markers invite a copy that is malformed again. |
| Runway | New logic goes in new modules; the files already past 500 lines (`WorkshopRunCompletion.ts`, `workshopReplyControls.ts`, the room handler, the session service, …) only gain wiring | The bundle's 500-line rule, against files that were already past it. |

## Decisions added by the orchestrator

- **E1.** Designs for the warning (#71) and the control (#70) come from a Fable session, saved as HTML in each feature folder. Slice 0 doesn't wait for them; slices 1 and 4 do. Both landed and were approved by Okey as drawn on 2026-12-04; slice 0's ADR folds them in.
