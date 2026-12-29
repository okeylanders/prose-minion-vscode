# ADR: A Voice Model Reads a Passage Aloud

**Status:** Accepted. Okey settled every product question on 2026-12-29.
**Date:** 2026-12-29
**Feature:** [#61](../../.todo/features/feature-read-aloud-voice/README.md). **Evidence:** [investigation](../../.todo/features/feature-read-aloud-voice/investigation.md). **On screen:** [design](../../.todo/features/feature-read-aloud-voice/design.md). **Slices:** [plan](../../.todo/features/feature-read-aloud-voice/plan.md)

## Context

- A writer wants to hear a passage. OpenRouter has 56 speech models on an endpoint of their own that answers with sound, not chat.
- Cadence already freezes and measures the passage. A persona's paid card already asks before it spends.
- Nothing in the product makes, keeps or plays sound today. Every webview's security policy blocks it.

## Decision

### Owners

| Piece | Owner | Does |
|---|---|---|
| D1 `SpeechCatalog` | `infrastructure/api/speech/` | Reads the public lists: models, limits, voices, prices, zero-retention routes |
| D2 `OpenRouterSpeechClient` | same | One call in, sound out |
| D5 `ReadAloudService` | `application/services/readAloud/` | Plan, run, stop. Knows no surface |
| D6 `ReadAloudAudioStore` | `infrastructure/storage/` | Keeps the files, within a cap |
| D7 `ReadAloudPlayer` | `components/shared/` | One player for every surface |
| D8 `ReadAloudRoute` | registered by `CadenceRoute`, as `CadenceListenRoute` is | The sidebar's messages |
| D9 `WorkshopReadAloudHandler` | the Workshop's composed handlers | The card's messages |

All are built once in `extension.ts` and passed in through `CoreServices`. No handler builds one.

**Changed after slice 00 (2026-12-29).** D4's length, D5a's three choices and D5b came from [Okey's direction trial](../../.todo/features/feature-read-aloud-voice/evidence/direction-trial.md).

**Correction to the draft (2026-12-29).** `ReadAloudRoute` is registered by `CadenceRoute`, not beside it. Measuring, a pronunciation edit and a Rhythm reading must each wait for a generation, and `CadenceRoute` already holds that state for `CadenceListenRoute`.

### D0. "Listen" becomes "Rhythm reading"

Okey, 2026-12-29. The paid written analysis was called Listen; "Read aloud" beside it plays sound. Only what a writer reads changes: the button, its panel, hints, refusals, the model picker's label, the Settings row and help. The setting key `proseMinion.cadenceModel`, the `CADENCE_LISTEN_*` messages, the prompt's sentinels and the code's names stay, so [ADR 2026-12-02](2026-12-02-cadence-sidebar.md)'s "Listen" is the same tool.

### D1. The catalog

- Three public reads, no key: speech models, `models?output_modalities=speech` for prices, and the zero-retention list. Eight-second limit, kept for the window, shared while in flight. Only success is kept; **Check again** reads anew.
- A zero-retention list that can't be read whole makes the models unavailable. It never counts as "no route keeps nothing"; only a real empty list says that.
- There is no built-in fallback list. A stale price is worse than none.
- A model's own endpoint list is read when it is chosen, for its routes' prices.

### D2. The client

- `POST /api/v1/audio/speech` with `model`, `input`, `voice`, `response_format` and `provider`. The plain form only. Never `output_delivery: "url"` and never a job: both store the audio at OpenRouter.
- **Format:** `mp3` where listed, else `wav`. Never `opus`: desktop VS Code can't play it. The host checks the first bytes are what it asked for.
- **Route:** `provider.only` names the routes at the price shown, so a fallback can't cost more. Where OpenRouter lists a zero-retention route, `provider.zdr` is true.
- It is handed the key and sends before anything is awaited, so no other key can take its place. With no route named it sends nothing. A stop aborts it. It gives up after 120 seconds with nothing arriving, or past 64 MB.
- It never retries. A second try could be a second charge.
- `AgentRunEngine` and `OpenRouterClient` don't change. The architecture test that says who may build an OpenRouter client gains this one by name.

### D3. Which models are offered

A model is offered when it can read a manuscript and the host can say what it is doing:

1. it lists its voices;
2. it returns MP3 or WAV;
3. it isn't priced by the second (today that is exactly the two sound makers, which treat text as a prompt);
4. it takes at least 1,000 characters.

41 of 56 pass today. HeyGen (PCM only) can join if a test call confirms its sample rate. The Fish models can join if they work without a listed voice.

### D4. Price

- `speechPriceUnit(prompt, completion)` is pure: character, token, free or unknown, by investigation §2's rule. Any other shape is **unknown**.
- Characters are counted on the text sent. **Fish models are counted in UTF-8 bytes,** if they are offered.
- A token price needs a known rate. A small table holds Google's 25 a second and nothing else. A model outside it reads "No price is listed for this model."
- Audio length is reckoned at 200 words a minute plus 0.65 seconds a sentence, and always said as "about". Words alone don't do: narration ran 180 to 220 words a minute, and a page of clipped dialogue 123 to 145. The two together come within a tenth of the three pages heard (112 words, 2 sentences: 36 s; 273 and 58: 119 s; 1,445: about 450 s). The real length is read from the file by the host: an MP3 may not state it.
- The plan key covers everything the writer was shown (D5, "One approval"). A press with an old key answers "the price changed" and sends nothing.

### D5. Plan and run

- A caller hands over frozen text, never a path. Cadence's comes from `CadenceSnapshots.lookup`. A card's is read by the host.
- **The text sent is what should be spoken.** One pure function takes out front matter, code, comments, hidden link addresses and Markdown marks, and unwraps square brackets, which several models act out. It keeps a map back to the passage, for following the words later. Nothing is reworded.
- **Prose that only looks like Markdown is read** (added in the release review, #541): a `---` on the first line is front matter only when `key:` lines follow it, a bracketed name before a message is a name, and a year that opens a paragraph is a year. An address written out in the prose is read. When some measured words still won't be said, the panel gives both counts beside the price.
- Bounds live in `PROMPT_BUDGETS.readAloud`: 1,500 words, or the model's own limit when lower.
- One reading at a time in the sidebar. In a room it takes the room's one paid slot.
- **One approval** (`readAloudApproval.ts`). Everything the writer was shown when they pressed is one object: the account, model, voice, format, routes with their rates and retention, the words, what is sent, the rhythm and report, the word-picking call, and the price. The plan key is its name. A reading, a sample, the word picking and the voice call after it are each sent from it, and compared with it with nothing awaited before the send. A sample may differ in its voice only, since one price is shown for the whole list.
- **One account pays for both calls.** The helper takes up a new key a moment after it's saved. Until it has, there is no price to press: "Your API key just changed. Check again in a moment."
- **The voice's price isn't read again after a pick.** Reading it takes seconds, the price shown was "about", and stopping there would waste the pick's charge. The account, routes and retention still hold, and the writer can press Stop between the two.
- The plan names the account it was priced on, by a fingerprint of the key. Any key change before the call is sent sends nothing, even one changed back. After that, a different key stops the call.
- **Ending early:** when the audio is under 60% of the expected length, the result says it may have stopped before the end.

### D5a. The measured rhythm

Okey, 2026-12-29: build it, as a setting shown where Generate is.

- `proseMinion.readAloud.rhythm`: `off` (the default), `measured`, or `measured-and-report` (Okey, 2026-12-29). The choice by Generate and the Settings row write the same key. It is part of the plan key.
- **`measured-and-report`** also uses a saved Scansion Report's comments, sections 1 to 7 only. Its rewrites and tables are left out: a voice might read them. Models that take instructions get the comments whole. For ElevenLabs the small model reads them and picks the words. The report must be of exactly this text, by its hash, and none is ever run for it. Without one the choice is unavailable and says so, and the reading follows the measure alone.
- **One source, two carriers.** A pure function turns the frozen measure into a rhythm: where breaths fall, which words carry stress. A closed table says how a model family takes it:
  - **notes:** a sentence or two in `instructions`, for the 11 offered models that list it (Gemini, Inworld TTS-2, Seed TTS, Qwen);
  - **marks:** `[pause]` in the copy that is sent, for three ElevenLabs models: v4, v4 Turbo and v3. They take no instructions, but OpenRouter's listing says each acts on audio tags, and its pages for v4 and v3 each have a sample with `[pause]` in it. v4 Turbo's page shows other tags, not that one. **It works on v4 Turbo:** two test calls lengthened the silence at all seven marked places. **Okey chose pauses with weight** (2026-12-29), so the stressed words go out in capitals too, as in call 13. v3 Conversational stays under *none*: its listing doesn't mention tags. ElevenLabs' own guide says it takes them (reported from a search), so it can join after a test;
  - **none:** the switch is unavailable, with its reason.
- Marks go in after the writer's own brackets are unwrapped, so only the host's marks can be acted on. They are counted in the price, and never written to the document, the session or the store's record.
- **A model picks which words get weight** (Okey, 2026-12-29: "the model will have to determine the stresses from the scansion report and translate to the voice model in flight"). Cadence knows the stress inside every word, not which words matter most in a sentence. That is a judgment, so a small language model makes it, on the press, just before the voice call.
  - **It reads** the passage and the measure behind the Scansion Report: each word's stress, the breaths, the flat and crowded stretches. It doesn't read the report itself, which is a separate paid run and is prose about the passage. The measure is always there and free.
  - **It returns word numbers and nothing else,** at most one in eighteen, the rate of the call Okey liked. Code checks each number, then writes the notes or the marks. The model never writes text that is sent to the voice, so it can't change a word.
  - **Breaths need no model.** Cadence has measured them; code places the pauses.
  - **It is a new task of the helper agent** (`HELPER_TASK_POLICIES`), on the helper's model, with its own prompt, bounds and decoder. It proposes and writes nothing, as that agent's ADR asks.
  - **With the rhythm on, a reading is two calls.** The price counts both and says "2 calls". Stop ends either. The picked words are kept with the plan, so generating again on the same text and voice doesn't pay for them twice.
  - **If the pick fails,** the reading goes ahead with the pauses alone, and the player says "pauses only". The writer asked for a reading, and that part still works.
  - A word already in capitals, or a single letter, is left alone.
  - **To prove in slice 4:** that its picks sound as good as the hand-picked six, on *Alice* and on a tense scene. That takes test calls, which need Okey's yes.
- Notes are bounded. Beyond about 40 places the rhythm keeps the longest breaths and says less, since a long list is not followed well. (To check in the slice: the test calls used 7 places in 112 words.)
- The price for a token-priced model allows a third more audio with the rhythm on. Gemini's test ran 38% longer.
- **As built (2026-12-29).** A breath is marked once eight syllables have been said since the last one, unless fewer than six are left in the sentence, so a speech tag stays with its line. On the passage of calls 12 and 13 that marks seven places, five of them the ones marked by hand. Notes hold at most 40 places in all, half of them weights.
- A card's passage has no measure of its own, so the host measures it first. Measuring is free and calls no model.

### D5b. Italics read as thoughts

Okey, 2026-12-29, after eight readings of a page: "Thoughts only is best." Many writers set a character's thoughts in italics with no "she thought". A voice sees only the words, so the host tells it.

- `proseMinion.readAloud.thoughts`, on by default. It works with the rhythm off, needs no report and calls no model.
- **The rule, pure:** a Markdown italic run that ends like a sentence (`.`, `?`, `!`, `…` or a dash) is a thought. A title inside a sentence isn't, nor one stressed word. **Added in the build:** a run inside double quotation marks isn't either, since someone is saying it. It must also begin where a sentence can: at the start, in a new paragraph, after a sentence that ended, or led in by a comma, colon, dash or a verb of thinking and then by a capital. Without that, "The key was *hers.*" would be whispered. A letter or a song in italics is misread, which is why it can be turned off.
- **Carriers, as in D5a.** ElevenLabs gets `[quietly, a private thought]` before each thought, as heard in the trial. Models that take instructions get a note that quotes the thoughts. A thought whose words stand elsewhere too is told apart by what comes before it. After 20 the note says "every other line set apart as a thought".
- **Not heard yet:** a thought in the middle of a paragraph on ElevenLabs. Nothing marks the return, so the quiet could carry into the narration after it.

### D6. Where the audio lives

- `storageUri/read-aloud/`, or `globalStorageUri/read-aloud/` in a window with no folder. Never the project (V2, Q2). Desktop's `globalStorageUri` has the scheme `vscode-userdata:`, so the store must not insist on `file:`.
- A file is `<random id>.mp3` or `.wav`, beside a small `<id>.json`: a SHA-256 of the text and of which lines are thoughts, model, voice, words, length, cost, time. **Never the text.**
- A write goes to a temporary name, then renames. No link is followed. A read checks the id's form, the type and the size.
- The newest 20 files stay (Q3), and at most 300 MB. WAV runs about 3 MB a minute, so a count alone isn't a bound. Voice samples count apart: the newest 40.
- Deactivation waits for a write in progress.
- The store and player name nothing about reading aloud in their contracts, so [#62](../../.todo/features/feature-song-from-excerpt/README.md)'s songs can use them.

### D7. The player

- An `<audio>` element fed by `asWebviewUri`, with our own Play, slider and time (Q8).
- `webviewHtml.ts` gains `media-src ${webview.cspSource}`, and nothing else: no `blob:`, no `data:`. The sidebar's and Workshop's `localResourceRoots` gain that one folder. The Lightbox's don't.
- It never starts by itself. Desktop VS Code refuses `play()` without a press, even seconds after one. A refused `play()` leaves Play showing.
- Only one player sounds in a window. The host passes "pause" between the sidebar and tabs.
- Leaving the Cadence tool pauses it. Hiding the sidebar doesn't, so a writer can follow along in the editor.

### D8. The sidebar

- A price is asked for by `requestId`. Generate names the plan key. The webview never sends text or a path, and only the pending answer is taken.
- **It starts on `elevenlabs/eleven-v4-turbo`, voice `george`** (Okey, 2026-12-29). If the catalog ever lacks it, the panel asks for a choice and never picks another by itself.
- `proseMinion.readAloud.model` is an ordinary setting, **not a `ModelScope`:** a scope builds a chat engine, and its choice would join every chat picker. The voice is remembered per model, with favourites and the last five, in the extension's global state.

### D9. The persona's card

- One `<prose-minion-read-aloud>` a reply: `<excerpt/>`, optionally with a `<quote>` that stands in it once, or a configured file's group and path, whole or by its first and last lines. It can't name a voice, a model or a price (Q9).
- It settles before the reply commits, through the group's own listing (`resolveConfiguredResource`). A bad one is dropped with a typed reason and joins trailer outcomes, the writer's warning and Try again.
- Generate always waits for the writer (V5). Generate, Cancel and Delete go behind the room's gate. Price and Stop don't.
- The text's fingerprint is checked again at the press: "The passage this would read has changed."
- The passage is read once more as the last thing before each call, after the price and the key, and nothing is sent once it reads differently. A pick already paid for is said.
- A voice sample from the card says the passage's own words. So the same check covers it, and it's stopped when the card is cancelled or the room is replaced or closed.
- The persona never hears whether it was generated.

### D10. Session file

Two optional, exact, forward-only fields on the reply, with no `schemaVersion` bump:

- `readAloudRequest`: where, how many words and sentences, the text's fingerprint, whether cancelled;
- `readAloudAudio`: the file's id, length, format, model, voice, whether the rhythm was on, and charge.

No sound, no path on disk, no passage text. An excerpt's passage is kept as offsets, and a configured file by its group and project path, as every card names one. An older build will refuse a session that holds them, as with earlier fields. Fixtures from before the fields, named and rolling, must keep reading. Rewind drops them with the turn. A Branch may name the same file, so deleting it shows "no longer available" in both.

### D11. What it cost

- After the audio is saved, the host asks `GET /api/v1/generation?id=…`, up to four times over about 40 seconds. It took 7 to 13 in the test calls. The player never waits for it.
- **A stopped call is asked about too:** Mistral charged one in full.
- The answer becomes one call record: OpenRouter's charge, whether it ran on the writer's own key, the provider's charge, and who served it. #88's helpers say the words.
- No answer reads "Cost not reported." It never becomes $0.00, and the estimate is never shown as a bill.
- The late charge **replaces** the unknown one. Adding it would count the call twice.

### D12. Privacy and logs

- Only the passage goes out, on a press, to the voice model. With the rhythm on, it and its measure go to the helper's model first, and help says so.
- The model browser says "zero retention", or "may keep the text" where OpenRouter lists no such route. That warning is text and holds 4.5:1 in every theme: it reads `--pm-warning`, which the sidebar must now define (today only the full tabs do, and the sidebar falls back to coral).
- Logs carry the model, counts, bytes, times and closed outcomes. Never text, a quote, a path, a file id or an amount.

### D13. When it goes wrong

| What happens | What the writer sees | Kept |
|---|---|---|
| The model list won't load | Check again | nothing |
| The list loaded, but no route to the model is up | Choose another model, or check again | nothing |
| No key | Add an OpenRouter key | nothing |
| Out of credit, or a budget is spent (402, 403) | Which one it was | nothing |
| Rate limited (429) | Try again in a moment | nothing |
| Provider error, silence or a timeout | The audio didn't come back; it may be charged | nothing |
| Not the format asked for, or empty | No audio Cadence could play | nothing |
| Stopped | May still be charged in full, then what it cost | nothing |
| Can't be saved | It came back but couldn't be saved | nothing |
| Shorter than expected | It may stop before the end | the audio |
| File gone | Generate again | the record |

## Tests

- **Price:** the rule over the saved catalog's 56 rows, with every expected unit written out; an unknown shape gives no price.
- **Rhythm:** off sends today's request byte for byte; notes and marks for *Alice* written out; every offered model is in the table; the writer's own `[sic]` never becomes a tag.
- **Client,** over a mocked network: no stored-link field is ever sent, no retry, the stop, the byte ceiling, and an error body never read as sound.
- **Spoken text:** Markdown, brackets and dashes on *Alice*, with the map back.
- **Store:** cap by count and size, a link refused, a half-written file never listed.
- **Policy:** the security line's snapshot, `media-src` exactly the webview's source, and the folder on the right surfaces only.
- **Session:** the old fixtures read; no sound, path or passage text is in a saved session.
- **Card:** every closed list the other trailers join; nothing is sent before Generate.
- **By hand, in desktop VS Code:** play, jump, hide, reload.

## Alternatives set aside

- **The browser's own voices** (R6, Q11). Free, but different on every computer.
- **Chat models that speak.** They answer a prompt; they don't promise to read the text as written.
- **Sending the sound to the webview as bytes.** It works (9.6 MB took about a second here), but holds each file in memory and would need `blob:` allowed.
- **A `voice` model scope.** See D8.
- **Splitting long passages.** See the plan's "what waits".
