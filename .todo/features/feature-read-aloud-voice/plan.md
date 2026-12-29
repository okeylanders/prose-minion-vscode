# Read Aloud in 2.22: The Plan

**Date:** 2026-12-28 · **Feature:** [#61](README.md) · [Investigation](investigation.md) · [Draft ADR](adr-draft.md) · [Design](design.md)

## For Okey

**What you'd get in 2.22**

- **Read aloud in Cadence.** Measure a passage, see the price, press **Generate audio**, and listen: Play, a slider, the time.
- **The measured rhythm,** a switch right above Generate. Cadence's breaths and stresses shape the reading.
- **A choice of 41 voice models and all their voices,** with search, favourites, and a short sample that reads your own first sentence.
- **A persona can offer to have a passage read.** The card shows what, which voice and how much. Nothing is spent until you press Generate.
- **What it really cost,** shown on the player afterwards.

![Read aloud, priced](assets/01-priced.png)

![The player](assets/03-player.png)

**What it costs to use.** About 1,500 words, eight minutes of listening:

| Voice model | About |
|---|---|
| Kokoro | under 1 cent |
| Mistral Voxtral 3.1 | 11 cents |
| Gemini 3.8 Flash | 11 cents, and about 21 from January 1, when Google's price is due to double |
| Eleven v4 Turbo | 33 cents |
| Eleven v4 | 66 cents |
| MiniMax HD | 83 cents |

A 250-word page is about 2 cents on Voxtral and 6 on Eleven v4 Turbo. A voice sample is under a cent with most models.

**What waits:** following the words as they're read, passages over 1,500 words, different voices for dialogue, playback speed, and saving the audio. [Why](#what-waits-and-why).

**What you decided on 2026-12-29**

- **Start on Eleven v4 Turbo, George.** "It sounds very good right out of the gate."
- **Build the rhythm option,** as a setting shown where Generate is. "The rhythm makes a big difference and sounds nice."

**Questions still open**

| # | Question | My recommendation |
|---|---|---|
| 1 | **May I make two more test calls, about 5 cents?** Eleven takes no rhythm notes, but it does act on marks like `[pause]`. One call tries pauses alone, the other pauses and weight on the stressed words. | **Yes.** Without this, the switch may be unavailable on the very voice you start with. |
| 2 | **Rename "Listen" to "Rhythm reading"?** It shipped as Listen, and it doesn't play sound. It would sit beside a button that does. | **Yes, in the same release.** |
| 3 | **Do the voice models that may keep your text belong in the list?** OpenRouter lists no zero-retention route for 11 of the 41, xAI and MiniMax among them. | **List them, marked "may keep the text".** Eleven keeps nothing. |

Everything else you decided on December 3 stands.

## What waits, and why

| Left out of 2.22 | Why | When |
|---|---|---|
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

**Scope:** Read aloud in the Cadence tool with one model and voice (Eleven v4 Turbo, George), shown as plain text. Price, Generate, Stop, the player, Delete, every failure line, and the ended-early note.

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

### Slice 4: The measured rhythm (medium)

**Scope:** the switch above Generate, its setting and Settings row, notes for the models that take instructions, marks for ElevenLabs if the two test calls sound right, and the reason line for the rest.

**Files:** new `readAloud/readAloudRhythm.ts` (measure to rhythm) and its table; `ReadAloudService`; `ReadAloudPanel`; `package.json`; `help/`.

**Done when** the switch off sends exactly what slice 1 sends; on, the document is untouched; the price moves with it; every offered model says yes or gives its reason.

**You check:** a page of your own, with and without, on Eleven and on Gemini.

![The rhythm switch](assets/04-rhythm.png)

### Slice 5: A persona's card (large)

**Scope:** the trailer, its settlement, the card, the two session fields, the persona's instructions, transcript and export lines.

**Files:** copy `report-batch`'s path end to end: codec, settlement, records, `WorkshopReadAloudHandler`, `WorkshopPaidRunSlot`, card and hook, trailer outcomes, warning words, prompt and sync test, "before" fixtures, `help/`.

**Done when** the persona can't name a voice or a price; a changed file refuses; a missing file offers to generate again; no sound, path or passage text is in the saved session.

**You check:** ask Jill to have a paragraph read. Cancel one, generate one, reopen the session, then open it on another computer.

![A persona's card](assets/09-card-request.png)

### Slice 6: Rename Listen (small, if you say yes)

**Scope:** labels, help and the panel's words. Settings and saved data keep their names.

**If 2.22 has to be smaller,** ship slices 1 to 4. The card is the natural cut.

## Risks

| Risk | What would settle it |
|---|---|
| A model reads badly, or changes words | **Settled for the starting voice:** you picked Eleven v4 Turbo, George |
| Eleven can't carry the rhythm | Calls 12 and 13 |
| A long rhythm is ignored, or slows a chapter to a crawl | Slice 4: the calls so far were 112 words |
| A long reading drifts or stops early | **Neither stopped early,** and no steady drift was measured. Your ears, on 9 and 10. The "may stop before the end" line stays as a guard |
| Models with no listed limit cut a long passage | **Voxtral didn't.** The same guard covers the rest |
| Stop still charges in full | **It does on Mistral.** The words say so, and the real cost follows |
| The cost record arrives late, or not at all | **Settled:** 7 to 13 seconds, 20 after a stop |
| Playback in desktop VS Code | **Settled on Linux, 1.151.1:** MP3, WAV and FLAC play and jump; Opus doesn't, so it's never asked for. macOS and Windows: slice 1's check by hand |
| The price rule breaks when a new kind of model appears | An unknown shape shows no price, never a wrong one. A test holds today's 56 |
| The new security rule loosens other pages | Only the webview's own source, and only the folder on two surfaces; a test holds both |
| Loud marks in the text get read out, or acted | The spoken-text tests, and recording 6, which has a "[sic]" in it |

## Two more calls, if you say yes

The same 112 words, on Eleven v4 Turbo, George. Compare both with recording 1.

| # | What's sent | About | Decides |
|---|---|---|---|
| 12 | `[pause]` after the seven breath places | $0.03 | whether Eleven can carry the rhythm |
| 13 | the same, with the six stressed words in capitals | $0.03 | whether weight helps, or sounds shouted |

**Total: about 5 cents.** ElevenLabs' own guide suggests both, and says to test each voice (reported from a search; its site is blocked here). **If neither works,** the switch stays unavailable on Eleven and its reason line points to Gemini.

## Listening calls

**Made on 2026-12-28, with Okey's yes: 11 calls, $0.40.** [Every figure](evidence/listening-calls.md), and [what they settled](investigation.md#7-what-the-test-calls-settled). All but Grok's were held to routes that keep nothing (Google may keep what its safety checks flag).

| # | Recording | Listen for |
|---|---|---|
| 1 to 5 | Eleven v4 Turbo, Voxtral, MAI-Voice, Gemini, Grok | which you'd want to hear your own pages in |
| 6 | Inworld TTS-2, with a "[sic]" in the text | whether the bracket is spoken, acted or skipped |
| 7 against 4 | Gemini, with rhythm notes | **Okey: "a big difference and sounds nice"** |
| 8 against 6 | Inworld, with rhythm notes | the same |
| 9 and 10 | Gemini and Voxtral, about 8 and 7 minutes | the voice changing as it goes |

Two free models could still be tried for nothing: HeyGen Turbo and Fish S3 Pro. They would be new calls, so they'd need a new yes. I don't think 2.22 needs them.
