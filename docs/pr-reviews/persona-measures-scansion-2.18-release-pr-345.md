# 2.18 release review for cadence

The reviewer approved head `f1f4903fa46f88c6a4d9638586555b18a86b7f6f`. The author merged it into `release/v2.18.0` with merge commit `3ae9a4e8c9bb341fb623fa80993eece1d991bf3e`. [Release PR #345](https://github.com/okeylanders/prose-minion-vscode/pull/345)

## Reviewer comment 1

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/345#issuecomment-7323083681)

Release review: CHANGES NEEDED
Reviewed head: e0a14da514803c18c4e32554a56147eb3fe10877

This is a full independent review of B1, B2 and B3b. One P2 is open: numerals drop out of a cadence scan without a trace, so its syllable counts are wrong. Everything else the release asks for holds. The three P3s below can stay open if they're recorded in `.todo/tech-debt/`.

## Ledger

| ID | Sev | Title | Where | Status |
|---|---|---|---|---|
| C-1 | P2 | Numerals count as zero syllables and vanish from the stress map | `packages/core/src/tools/measure/cadence/cadenceWordProsody.ts:108` | **Open** |
| C-2 | P3 | A hyphenated compound the dictionary lacks is all-unknown, even when both halves are in it | `cadenceWordProsody.ts:31` | Open |
| C-3 | P3 | An oversized cadence call reads every source in full (up to 1 MiB each) before refusing on the 64 KiB total | `ProjectWorkshopMeasures.ts:138` | Open |
| C-4 | P3 | The summary flags 500 of 550 sentences on the 6,000-word chapter, so it barely shortens the read | `WorkshopMeasureCadenceRows.ts:96` | Open |

## Verification

On a clean checkout of `e0a14da` after `npm ci`:
- **Jest:** 1,090 suites, 15,422 tests and 60 snapshots passed (344 s). That's one more test than the PR body's count, because step one's #344 merged in.
- **Lint:** 0 errors, 1,713 warnings, the same as the base.
- **Typecheck (core, webview, ext):** all three passed.
- **Build:** passed.
  - `[cadence] Staged 498108 bytes and three redistribution notices`.
  - `verify-bundle` confirmed the table header and pinned entry, the three notices byte for byte, and no raw ARPABET in either bundle.
  - In `webview.js`, the only "syllable" is a UI string. It has no cadence code, `syllable`, `pluralize` or `normalize-strings`.

## What I checked and found sound

**Cadence's limit.**
- The total is summed over `resolved.files`, after the catalog has counted each file once. That includes the excerpt and Selected Text as separate inputs.
- It's checked before `rows()` runs, and so before the scan or the dictionary load. The check sits at `ProjectWorkshopMeasures.ts` and is tested in `WorkshopMeasureCadenceLimit.test.ts`.
- A refusal states the observed bytes and the 65,536-byte bound, and says "Measure one chapter or passage at a time."
- A source over the per-file reader limit also gets a cadence-worded refusal.
- So scansion never runs over a novel.

**The data.**
- `createCadenceDictionaryLoader` reads the asset only on the first `scan`. It caches the decoded map, and on failure clears the cache so a later call can retry.
- It's built once, in `extension.ts`, from `context.extensionPath/resources/cadence`. `providerAssembly.test.ts` pins that single construction.
- In the webview config, `NormalModuleReplacementPlugin` fails the build on any import of `tools/measure/cadence`, `syllable` or the raw CMU package. The extension config forbids the raw package too, so only the generator reads it.
- `.vscodeignore` doesn't exclude `resources/`, so the table and its notices ship in the VSIX. `vscode:prepublish` runs `build`, which runs `generate:cadence`.
- All three notices are packaged: CMUdict's BSD-style license, the wrapper's and `syllable`'s.
- Unconfirmed: `syllable`'s own dependencies, `pluralize` and `normalize-strings` (both MIT), are bundled without their own notices. The other bundled dependencies get the same treatment, so this predates the PR.

**Unknown stress is never guessed.**
- A word with no project or dictionary entry gets `'?'` per counted syllable, with `origin: 'fallback'`.
- A fallback breaks a sag run.
- A fallback can't form a pileup: both its consonant edges are zero.
- Any fallback empties the twin signature, so no twin is claimed.
- A fallback last word makes the terminal stress `unknown`.
- C-1 is the exception: a fallback that counts zero syllables.

**Readability is unchanged.** `passageProseStats` isn't in the diff. A new test pins the pre-cadence figures (score 93, grade 21.2) for a pair whose CMU syllable count differs from the heuristic's.

**The views.**
- All three are built from one `CadenceService.scan` over the same frozen files. Sentence ids come from `measureSentences`, the same rule the stats sentence table uses.
- `summary` gives per-source totals first, then each flagged sentence once.
- `sentences` gives one row per sentence, with only an overlong stress map split into numbered chunks.
- `words` checks its ids' form in the codec (1–8, distinct, `F<n>:S<n>`). After the scan, it refuses the whole call if any id is missing, before it publishes any rows.
- The chapter, window and room tests check that the figures match the full scan across views and pages.

**The rest.**
- The grammar and the help teach summary, then sentences, then words.
- The prompt sync test pins 64 KiB, "1 to 8 sentence IDs" and the other limits, and checks the prose holds no other digit. Both worked examples, XML and native, decode through the codec.
- `measure.cadence` is in `WORKSHOP_NATIVE_CALL_FIELDS`, with `sentences` as the plural form.
- The help section, settings table and `index.json` mapping exist.
- `CadenceService` replaces any failure with a fixed message, so no path or writer text gets through. Its logs carry the operation and counts only.
- No model call is added: cadence is local, and its evidence goes through the existing capability path.

## Findings

### C-1 (P2). Numerals count as zero syllables and vanish from the stress map

**What's wrong.**
- The word pattern (`cadenceWordProsody.ts:31`) counts digits as letters, so `1984`, `3` and `5` (from `3.5`) are words.
- None of them is in the CMU table, so each falls back to `'?'.repeat(syllable(key))` (`:108`).
- The `syllable` package returns **0** for digit strings, so the word adds no syllables and leaves no `?` in the stress map. I confirmed this against the installed package: `1984 → 0`, `3 → 0`, `4:30 → 0`; `221b → 1`.
- The sentences row (`WorkshopMeasureCadenceRows.ts:70`) and the summary totals (`:115`) don't report unknown words. Only the `words` view does.

The help says "The syllable total includes estimated syllables in unfamiliar words" and "**?** marks an estimated syllable with unknown stress". For numerals, both statements are false.

**Failure scenario.** A writer asks the persona whether two lines share a rhythm, and one of them is "In 1984 she paid 3.5 pounds." The sentences view reports `syllables 4 · stress: 0011`. Spoken, the line is about 12 syllables ("nineteen eighty-four", "three point five"). The persona quotes 4 as an exact count, and the breath lengths and the source's syllable total are understated too. Nothing in the sentences or summary row tells the persona that three words went uncounted. Dates, times, addresses, ages and amounts are common in fiction ("At 6:15…", "Room 221"), and every one disappears from the stress map.

**Evidence.** A local probe (not committed) ran the production `scanCadenceSource` with the real generated table:
- `In 1984 she paid 3.5 pounds.` gave stress `0011` with words `dictionary:0, fallback:"", dictionary:0, dictionary:1, fallback:"", fallback:"", dictionary:1`, so syllables 4.
- No test covers a numeral.

**Suggested fix.** Any one of these would do:
1. **(Preferred)** Give a fallback at least one `?`, so the word stays visible and its stress is marked unknown: `Math.max(1, syllable(key))`. Still undercounted, but visibly uncertain.
2. Read digit tokens as unknown words of unknown length. Show them as `?` and add an `unknown words N` field to the sentences row and to the per-source summary, so the persona can see the count is incomplete.
3. Spell numerals out before lookup. This is more work, and dialects differ ("nineteen eighty-four" or "one thousand nine hundred…").

Whichever you choose, add a literal numeral case to `cadenceMeasures.test.ts`, and have the help say how digits are counted.

### C-2 (P3). A hyphenated compound the dictionary lacks is all-unknown

The word pattern joins a hyphenated compound into one key, `tea-cup`. CMU lists only some compounds (`well-known` yes; `tea-cup` and `half-past` no), so the rest become `??`. The sentence then loses its twin check, and if the compound ends it, its terminal stress becomes unknown. This is conservative and honest. A fallback that looks up each part when the whole key is missing and every part is present would recover most compounds. Probe: `It was a well-known tea-cup.` gives `01011??`, terminal `unknown`.

### C-3 (P3). An oversized cadence call reads every source in full before refusing

`resolve` gets the counting limits: 100 files at 1 MiB each (`ProjectWorkshopMeasures.ts:138`). The 64 KiB total is checked only after every file has been read and decoded. A cadence call on a 40-chapter group reads the whole novel (about 600 KB, or up to 100 MiB at the limits) only to refuse. One file over 64 KiB can never pass, so passing `fileBytes: cadenceBytes` for cadence would refuse at the stat stage, before anything is read. The refusal wording stays the same.

### C-4 (P3). The summary barely shortens a chapter

The PR body's 6,000-word fixture flags 500 of its 550 sentences, so the summary takes 3 pages, the same as the sentences view. The cause is the pileup rule (three or more consonants across a word boundary), which fires on most ordinary sentences. B3b said not to invent thresholds, and following that was correct. A follow-up could rank or count flags by kind, or list pileups only above the per-source median, so the summary actually narrows the chapter. That's design work, not a release blocker.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 2

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/345#issuecomment-7323731974)

Release review: APPROVED
Reviewed head: f1f4903fa46f88c6a4d9638586555b18a86b7f6f

This re-review covers the changes since `e0a14da`, where I asked for changes. C-1 is fixed with tests. C-2, C-3 and C-4 are recorded in `.todo/tech-debt/`. No P1 or P2 is open.

## Ledger

| ID | Sev | Title | Where | Status |
|---|---|---|---|---|
| C-1 | P2 | Numerals counted as zero syllables and vanished from the stress map | `cadenceWordProsody.ts:108`, `scanCadenceSource.ts:91` | **Fixed** |
| C-2 | P3 | A hyphenated compound the dictionary lacks is all-unknown | `.todo/tech-debt/2026-12-01-cadence-hyphenated-compound-pronunciation.md` | Recorded in tech debt |
| C-3 | P3 | An oversized cadence call reads every source before refusing | `.todo/tech-debt/2026-12-01-cadence-aggregate-byte-read-preflight.md` | Recorded in tech debt |
| C-4 | P3 | The summary flags most sentences | `.todo/tech-debt/2026-12-01-cadence-summary-flag-density.md` | Recorded in tech debt |

## What I checked

**The delta** (`e0a14da..f1f4903`, 10 files, +70 / −7) has two source changes. The rest is tests, the grammar, the help and the three debt notes.

**C-1.**
- A fallback word now gets `Math.max(1, syllable(key))` beats of `?`. So no unrecognized token can drop out of the stress map, the syllable total or the breath length.
- No fallback now has zero beats, so terminal stress is `unknown` exactly when the last beat is `?`. The special case for a last fallback word is gone, and it's no longer needed.
- Sags still break at a fallback, because `weakRuns` skips a fallback's beats.
- Twins are still never claimed across one, because the twin signature stays empty when any word is a fallback.
- The tests cover each layer:
  - the scan: `In 1984 she paid 3.5 pounds.` gives `0?01??1`, with 7 syllables, terminal stressed, and breaths summing to 7;
  - the words view: a `1984` row shows `syllables 1 · stress: ?`, with 1 unknown beat;
  - the summary totals: the source shows 7 syllables, and its median and longest breath are 7.
- The earlier decimal case was updated on purpose, from `11` to `1??1`.

**Grammar and help.** Both now say that each unfamiliar word contributes at least one beat, and that each unrecognized group of digits contributes one unknown beat. Both also say that reading a number aloud can take more syllables, so a persona reports the count together with its uncertainty. The prompt sync test's rule against stray digits still passes: the grammar spells "one" out.

**Debt notes.** Each one states the finding, why it waits, and what a fix must keep, such as accurate receipts for deduplicated and unreadable files. That meets the tracking option for a P3.

**CI.** The merge commit's tree (`a2ca770`) is identical to that of `a959c6b`, the head of #346. Actions run [46729053720](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46729053720) on `a959c6b` completed with `success`. Two `verify` runs on `f1f4903` itself were still in progress when I checked.

I didn't rerun the full suite for this delta. My full run on `e0a14da` passed 1,090 suites and 15,422 tests, with lint, the typecheck and the build all clean. This delta adds three tests and changes two source lines, which I read.

**Merge with a merge commit,** as the release loop requires.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Resolutions

- **C-1 · Numerals.** When the fallback counter returns zero for a token, cadence now assigns one beat of unknown stress. Each numeric token in “In 1984 she paid 3.5 pounds” contributes to the breath and syllable totals. The sentence changes from four beats (`0011`) to seven (`0?01??1`). The help and persona grammar explain that a digit group's spoken length can vary. The displayed beat represents uncertainty about the pronunciation.
- **C-2 · Hyphenated compounds.** An unlisted compound retains unknown stress. Using the stress of its separate parts needs a rule that accounts for how joining them can shift stress. [2026-12-01-cadence-hyphenated-compound-pronunciation.md](https://github.com/okeylanders/prose-minion-vscode/blob/epic/persona-measures-scansion/.todo/tech-debt/2026-12-01-cadence-hyphenated-compound-pronunciation.md)
- **C-3 · Oversized reads.** Cadence rejects text above 65,536 bytes before scanning or loading the dictionary. The reader may already have loaded the group at that point. The follow-up covers stopping reads earlier while preserving accurate receipts for deduplicated, changed and unreadable files. [2026-12-01-cadence-aggregate-byte-read-preflight.md](https://github.com/okeylanders/prose-minion-vscode/blob/epic/persona-measures-scansion/.todo/tech-debt/2026-12-01-cadence-aggregate-byte-read-preflight.md)
- **C-4 · Summary density.** The summary lists every sentence with an existing twin, sag or pileup flag, as B3b specifies. In the measured chapter, 500 of 550 sentences qualify. The follow-up records that result and calls for comparing ways to present dense flags. [2026-12-01-cadence-summary-flag-density.md](https://github.com/okeylanders/prose-minion-vscode/blob/epic/persona-measures-scansion/.todo/tech-debt/2026-12-01-cadence-summary-flag-density.md)
