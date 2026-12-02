# Kickoff prompt: B3c, cadence follow-ups before 2.18 ships

Okey, 2026-12-01. For Astra. The ground rules of [unattended-addendum.md](unattended-addendum.md) and the release loop in [b3-kickoff-prompt.md](b3-kickoff-prompt.md) ("Shipping into 2.18") apply. The one change is that this sprint has no epic branch: it branches from the release branch and its PR goes straight into it.

---

You're tidying `measure.cadence` before 2.18 ships. Scansion's release review (PR #345) approved it once C-1 was fixed, and left three P3s as tech debt. Fable's Cadence design (`.todo/features/feature-read-aloud-cadence/design.md`, "What the engine doesn't provide", gap 1) found a fourth problem. All four are small, and 2.18 isn't going out for a while.

## Branch

1. Wait until #345 has merged into `release/v2.18.0`.
2. Cut `sprint/persona-measures-b3c-cadence-followups` from `release/v2.18.0`.
3. When the sprint is done, open its PR into **`release/v2.18.0`**. There's no epic branch this time.

## What to fix

### 1. Possessives of known words (Fable's gap 1)

A name in the project's pronunciation list, or a word in the dictionary, comes back all-unknown in its possessive. With `Quillaby` listed, `Quillaby’s` is `???` (origin `fallback`).

- **When a word isn't found** (project list first, then the dictionary) and it ends in `'s` or `’s`, look it up again without that suffix. Use the same lookup and the same apostrophe rules as `cadencePronunciations.ts`.
- **If the base is found, take its stress.** The possessive adds a weak syllable (`0`) only when the base ends in a sibilant sound (`S`, `Z`, `SH`, `ZH`, `CH`, `JH`): "Jones’s" becomes JOHN-ziz.
  - Otherwise the stress is unchanged, and the `'s` adds one consonant at the word's right edge, for pileups.
  - Read the sound from the base's phonemes.
  - A project entry with no phonemes, if there is such a form, adds no syllable and no consonant. Say so in a comment.
- **A plural possessive is read as its plural, exactly as `release/v2.18.0` reads it.** Corrected 2026-12-02, after #349's review (D-1). The first wording, "leave it unknown", meant "add no support for it", not "make known words unknown".
  - The tokenizer doesn't extend a word over a trailing `'` or `’`, so `girls'` looks up `girls` and takes its dictionary stress. An unlisted plural name such as `Quillabys’` stays unknown because `Quillabys` isn't in the list.
  - The help says: "A plural possessive is read as its plural, so an unlisted plural name stays unknown."
- **Tests:**
  - a listed name;
  - a dictionary word;
  - a sibilant base (one syllable added);
  - a non-sibilant base (no syllable added);
  - both apostrophes;
  - a possessive whose base is also unknown, which stays unknown.

### 2. Hyphenated compounds (C-2)

`tea-cup` is all-unknown even though `tea` and `cup` are both in the dictionary. See `.todo/tech-debt/2026-12-01-cadence-hyphenated-compound-pronunciation.md`.

- Look up the whole key first, as today. CMU lists some compounds (`well-known`).
- **Otherwise, take each part's entry, in order, when every part is found.** The parts are split at U+002D and U+2010. The compound's stress is the parts' stresses joined, with no demotion: each part keeps its dictionary stress, as any word does in isolation.
- **If any part isn't found, the whole word stays unknown.**
- **Help:** say that compounds take each part's dictionary stress.
- **Tests:** `well-known` (the whole key), `tea-cup` (by parts), and a compound with an unknown part.

### 3. Refuse oversized cadence calls before reading (C-3)

See `.todo/tech-debt/2026-12-01-cadence-aggregate-byte-read-preflight.md`.

- Pass `PROMPT_BUDGETS.workshopMeasure.cadenceBytes` (64 KiB) as cadence's **per-file** limit to `resolve`. A file over 64 KiB can then never pass, and is refused at the stat stage, before anything is read.
- The total check stays as it is, and the refusal's wording doesn't change.
- **Test:** a 40-file group over the limit is refused with no file read, counted through the test's file-system port.

### 4. A summary that narrows a chapter (C-4)

The 6,000-word fixture flags 500 of 550 sentences, because three-consonant pileups are ordinary. See `.todo/tech-debt/2026-12-01-cadence-summary-flag-density.md`.

- **Decided (Okey, 2026-12-01):** the summary flags a sentence for a **twin**, a **sag**, or a **pileup of 5 or more consonants**. That's the threshold Fable's Cadence design draws heavier.
- **Smaller pileups appear only as counts** in each source's totals, for example `pileups 412 (5+ consonants: 9)`.
- **The threshold is a number in `PROMPT_BUDGETS`,** held to the grammar and help by the sync test.
- The `sentences` and `words` views are unchanged and still show every pileup.
- **Report in the PR** how many sentences the fixture's summary flags before and after, and how many pages it takes.

## Also

- **Mark the three tech-debt notes resolved** (C-2, C-3, C-4) in this PR, with the PR number. Leave the counting measures' total-size note (`2026-12-01-workshop-counting-measures-total-input-size.md`) open. It isn't this sprint's.
- **Amend the ADR** (`docs/adr/2026-11-30-workshop-persona-measures.md`) with a short B3c section covering:
  - the possessive and compound lookups;
  - cadence's per-file limit;
  - the summary's flag rule.
- **Update the grammar prompt, the help section and their sync tests** wherever the behavior they describe changed.
- **Logs** carry counts only, as before.

## Shipping

Follow "Shipping into 2.18" in `b3-kickoff-prompt.md`:
1. Open the PR into `release/v2.18.0`.
2. The release reviewer session reviews it and comments `Release review: APPROVED` or `Release review: CHANGES NEEDED`.
3. Fix every P1 and P2 it raises. File any P3 you leave as tech debt.
4. Merge with a merge commit once it's approved for the PR's current head.
5. Record the review in `docs/pr-reviews/`.

Never touch `main`. Don't wait on Okey.
