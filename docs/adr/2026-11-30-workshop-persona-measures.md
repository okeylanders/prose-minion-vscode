# Workshop persona measures and scansion

**Decision date** 2026-11-30. **Scope** A1 through B2. Okey settled M1–M3 and R1–R4. The defaults below govern the unattended implementation and are open to end-of-epic review. [Brief, sprint plans and release branches](../../.todo/epics/epic-persona-measures-2026-11-27/README.md)

### D1. Resolve a source once

Move the six-kind scope union out of `PassageSearchRequest.ts` and the file reader out of `PassageSearchScopeFiles.ts` to `packages/core/src/application/services/projectScopes/`. Keep question validation, payment, models, plans and refusal copy with their callers. Share typed source records and closed faults with counts. Preserve the paid readers' scope order, synchronous editor capture, one authoritative group listing, pre-read byte bound, UTF-8 behavior, physical-file deduplication and exterior display labels. Keep group `match` an intersection by host identity. An unsafe pattern, incomplete walk or pattern missing its own group refuses the narrowing. Update the two closed module lists and dependency witnesses deliberately. A1's sprint identifies each guard and both existing paid callers. [Passage Search D2, D3, S42–S53](2026-11-20-passage-search.md) · [A1 runway](../../.todo/epics/epic-persona-measures-2026-11-27/sprint-a1.md)

### D2. The wire and the host port

The XML root is `prose-minion-tool-call` with a registered operation as its name. An initial call takes one or more source elements in request order. An empty `<excerpt/>` means the pinned excerpt. An empty `<selectedText/>` means every Selected Text attachment sent with the triggering writer message, in attachment order. Each marker may appear once. A join or another message supplies no such selection. A missing requested input refuses the whole call. The host supplies the captured content and its bounded extent. Repeated `<group match="…">chapters</group>` and `<path group="chapters">Drafts/one.md</path>` follow the configured-group and catalog-key rules. `match` is optional. The decoder rejects unknown fields, attributes, unsafe groups/paths and any model-supplied raw text, writer pattern or editor reference. Native fields translate into this same decoder.

| Operation | Additional initial fields | Ordered evidence |
|---|---|---|
| `measure.stats` | Optional `view`, either `summary` or `sentences` | Aggregate stats, Settings comparisons and format where available, or the per-source sentence table |
| `measure.flags` | None | Active flag categories with service counts and bounded examples |
| `measure.frequency` | None | Returned vocabulary, frequencies, POS groups, n-grams, hapax and lengths according to Settings |
| `measure.search` | One or more `target` words or phrases | Target total, matching files, gaps, line contexts and clusters, by source |
| `measure.cadence` | None, registered in B2 only | Sentence table extended by D6 |

A continuation has the same operation and exactly one `cursor` child. For example, this initial form is valid:

```xml
<prose-minion-tool-call name="measure.search"><excerpt/><group match="Drafts/*.md">chapters</group><target>just</target></prose-minion-tool-call>
```

A2 establishes the shell and adapter contract, with fixture-backed checks at the participant boundary. A3 supplies complete production measurements and enables their full tables. Create the narrow port at the composition root (`apps/vscode-extension/src/extension.ts`) and pass it through `CoreServices`. The per-turn family owns scopes, requests, formatting and paging. The host adapter runs existing services and accepts ordered frozen inputs. No handler import or model dispatch. Copy projections from actual return types. Keep physical file boundaries in `WordSearchService.searchFrozenWords`. Aggregate Metrics text in the tab's order with two newlines and trim. For a chapter/manuscript run, derive the chapter counts and lengths from the same frozen texts. M2 uses the existing `StandardsService.enrichWithStandards` path into `StandardsComparisonService`, including disabled and unavailable standards. [A3 service paths and parity oracles](../../.todo/epics/epic-persona-measures-2026-11-27/sprint-a3.md)

### D3. Page complete evidence

Introduce `PROMPT_BUDGETS.workshopMeasure`. Use its limits in codec, reader, rendering, help and prompt-sync tests. Retain the existing shared group narrowing limits. Refuse an oversize input expressly. Distinguish omitted unreadable sources from zero matches. Project service output to typed, bounded rows with source ordinals and relative display labels. Clip free text at Unicode character boundaries and mark omissions. Keep counts from the original measurement.

Compute a snapshot per initial operation, held within the participant's current turn. Fit whole rows with `fitWorkshopReadToWindow` from `reads/WorkshopReadWindowFit.ts`, measuring the fully escaped evidence including framing, metadata and the full next call. A successful page advances, a minimum that cannot fit returns a refusal, and the terminal page carries no hint. A cursor identifies one frozen result and the first undisplayed row. It is bound to its operation and turn. Replaying a valid cursor reads the same immutable rows, including after an editor change. A page whose result the engine declines to admit cannot advance a mutable cursor. Destroy the cache with its capability instance.

### D4. Publication, persistence and accounting

M1 uses `WorkshopRoomAudience.isWorkshopPublishableCapabilityEvidence` and the existing reply transaction in `WorkshopSessionService`. Only successful/partial admitted results become room evidence on commit. A cancelled turn or a context-limit replacement produces no published measurement. Artifact tags follow the family name, and save, reopen and rewind follow the existing publication link. Guest and host share the same quoted frame. Use the existing Requested content breakdown category, record the frame the engine actually admitted, and keep the system grammar under Tool use. Tool sidecars cannot invoke the family. Example text and paths in the result are quoted reference material. Logs at entry, fulfillment and exceptions carry only operation, closed outcome and counts. Avoid payloads, terms, paths, labels, exception strings and result excerpts. [Family precedent, D16–D25](2026-11-17-everyday-conveniences-round-two.md) · [Publication precedent, D15–D17](2026-11-19-workshop-persona-tools.md)

### D5. Shared sentence and pause table

Number sources and sentences from one in resolver order, `F1:S1`, `F1:S2`, `F2:S1`. Mint ids before fitting, independently within each source, against `proseSentenceSpans` in `tools/measure/passageProseStats/index.ts`. Keep source-local start and end offsets for measurement. The display row contains id, bounded quote, whitespace word count and pause lengths in order. Split a span at commas, semicolons, en/em dashes and runs of full stops, question marks or exclamation marks. Drop empty stretches. Hyphens in words and apostrophes remain. Count words separately inside each pause. B1 consumes these exact spans and changes the pause unit to syllables. Adjacent sentences in different sources cannot be twins.

### D6. Host scansion

Pin `cmu-pronouncing-dictionary@3.0.0` for the build and `syllable@5.0.1` for unknown-word counts. The npm wrapper carries ISC, its source data carries Carnegie Mellon's two-condition BSD-style notice and the fallback carries MIT. Distribute the notices with the generated data. A0 checked the installed packages and the upstream data notice. A failure to install or a license discrepancy invokes the addendum's stop. [Wrapper ISC](https://unpkg.com/cmu-pronouncing-dictionary@3.0.0/license) · [Source data license](https://github.com/cmusphinx/cmudict/blob/74790861f652b15e4ac49015a90074ad62a27690/LICENSE) · [Fallback MIT](https://unpkg.com/syllable@5.0.1/license)

Generate a sorted versioned compact gzip table at build time with alternate pronunciations, vowel stress digits and lengths of initial and final consonant runs. Stage it with the notices. A known pronunciation’s syllable count is the number of vowel phonemes. Only the extension host loads the table, lazily on first scan. Share an in-flight load and retry on the next scan after a failed load. Record compressed asset, host JS and webview JS byte counts against the A3 production build. Test the actual artifact through the normal build.

R3 uses workspace-level `proseMinion.cadence.pronunciations` in Workspace Settings JSON. Example: `{"Dinah":"D AY1 N AH0"}`. Inspect the workspace value so a global name does not bleed between projects. Read at scan time. Normalize case, curly apostrophes and Unicode NFC. Accept bounded, valid single words and validated ARPABET sequences, skipping a malformed entry as a unit. Project entries win. Choose an attested heteronym variant by POS and a small explicit stress mapping. Demote known function words using the existing tagger. Retain known primary and secondary stress. A missing pronunciation yields a fallback count and an unknown mark for every syllable. R4 keeps readability's `estimateSyllables` exactly where it is.

B2 displays each sentence's id, syllable total, stress map, twin predecessor, weak runs, terminal stress, breath lengths and cross-word consonant pileups. Compute these before paging, with boundaries at sources. A twin requires equal count and equal known stressed positions. A sag requires three consecutive known weak beats. A pileup requires adjacent pronunciations in the same breath with at least one consonant on both sides and at least three combined. Preserve unknowns at the final position and break comparisons that require unknown stress or phonemes. Help explains citation-form and dialect limitations. Counting has no provider cost. R1 and R2 reserve interpretation, highlight choice, and number of highlights for later model work. [B1 acceptance oracles](../../.todo/epics/epic-persona-measures-2026-11-27/sprint-b1.md)

## Defaults taken

| Choice | Default and reason |
|---|---|
| Request admission | Up to 8 scope elements, 32 resolved sources, 64 KiB per source, 8 targets of up to 120 characters. Bound synchronous measurement and preserve file boundaries. |
| Output | 24 whole rows per page, 160 characters per free-text excerpt, half the known remaining window or 1,200 tokens with an unknown window. Never report a clipped count as the total. |
| Selection and ids | All sent selections on the triggering writer message, host-assigned source-local ordinals. An absent source refuses a request. |
| Continuations | Immutable per-turn rows and opaque operation-bound cursors, so an edit between pages cannot shift the measurement. |
| Pronunciation setting | One map per workspace, up to 128 entries, 64 characters per word and 32 phonemes per entry. A workspace window can represent a multi-root project. |
| Phonetic measures | Three weak beats and three boundary consonants are descriptive thresholds. Secondary stress counts as stressed. Unknowns remain explicit. |
| Future surfaces | “Cadence” as a working title, playback deferred, Lightbox as the default home for D pending C. [Owner questions](../../.todo/epics/epic-persona-measures-2026-11-27/questions-for-okey.md) |
