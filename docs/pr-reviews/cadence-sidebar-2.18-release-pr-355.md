# 2.18 release review for the Cadence sidebar

The reviewer approved head `950939547722d492db196691388623b7d6f199c4`. The author merged it into `release/v2.18.0` with merge commit `83aceafc939acdb7050590907ef184f103cfd833`. [Release PR #355](https://github.com/okeylanders/prose-minion-vscode/pull/355)

## Reviewer comment 1

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7360918619)

Release review: CHANGES NEEDED
Reviewed head: 2bb996256d2acb8cd8281a89236d4be4c68b6d9b

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 | P2 | A paid Listen reply that is fenced or starts with whitespace is thrown away as unreadable | `packages/core/src/infrastructure/api/services/cadenceListen/CadenceListenReplyCodec.ts:27-30` | Open |
| E-2 | P3 | A claim's `who` is drawn lowercase at the start of the label ("the Rabbit and the Hatter."), unlike the design | `packages/core/src/presentation/webview/components/metrics/cadence/CadenceReading.tsx:68` | Open |
| E-3 | P3 | The pronunciation sheet doesn't outline the word being edited, unlike state 04 | `CadencePronunciationSheet.tsx` / `CadenceSentences.tsx` | Open |
| E-4 | P3 | After a write that throws, the sheet keeps a dead edit id: "try again" leads to "Measure again" | `packages/core/src/application/handlers/domain/CadenceRoute.ts:243-263` | Open |
| E-5 | P3 | Saving stress in the sheet over an ARPABET entry drops its phonemes without warning | `packages/core/src/application/services/cadence/CadencePronunciationWriter.ts:98-104,133-143` | Open |
| E-6 | P3 | A hand-typed invalid entry in `proseMinion.cadence.pronunciations` is skipped silently (no schema `pattern`, no count shown) | `cadencePronunciations.ts:52-74`, `apps/vscode-extension/package.json` | Open |
| E-7 | P3 | A blocked tier fallback is reported as a provider failure | `AgentRunEngine.ts:1114-1128,1182-1184`, `CadenceListenService.ts` | Open |
| E-8 | P3 | A quote in a claim must match the passage exactly (no case, accent or curly-mark folding), so valid claims are dropped | `CadenceListenReplyCodec.ts:60-61` | Open |
| E-9 | P3 | `useCadence` / `useCadenceListen` don't export their State/Actions interfaces; AGENTS.md's domain-mirroring table has no Cadence row | `hooks/domain/useCadence.ts`, `useCadenceListen.ts` | Open |

E-1 is the only finding that blocks approval. A P3 may stay open if it is recorded in `.todo/tech-debt/`.

## Verification (local, fresh `npm ci` at this head)

- `jest`: **1,110 suites / 15,657 tests / 60 snapshots, all passed**.
- `npm run lint`: **0 errors**, 1,759 warnings (1,729 on `release/v2.18.0`; the 30 new ones are warnings).
- `npm run typecheck` (core, webview, extension): 0 errors.
- `npm run build`: passed, verify-bundle OK.

## E-1 · P2 · A paid Listen reply that is fenced or starts with whitespace is thrown away

**What's wrong.** `readFrame` trims trailing newlines only, then requires the first line to be exactly `===CADENCE_LISTEN_V1===`:

```ts
const lines = content.replace(/(?:\r?\n)+$/u, '').split(/\r?\n/u);
const opening = lines.shift()!;
if (opening !== open) { return cut && !lines.length && open.startsWith(opening) ? 'cutoffEmpty' : 'unreadable'; }
```

A reply wrapped in a code fence, or starting with a blank line, a space or a BOM, becomes `failed: unreadable`. The panel then says nothing is shown and the call was charged.

**Why it's likely.** The prompt asks for no fence (`00-cadence-listen.md:175`), but the format it teaches sits inside a fenced block (`:177-181`), and so does the worked example (`10-example.md:22-31`). Models fence JSON-like frames often. The repo's other frame readers tolerate it: Draft Edit's `DraftEditResponseFrame` trims and sets a fence aside, and AGENTS.md says the Lightbox frame keeps "a fence around the frame". `CadenceListenReplyCodec.test.ts` covers leading and trailing *text*, but never a fence or leading whitespace.

**Evidence.** I ran the shipped worked-example reply through `decodeCadenceListenReply` with the production test fixture:

```
plain           read 4
fenced          failed unreadable      ("```\n" + reply + "\n```")
leading-blank   failed unreadable      ("\n" + reply)
leading-space   failed unreadable      (" " + reply)
```

**Suggested fix.** Before reading the frame, trim the reply (and strip a BOM), and set aside one surrounding ```` ``` ```` / ```` ```json ```` fence, as `DraftEditResponseFrame` does. Keep refusing commentary outside the frame if that's the intent. Add codec tests for a fenced reply, leading whitespace, and a fenced reply cut off at the ceiling.

## P3 notes (non-blocking; file as tech debt if left)

- **E-2.** `CadenceReading.tsx:68` renders `claim.who` verbatim plus a period. The worked example's `who` is `"the Rabbit and the Hatter"`, so evidence states 09, 11 and 13 show "**the Rabbit and the Hatter.**" where Fable's plates show "**The Rabbit and the Hatter.**". This departure isn't listed in `questions-for-okey.md`. Capitalize the first letter for display.
- **E-3.** In Fable's state 04, the word being edited ("Quillaby’s") stays outlined in the sentence while the sheet is open. The product frames show no mark. This departure isn't listed either.
- **E-4.** `this.sheet = undefined` runs before the write. The `refused` branch puts it back (`this.sheet ??= sheet`), but the `catch` branch doesn't. After a throw, the message says "try again", and Save then returns the expired refusal ("Measure again"), contradicting the comment "A failed write may be retried". The same holds if the write succeeds but `remeasure` refuses: the old beats stay on screen with no stale mark.
- **E-5.** `save` writes `[...parsed.stress].join(' ')` over every alias. Changing `"Bess": "B EH1 S"` to stress `2` from "Bess's" leaves `"Bess": "2"`. Its last phoneme is gone, so "Bess's" loses its sibilant beat and Bess loses its pileups, with no warning in the sheet. The ADR keeps ARPABET available in settings, so warn in the sheet at least.
- **E-6.** The writer refuses bad input in words. An entry typed into Workspace Settings is dropped by `parseCadenceOverrides`, though, and the manifest has no `pattern`. So `"Quillaby": "10"` (no space) quietly stays `?`. The release reader behaved the same, which is why this is a P3. A schema pattern, or a count of unread entries in the project view, would close it.
- **E-7.** Listen's admission hook returns false once a call has been dispatched, so the engine's standard-tier retry is refused. That refusal is probably intended, since the price would differ. It surfaces as `failed / provider`, though, so the writer is told the provider failed. The contract comment says the hook is rechecked at each dispatch "including a tier fallback". Label the outcome, or reword the comment.
- **E-8.** The quote check is `passage.includes(quote)` over NFC-and-collapsed-space text. Passage Search compares through `passageSearchComparableText`, which folds case and accents and straightens curly marks. "‘Her’" quoted from "her", or `Quillaby's` against `Quillaby’s`, drops a valid claim. It fails closed.
- **E-9.** The tripartite rule says to export State, Actions and Persistence. `useCadence` exports only `CadencePersistence`, and `useCadenceListen` exports none. AGENTS.md's domain-mirroring table should gain `useCadence` / `useCadenceListen` ↔ `CadenceRoute` / `CadenceListenRoute` (in `MetricsHandler`).
- **Also seen, unconfirmed.**
  - Listen sends `maxTokens: 3000` with the scope's reasoning preference and adds no thinking budget to the ceiling. Draft Edit's `reasoningRequest` adds one. A high effort setting could therefore end in `cutoffEmpty` after a charge. Whether that happens depends on the provider.
  - A refusal without a `source` (`expired`, the route's catch-path `unavailable`) can be cleared by the source preview that arrives when the webview takes focus.
  - The over-limit count prints the exact figure after "about", where the design shows a rounded one.

## What I checked against the kickoff and design

- **C1.**
  - **Stress-only entries.** Their edges are `null`, and pileups break at them exactly as at a fallback word. That holds through compounds (`joinedEdge`) and possessives, and such a word still counts as known stress for sags and twins.
  - **Writer.**
    - It reads and writes the workspace value only (the setting is window-scoped) and preserves unrelated entries, including those past 128.
    - Adding at 128 is refused in words.
    - It rechecks the revision inside the window's queue. The cross-window race is a documented limit.
  - **Snapshots.** Ids are random UUIDs, bounded at 8 with eviction, and a superseded scan can't replace a newer one. Listen and the suggested line read the held record. The suggested line is one scan with the snapshot's basis.
- **C2.**
  - **Placement.** Cadence is a fourth Metrics tool, its tools wrap at 380px or less, and the other three tools' state and persistence are unchanged.
  - **Measuring.** It waits for Measure. Refusals match design §2 word for word.
  - **Webview traffic.** Request ids are minted in the webview, and follow-ups carry ids only, never text.
  - **Drawing.**
    - Beats, overlays and the heavier tie at 5+ consonants (`summaryPileupConsonants`) all draw as specified.
    - Keyboard paths and focusable `aria-disabled` controls are in place, and colour is never the only signal.
    - Every Cadence selector is scoped (`pm-cad-*`), and nothing sits above the Chromium 114 floor.
  - **Persistence.** Only `cadenceSource` and `cadenceOverlays` are kept.
- **C3.**
  - **The `cadence` scope.** It follows every AGENTS.md model-setting step: empty default, follows the assistant model, a `MODEL_KEYS` watcher, an overlay row, a manifest entry, and it never writes another scope.
  - **The price.** It reads "≈ $…", never as a cap. Run needs the held offer's `planKey` and `snapshotId`. The model is read once, passed as `options.model`, and rechecked at admission, so there is exactly one dispatch.
  - **Bound and claims.** The 1,500-word bound is on the host. Claim checks cover the ids, their order, the named measure, the number, phrasing and instruction fences, and the quote. Dropped claims are counted. The safety ceiling and claims ceiling never appear in the prompt.
  - **Run outcomes.** Stop, a key change and a cutoff (whole claims salvaged, or `cutoffEmpty`) are each handled. No cost is shown after the run, and Listen persists nothing.
  - **Prompt sync.** Placeholders are held to `PROMPT_BUDGETS`, the example request is byte-identical to the builder's output, and the example reply decodes through the production codec.
- **Shared modules.**
  - The `AgentRunEngine` hook is generic and undefined for every other caller.
  - `craftFlagPhrasingFault`'s new parameters default, so Craft Flags is unchanged.
  - The `OpenRouterClient` citation log now carries a count only.
  - Core has no `vscode` import, and Cadence logs nothing with text.
- **Visual evidence.** I compared Fable's plates with the packaged frames for states 03, 04, 09 and 13. Layout, copy and overlays match closely. The 57-versus-58 word count and state 05's three pileups are disclosed in `questions-for-okey.md`. E-2 and E-3 are the undisclosed differences.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 2

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361298882)

Release review: CHANGES NEEDED
Reviewed head: 2d445d16c22aec087d9782941c7791f7c1aaedc4

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 | P2 | A paid Listen reply that is fenced or starts with whitespace is thrown away as unreadable | `packages/core/src/infrastructure/api/services/cadenceListen/CadenceListenReplyCodec.ts:27-30` | Open, unchanged at this head |
| E-2 – E-9 | P3 | As in [the previous verdict](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7360918619) | — | Open |

## What changed since `2bb99625`

This head adds #356, which fixes the four P2s from Astra's integrated review, and a merge of `release/v2.18.0`. Neither touches `CadenceListenReplyCodec.ts` (`git diff 2bb99625 2d445d16 -- <that file>` is empty), so E-1 stands as described in the previous verdict, with its probe evidence.

Astra's comment says these findings are being handled in #357. Since a known P2 is still open, I did not rerun the full suite at this head. The full verification and a re-check of #356's changes will come with the head that carries #357. GitHub's check suites on this head report nothing failed or still running.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 3

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361568850)

Release review: APPROVED
Reviewed head: e486b5e87f6284ec2031d71143252808112d1359

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 | P2 | A paid Listen reply that is fenced or starts with whitespace was thrown away | `CadenceListenReplyCodec.ts` | Resolved (#357) |
| E-2 | P3 | Claim label drawn lowercase | `CadenceReading.tsx` | Resolved |
| E-3 | P3 | Edited word not outlined while its sheet is open | `CadencePanel.tsx` / sheet | Resolved (per #357; not re-rendered here) |
| E-4 | P3 | A thrown write left the sheet with a dead edit id | `CadenceRoute.ts` | Resolved |
| E-5 | P3 | A stress edit over an ARPABET entry dropped its phonemes | `CadencePronunciationWriter.ts` | Resolved |
| E-6 | P3 | Hand-typed invalid entries skipped silently | `CadencePanel.tsx:208` | Resolved |
| E-7 | P3 | A blocked tier fallback was labelled a provider failure | `CadenceListenService.ts:137` | Resolved (`tierFallback`) |
| E-8 | P3 | Quotes matched without folding | `CadenceListenReplyCodec.ts:88,144` | Resolved |
| E-9 | P3 | Hooks' State/Actions not exported; no domain-table row | `useCadence.ts`, `useCadenceListen.ts`, AGENTS.md | Resolved |
| G-1 | P3 | Finishing a reading moves focus to Analysis even from an open pronunciation sheet in Measured | `CadencePanel.tsx:151-164` | Open: file as tech debt |
| G-2 | P3 | A start refused during a write is reported as "price changed" (only reachable past the webview's own gate; nothing dispatched) | `CadenceListenRoute.ts:100` | Open: file as tech debt |
| G-3 | P3 | A focus restore aimed at the hidden tab is dropped with no fallback | `CadencePanel.tsx:73` | Open: file as tech debt |
| G-4 | P3 | Escape closes the sheet whenever Measured is selected, wherever focus is | `CadencePanel.tsx:230` | Open: file as tech debt |

No P1 or P2 is open at this head. Please record G-1 to G-4 in `.todo/tech-debt/`, as the kickoff asks for any P3 left open.

## Verification (local, fresh `npm ci` at this head)

- `jest`: **1,110 suites / 15,708 tests / 60 snapshots, all passed**.
- `npm run lint`: **0 errors**, 1,765 warnings.
- `npm run typecheck` (core, webview, extension): 0 errors.
- `npm run build`: passed, verify-bundle OK.

## E-1 re-check

`unwrapFrame` trims the reply, which also removes a BOM. It sets aside one plain or ```` ```json ```` fence, and tolerates a fence cut short at a length stop. I ran the shipped worked-example reply through `decodeCadenceListenReply` with the production test fixture:

```
plain          read 4
fenced         read 4
json-fenced    read 4
leading-blank  read 4
bom            read 4
commentary     failed unreadable   ("Here you go:\n" + reply: still refused, as intended)
two-fences     failed unreadable
```

## Other fixes checked in code

- **E-2.** The first letter of `who` is capitalized for display.
- **E-4.** A thrown write becomes `writeFailed` and takes the refused path. That path puts the sheet back unless a newer sheet or measurement replaced it. `pendingWrites` is released in `finally`.
- **E-5.** At an unchanged syllable count, the new stress digits replace the ARPABET entry's digits in place, so every phone is kept. The sheet warns when a count change would drop them.
- **E-6.** The Measured view shows the skipped-entry count, with where to fix it.
- **E-7.** The blocked fallback has its own `tierFallback` outcome.
- **E-8.** Quotes and the passage are both compared through `passageSearchComparableText`.
- **E-9.** `CadenceState`, `CadenceActions`, `CadencePersistence`, `CadenceListenState` and `CadenceListenActions` are exported. AGENTS.md's domain table maps both hooks to their routes.

## #356 and #357 (since `2bb99625`)

I read the new layout and state code for regressions and found none above P3.

- **Price first.** "Listen" only opens the estimate. "Start reading" sits under the price, runs only the held offer's plan key and snapshot, and can't dispatch twice.
- **Run survival.** The run survives tab switches and leaving Cadence, and Stop still works.
- **Correlation.** Request ids are minted in the webview, and stale answers are ignored.
- **Persistence.** Still only `cadenceSource` and `cadenceOverlays`.
- **Mutual blocking from #356.** A save during a reading is refused before the handle is consumed. A start during a write is blocked on both sides. The counters are released on every path, so I found no deadlock.
- **Active-file preview.** It reads only the name and a version-keyed revision, never the text, while Measure reads the live text.
- **Tabs.** Roles, roving focus and `aria-disabled` reasons are all in place.
- **Tests.** None are skipped, and none were loosened.

## For Okey

#357 replaces the approved plates' Listen card position and single results view with a two-tab layout. `sprint-c6.md` records it as "the writer’s December 2 sketch". I reviewed it for correctness and accessibility, not as a design decision. Please confirm it is the layout you asked for.

Merge with a merge commit, per the release-branch rule. This approval covers only `e486b5e87f6284ec2031d71143252808112d1359`.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 4

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361616177)

Release review: CHANGES NEEDED
Reviewed head: e486b5e87f6284ec2031d71143252808112d1359

**This replaces my APPROVED comment for this same head** (https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361568850). That approval no longer stands. Astra's re-review found a real P2 that I missed, and I have confirmed it in the code.

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 – E-9 | P2/P3 | Earlier findings | see previous verdict | Resolved |
| H-1 | P2 | The Listen confirmation sits under the live source but pays to read the earlier measured passage, and names only counts | `CadencePanel.tsx:141,171,184-185`; `CadenceListenPanel.tsx:46,76` | **Open** |
| G-1 – G-4 | P3 | Focus, refusal word, hidden-tab restore, Escape scope | see previous verdict | Open: file as tech debt |

## H-1: consent names a passage other than the one paid for

**What's wrong.**
- The source well's line is the **live** editor preview (`CadencePanel.tsx:141`: `cadence.preview?.preview`, rendered at 171). It follows the editor as the selection or active file changes (`useCadence.ts:94`: "A preview follows the editor. A measurement and its actions belong to one explicit press.").
- The Listen estimate opens **inside that same well, directly beneath that line** (184–185).
- The estimate and Start reading run on the **frozen measurement** snapshot. The confirmation names only counts from it: "Sends the passage and its measures: N sentences, M words." (`CadenceListenPanel.tsx:46,76`).
- The measured passage's name is shown only in the Measured panel's heading (195), which is `hidden` while Analysis is selected.
- Nothing compares the preview with the measurement. `refreshRequired` is set only after a pronunciation write (`useCadence.ts:294-304`).

**Failure scenario.**
1. The writer selects paragraph A and presses Measure.
2. They select paragraph B in the editor. The well now names B, and the button still says "Measure again".
3. They open Listen while on Analysis. The confirmation reads "≈ $… · Sends the passage and its measures: 12 sentences, 240 words".
4. They press Start reading, believing B is being read. The paid call reads A.

Similar word counts make this easy to miss. This is a consent fault in the paid flow, which the kickoff ranks first, so it is P2.

**Evidence.** Code reading at this head, the lines cited above. I made no live provider call.

**Suggested fix** (either, or both):
1. Name the frozen passage in the confirmation itself: file name and range or lines, from `measurement.source.label`, e.g. "Reads *chapter-3.md* · lines 40–52 (measured 2 min ago)". Then the price and what it buys sit in one place.
2. When the live preview no longer matches the measured source, disable Start reading (`aria-disabled`, with a reason such as "The editor's passage changed since you measured. Measure again to read it.").

Add a test that changes the preview after a measurement and asserts that the confirmation names the measured passage, or that Start reading is disabled with that reason.

## Verification at this head (unchanged)

- jest: 1,110 suites, 15,708 tests and 60 snapshots, all passed.
- Lint: 0 errors, 1,765 warnings.
- Typecheck: 0 errors.
- Build: OK.

Do not merge on the earlier approval. I'll review the fix's head when it lands.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 5

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7362008387)

Release review: CHANGES NEEDED
Reviewed head: 12c669e83e7db1a92ad7866737326ad6d80b5595

This is a carry-over verdict. Since `e486b5e8`, the only change is `docs/pr-reviews/2026-12-02-pr-355-astra-re-review-e486b5e8.md` (Astra's re-review record). No code changed. CI is green on this head.

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 – E-9 | P2/P3 | Earlier findings | see the verdict at e486b5e8 | Resolved |
| H-1 | P2 | The Listen confirmation sits under the live source but pays to read the earlier measured passage, and names only counts | `CadencePanel.tsx:141,171,184-185`; `CadenceListenPanel.tsx:46,76` | **Open** |
| G-1 – G-4 | P3 | Focus, refusal wording, hidden-tab restore, Escape scope | see the verdict at e486b5e8 | Open: file as tech debt |

The details, failure scenario and suggested fix for H-1 are in https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361616177. I re-ran nothing, since only one docs file changed. The counts at `e486b5e8` stand.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 6

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7362244596)

Release review: APPROVED
Reviewed head: 950939547722d492db196691388623b7d6f199c4

## Ledger

| ID | Severity | Title | Location | Status |
|----|----------|-------|----------|--------|
| E-1 – E-9 | P2/P3 | Earlier findings | see the verdict at e486b5e8 | Resolved |
| H-1 | P2 | The Listen confirmation named only counts while the paid call read the earlier measured passage | `CadenceListenPanel.tsx:80-81`, `CadencePanel.tsx:142,186` | **Resolved (#358)** |
| G-1 | P3 | Finishing a reading moves focus away from an open pronunciation sheet | `CadencePanel.tsx` | Open: recorded in `.todo/tech-debt/2026-12-02-cadence-sidebar-focus-and-status.md` |
| G-2 | P3 | A start refused during a pronunciation write is reported as a price change | `CadenceListenRoute.ts` | Open: recorded (same file) |
| G-3 | P3 | A focus restore aimed at the hidden tab is dropped | `CadencePanel.tsx` | Open: recorded (same file) |
| G-4 | P3 | Escape closes the sheet from anywhere while Measured is selected | `CadencePanel.tsx` | Open: recorded (same file) |
| H-2 | P3 (nit) | The tech-debt note says this reviewer "approved release head `e486b5e8`"; that approval was later withdrawn for H-1 | `.todo/tech-debt/2026-12-02-cadence-sidebar-focus-and-status.md:3` | Open: reword whenever the file is next touched (non-blocking) |

No P1 or P2 is open. Each open P3 is recorded in `.todo/tech-debt/` with a completion criterion.

## H-1: how it was checked

- **Fix.** The priced confirmation now reads "Measured source: **<file> · line N / lines N–M / the whole file**". It takes this from the frozen measurement's label (`measuredSourceLabel`, `CadencePanel.tsx:142`), never from the live preview. The same line is in the Start reading button's `aria-describedby`, so screen readers announce the passage with the price. The Measured heading uses the same value, so the two can't disagree.
- **Test** (`CadenceListenPanel.test.tsx`, three cases: one line, a range, and a whole file):
  - measure `morning.md`, price it, and select Analysis;
  - point the live preview at `evening.md · lines 8–9`;
  - assert that the well shows evening, while the confirmation and the button's description name morning;
  - assert that nothing is sent until the click, and that the one run carries the frozen `snapshotId`.

  This is the failure scenario from my previous verdict, and it is now covered.
- **Visual evidence.** `07-listen-priced.png` shows the line in all four layouts (300 and 440 px, dark and light). It wraps cleanly at 300 px.
- **Help.** `sidebar-tools.md` tells the writer to check the measured source before starting.

## Verification (local, fresh `npm ci` at this head)

- `jest`: **1,110 suites / 15,711 tests / 60 snapshots, all passed**.
- `npm run lint`: **0 errors**, 1,765 warnings (unchanged).
- `npm run typecheck`: 0 errors.
- `npm run build`: passed. verify-bundle OK, 559,694 pronunciation bytes.

Since `12c669e8`, the only other changes are the tech-debt note, the evidence harness and its manifest, and the refreshed screenshots. None of them changes runtime code.

Merge with a merge commit, per the release-branch rule. This approval covers only `950939547722d492db196691388623b7d6f199c4`.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Resolutions

The four P2 findings in [the integrated review](https://github.com/okeylanders/prose-minion-vscode/blob/2bb996256d2acb8cd8281a89236d4be4c68b6d9b/docs/pr-reviews/2026-12-02-pr-355-astra-6660fe18.md) are fixed in [#356](https://github.com/okeylanders/prose-minion-vscode/pull/356).

1. **Active File preview.** The host reads the filename and an opaque revision for the live document. A caret move in the same revision avoids a duplicate preview. The regression uses a 400,000-character document, observes zero content reads for previews, and checks that an explicit Measure reads it once. Reopening the same URI at the same version creates a fresh revision.
2. **Committed pronunciation edits.** Save and Remove now report a completed write separately from a failed or superseded rescan. A stale edit handle cannot replay the write. The sidebar closes the sheet, confirms what was saved or removed, and focuses Measure again. Both operations are covered for refusal, supersession, scanner exceptions and project-list refresh failures.
3. **Readings after a pronunciation change.** A reading carries the identity of the sentence evidence that Listen used. A pronunciation correction that changes that evidence keeps the paid cards, labels them as an earlier measurement and disables links between claims and sentences. Remeasuring identical evidence keeps the links. The browser exercises saving and removing a pronunciation after a reading.
4. **Pronunciations during paid Listen.** Save and Remove explain that the active reading must finish or stop. The host also rejects either operation without consuming the edit handle. A counted-provider test verifies one original call, an unaborted signal, zero writes and a successful reading. A write already in progress also blocks admission of a paid call until the refresh finishes.

All 15,677 tests passed on the sprint head. Lint, typecheck and the production build passed. [Full verification](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46985807669/job/143839055892)

The writer’s updated two-tab layout and the findings in the independent release comment are being addressed in [#357](https://github.com/okeylanders/prose-minion-vscode/pull/357).

[PR #357](https://github.com/okeylanders/prose-minion-vscode/pull/357) implements the writer’s revised layout and addresses the [release review on `2bb9962`](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7360918619). Measure and Listen now share the source well. Listen opens the estimate, Start reading confirms the call, and the result tabs separate Measured from Analysis.

| Finding | Resolution |
| --- | --- |
| E-1 · Paid reply framing | The decoder accepts leading whitespace or a BOM and one surrounding plain or JSON Markdown fence. It still rejects outside commentary and malformed frames. A cutoff inside the wrapper retains complete, validated claims. The shipped four-claim example exercises both wrapped and unwrapped replies. |
| E-2 · Claim label | The reading card capitalizes the first letter of the speaker or subject label for display. |
| E-3 · Edited pronunciation | The exact word in the measured sentence keeps its outline while its sheet owns keyboard focus. Closing the sheet clears the mark. |
| E-4 · Retry after a thrown write | The current sheet regains its edit handle when a write fails before it commits. A newer sheet or measurement keeps its own authority. |
| E-5 · ARPABET edits | Changing stress at the existing syllable count preserves the underlying phonemes. The sheet warns when changing the syllable count would replace them with stress alone. |
| E-6 · Hand-edited settings | Measured shows the skipped-entry count even if all entries were invalid, and directs the writer to Workspace Settings to repair invalid names, pronunciations, duplicates or excess entries. |
| E-7 · Tier fallback | A blocked second dispatch has its own Cadence outcome. The writer sees that the standard-tier retry did not run and that the original attempt may still be charged. |
| E-8 · Source quotations | Cadence compares source quotes using the repository’s case, accent and punctuation normalization, including word-internal apostrophes. It preserves display spelling and continues to reject invented quotations and malformed delimiters. |
| E-9 · Hook contracts | The two domain hooks expose their state, actions and persistence contracts, and the repository’s domain table maps them to the host routes. |

The four findings from [Astra’s separate report](https://github.com/okeylanders/prose-minion-vscode/blob/2bb996256d2acb8cd8281a89236d4be4c68b6d9b/docs/pr-reviews/2026-12-02-pr-355-astra-6660fe18.md) were addressed in [#356](https://github.com/okeylanders/prose-minion-vscode/pull/356).

All 15,708 tests in 1,110 suites and 60 snapshots passed on the layout sprint, along with lint, typecheck and the production build. [Sprint verification](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46988546053/job/143848864883) The B3c baseline had 15,492 passing tests. Compared with that release, the extension JavaScript grew from 4,832,290 to 4,872,240 bytes (+39,950), the webview from 2,418,693 to 2,476,368 (+57,675), and the compressed dictionary remains 559,694 bytes.

Ready for independent re-review at `e486b5e87f6284ec2031d71143252808112d1359`. [Packaged visual evidence](https://github.com/okeylanders/prose-minion-vscode/blob/e486b5e87f6284ec2031d71143252808112d1359/docs/pr-reviews/evidence/cadence-sidebar/README.md)

**H-1 (P2) — fixed.** [PR #358](https://github.com/okeylanders/prose-minion-vscode/pull/358) addresses [the superseding release verdict](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361616177) and the [focused re-review](https://github.com/okeylanders/prose-minion-vscode/blob/12c669e83e7db1a92ad7866737326ad6d80b5595/docs/pr-reviews/2026-12-02-pr-355-astra-re-review-e486b5e8.md). The inline confirmation now names the frozen measured file and selection range or whole-file scope. Its accessible description identifies the same passage. In the equal-count regression, a second source becomes active while Analysis is selected. Revealing the quote costs zero provider calls, and the single confirmed request uses the original passage.

The four P3 follow-ups from the [initial re-review ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361568850) are [filed with acceptance criteria](https://github.com/okeylanders/prose-minion-vscode/blob/950939547722d492db196691388623b7d6f199c4/.todo/tech-debt/2026-12-02-cadence-sidebar-focus-and-status.md).

- **G-1** preserves a pronunciation editor’s focus when a reading finishes.
- **G-2** distinguishes a blocked start during a write from a price change.
- **G-3** gives a hidden-target focus restore a visible destination.
- **G-4** limits Escape handling to the pronunciation sheet and its opening control.

All 15,711 tests passed across 1,110 suites with 60 snapshots. Lint, typecheck and the production build passed. [Full sprint verification](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46993122222/job/143865198772) The baseline comprised 15,492 passing tests. The extension bundle is 4,872,240 bytes (+39,950), the webview is 2,476,586 (+57,893) and the compressed dictionary stays at 559,694.

Ready for independent re-review at `950939547722d492db196691388623b7d6f199c4`. [Packaged visual evidence](https://github.com/okeylanders/prose-minion-vscode/blob/950939547722d492db196691388623b7d6f199c4/docs/pr-reviews/evidence/cadence-sidebar/README.md)

## Deferred P3 findings

G-1, G-3 and G-4 cover keyboard focus and Escape around the pronunciation sheet. G-2 covers the status for a direct Start request during a settings write. The handoff also corrects H-2 by naming the earlier verdict and linking its withdrawal. Each deferred item has an acceptance criterion in the [follow-up record](../../.todo/tech-debt/2026-12-02-cadence-sidebar-focus-and-status.md).
