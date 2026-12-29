# Feature #61: A Voice Model Reads the Passage Aloud

**Date Identified:** 2026-12-03
**Status:** Merged into 2.22.0 on 2026-12-29 ([#541](https://github.com/okeylanders/prose-minion-vscode/pull/541), and the persona's card in [#542](https://github.com/okeylanders/prose-minion-vscode/pull/542)). Designed on screen and approved by Okey on 2026-12-03, with the design's recommendations as decisions (V2–V5 among them). Medium. **Planned for the next release** (Okey, 2026-12-28: "I think that'll be my next release. We'll use the voice models on openrouter."). V1 is answered: OpenRouter lists 56 speech models on 2026-12-28. **The plan is ready for Okey: [plan](plan.md)**, with the [investigation](investigation.md) and a [draft ADR](adr-draft.md). Revisits #31's R6 ("No audio playback for now").
**Priority:** Medium
**Origin:** Okey, 2026-12-03:

> Voice model to read aloud the passage. There can be a button in the cadence tab and the workshop persona could also tool the request and output a card with a play button. We could also keep the media file itself out of the turn and just put the link in the turn (right?). Maybe in the future we could give the persona a chance to analyze the sound to see if it aligns with the measure. Immediately though I wonder if it's worthwhile to pass up the measure report as context to the voice model (optional checkbox) to indicate rhythm of read.

## What exists

- **#31's R6** set audio playback aside "until a check of the voices in VS Code's webview". That was about the browser's built-in speech synthesis, which is free but whose voices vary by platform. This idea is a paid voice model instead.
- **Cadence measures** every passage (syllables, stress, breaths, sags), so a reading can be steered by real figures.
- **The persona paid-request card exists:** Passage Search and Category Search show a price, and the writer presses Run (ADR 2026-11-20 D16–D21). A read-aloud request fits the same card.
- **Large output stays out of the session file already.** Turns hold records and references. Saved reports go under `prose-minion/reports/`.

## Idea

1. **Play in Cadence:** a **Read aloud** button beside Measure and Listen. Price first ("≈ $…"), then generate, then a player.
2. **A persona can ask for it** with a reply trailer. The card shows what will be read, the voice, the price, and **Generate**; then a play button. **Nothing is spent until the writer presses Generate.**
3. **The audio file stays out of the turn.** Yes: the turn holds a reference (an opaque file key, its duration, the model and voice), never the audio.
   - **Where the file lives:** the extension's workspace storage, not the project folder, so it doesn't land in the writer's git repository.
   - **A file that's gone** reads "no longer available; generate again". The turn record is optional and exact, with no `schemaVersion` bump.
   - **Playback** goes through the webview's resource URI, with `localResourceRoots` and the CSP's `media-src` allowing that folder only.
4. **Rhythm guidance, an optional checkbox:** "Read with the measured rhythm". It sends the voice model short instructions drawn from the measure (where the breaths fall, which words carry stress), for models that take instructions. It's off by default, and the checkbox says the model may not follow them.
5. **Later:** a persona listens back with an audio-input model and compares the reading with the measure. Not in the first build.

## Design

[On-screen design](design.md). Okey approved it on 2026-12-03 and took its recommendations (its Q1–Q14).

- **"Read aloud" is a fourth button in the Cadence tool.** Its panel shows the voice model, the voice, "Read with the measured rhythm" and the price, then **Generate audio**, then a player.
- **A persona's card** is the paid-search card's shape: what will be read, the voice, the price and **Generate**, then the same player. The persona never hears the audio.
- **Decided: a bound of about 1,500 words** (its Q5), which replaces V3's lean; and, since "Listen" doesn't play sound, renaming Listen before 2.18 ships if that's still possible (its Q1).

![Read aloud, priced](assets/01-priced.png)

![The persona's card](assets/09-card-request.png)

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| V1 | Which voice model, and through which provider? | **Answered 2026-12-28: OpenRouter** (Okey). Its catalog has 56 speech models on a separate endpoint, `/api/v1/audio/speech`. 41 of them suit prose ([investigation](investigation.md)). |
| V2 | Where does the audio file live? | The extension's workspace storage, never the project folder. |
| V3 | How long can a reading be? | Cadence's own bound: one chapter at most (64 KiB), priced first. |
| V4 | Rhythm guidance on by default? | Off. **Okey, 2026-12-29: build it as a setting, shown where Generate is.** |
| V5 | Does a persona's request need the writer's press? | Yes, always, like the paid search cards. |

## Completion criteria

- [ ] Cadence's Read aloud prices, generates and plays a passage. The audio never enters the session file (tests).
- [ ] A persona's read-aloud trailer settles to a card that plays only after the writer presses Generate (tests).
- [ ] A missing audio file says so, and offers to generate again (test).
- [ ] The rhythm switch sends the measured rhythm only when it's on, and never changes the writer's text (test).
- [ ] The help section explains reading aloud, its price, and where the audio is kept.

## Related

- [#31 Cadence](../feature-read-aloud-cadence/README.md) (R6), [#62 Song from an excerpt](../feature-song-from-excerpt/README.md), [#5 Other providers](../feature-model-providers/README.md)
- `docs/adr/2026-11-20-passage-search.md` (D16–D21, the paid-request card)
