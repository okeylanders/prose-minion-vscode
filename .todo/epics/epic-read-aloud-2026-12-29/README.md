# Epic: Read Aloud (#61)

**Date:** 2026-12-29 · **Release:** 2.22.0, lane A · **Branch:** `epic/read-aloud`
**Status:** Started on 2026-12-29, on Okey's go-ahead. **Builder:** `session_01Urwcerbh4wJFS5Qx7p4pmC`
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) · **Spec:** [plan](../../features/feature-read-aloud-voice/plan.md), [draft ADR](../../features/feature-read-aloud-voice/adr-draft.md), [design](../../features/feature-read-aloud-voice/design.md)

## Slices

| # | Slice | Status | PR |
|---|---|---|---|
| 00 | The ADR moves to `docs/adr/` | Merged into the epic, 2026-12-29 | [#526](https://github.com/okeylanders/prose-minion-vscode/pull/526) |
| 6 | Listen becomes "Rhythm reading" | Merged into the epic, 2026-12-29 | [#527](https://github.com/okeylanders/prose-minion-vscode/pull/527) |
| 1 | Sound out of Cadence | PR open. Reviewed twice, fixes in, waiting for a last look | [#528](https://github.com/okeylanders/prose-minion-vscode/pull/528) |
| 2 | What it cost | PR open, stacked on slice 1 | [#530](https://github.com/okeylanders/prose-minion-vscode/pull/530) |
| 3 | Choosing a model and a voice | PR open, stacked on slice 2 | [#533](https://github.com/okeylanders/prose-minion-vscode/pull/533) |
| 4 | The measured rhythm | PR open, stacked on slice 3. Its listening test waits for Okey's yes | [#534](https://github.com/okeylanders/prose-minion-vscode/pull/534) |
| 5 | A persona's card | Started | |

## Defaults taken

| Choice | Why |
|---|---|
| Closing the sidebar lets a paid call finish. | It's already paid for. The audio is found again by its text. |
| Words set as inline code are read; code blocks aren't. | A word in a sentence belongs to it. A block isn't prose. |
| The four Cadence buttons sit two by two. | They don't fit one row at sidebar width. |
| A model with no chosen voice uses its first listed one, shown before the press. | The press works at once, and the voice is never a surprise. |
| Recent voices are kept per model. | A voice belongs to its model. |
| The voice browsers are their own components. | The chat model browser stays as it was, apart from its filter's color. |
| The 2.18 notice and its screenshots still say Listen. | They describe 2.18. |
| When OpenRouter gives a call no id, the panel keeps "may still be charged". | The real cost can't be looked up without one. |
| A breath is marked after 8 syllables, unless fewer than 6 are left in the sentence. | A pause just before the end sounds wrong. |
| Notes for Gemini and similar models hold at most 40 places. | Longer notes cost more, and the model follows them less. |
| Picked words are reused until the window reloads. | The same passage isn't paid for twice in a sitting. |

## Paid calls

Each needs Okey's yes first. Planning made 13, for $0.45.

| Date | Calls | Okey's yes | Cost |
|---|---|---|---|
