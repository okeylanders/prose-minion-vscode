# Read Aloud in 2.22: The Plan

**Date:** 2026-12-28 · **Feature:** [#61](README.md) · [Investigation](investigation.md) · [Draft ADR](adr-draft.md) · [Design](design.md)

## For Okey

**What you'd get in 2.22**

- **Read aloud in Cadence.** Measure a passage, see the price, press **Generate audio**, and listen: Play, a slider, the time.
- **A choice of 41 voice models and all their voices,** with search, favourites, and a short sample that reads your own first sentence.
- **A persona can offer to have a passage read.** The card shows what, which voice and how much. Nothing is spent until you press Generate.
- **What it really cost,** shown on the player afterwards.

![Read aloud, priced](assets/01-priced.png)

![The player](assets/03-player.png)

**What it costs to use.** About 1,500 words, ten minutes of listening:

| Voice model | About |
|---|---|
| Kokoro | under 1 cent |
| Mistral Voxtral 3.1 | 11 cents |
| Gemini 3.8 Flash | 14 cents, and about 27 from January 1, when Google's price is due to double |
| Eleven v4 Turbo | 33 cents |
| Eleven v4 | 66 cents |
| MiniMax HD | 83 cents |

A 250-word page is about 2 cents on Voxtral and 6 on Eleven v4 Turbo. A voice sample is under a cent with most models.

**What waits:** the rhythm checkbox, following the words as they're read, passages over 1,500 words, different voices for dialogue, playback speed, and saving the audio. [Why](#what-waits-and-why).

**Questions only you can answer**

| # | Question | My recommendation |
|---|---|---|
| 1 | **May I make 11 test calls, about 46 cents in all (62 after January 1)?** You'd get the recordings. They settle which model starts as the default and most of the risks below. [The list](#listening-calls) | **Yes, before the build starts.** Nobody has heard any of these yet, and I can't pick a voice from a price list. |
| 2 | **Leave "Read with the measured rhythm" out of the first release?** You approved it on December 3. Since then: 11 of the 41 models take instructions at all, and no provider says they'd follow a measured stress. | **Leave it out unless the test calls show a difference you can hear.** Two of the 11 calls are that test. |
| 3 | **Rename "Listen" to "Rhythm reading"?** It shipped as Listen, and it doesn't play sound. It would sit beside a button that does. You leaned this way on December 3. | **Yes, in the same release.** |
| 4 | **Do the voice models that may keep your text belong in the list?** OpenRouter lists no zero-retention route for 11 of the 41, xAI and MiniMax among them. | **List them, marked "may keep the text",** and start you on one that doesn't. |

Everything else you decided on December 3 stands.

## What waits, and why

| Left out of 2.22 | Why | When |
|---|---|---|
| **The rhythm checkbox** | Unproven, and the finer controls would mean changing your words before they're read. | When a test call earns it |
| **Following the words** | The best next step: Cadence already draws every word separately. But 17 of the 41 models give timings, they come in a different reply format, and matching them to your text is real work. The audio's record keeps what this will need. | First after 2.22 |
| **Longer passages, in parts** | Several calls, several failures, and money already spent when one breaks midway. | After following the words |
| **Reading the Assistant's excerpt, or a chapter file** | Cadence already reads a selection or the open file. The excerpt box has no frozen copy on the host. | When you miss it |
| **Dialogue in different voices** | Only Gemini and Fish take it, and someone must decide who is speaking. A feature of its own. | Later |
| **Playback speed** | Small, and easy to add to a player that exists. | After you've used it |
| **Saving the audio** | You asked that it stay out of your repository, so saving it there needs its own decision. | When you want one |
| **A song from an excerpt (#62)** | The store and player are built so it can use them. | Later |

## Slices

In order. Each can ship alone. Sizes are small, medium or large.

**Base:** the build's epic branch is cut from `release/v2.22.0`, and its pull requests target it.

### Slice 1: Sound out of Cadence (large)

**Scope:** Read aloud in the Cadence tool with one default model and voice, shown as plain text. Price, Generate, Stop, the player, Delete, every failure line, and the ended-early note.

**Files:** new `infrastructure/api/speech/`, `application/services/readAloud/`, `ReadAloudAudioStore`, `shared/utils/speechPrice.ts`, `ReadAloudRoute`, `useReadAloud`, `ReadAloudPanel`, `ReadAloudPlayer`. Changed: `CadencePanel`, `cadence.css`, `webviewHtml.ts`, the sidebar's webview options, `extension.ts`, `PROMPT_BUDGETS`, the boundary tests, `help/`, `package.json`.

**Done when**
- nothing is sent before Generate, and an old price sends nothing;
- the audio is in extension storage, and never in the project;
- the 20-file and 300 MB caps hold;
- the security line allows the webview's own source and no more;
- audio never starts without a press, and Opus is never asked for;
- help says what it costs and where the audio is.

**You check:** on your own computer, generate a page and listen. Drag the slider, and hide the sidebar while it plays. Then Stop one halfway. I've run loading, jumping, hiding, moving and reloading in desktop VS Code on Linux; your ears and your system are what's left.

### Slice 2: What it cost (small)

**Scope:** the real charge on the player, the writer's own provider key, the window's cost count, and the balance.

**Files:** the speech client, `inferenceCharges` callers, `ReadAloudPlayer`.

**Done when** a late answer replaces "cost not reported" and is counted once; a call on your own key names who billed it; $0.00 is never shown for one.

**You check:** the player's figure against OpenRouter's activity page.

### Slice 3: Choosing a model and a voice (medium)

**Scope:** the model browser for voice models, the voice list, favourites, recent, paid samples, the model's own limit, and a row in Settings.

**Files:** `ModelBrowserModal` gains cards from its caller; new `VoicePickerModal`; `useReadAloud`; the settings overlay; `help/`.

**Done when** a 502-voice model opens and searches without a stall; a sample costs one call and replays free; chat model pickers are unchanged.

**You check:** find a voice you like among Inworld's 499, at a narrow sidebar width.

![Choosing a voice](assets/16-choose-voice.png)

### Slice 4: A persona's card (large)

**Scope:** the trailer, its settlement, the card, the two session fields, the persona's instructions, transcript and export lines.

**Files:** copy `report-batch`'s path end to end: codec, settlement, records, `WorkshopReadAloudHandler`, `WorkshopPaidRunSlot`, card and hook, trailer outcomes, warning words, prompt and sync test, "before" fixtures, `help/`.

**Done when** the persona can't name a voice or a price; a changed file refuses; a missing file offers to generate again; no sound, path or passage text is in the saved session.

**You check:** ask Jill to have a paragraph read. Cancel one, generate one, reopen the session, then open it on another computer.

![A persona's card](assets/09-card-request.png)

### Slice 5: Rename Listen (small, if you say yes)

**Scope:** labels, help and the panel's words. Settings and saved data keep their names.

**If 2.22 has to be smaller,** ship slices 1 to 3. The card is the natural cut.

## Risks

| Risk | What would settle it |
|---|---|
| A model reads badly, or changes words | Listening calls 1–6 |
| A long reading drifts or stops early | Calls 9 and 10 |
| Models with no listed limit cut a long passage | Call 10 |
| Stop still charges in full | Call 11, then its record |
| The cost record arrives late, or not at all | Every call: time how long its record takes |
| Playback in desktop VS Code | **Settled on Linux, 1.151.1:** MP3, WAV and FLAC play and jump; Opus doesn't, so it's never asked for. macOS and Windows: slice 1's check by hand |
| The price rule breaks when a new kind of model appears | An unknown shape shows no price, never a wrong one. A test holds today's 56 |
| The new security rule loosens other pages | Only the webview's own source, and only the folder on two surfaces; a test holds both |
| Loud marks in the text get read out, or acted | The spoken-text tests, and call 6 with a bracket in it |

## Listening calls

**None of these has been made.** The first eight read the same 120 words from the opening of *Alice's Adventures in Wonderland* (about 650 characters). Calls 9 to 11 use about 1,480 words of the first chapter (about 8,200 characters).

| # | Model and voice | Text | About | Decides |
|---|---|---|---|---|
| 1 | Eleven v4 Turbo, `george` | short | $0.03 | the default |
| 2 | Mistral Voxtral 3.1, `en_paul_neutral` | short | $0.01 | the default, at a third of the price |
| 3 | Microsoft MAI-Voice-2.1, an `en-US` voice | short | $0.01 | the default |
| 4 | Gemini 3.8 Flash, `Kore` | short | $0.01 | the default; the 25-a-second rate |
| 5 | xAI Grok Voice, `eve` | short | $0.01 | whether a model that may keep text is worth listing |
| 6 | Inworld TTS-2, one voice | short, with one bracketed word | $0.01 | what happens to brackets |
| 7 | Gemini 3.8 Flash, `Kore`, **with rhythm notes** | short | $0.01 | the checkbox, against 4 |
| 8 | Inworld TTS-2, same voice, **with rhythm notes** | short | $0.01 | the checkbox, against 6 |
| 9 | Gemini 3.8 Flash, `Kore` | long | $0.14 | drift, and stopping early |
| 10 | Voxtral 3.1, `en_paul_neutral` | long | $0.11 | whether an unlisted limit cuts it |
| 11 | Voxtral 3.1, stopped after two seconds | long | up to $0.11 | what Stop costs |

**Total: about 46 cents.** After January 1 the Gemini calls roughly double, for about 62 cents. I'd stop at 75 cents whatever happens. Each call's cost record is read afterwards; reading it is free.

Two free models would each take one more call, at no charge: HeyGen Turbo (its sample rate) and Fish S3 Pro (whether it needs a voice). They count as calls, so they need your yes too, and neither has a zero-retention route.
