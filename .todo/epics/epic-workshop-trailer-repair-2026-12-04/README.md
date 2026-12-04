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
| 0 | Runway and ADR (the trailer warning's display view; Dismiss on the turn; the third directed-run kind; the `tool-call-repair` helper policy and its setting; the engine seam; #70's saved ref kinds on `<prose-minion-go-to-turn>` and their drop reasons) | `sprint/trailer-repair-00-runway` | — | In review: [runway](runway.md), [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md) |
| 1 | #71 slice 1a: the centered warning under a reply with dropped trailers, Dismiss, misspelled tags as drops | `sprint/trailer-repair-01-warning` | slice 0; H7 merged into `release/v2.18.0`; the warning's design; the card-button tokens (lane D1) | Not started |
| 2 | #71 slice 1b: Try again as a directed run, with the helper's checked suggestion and host "Did you mean…" names; a trailer-only retry draws into the original bubble | `sprint/trailer-repair-02-try-again` | slice 1 (H2–H10 decided) | Not started |
| 3 | #71 slice 2: a rejected capability call's correction carries a checked corrected call; a trailer written as a call gets that trailer's form | `sprint/trailer-repair-03-call-repair` | slice 2 | Not started |
| 4 | #70: a saved ref on the go-to trailer draws Open in a new tab (at the message) | `sprint/trailer-repair-04-open-saved` | slice 3 (O2–O5 decided); the control's design | Not started |
| 5 | #71 slice 3: the persona asks the helper (H5) | — | — | Deferred (Okey, 2026-12-04) to a follow-up after the live pass; the closing slice writes `.todo/features/feature-helper-persona-asks-repair/README.md` |

## Defaults taken

| Where | Default | Why |
|---|---|---|
| ADR D1 | The writer's warning has its own phrase table (`WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS`) beside the persona's | The persona's phrases speak to the persona ("you did not receive that link…"); the note pointed the warning at them. |
| ADR D1 | The warning names no group, file or quote, only fixed phrases | The note's example quoted a group name ("drafts"); the display view is codes and counts, never frame text, as the note's own rule says. |
| ADR D1 | A `duplicate` drop doesn't warn; `over-cap` and `extra` warn with Dismiss only; highlights warn on a rejected set, not on dropped places | Nothing was lost with a duplicate; a retry would step around a bound; a set's dropped places already show in its summary. |
| ADR D4 | The dropped frames' text is kept on the reply turn, host-only and bounded (`droppedTrailerFrames`) | The text is kept nowhere today (counts only, trailers stripped from the turn and retained history), and Try again must still have it after a reload while the reply is the latest. |
| ADR D5 | A retry carries no `<workshop-trailer-outcomes>` line, reaction invite or edit-offer reminder | Its own frame says what was dropped; a press carries none either. |
| ADR D6 | With prose, the retry's ask draws as a host line (like an edit offer's request line) | The new bubble needs its context; Okey's rule hides the asks only for a trailer-only answer. |
| ADR D8 | The helper's repair call is not added to the reply's `usage` or `inferenceCalls` | It is the helper's call on its own model, as a memory draft is; the correction seam carries no usage today. The alternative (a nested-usage return) is named in the ADR for Okey. |
| ADR D12 | Recall's saved search hits and saved bookmarks print `message {sessionId}/{turnId}`, so a persona copies the note's saved ref exactly | No recall result prints a turn ref today (the note assumed one did). Named `message`, not `ref`, so it can't be mistaken for a bookmark's ref. |
| ADR D12 | New go-to reasons `ambiguous-session` and `names-this-room` | Recall's `savedTurn` returns both outcomes; each needs a closed reason and phrase. |
| Runway | New logic goes in new modules; the files already past 500 lines (`WorkshopRunCompletion.ts`, `workshopReplyControls.ts`, the room handler, the session service, …) only gain wiring | The bundle's 500-line rule, against files that were already past it. |

## Decisions added by the orchestrator

- **E1.** Designs for the warning (#71) and the control (#70) come from a Fable session, saved as HTML in each feature folder. Slice 0 doesn't wait for them; slices 1 and 4 do.
