# Kickoff prompt: B3, measures for long chapters

Okey, 2026-12-01. For Astra. The same ground rules as [unattended-addendum.md](unattended-addendum.md) apply, with one change: **you open the release PRs into `release/v2.18.0` yourself, and you merge them once the release reviewer approves.** See "Shipping into 2.18" at the end. Never open or merge a PR into `main`.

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

**Revised 2026-12-01 after the independent release review** (`docs/pr-reviews/persona-measures-step-1-release-review.md` on `epic/persona-measures`). Okey takes its fixes, so B3a is now the review's findings. The cross-turn resume moves to a follow-up.

1. **P2-2: let the window bound a page, not a fixed 24 rows.** Today `fitWorkshopReadToWindow(..., Math.min(remaining, bounds.rows), ...)` stops at `PROMPT_BUDGETS.workshopMeasure.rows` (24) however much room is left. That cap, not the window, is what makes a long sentence table unreachable.
   - Raise the cap substantially. The review suggests 200. Alternatively, derive it from the window, keeping `unknownWindowTokens` as the bound when the window is unknown. Pick one and say why in the ADR amendment.
   - Change the prompt's "up to 24 complete rows" sentence and its sync test together.
   - **Test:** the review's 280-sentence chapter (about 4,200 words, made-up text) reads in one to three calls with a 200k-token window.
2. **P2-1: a truncated excerpt says so.** `WorkshopExcerpt.truncation` (`{ pinnedWords, totalWords }`) never reaches the measure context (`WorkshopPersonaCapability.ts:288`), so `<excerpt/>` measures a head slice as if it were the whole file.
   - Pass the truncation into `WorkshopMeasureContext`. Give the result the same line, metadata and `partial` status a clipped Selected Text gets, and point to `<path>` for the whole file.
   - **Test:** add the case to `WorkshopMeasureSelectionExtent.test.ts`.
3. **P2-3: the file limits, and a refusal that says them.**
   - **Decided (Okey, 2026-12-01): for the counting measures** (`stats`, `flags`, `frequency`, `search`), raise `workshopMeasure.files` to 100 and `fileBytes` to 1 MiB. That's enough for a 40-chapter group or a one-file manuscript. These measures are linear and run locally, and the Metrics tab already reads that much on the host.
   - **Not for cadence.** Scansion is never run over a whole novel. B3b gives `measure.cadence` its own, smaller bound. Until then, nothing on this branch reaches cadence.
   - Whatever the limits are, the refusal states the count and the limit, and suggests `match` ("41 files; a measurement reads at most 32. Narrow the group with match.").
   - The grammar and the help state the limits, held by the sync test.
   - Time a 1 MiB manuscript through `measure.frequency` (the tagger) and record it in the PR.
4. **P3-1: the pause splitter** splits at `…` (U+2026) as it does at `...`, splits at `--`, and never splits a `.` between digits. Pin each with a literal case in `measureSentences.test.ts`. B1's breath lengths sit on these spans, so expect cadence figures to move when this merges into the scansion branch. Update its pinned figures there deliberately.
5. **P3-2 and P3-5: help and grammar wording.**
   - The excerpt and Selected Text are separate sources and can overlap a file the call also names.
   - A measurement runs locally with no separate model call, but its result adds to the conversation's input. Replace "incurs no extra model charge".
6. **P3-3:** add `scopes` to `ProjectScopeReadLimits`, so each caller states its own scope cap and the shared resolver's default stays at 12.
7. **P3-4:** no change. Ada records the Metrics tab's multi-root merge as tech debt.

Mark each finding Addressed in the review's ledger, in the same PR.

**The cross-turn resume (`<from>` plus a fingerprint) is deferred.** With the window bounding pages, one admissible source fits in a few calls. Record it as a follow-up in the epic README. Build it only if a measured case still can't finish in a turn, and say whether you saw one.

Merge B3a into `epic/persona-measures` on green, then merge `epic/persona-measures` into `epic/persona-measures-scansion`.

## B3b, on `epic/persona-measures-scansion`

**Views for `measure.cadence`,** so a chapter fits.

- **`summary`:**
  - each source's totals: sentences, syllables, twins, sags, the terminal-stress mix, breath length (median and longest) and pileups;
  - then one compact row per *flagged* sentence: one with a twin, a sag or a pileup.

  Decide the exact flag rule in the ADR amendment, and take a default if it's a judgment call. Don't invent thresholds the scan doesn't already have.
- **`sentences`, the default:** one compact row per sentence: its id, syllables, terminal stress, twin, and the sentence's stress map (chunked as now), plus counts of sags, breaths and pileups. No per-word rows.
- **Cadence's own bound (Okey, 2026-12-01: never a whole novel).** Add it first in B3b, before the views, because merging B3a raises the shared limits. A cadence call reads at most **64 KiB in total** across all its scopes, which is about 11,000 words: one long chapter. It is not 64 KiB per file. Put it in `PROMPT_BUDGETS.workshopMeasure` (for example `cadenceBytes`), checked after the scopes resolve. The refusal states the total and the bound, and suggests one chapter or passage at a time. The grammar and the help say it, held by the sync test.
- **`words`:** today's full rows, given only for sentence ids the call names (`<sentence>`, repeatable, bounded in `PROMPT_BUDGETS`). Leaving them out is a refusal in host words.
- **The grammar** teaches the order: a chapter's `summary` first, then `sentences` or `words` for the ids the persona means to cite.
- **The help section** says the same.

**Tests:**
- On the same 6,000-word chapter, `summary` fits in a few pages.
- `sentences` reads to the end within one turn, with the window bounding pages (B3a's change), or says plainly where it stopped.
- `words` for three ids comes back in one call.
- Every figure in every view equals the full scan's.
- Logs carry counts only.

## Also

- **Mark `questions-for-okey.md` decided.** Okey took all three defaults on 2026-12-01: the name "Cadence", no playback for now, and the chapter pass leaning toward a Lightbox lane after C. #31's note on `main` records them as R5–R7.
- **The review's findings are B3a's work.** It's `docs/pr-reviews/persona-measures-step-1-release-review.md` on `epic/persona-measures`.
- **Leave alone:** C, D and the index (`.todo/features/README.md`), as before.

## Shipping into 2.18 (Okey, 2026-12-01)

Both steps ship in 2.18: step 1, then `measure.cadence`. C (the sidebar tool) comes later. Don't wait on Okey for any of this.

**The release reviewer** is a Claude session that checks for open PRs into `release/v2.18.0` every hour. It reviews each one and posts its verdict as a PR comment. The comment's first line is exactly one of:
- `Release review: APPROVED`
- `Release review: CHANGES NEEDED`

The ledger follows, with findings ranked P1 (must fix), P2 (should fix) and P3 (minor).

The reviewer never pushes, merges or approves through GitHub's review API, because it works under the same account. Its comment is the approval.

**The loop for each release PR:**
1. **Open the PR.** Its description lists the sprints it carries, the test counts, and anything you defaulted.
2. **Keep working while you wait.** Step 1's PR doesn't block B3b.
3. **On CHANGES NEEDED:** fix every P1 and P2 on the epic branch, with a sprint PR into it, merged on green. The release PR then updates by itself. Reply on the release PR saying what you fixed, finding by finding.
   - A P3 you leave for later gets a `.todo/tech-debt/` note, named in that reply.
   - The reviewer reviews again on its next check.
4. **On APPROVED for the PR's current head commit:** merge it with a **merge commit**.
   - **Never squash or rebase.** The scansion branch is stacked on step 1's commits. A squash would make them conflict.
   - Keep both epic branches: restore one if the merge deletes it.
   - An approval of an earlier commit doesn't count: wait for the next review.
5. **Record the review** in `docs/pr-reviews/` on the epic branch, with its ledger and your resolutions, as earlier reviews were.

**The order:**
1. **Step 1:** once B3a is merged into `epic/persona-measures`, open `epic/persona-measures` → `release/v2.18.0`.
2. **Scansion:** once step 1's PR is merged into the release branch **and** B3b is merged into `epic/persona-measures-scansion`:
   - merge `release/v2.18.0` into `epic/persona-measures-scansion`, so the PR shows only B1, B2 and B3b;
   - then open `epic/persona-measures-scansion` → `release/v2.18.0`.

**At the end:** once both are merged, update the epic README's status line. Leave one comment on the scansion PR covering:
- every PR;
- the test counts;
- how many pages the 6,000-word chapter takes in each cadence view;
- anything you defaulted.
