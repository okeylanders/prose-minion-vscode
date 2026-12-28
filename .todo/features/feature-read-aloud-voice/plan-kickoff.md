# Kickoff: Investigate and Plan Read Aloud (#61)

**Date:** 2026-12-28
**For:** one planning session (Opus 5.6), started by Ada
**Origin:** Okey, 2026-12-28: "Can you launch an agent to investigate and plan the 'read aloud' and what that design would look like. I think that'll be my next release. We'll use the voice models on openrouter."

This is planning. Write no product code, and make no `release/v2.22.0` branch: Okey says when to cut it.

## What's settled, and what changed

[The design](design.md) was approved on 2026-12-03, with its Q1–Q14 as decisions. Keep them unless a fact below breaks one. Then say which, why, and what you'd do instead: Okey decides.

**V1 is answered: OpenRouter has the models.** Ada checked its public catalog and [speech guide](https://openrouter.ai/docs/guides/overview/multimodal/tts.md) on 2026-12-28, with no key and no call. Check these yourself before relying on them:

- **56 speech models** at `GET /api/v1/audio/speech/models`. They aren't in the default `/api/v1/models` list, which is what the extension reads today.
- **A separate endpoint,** `POST /api/v1/audio/speech`. It answers with audio bytes, not chat JSON, and an `X-Generation-Id` header.
- **Prices are mostly per character,** some per second of audio, and some look like per token (the Gemini ones). By Ada's reckoning 1,500 words (about 8,300 characters) runs from about 3 cents to over 80 cents, and a few models are free.
- **47 models list their voices.** 15 list more than 30, and some about 500. The design's plain select can't hold that.
- **18 take delivery instructions, 28 return word or character timings, and 39 take a speed.**
- **48 return MP3; all return PCM.** The Gemini models return only PCM or WAV, and HeyGen only PCM.
- **Input limits run from 200 to 100,000 characters,** where one is listed. Several popular ones sit below 1,500 words.

**The product has moved since December 3:** the design was drawn on `release/v2.18.0`. Since then the full tabs follow VS Code's theme (#80), costs say who billed (#88: `describeInferenceCharges`), image attachments built a pattern for files kept out of the turn (ADR 2026-12-09), and saved reports, report batches and the paid-run slot arrived.

## Part 1: Investigate

Answer each with evidence (a file and line, a doc link, or something you ran):

1. **The API.** The request and response for the plain, timed and streamed forms; errors, refusals and limits; whether a stop ends the charge; how a call's real cost is learned when the body is audio; what differs under a provider key of the writer's own (BYOK); data retention, since a manuscript is being sent.
2. **Pricing.** What unit each model's price is in, and how to tell from the catalog. An estimate must never be a guess: a model whose unit can't be told says "No price is listed for this model."
3. **Playback in VS Code.** Which formats play in its webview (check a real VS Code here, not only docs); how to play PCM; `media-src` and `localResourceRoots` for one folder; seeking; what happens when the view is hidden, moved or reloaded; Remote, WSL and a window with no folder.
4. **Long passages.** When a model's limit is below the passage: refuse, or split at sentence or paragraph ends and join the audio? How a join sounds and what a failure in the middle costs.
5. **Rhythm guidance.** What Cadence's measure can honestly say to the 18 models that take instructions, and what else could carry it (pauses, tags, speed). Whether it's worth a first release.
6. **The code today.** What Cadence, the paid-search card, the model scopes and picker, `CoreServices`, the image files' store and the cost helpers give you to reuse, and where a non-chat endpoint fits without a branch in `AgentRunEngine`.

## Part 2: Plan

- **A draft ADR,** `docs/adr/`-shaped but kept in this folder as `adr-draft.md`: owners and ports, the endpoint client, the voice catalog, the audio store and its cap, the player, the persona's trailer and card, the codec fields (optional, exact, forward-only), cost records, privacy and logs, failure paths, tests.
- **Slices,** each shippable on its own and in an order that gets sound out of Cadence first. For each: scope, files, acceptance, what Okey checks by hand, and a size (small, medium or large). No calendar or hour estimates.
- **What 2.22 should hold and what waits.** Say plainly what you'd leave out. Weigh these, and add none without a reason:
  - following the words as they're read (the design's Q13 waited on timings; 28 models now have them);
  - reading from the Assistant's excerpt box and from a chapter file, not only Cadence;
  - dialogue in different voices (some models take a list of turns);
  - playback speed, and saving the audio;
  - #62, a song from an excerpt: later, but keep the store and player usable for it.
- **Risks,** with the check that would settle each.

## Part 3: What it looks like

Update `design.md` and its mockups to what Part 1 found. `assets/read-aloud.html` and `assets/render.js` draw them from the product's own stylesheets: refresh `assets/cadence-as-built.css` from today's. The fourteen states stand; redraw the ones that change, and draw what's missing. Expect at least:

- **choosing a model and a voice** when there are 56 models and up to 500 voices: find, hear a sample if one can be had honestly, remember favourites or recent ones; at 300 and 440 px;
- **the price line** for each kind of price;
- **the Workshop card in a light theme,** which didn't exist when the design was drawn;
- **following along,** if you recommend it for 2.22.

Look at every picture you make before you call it done. If something needs new artwork rather than a change to these mockups, say so in your report and Ada will start a Fable session for it.

## Rules

- **No paid call, and no model call at all, without Okey's yes.** This environment has a saved OpenRouter key, so a call here spends Okey's money. The public catalog and docs need no key. If listening would settle something, put a short list in your report: which models, what text, the likely total, and what it would decide. Okey answers, then you may run exactly that.
- **No text from Okey's manuscript,** not even adapted. Use *Alice* or invented text. The repository is public.
- Read `AGENTS.md` first. `gh api` REST only.
- **Files:** everything goes in `.todo/features/feature-read-aloud-voice/`. Commit it on your own `claude/` branch and push that. Don't push to `main`: Ada brings it over and owns the feature index.
- Plain words on screen and in the report. They/them for anyone whose pronouns aren't stated.

## Done

- `investigation.md` (Part 1), `adr-draft.md` and `plan.md` (Part 2), and the updated `design.md` with its pictures are pushed.
- `plan.md` opens with one page for Okey: what they'd get in 2.22, what it costs to use, what waits, and the questions only they can answer, each with your recommendation.
- Send Ada (`session_01UrwcesdFro8eFoEfYjoV9i`) the branch, the commit, that page's gist and your questions.
