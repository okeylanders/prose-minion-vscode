# 2.18 release review for cadence follow-ups

The reviewer approved head `c31fccaa256f720cf2096f60530adf17e3eab222`. The author merged it into `release/v2.18.0` with merge commit `5f9868ae65edb9ff96797fab7ee75bf3b8616c4f`. [Release PR #349](https://github.com/okeylanders/prose-minion-vscode/pull/349)

## Reviewer comment 1

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/349#issuecomment-7353460337)

Release review: CHANGES NEEDED
Reviewed head: 4129dabaa340c7f3c8f90d073aada05429a9e1e2

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| D-1 | P2 | Plural possessives of known words went from known to unknown | `packages/core/src/tools/measure/cadence/cadenceWordProsody.ts:50` | Open |

## Verification (local, fresh `npm ci` at this head)

- `jest`: **1,092 suites / 15,490 tests / 60 snapshots, all passed**.
- `npm run lint`: **0 errors**, 1,729 warnings, the same count as `release/v2.18.0`.
- `npm run typecheck` (core, webview, extension): 0 errors.
- `npm run build`: passed. verify-bundle reports the v2 table OK (559,694 bytes).

## D-1 · P2 · Plural possessives of known words went from known to unknown

**What's wrong.** Before B3c, the tokenizer stopped at the last letter, so `dogs'` was looked up as `dogs` and took its dictionary stress. B3c now extends a word ending in `s` over a following `'` or `’` (line 50, with single-quote tracking and a part-of-speech lookahead to tell a possessive from a closing quote). `lookup` then returns nothing for any key ending in `'` (line 90). So every plural possessive, and every apostrophe-only singular possessive, now scans as `?`. That includes dictionary words and listed project names.

The kickoff says: "A plural possessive (`the Quillabys’ house`) is out of scope. Leave it unknown." The example is a name that was already unknown. I read "leave it" as "don't add support", not "make known words unknown". The ADR amendment says plural possessives "retain unknown stress", which is not what happened for dictionary words.

**Failure scenario.** Ordinary prose: "The girls' room." "Two weeks' notice." "Cats and dogs' bowls." "James' room." Each possessive is now one `?` beat with origin `fallback`, where release scanned `1`/`dictionary`. The knock-on effects:
- A sentence holding one can no longer be a twin, because twins need fully known maps.
- A sentence ending on one ("…in the Joneses'.") reports terminal stress `unknown`.
- Known stress lost there can hide a sag or a pileup.

`cadenceMeasures.test.ts:66` and `:77` pin the new behavior. Even a listed project word in plural possessive form (`actors’`) is asserted to be `fallback`.

**Evidence.** A probe at this head through `cadenceTaggedWords` and `soundCadenceWords`, with a small dictionary:

```
"The girls' room."      the:0:dictionary girls':?:fallback room:1:dictionary
"Two weeks' notice."    two:1:dictionary weeks':?:fallback notice:10:dictionary
"James' room."          james':?:fallback room:1:dictionary
"Cats and dogs' bowls." cats:1 and:0 dogs':?:fallback bowls:1
```

The release tokenizer's regex is `/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-'’][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu` (`release/v2.18.0`, line 31). An apostrophe needs a following letter, so `girls'` there is the key `girls`. The quoted-word cases still read correctly at this head ("He said 'cats and dogs'." gives `dogs:1:dictionary`).

**Suggested fix.** Go back to the release behavior for a trailing apostrophe: don't extend the token over it.
- A plural possessive is then exactly as before. Its plural spelling takes its dictionary or project entry, and an unlisted name such as `Quillabys’` stays unknown, as the kickoff asks.
- This also removes the single-quote and part-of-speech heuristic added at lines 31–64, whose only job is deciding whether to extend.
- Keep the `’s` possessive lookup, which is unaffected: `’s` was already inside the token.
- Update the two tests to assert the release readings (`girls'` → `girls`, dictionary), and keep the regression for a quoted word before a possessive.
- Reword the ADR, help and grammar from "Plural possessives with a trailing apostrophe stay unknown" to something like: "A plural possessive is read as its plural, so an unlisted plural name stays unknown."

If Okey does want plural possessives forced to unknown, the minimum fix is the wording instead: the ADR, help and grammar must say that known words become unknown in this form, rather than "retain". Either way this needs a deliberate decision before merge.

## Checked and fine

- **Possessives (item 1).** The base lookup goes project list first, then dictionary, then by parts. A sibilant final sound (`S Z SH ZH CH JH`, read from the stored last phoneme) adds a `0` syllable and a one-consonant right edge. Any other final adds one consonant. A vowel-free base extends its single run. A stress-only project entry adds nothing, and a comment says so. Both apostrophes are covered.
- **Compounds (item 2).** The whole key is tried first (`well-known`). Otherwise the parts' citation stresses are joined with no demotion, split at U+002D and U+2010 (normalized to `-`). Any unknown part leaves the whole compound unknown. Derived readings are never softened as function words.
- **Per-file preflight (item 3).** Cadence passes `cadenceBytes` as `fileBytes`. The 40-file test shows zero body reads when one member is too large. The refusal stays in cadence's wording ("A source was sized at N bytes. Cadence reads at most 65536 bytes in total…"). The total check is unchanged, and the counting measures keep their 1 MiB limit.
- **Summary (item 4).** It flags twins, sags and pileups of `summaryPileupConsonants` (5) or more, a `PROMPT_BUDGETS` value held by the sync test. Totals read `pileups N (5+ consonants: M)`, and the sentence and word views are unchanged. The PR reports the fixture before and after (500 → 350 flagged, 3 → 2 pages).
- **Table format v2.** The last phoneme was added for the sibilant rule. The header, decoder, generator, verify-bundle and the composition root's path all moved together, and the stale v1 file is removed when staging. Size grows about 61 KB.
- **Docs.** The ADR amendment, help and grammar are updated, and C-2, C-3 and C-4 are marked resolved with #349. The counting measures' total-size note stays open, as asked.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 2

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/349#issuecomment-7354692717)

Release review: APPROVED
Reviewed head: c31fccaa256f720cf2096f60530adf17e3eab222

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| D-1 | P2 | Plural possessives of known words went from known to unknown | `packages/core/src/tools/measure/cadence/cadenceWordProsody.ts` | Resolved in `4eae943e` |

No P1, P2 or P3 is open at this head.

## Verification (local, at this head)

- `jest`: **1,092 suites / 15,492 tests / 60 snapshots, all passed**.
- `npm run lint`: **0 errors**, 1,729 warnings, the same count as `release/v2.18.0`.
- `npm run typecheck` (core, webview, extension): 0 errors.
- `npm run build`: passed, verify-bundle OK.

## D-1 re-check

- **Tokenizer.** It matches the release regex again, plus U+2010, which is right for item 2's compounds. The quote and part-of-speech heuristic is gone, and so is `lookup`'s trailing-apostrophe refusal.
- **Probe at this head:**

```
"The girls' room."     girls:1:dictionary
"Two weeks’ notice."   weeks:1:dictionary
"James' room."         james:1:dictionary
"Jones’s room."        jones's:10:dictionary   (sibilant: weak syllable added, final 1)
"Dinah's room."        dinah's:10:dictionary   (non-sibilant: stress kept, final +1)
"The tea-cup's room."  tea-cup's:11:dictionary (possessive of a by-parts compound)
"Quillabys’ room."     quillabys:???:fallback  (unlisted plural stays unknown)
```

- **Tests.** `cadenceMeasures.test.ts` now asserts the known readings in both spellings, keeps a listed project word in dialogue and possessives, and keeps `Quillabys’` unknown when only `Quillaby` is listed.
- **Docs.** The ADR, help, grammar and their sync test now say a plural possessive reads as its plural.
- **The rest of the PR** is unchanged from my first review, where everything else checked out.

`c31fccaa` only adds the review record in `docs/pr-reviews/`.

Merge with a merge commit, per the release-branch rule. This approval covers only `c31fccaa256f720cf2096f60530adf17e3eab222`.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Resolutions

**D-1 (P2) — fixed in `4eae943e478af7907526aa924696fe31e0a0602d`.** Cadence again ends a word at its last letter before a trailing apostrophe. Both straight and curly spellings of *girls’*, *weeks’*, *dogs’* and *James’* retain their dictionary stress. A listed *actors* retains its project reading in dialogue and possessives. *Quillabys’* stays unknown when only the singular *Quillaby* is listed. I removed the quote and part-of-speech heuristic and updated the help, persona grammar, ADR, and sync test. Singular apostrophe-s derivation and compound lookup still pass.

All 50 tests in the focused engine and grammar suites passed. The reviewer marked D-1 resolved. Full typecheck, Jest (15,492 tests in 1,092 suites, 60 snapshots), lint and the production build passed on the release test merge. [D-1 reply](https://github.com/okeylanders/prose-minion-vscode/pull/349#issuecomment-7354371998) · [CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46940167040)
