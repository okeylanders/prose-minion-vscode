# Epic: Dropped Trailers Show, the Helper Repairs Requests, and a Persona Opens a Saved Session

**Status:** Started 2026-12-04 by the 2.18 bundle orchestrator. Lane B of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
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
| 0 | Runway and ADR (the trailer warning's display view; Dismiss on the turn; the third directed-run kind; the `tool-call-repair` helper policy and its setting; the engine seam; #70's saved ref kinds on `<prose-minion-go-to-turn>` and their drop reasons) | `sprint/trailer-repair-00-runway` | — | Not started |
| 1 | #71 slice 1a: the centered warning under a reply with dropped trailers, Dismiss, misspelled tags as drops | `sprint/trailer-repair-01-warning` | slice 0; H7 merged into `release/v2.18.0`; the warning's design; the card-button tokens (lane D1) | Not started |
| 2 | #71 slice 1b: Try again as a directed run, with the helper's checked suggestion and host "Did you mean…" names; a trailer-only retry draws into the original bubble | `sprint/trailer-repair-02-try-again` | slice 1; Okey's H2–H10 | Not started |
| 3 | #71 slice 2: a rejected capability call's correction carries a checked corrected call; a trailer written as a call gets that trailer's form | `sprint/trailer-repair-03-call-repair` | slice 2 | Not started |
| 4 | #70: a saved ref on the go-to trailer draws Open in a new tab (at the message) | `sprint/trailer-repair-04-open-saved` | slice 3; Okey's O2–O5; the control's design | Not started |
| 5 | #71 slice 3: the persona asks the helper (H5) | `sprint/trailer-repair-05-persona-asks` | slice 4; Okey's call on whether it ships in 2.18 | Not started |

## Defaults taken

| Where | Default | Why |
|---|---|---|

## Decisions added by the orchestrator

- **E1.** Designs for the warning (#71) and the control (#70) come from a Fable session, saved as HTML in each feature folder. Slice 0 doesn't wait for them; slices 1 and 4 do.
