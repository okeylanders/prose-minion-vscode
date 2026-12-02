# Cadence sidebar evidence

Each pair shows Fable’s original design and the packaged Cadence sidebar with the December 2 layout. The writer’s sketch moved Listen beside Measure and split the results into Measured and Analysis. Open a plate to inspect it at full resolution. Within each plate the frames run left to right in this order — 300 px dark, 300 px light, 440 px dark, 440 px light. The widths are CSS pixels, captured at twice their resolution.

[Updated layout](../../../../.todo/features/feature-read-aloud-cadence/design.md#layout-addendum-approved-2026-12-02) · [Side-by-side actions and tabs](product/03-measured.png) · [Expanded estimate](product/07-listen-priced.png) · [Analysis result](product/09-reading.png) · [Machine-readable capture results](manifest.json)

| State | Original design | Updated sidebar |
| --- | --- | --- |
| Before Measure | [![Before Measure, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/01-empty.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/01-empty.png) | [![Before Measure, packaged sidebar](product/01-empty.png)](product/01-empty.png) |
| First dictionary load | [![First dictionary load, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/02-measuring.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/02-measuring.png) | [![First dictionary load, packaged sidebar](product/02-measuring.png)](product/02-measuring.png) |
| Measured passage | [![Measured passage, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/03-measured.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/03-measured.png) | [![Measured passage, packaged sidebar](product/03-measured.png)](product/03-measured.png) |
| Pronunciation editor | [![Pronunciation editor, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/04-pronunciation-sheet.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/04-pronunciation-sheet.png) | [![Pronunciation editor, packaged sidebar](product/04-pronunciation-sheet.png)](product/04-pronunciation-sheet.png) |
| Saved pronunciation | [![Saved pronunciation, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/05-pronunciation-saved.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/05-pronunciation-saved.png) | [![Saved pronunciation, packaged sidebar](product/05-pronunciation-saved.png)](product/05-pronunciation-saved.png) |
| Measurement exceeds 64 KiB | [![Measurement exceeds 64 KiB, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/06-over-the-limit.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/06-over-the-limit.png) | [![Measurement exceeds 64 KiB, packaged sidebar](product/06-over-the-limit.png)](product/06-over-the-limit.png) |
| Listen estimate | [![Listen estimate, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/07-listen-priced.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/07-listen-priced.png) | [![Listen estimate, packaged sidebar](product/07-listen-priced.png)](product/07-listen-priced.png) |
| Listening and Stop | [![Listening and Stop, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/08-listening.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/08-listening.png) | [![Listening and Stop, packaged sidebar](product/08-listening.png)](product/08-listening.png) |
| Reading with a selected claim | [![Reading with a selected claim, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/09-reading.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/09-reading.png) | [![Reading with a selected claim, packaged sidebar](product/09-reading.png)](product/09-reading.png) |
| Reading with no claims | [![Reading with no claims, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/10-no-claims.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/10-no-claims.png) | [![Reading with no claims, packaged sidebar](product/10-no-claims.png)](product/10-no-claims.png) |
| Eight claims and stance filters | [![Eight claims and stance filters, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/11-most-claims.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/11-most-claims.png) | [![Eight claims and stance filters, packaged sidebar](product/11-most-claims.png)](product/11-most-claims.png) |
| Provider failure | [![Provider failure, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/12-failed.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/12-failed.png) | [![Provider failure, packaged sidebar](product/12-failed.png)](product/12-failed.png) |
| Reply cut off at its limit | [![Reply cut off at its limit, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/13-cut-off.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/13-cut-off.png) | [![Reply cut off at its limit, packaged sidebar](product/13-cut-off.png)](product/13-cut-off.png) |
| Passage exceeds the Listen limit | [![Passage exceeds the Listen limit, approved design](../../../../.todo/features/feature-read-aloud-cadence/assets/14-too-long-for-listen.png)](../../../../.todo/features/feature-read-aloud-cadence/assets/14-too-long-for-listen.png) | [![Passage exceeds the Listen limit, packaged sidebar](product/14-too-long-for-listen.png)](product/14-too-long-for-listen.png) |

## Reproduce

Run the following commands from the repository root with Node, Python 3, Chromium, ImageMagick and a resolvable Playwright installation. The captured extension was built at [57bdfe3](https://github.com/okeylanders/prose-minion-vscode/commit/57bdfe377e51051bcef1d740b93c9a20d22c9be6) and rendered with Playwright 1.62.1 and Chromium 156.0.8078.79. The driver applies Fable’s VS Code theme tokens, the system UI font stack and reduced motion. It builds its host fixture from source using the production webpack configuration. The verification script compares the archive’s JavaScript, dictionary, license notices, help and prompts against the production build. It extracts those same bytes for the browser driver.

```sh
npm ci
npm run package -w apps/vscode-extension -- --out /tmp/cadence-evidence.vsix
python3 docs/pr-reviews/evidence/cadence-sidebar/verify-package.py /tmp/cadence-evidence.vsix /tmp/cadence-extension
node docs/pr-reviews/evidence/cadence-sidebar/render.js --bundle /tmp/cadence-extension/dist/webview.js --output /tmp/cadence-evidence
```

## What the comparisons show

The host counts 57 words in the tea-party passage. Fable’s plates label it 58. Saving Quillaby’s three stress marks leaves three measured pileups in S4. The design pictured five, including the boundaries on either side of the name. A stress-only entry supplies no consonant sounds for those two boundaries. The empty state also includes the extension’s live header and account controls. [Comparison notes](../../../../.todo/features/feature-read-aloud-cadence/questions-for-okey.md)

The source-switch check leaves Analysis selected, changes the live preview to another file with the same sentence and word counts, and opens the estimate. The quote names the measured file and range. Starting the reading sends the measured passage in one call.

The model in the evidence driver is an offline fixture. A real host scan supplies the measures. The production Listen service and decoder check each simulated reply and scan its suggested wording. The worked example retains four claims. The larger reading retains eight (five serve and three work against), and the interrupted reply retains two complete claims.

## Packaged size

The release baseline is the build from the B3c release merge. The same worktree and production build command supplied both sets of JavaScript sizes. The VSIX check compared the exact package bytes with the build, including the compressed dictionary, its three redistribution notices, six help files and both Listen prompts.

| Packaged member | Release baseline bytes | Sidebar bytes | Change |
| --- | ---: | ---: | ---: |
| Extension JavaScript | 4,832,290 | 4,872,240 | +39,950 |
| Webview JavaScript | 2,418,693 | 2,476,586 | +57,893 |
| Compressed pronunciation dictionary | 559,694 | 559,694 | 0 |
