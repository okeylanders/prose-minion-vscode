# Kickoff prompt: B3, measures for long chapters

Okey, 2026-12-01. For Astra. The same ground rules as [unattended-addendum.md](unattended-addendum.md) apply, with one change: the release branch is now `release/v2.18.0`, and that's Okey's to merge into, not yours. Never open or merge a PR into `release/v2.18.0` or `main`.

---

You're adding sprint B3 to the Persona Measures epic. A0–B2 are done: PRs #335–#340, with step 1 on `epic/persona-measures` and scansion on `epic/persona-measures-scansion`. Read the ADR (`docs/adr/2026-11-30-workshop-persona-measures.md`), the epic README and your own sprint documents first.

## The problem

A persona can't measure a long text to the end.

- **Cadence is the severe case.** `measure.cadence` writes a row for every word, as well as for each sentence, sag, breath and pileup (`WorkshopMeasureCadenceRows.ts`).
  - A page holds at most `PROMPT_BUDGETS.workshopMeasure.rows` (24) rows, so a 20-word sentence fills about a page by itself.
  - A turn allows `callsPerTurn` (15) calls, shared with every other call the persona makes. So one turn reaches roughly the first dozen sentences, even of an excerpt.
- **`measure.stats`' sentence view is milder** (about one row per sentence). It still runs out on a long chapter: around 400 sentences is more than 16 pages.
- **Both get stuck at the turn boundary.** Cursors name a snapshot held only for the current turn, so the next turn starts again from the first page. Everything past the first turn's reach can't be reached at all.

## B3a, on `epic/persona-measures` (step 1, which ships in 2.18)

**A cross-turn resume for every measure operation whose rows run by sentence.** That's `measure.stats` with `view` sentences today. Check the others, and include any that can outrun a turn in practice.

1. **An initial call can name where to start,** by host sentence id (for example `<from>F1:S120</from>`). It's the same idea as `resource.read`'s `startLine` and `history.diff`'s `startChange`.
2. **A changed text is detected, never misnumbered.**
   - The resume call carries the measured text's fingerprint, as `history.diff`'s `<current>` does.
   - If the text changed since, the answer says so in host words and asks the persona to start again from the first sentence.
   - For several sources, decide in the ADR amendment whether there's one fingerprint per source or one for all, and say why.
3. **Every page that has more says how to go on in both cases:**
   - within this turn, the cursor call, as today;
   - in a later turn, the complete resume call.

   Both must decode exactly as written through the codec, alone and together. Extend `measureCapabilityPromptSync.test.ts` and the native-call tests to follow every hint to the end.
4. **The grammar prompt** teaches the resume form. Its numbers come from `PROMPT_BUDGETS`.
5. **Update:** the ADR (an amendment section), the help section, and `WORKSHOP_NATIVE_CALL_FIELDS` for any new field.

**Tests:**
- Use a made-up chapter of about 6,000 words (Alice-style names, never real writing).
- Its sentence view is read to the last sentence across two turns, with no row repeated or skipped.
- An edit between the turns is refused with the restart line.
- The numbers match a single full read.

Merge B3a into `epic/persona-measures` on green, then merge `epic/persona-measures` into `epic/persona-measures-scansion`.

## B3b, on `epic/persona-measures-scansion`

**Views for `measure.cadence`,** so a chapter fits.

- **`summary`:**
  - each source's totals: sentences, syllables, twins, sags, the terminal-stress mix, breath length (median and longest) and pileups;
  - then one compact row per *flagged* sentence: one with a twin, a sag or a pileup.

  Decide the exact flag rule in the ADR amendment, and take a default if it's a judgment call. Don't invent thresholds the scan doesn't already have.
- **`sentences`, the default:** one compact row per sentence: its id, syllables, terminal stress, twin, and the sentence's stress map (chunked as now), plus counts of sags, breaths and pileups. No per-word rows.
- **`words`:** today's full rows, given only for sentence ids the call names (`<sentence>`, repeatable, bounded in `PROMPT_BUDGETS`). Leaving them out is a refusal in host words.
- **The resume:** B3a's resume works for `summary` and `sentences`.
- **The grammar** teaches the order: a chapter's `summary` first, then `sentences` or `words` for the ids the persona means to cite.
- **The help section** says the same.

**Tests:**
- On the same 6,000-word chapter, `summary` fits in a few pages.
- `sentences` resumes across turns to the end.
- `words` for three ids comes back in one call.
- Every figure in every view equals the full scan's.
- Logs carry counts only.

## Also

- **Mark `questions-for-okey.md` decided.** Okey took all three defaults on 2026-12-01: the name "Cadence", no playback for now, and the chapter pass leaning toward a Lightbox lane after C. #31's note on `main` records them as R5–R7.
- **An independent release review of step 1** is being written to `docs/pr-reviews/persona-measures-step-1-release-review.md` on `epic/persona-measures`.
  - Don't act on its findings unless Okey sends them to you.
  - If it lands while you work, rebase onto it. It only adds that one file.
- **Leave alone:** C, D and the index (`.todo/features/README.md`), as before.

## At the end

Leave one comment on B3b's PR:
- both PRs;
- the test counts;
- how many pages the 6,000-word chapter takes in each view;
- anything you defaulted.
