# Feature: Read Aloud, Measured Cadence for Prose

**Date Identified:** 2026-11-20
**Status:** The cadence engine and its follow-ups shipped to `release/v2.18.0` in [#345](https://github.com/okeylanders/prose-minion-vscode/pull/345) and [#349](https://github.com/okeylanders/prose-minion-vscode/pull/349). Okey approved Fable's sidebar design and Listen prompt on 2026-12-01, including Q1–Q10. Sprint C, the Cadence sidebar, is in `release/v2.18.0` ([#355](https://github.com/okeylanders/prose-minion-vscode/pull/355)), with Okey's two-tab layout of 2026-12-02 ([#357](https://github.com/okeylanders/prose-minion-vscode/pull/357), confirmed by Okey 2026-12-03). The expanded Listen reading ([#359](https://github.com/okeylanders/prose-minion-vscode/pull/359)) and the **Scansion Report**, a writing-tool report fed by the measure ([#360](https://github.com/okeylanders/prose-minion-vscode/pull/360), [addendum](scansion-report.md)), are in `release/v2.18.0` too (2026-12-03); D, the chapter pass, follows. [Design](design.md) · [Sidebar ADR](../../../docs/adr/2026-12-02-cadence-sidebar.md) · [Implementation runway](runway.md)
**Priority:** Medium
**Origin:** Okey, 2026-11-20, after a Workshop exchange where reading a line aloud made him add a syllable

## In Okey's words

> I think I might add an additional tool called "Read Aloud" that does
> syllable analysis like we did here.

## The exchange that started it

Okey's lines, rewritten here with made-up names:

> The Hare didn't answer. His eyes went to Alice. A nod.

Reading aloud, Okey wanted "His eyes went **straight** to Alice." The
persona explained why his ear was right:
- **Twin cadence.** The first two sentences had six syllables each, with
  nearly the same stress pattern.
- **A sag.** "Went to" put two soft syllables in the middle, so the eyes
  drifted where the scene wanted a throw.
- **A beat at the center.** "Straight" broke the twin and planted a stress
  mid-line: *EYES, STRAIGHT, A-lice*.

The persona got the counts right that time. But it counted by ear, as a
model reads: in tokens, not sounds. It also warned that models miscount
words like *every*, *fire* or *different*, and invent stress patterns with
confidence.

## What exists today

- **A rough syllable estimate,** for readability scores only
  (`passageProseStats`' `estimateSyllables`, a heuristic).
- **The Dictionary's Pronunciation section:** IPA, syllables and stress for
  one word, written by the model.
- **The Lightbox's rhythm reading:** how each paragraph ends (Lands, Holds,
  Opens), read by the model, and measured sentence lengths.
- **The part-of-speech tagger** (`wink-pos-tagger`, through `wordFrequency`).
- **No pronunciation data,** and nothing that measures stress.

## Idea

### 1. A scansion engine, measured by host code

The model never counts. Host code measures, and the model interprets what
was measured.

- **Syllables and stress from a pronunciation dictionary:** CMUdict, about
  134,000 words with their stress marks.
- **Words it doesn't know** (character names, coinages) get a syllable count
  from a fallback counter. Their stress is marked unknown, never guessed.
- **Function words take a weak beat.** The tagger demotes articles,
  prepositions, pronouns, auxiliaries and conjunctions, so "to" in "went to"
  reads weak, as it is spoken. It also picks a heteronym's stress by part of
  speech (REcord the noun, reCORD the verb).
- **Per sentence:** the syllable count and a stress map, like
  "his EYES went STRAIGHT to A-lice".
- **Measures over the maps:**
  - **Twin cadences:** neighbouring sentences with the same count and the
    same stress positions.
  - **Sags:** a run of unstressed syllables past a set length.
  - **Terminal stress:** whether a sentence ends on a stressed syllable or
    falls away after it.
  - **Breath length:** syllables between pauses (commas, dashes, stops).
  - **Mouth traps:** consonant sounds piled across a word boundary, read
    from the dictionary's phonemes.
- **Limits are stated, not hidden.** Dictionary stress is how a word is
  said alone, and speech shifts it; dialects differ; a name not in the list
  has no stress. The tool says so where it applies.

### 2. The model reads the measures, never the raw text alone

What code can't judge is whether the rhythm fits the meaning. As the
persona argued, footfalls, rises and stresses do character work, and the
question is whether they line up with what's happening:
- whether a soft middle suits a drifting glance or undercuts a throw;
- whether a twin cadence is a deliberate echo or an accident;
- whether a sentence lands on the word that matters;
- whether a character's rhythm matches who they are in the moment: steady,
  startled, cornered, at ease.

So the model gets the passage and the host's maps and measures. Every
claim names its sentence and the measure behind it, and every number comes
from the host. It says what it hears and why, in the "describe, then
suggest" register the Lightbox and Craft Flags already use.

### 3. Where it shows: a microscope first, a chapter pass later

The persona asked whether this should be a microscope for a highlighted
passage, or a chapter pass that flags only the 5–8 spots where the mouth
trips. Recommended: both, in this order.

1. **A persona capability,** `measure.cadence`, in the [persona measures](../feature-workshop-persona-measures/README.md) family (it was `cadence.scan` before that family was filed). It is free and instant,
   with no model call: it returns the host's maps and measures for a
   passage, bounded by sentences. A persona discussing a line works from
   real stress data instead of guessing it. It is the smallest piece, and
   it improves exactly the conversation that started this.
2. **A sidebar "Read Aloud" tool on a selection.**
   - The measured view comes instantly: stress marks over words, counts
     per sentence, twins and sags highlighted.
   - A **Listen** button adds the model's reading of it, with its price
     shown first.
3. **Later: a chapter pass where the model chooses what to highlight**
   (R1, below). Code measures every sentence; the model picks the spots
   and how many.

## Design (C)

**Status:** approved by Okey, 2026-12-01; layout revised by Okey, 2026-12-02 (the design's layout addendum; confirmed 2026-12-03). Built and in `release/v2.18.0` (#355).

**Build:** [c-kickoff-prompt.md](c-kickoff-prompt.md), for Astra. Sprints C0–C4 run on `epic/cadence-sidebar`, which is cut from `release/v2.18.0` after B3c. The epic's PR goes into `release/v2.18.0` through the release reviewer loop.

- [The on-screen design](design.md): every state with its copy and
  accessible names, and decisions Q1–Q10.
- [The Listen prompt draft](listen-prompt/README.md): the numbered prompt
  files, the request and reply shapes, the phrasing fences and one worked
  example built from the engine's own figures.
- [The mockups](assets/): one PNG per state, each at 300px and 440px, dark
  and light.

In short:
- **Cadence is a fourth tool in the Metrics tab.** It reads the selection
  or the active file, up to the engine's 64 KiB.
- **Each word stands over its own beats:** a filled dot for a stressed
  syllable, a ring for a lighter stress, a small dot for a weak one, and a
  boxed `?` where the stress isn't known. Twins, sags, breaths and pileups
  are four overlays with switches.
- **Listen sits under the measures,** priced before the press. Each claim
  cites sentence ids and a measure, and says whether the rhythm serves the
  moment or works against it. Every number on a claim is the host's.

![Measured](assets/03-measured.png)

![A reading: four claims, one lit](assets/09-reading.png)

## Decisions (Okey, 2026-11-20)

| # | Decision | Notes |
|---|---|---|
| R1 | **In the chapter pass, the model chooses what to highlight and how many,** with a warning not to go overboard. Host code doesn't pick the candidates. | Rules can find a twin cadence; only a reading can tell whether the rhythm does the character's work, or fights what's happening. |
| R2 | **The engine and `measure.cadence` first, then the sidebar tool, then the chapter pass.** | Okey, 2026-11-27 (the note's lean). |
| R3 | **A per-project pronunciation list for names,** small, like Proofread's word list. | Okey, 2026-11-27 (Ada's lean). |
| R4 | **Readability keeps its heuristic syllable counter** (`estimateSyllables`). Scansion's dictionary counts are its own; switching readability would be a separate change with before-and-after figures pinned. | Okey, 2026-11-27 (Ada's lean). |
| R5 | **The sidebar tool is called "Cadence"** (working title; the operation is `measure.cadence`). | Okey, 2026-12-01 (Astra's default, Ada's lean). |
| R6 | **No audio playback for now.** Revisit after a check of the voices in VS Code's webview. | Okey, 2026-12-01 (Astra's default). |
| R7 | **The chapter pass leans toward a Lightbox lane,** so a passage where the rhythm serves the scene can sit beside one that works against it. Confirmed after C has proved itself. | Okey, 2026-12-01 (Astra's default). |

## The chapter pass (R1)

- **Code measures the whole chapter.** It's free. Each sentence gets a
  host-minted id, its syllable count, a compact stress pattern, and its
  measures (twin of the one before, sag length, falling ending, breath
  length, consonant pileups).
- **The model reads the chapter beside that table,** in one call, priced and
  confirmed first, as Craft Flags runs.
- **It chooses the spots and how many.** The prompt asks for the few places
  where rhythm matters most to the moment, says a handful is usual and
  none is a fine answer, and warns against flagging every irregular line.
  - The number is an ask, not a gate, in the Lightbox's sense ("asks, not
    gates"). A safety ceiling well above the ask, never stated in the
    prompt, drops and counts anything past it.
- **Each pick says what the rhythm is doing to the moment:**
  - the sentence ids it covers;
  - the measure that shows it, by name (the number is the host's);
  - what is happening there, and in whom;
  - whether the rhythm **serves** the moment or **works against** it.
    Showing where cadence already does character work is as useful as
    showing where it trips.
- **Host code checks every pick.** Ids must exist, a named measure must be
  one the table holds, and any quote must be in the text. A pick that
  fails is dropped and counted.
- **Where it lives:** a Lightbox lane (R7's lean), confirmed after C.
  The alternative was a Craft Flags category ("cadence", flags only, on
  the later sentence).

## Data and dependencies

- **`cmu-pronouncing-dictionary`** (npm, ISC code, CMU's own BSD-style
  license for the data) is about 4.7 MB unpacked.
  - Precompute a compact table at build time: each word's syllable count,
    stress digits and consonant shape.
  - Load it lazily on the extension host, never in the webview.
  - The ADR confirms both licenses.
- **`syllable`** (npm, MIT, about 19 KB) is the fallback counter for words
  the dictionary lacks.

## Open questions

- **"Serves" picks in the editor.** As Craft Flags squiggles, praise may
  read oddly. If it lives there, "serves" picks might show only in a
  summary, not as flags.

## Completion Criteria

- [ ] Syllables and stress come from the pronunciation data. Unknown words
      get a fallback count and an unknown stress, never a guessed one
      (tests on made-up and real words).
- [ ] Function words are demoted, and heteronyms take their stress from the
      tagger (tests).
- [ ] Twin cadences, sags, terminal stress, breath length and consonant
      pileups are measured by host code (tests on *Alice*-style passages,
      including this note's example).
- [ ] The model's reading cites sentences and measures, and states no
      number of its own (test).
- [ ] The chapter pass sends every sentence's measures, lets the model choose
      its picks (stance included), and drops and counts picks past the
      safety ceiling or citing ids and measures the table lacks (tests).
- [ ] The pronunciation table loads lazily on the host, and the bundle size
      is recorded in the PR.
- [ ] Logs carry counts only, never the passage.

## GLM 5.4 catalog addition (2026-12-02)

GLM 5.4 is an opt-in choice in the shared model pickers and Category Search. The public catalog and exact endpoint listing returned 1,048,576 tokens of context and seven serving routes. All seven advertised reasoning, temperature, tools, and cache-read pricing. Six advertised structured output. Workshop uses its existing native cache path for GLM 5.4. Provider inference and cache reuse are unverified. [OpenRouter model catalog](https://openrouter.ai/api/v1/models) · [GLM 5.4 endpoints](https://openrouter.ai/api/v1/models/z-ai/glm-5.4/endpoints)

## Related

- [Passage Search](../feature-passage-search/README.md): another tool that
  reads with a model and checks with code.
- [Personas Run the Deterministic Measures](../feature-workshop-persona-measures/README.md):
  the family this capability joins as `measure.cadence`.
- Craft Flags (ADR 2026-10-21, Slice 3c) and the Lightbox's group D: where
  a chapter pass could live.

## Related Files

- `packages/core/src/tools/measure/passageProseStats/index.ts` (`estimateSyllables`)
- `packages/core/src/tools/measure/wordFrequency/` (the tagger)
- `packages/core/src/tools/utility/dictionaryUtility.ts` (the Pronunciation section)
- `packages/core/src/shared/types/messages/lightboxCraftTiles.ts` (rhythm endings)
- `packages/core/src/shared/types/workshopCapabilities.ts` (where `cadence.*` would join)
