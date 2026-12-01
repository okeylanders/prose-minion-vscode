# Kickoff prompt: Cadence sidebar tool (#31, sprint C)

Okey, 2026-12-01. For Astra. Run it unattended. The ground rules of [the Persona Measures unattended addendum](../../epics/epic-persona-measures-2026-11-27/unattended-addendum.md) apply, as does the release loop in [b3-kickoff-prompt.md](../../epics/epic-persona-measures-2026-11-27/b3-kickoff-prompt.md) ("Shipping into 2.18"). The differences are listed under "Branches" and "Shipping" below.

---

You're building **Cadence**, a sidebar tool that shows a passage's measured rhythm, plus its paid **Listen** reading. The engine (`measure.cadence`, B1–B3c) is already in `release/v2.18.0`. Cadence ships in 2.18.

**The design is approved and settled.** Okey took every recommendation in its Q1–Q10 on 2026-12-01. Build it as drawn. Don't redesign.

## Read first

- `AGENTS.md`, especially:
  - **Adding a New Analysis Tool** and **A model setting**;
  - **Draft Edit** (Craft Flags' paid, priced, fenced call is the closest pattern for Listen);
  - **Passage Search** (plan, run with the plan's key, and the price never skipped);
  - **Release branches**.
- **The design:** `.todo/features/feature-read-aloud-cadence/design.md`, all of it.
  - Every state is drawn in `assets/`, at 300px and 440px, dark and light. The mockups' HTML source is there too.
  - "What the engine doesn't provide" lists four gaps; you build two of them.
  - **Q1–Q10 are decisions now.**
- **The Listen prompt draft:** `.todo/features/feature-read-aloud-cadence/listen-prompt/`. Its README covers the request and reply shapes, the phrasing fences, and the worked example built from the engine's own figures.
- **#31's note:** `.todo/features/feature-read-aloud-cadence/README.md`. Decisions R1–R7 hold.
  - R5: the name is "Cadence".
  - R6: no audio playback.
  - R7: the chapter pass is D, which isn't this run.
- **The engine:** `packages/core/src/tools/measure/cadence/`, `infrastructure/api/services/measurement/CadenceService.ts`, and the B3c amendment in `docs/adr/2026-11-30-workshop-persona-measures.md`.

## Branches

1. **Start once B3c has merged into `release/v2.18.0`.** C builds on B3c's possessive and compound lookups.
2. Cut **`epic/cadence-sidebar`** from `release/v2.18.0`, and push it.
3. Make one sprint branch per sprint (`sprint/cadence-sidebar-NN-…`), each with its PR into the epic. **Merge each one yourself once the full tests, lint, typecheck and build pass,** and after you've checked its sprint document's completion criteria.

## The sprints

### C0: design

- **A new ADR,** `docs/adr/YYYY-MM-DD-cadence-sidebar.md`, that cites the persona measures ADR. It decides:
  - **where the code lives.** Lean: a `useCadence` domain hook (tripartite), and a `CadenceRoute` registered by `MetricsHandler`, as `PassageSearchRoute` is registered by `SearchHandler`;
  - **the measurement snapshot:** a host service, built once in `extension.ts` and placed in `CoreServices`, that holds each measurement's frozen text and scan under a host-minted id. Model it on `EditorSelectionSnapshots`, with a bounded count. The webview gets the drawing data and sends back only the id, and Listen reads the same snapshot;
  - **the stress-only pronunciation form** (gap 2);
  - **writing the list** (gap 3);
  - **the `cadence` model scope** (Q3);
  - **Listen's call:** plan and run, its bound, its codec and fences, how claims are checked, and the suggested line the host measures (Q6);
  - **what's persisted:** only the source choice and the key's switches (Q10);
  - **logs:** counts only, never text, a word, a name or a pronunciation.
- **A runway** of the files each sprint touches, checked against the code with paths.
- **Sprint documents** for C1–C4, each with completion criteria that name a test.
- **Don't stop after C0.** Record each default you take in the ADR's defaults table, then keep going.

### C1: the engine and host gaps

1. **The stress-only form** in `proseMinion.cadence.pronunciations`, beside ARPABET. A value such as `"1 0 0"` gives one stress digit per syllable.
   - Such a word has known stress and unknown consonant edges, so pileups break at it, as they do at a fallback word.
   - Update the setting's description in the manifest. Validate both forms, and refuse a bad entry in words.
2. **Writing the list.** Add, change or remove one entry through `SettingsStore`, at the level the setting lives at. The workspace shares the list, and its 128-entry limit is stated in words.
3. **The measurement snapshot service,** as C0 decides.
4. **Measuring a suggested line:** one call to `scanCadenceSource` on that sentence, for Q6.
5. **Tests** for every item, including a name added through the writer and then read back by a scan.

### C2: the measured view (instant and free, no model call)

Build Cadence as **a fourth tool in the Metrics tab** (Q1). Its tool bar wraps to two rows at 380px and below.
- **The source:** the selection or the active file, up to the engine's 64 KiB. **It waits for Measure** (Q2).
- **The display:**
  - the beats notation under each word: a filled dot (stressed), a ring (lighter), a small dot (weak), and a boxed `?` (unknown);
  - each sentence's row;
  - **the four overlays,** twins, sags, breaths and pileups, with switches in the key. All pileups are drawn small, with a heavier tie at 5 or more consonants (Q7);
  - a sentence's details;
  - the over-limit refusal and the other refusals.
- **The pronunciation sheet:** a word with unknown stress is a button. Tapping syllables sets the stress, which is saved through C1's writer (Q5).
- **Accessibility, as the design specifies:**
  - a text alternative for every stress pattern;
  - keyboard paths through sentences and claims;
  - color is never the only signal.
- **Copy and accessible names** exactly as `design.md` gives them.

### C3: Listen

1. **The `cadence` model scope** (`proseMinion.cadenceModel`). It's empty by default and follows the Workshop's model until picked, as the Lightbox and Craft Flags do. Follow AGENTS.md's model-setting path end to end, including the Settings overlay row.
2. **The prompt.** Move the draft into `packages/core/resources/system-prompts/cadence-listen/`.
   - Every `{{…}}` placeholder becomes a `PROMPT_BUDGETS` number, held by a sync test.
   - The worked example's request must be byte-identical to the builder's, and its reply must decode through the production codec.
3. **The call:**
   - **Bounds:** Listen's own bound is about 1,500 words (Q4), refused in words over it.
   - **The price comes first** ("≈ $…", never a cap). Plan, then run only on the same plan key.
   - **The run:** Stop, failure, and a reply cut off at its ceiling, each as drawn.
4. **Checking claims.** The host checks every claim: its sentence ids exist, the measure it names is in the table, and any quote is in the text.
   - **A claim never states a number;** every count shown is the host's.
   - A claim that fails a check is dropped and counted.
   - **Counts are asks, not gates,** with a safety ceiling the prompt never states.
   - **The phrasing fence** is the draft's.
5. **The result:**
   - each claim cites its sentences, and pressing it lights them;
   - a works-against claim may carry one line of wording, which the host measures and draws (Q6);
   - a reading over changed text stays, marked earlier, with its lighting off (Q2);
   - no cost is shown after the run (Q9), and nothing is saved (Q10).

### C4: finish and evidence

- **The help section** in `packages/core/resources/help/`, mapped in `help/index.json`, with `helpReferenceSync.test.ts` passing. Regenerate the help tables if the manifest changed.
- **Visual evidence.** Render every state the design draws, at 300px and 440px, dark and light, with a Playwright harness in `docs/pr-reviews/evidence/cadence-sidebar/`, as earlier slices did (for example `docs/pr-reviews/evidence/lightbox-slice-2a-visual/harness.js`).
  - Put each one beside Fable's PNG for the same state.
  - **A state you couldn't build as drawn:** build the nearest thing, show both images, and list it in `questions-for-okey.md` in this folder. Don't redesign.
- **The webview CSS floor** (`webviewCssFloor.test.ts`, Chromium 114) must pass.

## Shipping

- Once C4 is merged into `epic/cadence-sidebar`, **merge `release/v2.18.0` into the epic first.** Other work lands in the release branch while C runs: B3c, and a Passage Search reliability fix. Resolve any conflict on the epic, and run the full checks again.
- Then open **`epic/cadence-sidebar` → `release/v2.18.0`**.
- The release reviewer session reviews it. Its comment starts with `Release review: APPROVED` or `Release review: CHANGES NEEDED`.
  - Fix every P1 and P2 on the epic, with sprint PRs merged on green, and reply finding by finding.
  - File any P3 you leave as tech debt.
- **Merge with a merge commit** once it's approved for the PR's current head. Record the review in `docs/pr-reviews/`.
- **Never touch `main`. Don't wait on Okey.**

## Hard stops

Stop, say where you stopped in #31's README status line, and say why, if:
- a test can only pass by skipping, loosening or deleting it;
- a boundary test would need weakening rather than a deliberate list update named in a sprint document;
- a design decision (Q1–Q10, R1–R7) proves impossible as written. Say which, and what you'd do instead.

## At the end

Update #31's status line. Leave one comment on the release PR covering:
- every PR;
- the test counts before and after;
- the bundle size change;
- a link to the visual evidence;
- anything you defaulted.
