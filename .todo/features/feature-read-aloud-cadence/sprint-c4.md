# C4 · Cadence help and release evidence

A writer should be able to find Cadence in Metrics, read a measured sentence without relying on color, and see what Listen will send and cost before pressing it. Deliver the help and evidence from the C1–C3 implementation on `sprint/cadence-sidebar-04-evidence`, with its PR into `epic/cadence-sidebar`. The approved copy, accessible names, interactions and frames are in [Fable’s design, especially §§6–7](design.md).

## Help that ships in the extension

Finish `## Cadence` in `packages/core/resources/help/sidebar-tools.md`. Cover choosing Selection or Active File, the 64 KiB bound, the manual Measure press, the four stress marks and overlays, sentence details, Show in editor, and Copy the measures as text. Explain how to correct, edit and remove a workspace pronunciation, the 128-entry limit, and how stress-only entries affect consonant pileups. Link the existing Workshop pronunciation instructions in plain words. Explain Listen’s model selection, estimate, one paid call, passage bound, Stop, results with no claims, and the earlier-reading label after a change. State what survives a window reload.

Map `proseMinion.cadenceModel` to `sidebar-tools#cadence` in `packages/core/resources/help/index.json`. Keep the existing `proseMinion.cadence.pronunciations` mapping to `workshop#project-pronunciations`, and update that section for both accepted forms and its sidebar editor. The ownership index requires a real heading for each setting. C1 and C3 should regenerate the tables when each manifest edit lands, with the owner and Cadence heading present when C3 adds the model. At C4, rerun `node apps/vscode-extension/scripts/generate-help-tables.js` from the repository root. Check the generated `settings.md`, `commands.md` and version line in `overview.md` against the manifest. A second run must produce identical contents.

Extend `packages/core/src/__tests__/architecture/helpReferenceSync.test.ts` to find the new section through the bundled help search, read it by ID, and check its mapping and details against the shipped model setting and measurement bounds. Run that suite and `WorkshopHelpReference.test.ts` against the actual resources. Preserve the existing owner and exact-table assertions.

## Fifty-six product frames and fourteen comparisons

Add the reproducible driver and its index under `docs/pr-reviews/evidence/cadence-sidebar/`. Use the production `apps/vscode-extension/dist/webview.js` in Playwright, with the normal unstamped sidebar root from `packages/core/src/presentation/webview/index.tsx`. Enter Metrics and select Cadence. The Lightbox driver shows how to install a VS Code API stub, observe outgoing actions, deliver typed host messages and wait for stable frames. Set the viewport itself to 300 or 440 CSS pixels so the responsive rules run. Use Follow VS Code with Dark Modern and Light Modern tokens, reduced motion, the same font setup, and device scale factor 2 as the reference. The driver can use installed Playwright and an explicitly selected Chromium executable. This workspace resolves Playwright and launches `/usr/bin/chromium`. ImageMagick is available for lossless composition. [Prior driver](../../../docs/pr-reviews/evidence/lightbox-slice-2a-visual/harness.js) · [Fable’s frame order and scale](assets/render.js)

Drive the real React components through the production message contract. Build the measurement and suggested-line fixtures with C1’s scanner from the public design passage. Feed deterministic replies through C3’s checked result shapes and hold pending messages for loading, pricing and Stop. Assert the outbound actions and displayed figures. Use Fable’s checked-in PNGs as design references. Record any differences caused by the newer engine against the original fixture with its source and measured values.

| Fable PNG stem | Capture in the built sidebar |
|---|---|
| 01-empty | Choice, source line, Measure and the free hint before measuring |
| 02-measuring | First load with the pronunciation-table progress message |
| 03-measured | Word-aligned beats, IDs and key, with the four overlays enabled |
| 04-pronunciation-sheet | Unknown word opens its syllable controls |
| 05-pronunciation-saved | Saved workspace entry, new stress, underline and disclosure after remeasurement |
| 06-over-the-limit | Measured source exceeds 64 KiB, with the observed size and remedy |
| 07-listen-priced | Model, approximate price, one call and what will be sent |
| 08-listening | Listening progress and Stop, with the measured view available |
| 09-reading | A few checked claims, one lit, linked sentences and host-measured suggested wording |
| 10-no-claims | Completed reading with zero claims |
| 11-most-claims | Eight-claim example, stance totals and working filter |
| 12-failed | Provider failure, charge wording and priced retry |
| 13-cut-off | Partial reply with only complete checked claims retained |
| 14-too-long-for-listen | Listen’s passage refusal with the measurement still present |

Each existing `assets/NN-*.png` contains four framed widths/themes. Produce a matching product plate per state in this order: 300 dark, 300 light, 440 dark, 440 light. Place the matching original and product plate beside one another in the evidence index with readable full-resolution links. Include every state even when the frames differ. For each pair inspect wrapping, rhythm marks, typography, controls, focus, and clipping. State 02 is a wait for the first dictionary load and state 06 is a source refusal. Neither requires a fabricated layout or a paid model call.

The evidence README gives the exact build, fixture-generation and harness commands, commit, Chromium version, font/theme setup, comparison links and findings. Keep the screenshot driver deterministic. Record stable frame positions, accessible control names, selected state and horizontal overflow in machine-readable facts. Fail the driver if a state, width, theme, or comparison is missing, if a page throws, or if the sidebar scrolls horizontally. Verify the four-tool bar is two-by-two at 300 px and one row at 440 px, including a focused 380/381 breakpoint check. The approved mock HTML is for reference only. If an individual visual cannot be matched, render the nearest implementation, keep both images and identify the exact state and difference in `questions-for-okey.md`. Apply the kickoff’s hard stops to an impossible settled decision or a gate that would require weakening.

## Keyboard and accessibility acceptance

Exercise these paths with the Playwright driver at both widths. Use role/name queries against C2 and C3’s actual controls and compare the visible and announced words to design §§2–7.

- One sentence-list tab stop. Arrow keys, Home and End move focus. Enter and Space open details. The sentence description and visible details identify each stress, origin, ending and overlay. The visual beat row is hidden from assistive technology. Copy returns the real measured table.
- Reach the unknown word and its sheet by keyboard. Change a syllable, save, and verify the remeasured word receives focus. Escape and Cancel restore focus. Save explains why it cannot write without a workspace or add a new word to a full list. Existing entries in a full list can still be edited or removed. The sheet supports editing a known word through details.
- One claims-list tab stop. Arrows move between claims. Enter and Space light a claim. Its chips reach the cited sentences and a sentence’s claim tag returns focus. Escape closes the sheet before it clears lighting. An earlier reading after an edit has inactive lighting and chips. A status change or claim press announces once.
- Verify filled/ring/small/boxed marks, distinct overlays including heavy pileups at five or more consonants, stance text/diamond/edge and `aria-pressed`. Check visible focus in both themes, explanatory descriptions on focusable unavailable controls, `role="alert"` on refusals/failures, and reduced-motion progress. Exercise changed prices, no key, Stop and cut-off outcomes in addition to the pictured frames. Run `packages/core/src/__tests__/architecture/webviewCssFloor.test.ts` for Chromium 114 compatibility.

## Packaged verification and release handoff

1. Run the full Jest suite, lint, typecheck and production build on the sprint head. The normal `npm run build` stages the core resources, generates the v2 compact table and runs `verify:bundle`. Record pass counts and exact commit. Preserve the established architecture checks.
2. From the monorepo root run `npm run package -w apps/vscode-extension -- --out <temporary-file>.vsix`. Inspect the ZIP members for `extension/dist/extension.js`, `extension/dist/webview.js`, the v2 pronunciation table and three notices, the Cadence help and index, and both numbered files under `extension/resources/system-prompts/cadence-listen/`. Compare the packaged JS/resources with the build used for the evidence. Record host JS, webview JS and compressed dictionary bytes against the release baseline. Keep the archive in temporary output.
3. Run the evidence driver on the packaged webview bytes. Review all fourteen comparisons and keyboard assertions. Link the evidence index and any visual differences in the C4 sprint PR. Merge the green sprint into the epic after its completion criteria pass.
4. Merge the current `release/v2.18.0` into the epic, resolve conflicts there, and rerun the gates. Open the epic release PR and follow the release reviewer’s current-head verdict, fixes and merge-commit procedure. Record the review under `docs/pr-reviews/`, update #31’s README status, and leave the final release PR comment with every sprint PR, before/after test counts and bundle bytes, evidence link and any defaults. [Shipping procedure and hard stops](c-kickoff-prompt.md)
