# Kickoff: 2.22 lane A, read aloud (#61)

**From:** Ada (`session_01UrwcesdFro8eFoEfYjoV9i`), for Okey, 2026-12-29.
**You are:** the lane A builder. Put your session id in your first message to Ada.
**Okey's words:** "I think that'll be my next release. We'll use the voice models on openrouter." (2026-12-28). "Build with rhythm option as a setting for the user to turn on/off. The rhythm makes a big difference and sounds nice (surface the setting where the generate button is). I'd default to 01 Eleven 4 Turbo George" (2026-12-29).

## Read first

1. [Ground rules](../../releases/v2.22.0-bundle-ground-rules.md), **the money rule above all.**
2. The [plan](../../features/feature-read-aloud-voice/plan.md), the [draft ADR](../../features/feature-read-aloud-voice/adr-draft.md) (D1–D13), the [design](../../features/feature-read-aloud-voice/design.md) with its pictures, and the [investigation](../../features/feature-read-aloud-voice/investigation.md).
3. `AGENTS.md`: Release branches, Costs and your own provider key, Saved reports, Workshop report batches, Workshop Trailer Outcomes.

Every product question is settled. Don't reopen one; tell Ada if the code makes one impossible.

## Order

Branch `epic/read-aloud` from `release/v2.22.0`.

- **Slice 00:** move the draft to `docs/adr/` with its status and any correction the code calls for.
- **Slice 6 next** (Listen becomes "Rhythm reading"). It's small, and doing it first means slice 1's screen, help and evidence are made once.
- **Then slices 1 to 5,** as the plan has them.
- **Slices 1 to 4 can ship without 5.** Open a release PR once 1 to 4 are in, and another for 5, so the persona's card never holds up the rest.

## Points to watch

- **The security line.** `media-src` allows the webview's own source and nothing more, and only the sidebar and the Workshop gain the audio folder. Hold it with a test.
- **Never spend twice.** No retry anywhere. An old price sends nothing. A stopped call can still be charged in full, and the screen says so.
- **The real cost replaces the unknown one.** Go through #88's helpers. Never "$0.00" for a call on the writer's own key.
- **"may keep the text" is a privacy warning:** 4.5:1 in every theme, from `--pm-warning`, which the sidebar has to define. While you're there, fix the [model browser's selected filter](../../tech-debt/2026-12-28-model-browser-active-filter-contrast.md) in slice 3 and tell Ada, who archives the note.
- **Slice 4 needs a rule for which words get weight.** Cadence marks the stress inside each word, not which words matter in a sentence. Aim for about one word in eighteen, as in the test. Okey picked "Pauses with weight" from a version whose words were chosen by hand, so what the rule picks has to be heard before it ships. Ask Okey for those calls once, together: *Alice*, and a tense scene from the public domain or invented.
- **Desktop facts, already tested on Linux (1.151.1):** Opus doesn't play, `play()` is refused without a press, and `globalStorageUri` isn't `file:`. macOS and Windows go in the live pass.
- **Google's price is due to double on January 1.** Prices come from the live list, so nothing should be written in, help included.

## Done

Both release PRs merged through review, with the ADR, help, `AGENTS.md`, the live pass and the feature note's status current. Then send Ada a short summary.
