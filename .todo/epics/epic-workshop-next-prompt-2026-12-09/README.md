# Epic: Recommended Next Prompt (2.19, lane C, #75)

**Status:** Slices merged 2026-12-09; release PR open. **Branch:** `epic/workshop-next-prompt`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 0 | ADR 2026-12-04 addendum: the `<prose-minion-next-prompt>` trailer, the `nextPrompt` turn field, the setting | `sprint/workshop-next-prompt-00-adr` | [#75 note](../../features/feature-workshop-recommended-next-prompt/README.md) Q1–Q3, R1–R7 | Merged: #423 (`ad9acd4`), [addendum](../../../docs/adr/2026-12-04-workshop-trailer-repair.md#addendum-2026-12-09--recommended-next-prompt-75) |
| 1 | Host: trailer, bounds, turn field, trailer outcomes, prompt section and setting | `sprint/workshop-next-prompt-01-host` | the addendum | Merged: #425 (`4e15032`) |
| 2 | Webview: the ghost placeholder, the hint, Tab and Escape; help | `sprint/workshop-next-prompt-02-composer` | the addendum | Merged: #428 (`5499945`) |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| N1 | Decoding the trailer's text | `\r\n` read as `\n`, trimmed, nothing else changed; bounds checked on that text |
| N2 | A Try again's answer | May carry a suggestion (so a dropped one can be sent again); edit-offer answers, search-results deliveries and tool sidecars drop it as `wrong-run` |
| N3 | The setting's type | A boolean, on by default; off also hides an existing ghost (the webview view leaves `nextPrompt` out) |
| N4 | The field's shape | `nextPrompt: { text }`, an object like `goToTurn: { ref }` |
| N5 | Drop reasons | `malformed`, `misplaced`, `duplicate`, `empty`, `oversized`, `off`, `wrong-run` |
| N9 | Escape with the `@` list open | The list keeps Escape; only with no list does Escape dismiss the ghost |
| N3 | A Conversation settings row for the setting | None: it lives in VS Code Settings, as `workshop.reactions.personas` does; the warning's "turned off" note names Settings for it |
| N5 | Try again on a `wrong-run` drop | Offered by the usual rules (a retry's answer may carry a suggestion) |
| N5 | The landed line after a trailer-only retry | "Jill's suggested next message is ready in the composer." (it never draws under the reply) |
| N4 | The pre-field fixture | `workshop-session-v2-before-next-prompt.json` is the latest released (v2.18) shape, copied from `…-before-description.json` |
| N7 | Which turn is "latest" | The last turn that is neither a divider nor a session line (a session-resumed line doesn't hide the ghost; a context change or any message does) |
| N7 | A locked composer | No ghost while the composer can't send (a run, a mutation in flight) |
| N8 | The hint's look | The composer hint's own style, one line above "Enter to send" |

