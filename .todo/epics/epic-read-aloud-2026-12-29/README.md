# Epic: Read Aloud (#61)

**Date:** 2026-12-29 · **Release:** 2.22.0, lane A · **Branch:** `epic/read-aloud`
**Status:** Done. Slices 1 to 4 merged into `release/v2.22.0` in [#541](https://github.com/okeylanders/prose-minion-vscode/pull/541), and slice 5 in [#542](https://github.com/okeylanders/prose-minion-vscode/pull/542) as `5425007ab`, both on 2026-12-29. Okey's [live pass](live-pass.md) is open. Started on 2026-12-29, on Okey's go-ahead. **Builder:** `session_01Urwcerbh4wJFS5Qx7p4pmC`
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) · **Spec:** [plan](../../features/feature-read-aloud-voice/plan.md), [draft ADR](../../features/feature-read-aloud-voice/adr-draft.md), [design](../../features/feature-read-aloud-voice/design.md)

## Slices

| # | Slice | Status | PR |
|---|---|---|---|
| 00 | The ADR moves to `docs/adr/` | Merged into the epic, 2026-12-29 | [#526](https://github.com/okeylanders/prose-minion-vscode/pull/526) |
| 6 | Listen becomes "Rhythm reading" | Merged into the epic, 2026-12-29 | [#527](https://github.com/okeylanders/prose-minion-vscode/pull/527) |
| 1 | Sound out of Cadence | Merged into the epic, 2026-12-29, after an outside review and two re-reviews | [#528](https://github.com/okeylanders/prose-minion-vscode/pull/528) |
| 2 | What it cost | Merged into the epic, 2026-12-29 | [#530](https://github.com/okeylanders/prose-minion-vscode/pull/530) |
| 3 | Choosing a model and a voice | Merged into the epic, 2026-12-29 | [#533](https://github.com/okeylanders/prose-minion-vscode/pull/533), in [#536](https://github.com/okeylanders/prose-minion-vscode/pull/536) |
| 4 | The measured rhythm; then thoughts, the three rhythm choices and the length estimate | Merged into the epic, 2026-12-29. It passed the [listening test](#the-listening-test) | [#534](https://github.com/okeylanders/prose-minion-vscode/pull/534), in [#536](https://github.com/okeylanders/prose-minion-vscode/pull/536) |
| 4b | One approval, checked the same way before every paid send | Merged into the epic, 2026-12-29 | [#538](https://github.com/okeylanders/prose-minion-vscode/pull/538) |
| 4c | Seven fixes from the builder's own review of slices 1 to 4 | Merged into the epic, 2026-12-29 | [#540](https://github.com/okeylanders/prose-minion-vscode/pull/540) |
| Release | Slices 1 to 4 into `release/v2.22.0` | Merged, 2026-12-29, as `f77fc76e2` | [#541](https://github.com/okeylanders/prose-minion-vscode/pull/541) |
| 5 | A persona's card | Merged into the epic, 2026-12-29 | [#539](https://github.com/okeylanders/prose-minion-vscode/pull/539) |
| Release | Slice 5 into `release/v2.22.0` | Merged, 2026-12-29, as `5425007ab` | [#542](https://github.com/okeylanders/prose-minion-vscode/pull/542) |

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
| An italic line inside double quotation marks isn't a thought. | Someone says it. |
| A note names up to 20 thoughts, then says "every other line set apart as a thought". | It keeps the note short on a page full of thoughts. |
| With no report for the passage, the third rhythm choice reads by the measure alone, and the setting is kept. | The reading still works, and nothing is run or charged for it. |
| For ElevenLabs the report only guides which words get weight. It adds no "[long pause]", which the trial had. | The measure already places the pauses. |
| Length is 200 words a minute plus 0.65 seconds a sentence. | Within a tenth of the three pages heard. |
| After a model picks the words to weight, the voice's price isn't read again (Ada). The account, provider and retention still hold. | The price is shown as approximate, the gap is seconds, and stopping there would waste the pick's charge. Stop works between the two. |
| A price, a sample's too, is withdrawn as soon as any choice changes, here or in Settings. | The writer never pays for something other than what was shown. |
| Kept audio is matched by its words and by which lines are thoughts. | The same words set in italics are another reading. |
| With no helper model, the rhythm uses pauses only, in one call. | The pauses need no model. |
| Right after an API key changes, a reading with the rhythm has no price to press until the word pick and the voice would be paid by the same account. | One press never charges two accounts. |
| An italic run is a thought only if it also begins where a sentence can. | "The key was *hers.*" isn't whispered. |
| If the model list loads but the chosen model has no working route, the panel names the model and offers "Choose another model" and "Check again". | The writer can see what's wrong and fix it there. |
| A `---` on the first line is front matter only when `key:` lines follow. | A selection can start at a scene break, and its first scene must be read. |
| When some measured words won't be read, the panel gives both counts before the press. | The writer sees what's left out before paying. |
| When a provider may keep text its safety checks flag, the price says so. | The list of models already did. |

## Paid calls

Each needs Okey's yes first. Planning made 13, for $0.45.

| Date | Calls | Okey's yes | Cost |
|---|---|---|---|
| 2026-12-29 | The listening test, 5 calls: Claude Haiku 5.5 picked words in the *Alice* passage and in a made-up tense scene; George read *Alice* with rhythm, the scene with thoughts and rhythm, and the scene with thoughts only. No retries. | Yes, up to $0.12 | About $0.075: the three readings $0.02596, $0.02504 and $0.02376; the two picks $0.00021 each, billed to Okey's own Anthropic key |

## The listening test

The recordings are with Okey in the builder's session, not in the repo. **Okey's verdict,** 2026-12-29: "read aloud sounded great last night when I tried it." The word-picking prompt stays as it is.

- **Words picked in *Alice*:** tired, twice, thought, mind, trouble, White.
- **Words picked in the scene:** lamp, Alice, there, hand, let. The model named 7, and the product's code kept the allowed 5.
- "thought" and "let" looked like weak picks on the page. Okey heard no problem.
- **Measured:** in both scene recordings the mid-paragraph thought is much quieter, and the volume comes back straight after it.
