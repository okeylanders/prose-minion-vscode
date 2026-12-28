# Read Aloud: What Part 1 Found

**Date:** 2026-12-28
**For:** [#61](README.md), answering [the kickoff's](plan-kickoff.md) six questions.
**No model was called.** Facts come from OpenRouter's public catalog and docs, this repository, and a real VS Code run here. Each one says which.

How sure each fact is:

- **Ran:** I ran it here.
- **Read:** I read the source, the catalog or the page.
- **Reported:** it came from a search extract. The page itself was blocked here, so check it before quoting it.

## In short

1. **OpenRouter can do this.** 56 speech models, one endpoint, audio bytes back. 41 of them suit a passage of prose ([the table](evidence/catalog-2026-12-28.md)).
2. **VS Code can play it.** MP3, WAV and FLAC loaded and jumped to minute five of a ten-minute file in desktop VS Code. Ogg/Opus doesn't play there. Today's security policy blocks all sound, so one rule and one folder permission must be added.
3. **The price can be worked out before the call for 40 of the 41,** but the catalog never names its unit. The unit has to be inferred, and the inference needs a guard.
4. **What a call really cost needs a second request.** The reply is sound, with no cost in it.
5. **Rhythm guidance isn't ready to promise.** No provider says a model will follow a measured stress or breath.
6. **`AgentRunEngine` needs no change.** Speech gets its own small client beside it.

## 1. The API

Source, unless noted: [OpenRouter's speech guide](https://openrouter.ai/docs/guides/overview/multimodal/tts.md) and [its OpenAPI file](https://openrouter.ai/openapi.json) (`/audio/speech`). All **read**.

| Form | Request | Answer |
|---|---|---|
| Plain | `POST /api/v1/audio/speech` with `model`, `input`, `voice`, `response_format` | Audio bytes, and an `X-Generation-Id` header |
| Timed | adds `timestamp_granularities: ["word"]` | JSON: base64 audio plus `{text, start, end}` in seconds. The audio is capped at 10 MiB decoded |
| Streamed | `stream_format: "sse"` | Events: audio pieces, timings, then a final one. No 10 MiB cap. Only some models |
| Stored link | `output_delivery: "url"` | A link good for 24 hours. **OpenRouter stores the audio** |
| Job | `POST …/audio/speech/jobs`, then poll | The same stored link, plus `usage.cost` |

- **`response_format` defaults to PCM,** so a request must always name a format.
- **`voice` is required** unless the provider has a default.
- **Too long is refused before it is sent.** Where a model lists `max_characters`, OpenRouter answers 400. A model that lists none isn't unlimited: some limit tokens instead.
- **Errors are JSON:** 400, 401, 402, 403, 404, 413, 429, 500, 502, 503, 504, 524 and 529. A 429 or 503 may carry `Retry-After`. A budget that is spent answers 403, not 402.
- **Some models act out square brackets.** Fish, HeyGen and Eleven's v3 and v4 read `[whispers]` as a direction. A manuscript's own `[sic]` could be performed or dropped.
- **Two models aren't readers.** Seed Audio 1.0 and 1.5 are sound makers. The guide says 1.0 treats the text as a prompt that can make sound effects; 1.5's own description says it makes speech, effects and music from a prompt.

**Does a stop end the charge?** Not known for speech. The [general streaming page](https://openrouter.ai/docs/api/reference/streaming.md) says aborting stops billing for some providers and lists Google, Mistral, MiniMax and Alibaba as not supporting it. It doesn't mention ElevenLabs, Deepgram, Inworld or speech at all. The approved words, "The call may still be charged", stay right.

**What did it cost?** The sound carries no cost. `GET /api/v1/generation?id=…` returns `total_cost`, `is_byok` and `upstream_inference_cost`, and lists `tts` among its call types. I couldn't check how soon the record appears.

**The writer's own provider key (BYOK).** OpenRouter's [page](https://openrouter.ai/docs/guides/overview/auth/byok.md) says its fee is 5% of the usual price, after a free allowance, and the provider bills the writer directly. The same generation record says which happened. #88's rules then apply: name who billed it, and never show "$0.00".

**Who keeps the text?**

- OpenRouter doesn't store requests unless the writer opts in ([data collection](https://openrouter.ai/docs/guides/privacy/data-collection.md)). It screens requests for child abuse material and samples a few, anonymously, to sort them by category.
- Providers differ. OpenRouter's [public list](https://openrouter.ai/api/v1/endpoints/zdr) has a route that keeps nothing for 32 of the 56 models, among them ElevenLabs, Mistral, Microsoft, Inworld and Deepgram.
- Google's are on that list, but Google may keep what its safety checks flag, for up to 90 days.
- xAI, MiniMax, ByteDance, StepFun, Alibaba, AssemblyAI, Fish and HeyGen have no such route.
- Sending `provider: { zdr: true }` holds a request to those routes.
- The link and job forms store audio at OpenRouter for a day, so the plan uses neither.

## 2. Pricing

**The catalog gives two numbers and no unit.** `pricing.prompt` and `pricing.completion` mean "per token" in the API's own schema and something else for speech. The guide says most are per character and some per second.

I compared the two numbers with the unit printed on all 56 model pages. This rule holds (**read**):

| `prompt` | `completion` | Unit | Models |
|---|---|---|---|
| above 0 | 0 | per character | 44 |
| above 0 | above 0 | per text token in, per audio token out | 7: five Gemini, two Qwen |
| 0 | above 0 | per second of audio | 2: the Seed Audio pair |
| 0 | 0 | free | 3 |

Four traps:

- **Fish charges by the UTF-8 byte.** Its pages say so and the catalog doesn't. A curly quote or a dash is three bytes, so counting characters comes in low for prose.
- **A token price needs a rate.** Google documents 25 audio tokens a second (**reported**), though some developers measured about 32. I found no rate for Qwen's Flash model, so its price can't be worked out.
- **Two routes, two prices.** Kokoro costs $0.99 per million characters at DeepInfra and $4 at Together. A request that falls through to the second costs four times what was shown.
- **Prices move.** Both Gemini 3.8 models show "50% off". Google's page says the 3.8 Flash price goes from $9 to $18 per million audio tokens on 2027-01-01 (**reported**). Read the price each time and never ship one.

**What 1,500 words costs:** under 1 cent (Kokoro) to 83 cents (MiniMax HD). Most sit between 9 and 33 cents. The [table](evidence/catalog-2026-12-28.md) has all 56.

## 3. Playback in VS Code

**Ran.** I built a small test extension ([code and results](evidence/playback-probe/)) with a ten-minute file in each format, and ran it twice: in **desktop VS Code 1.151.1** (Linux, Chromium 150), and in VS Code 1.117 in a browser (code-server, Chromium 159). Where they differ, desktop is what counts.

| Question | Desktop | Browser |
|---|---|---|
| Does sound play under today's policy? | **No.** A file, a `blob:` and a `data:` address were each blocked: `webviewHtml.ts:118` has no `media-src` | The same |
| MP3, WAV and FLAC, with `media-src` set to the webview's own source | Loaded, and jumped to 5:00 | The same |
| Ogg/Opus | **Doesn't play:** "no supported streams" | Played |
| `play()` with no press | **Refused** (`NotAllowedError`) | Allowed |
| `play()` on a real click | Played | Not tried |
| `play()` on a new player 8 seconds after a click | **Refused** | Not tried |
| Hiding the sidebar, or showing another view in it | **The sound keeps playing** | The same |
| Moving a tab to another group | Kept playing | The same |
| Reloading the window | The page is rebuilt and the sound is gone, so the player must be found again from its record | The same |
| Files in the project's own storage (`storageUri`) | Loaded | Not tried |

- **The folder is needed in `localResourceRoots`.** Without it the file didn't load (browser run).
- **Seeking doesn't wait for the whole file.** A ten-minute MP3 was ready in about 20 milliseconds on desktop.
- **MP3 or WAV, never Opus.** Two Inworld models offer Opus, and it would be silence for a writer on desktop.
- **"It never starts by itself" (Q7) is now a rule VS Code enforces.** Audio takes longer to make than a click lasts.
- **A window with no folder** has no `storageUri`, only `globalStorageUri` (browser run). On desktop `globalStorageUri` isn't a plain `file:` address but `vscode-userdata:`. It still played. Code that insists on `file:` would refuse it.
- **A remote window:** the browser run was one, by VS Code's own account, and files played through it. In Remote and WSL the extension and its storage are on the other machine, so "Kept on this computer" would be wrong there.
- **PCM** has no header, so nothing plays it as it comes. It needs a 44-byte WAV header with the right sample rate, and the catalog doesn't give the rate.
- **Not covered:** macOS and Windows, sound through real speakers (this machine has none; the player's clock advanced), and VS Code 1.82, the oldest we support. Its source already handles seeking (**read**).

## 4. Long passages

Of the 41 models, 21 list a limit. 9 of those are below 1,500 words (about 8,300 characters): Eleven v3 and its conversational version, both AssemblyAI, both Inworld, both Deepgram and StepFun. The other 20 list none.

**Refuse, or split and join?** Refuse for now, and point to the 32 others.

- **Splitting is sound engineering but its own piece of work.** Each part is a call, with its own failure, price and stop. A failure in the middle has already paid for the parts before it.
- **How a join sounds:** I joined three MP3 pieces end to end. Each seam left 0.09 seconds of silence, and the decoder complained at both (**ran**, with test tones). At a paragraph end nobody would hear that; in the middle of a sentence they might. Joined PCM leaves no gap. Whether the voice's tone jumps can only be heard.
- **Playing parts one after another** beats joining files, and the player can grow into it.

**Long isn't only a limit.** Google cuts Gemini at about 655 seconds, close to 1,500 words read slowly, and its guide warns that voices drift after a few minutes (both **reported**). OpenRouter's own figures agree: 16,384 output tokens at 25 a second is 655 seconds. So a reading can end early without an error. The host can notice, because it knows about how long the passage should take.

## 5. Rhythm guidance

**What Cadence knows** (`cadenceMeasurement.ts`): each word's stress, each sentence's syllables, where breaths fall, stretches with no stress, and crowded consonants.

**What a voice model can use** is thinner:

- Only **18 of 56** list `instructions`, and 11 of the 41 we'd offer. It's one note for the whole request ("warm and unhurried"), not a mark at a word.
- Breaths come from punctuation, which the model already reads.
- Word stress comes from the dictionary, which the model already knows.
- What's left is overall pace and tone. "Breath groups average 14 syllables" is true, but nothing says a model acts on it.
- Finer controls exist (`[pause]`, `*word*`, spelled-out sounds) but each family has its own, and all of them **change the writer's text** before it is read.

I found no provider that promises exact stress. One Gemini user reports that style notes barely changed the pace (**reported**).

**So:** not in the first release on faith. Two paired listening calls would show whether it does anything ([the list](plan.md#listening-calls)). This is the one approved decision I'd ask Okey to change (Q4 and state 4).

## 6. The code today

Paths are under `packages/core/src/` unless they start with `apps/`.

**Reuse as it is**

| Need | What exists |
|---|---|
| The frozen passage | `CadenceSnapshots.lookup(id)` returns the exact text measured. Newest 8, in memory |
| Price, approve, run | `CadenceListenService`: a plan, a plan key, a check again at dispatch, "the price changed" |
| The panel's look | `CadenceListenPanel` and the `pm-ps-*` rules |
| The room's one paid run | `WorkshopPaidRunSlot`, with `WorkshopPaidRunActions` for the buttons |
| A persona's paid card | `report-batch`, the newest and simplest to copy |
| Money words | `formatApproximateUsd`, `describeInferenceCharges`. A call with no tokens is already allowed |
| A client that isn't chat | `OpenRouterAccountClient`: reads the key per call, closed results, no raw bodies |

**Doesn't fit**

- **Model scopes.** A scope builds a chat engine (`AIResourceManager.ts:237`), which speech can't use. A blank one makes the refresh fail for every scope (`:180`), and any chosen id joins every chat picker (`ConfigurationHandler.ts:409`). A voice model should not be a `ModelScope`.
- **The image store.** It keeps files inside the project and only knows pictures. Its rules are worth copying, not its code.
- **`publishExclusive`'s helpers** refuse paths outside the project and all remote windows. Extension storage needs its own plain write.
- **The model browser** has search and groups but no favourites or recent.
- **Following the words:** each word is already drawn with an address (`CadenceSentences.tsx:110`), so the drawing half exists. Matching a model's timings to those words doesn't.

**The design's old findings:** the Workshop now follows VS Code's theme and card buttons now have a fill, so findings 6 and 7 and decision Q14 are done. **Listen was never renamed.**
