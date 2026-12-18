# Workshop persona measures and scansion

**Decision date** 2026-11-30. **Scope** A1 through B2. Okey settled M1–M3 and R1–R4. The defaults below govern the unattended implementation and are open to end-of-epic review. [Brief, sprint plans and release branches](../../.todo/epics/epic-persona-measures-2026-11-27/README.md)

### D1. Resolve a source once

Move the six-kind scope union out of `PassageSearchRequest.ts` and the file reader out of `PassageSearchScopeFiles.ts` to `packages/core/src/application/services/projectScopes/`. Keep question validation, payment, models, plans and refusal copy with their callers. Share typed source records and closed faults with counts. The single reader accepts caller-owned file-count and per-file byte limits on each resolution, capped at the configured ceiling. Apply the effective count immediately after naming and deduplicating sources. Check the byte sizes of all sources before the first content read (including text supplied by value), then verify the actual byte length after each read in case a file grew. Paid callers retain 200 files and 2 MiB per file. Measures pass 32 files and 64 KiB to the reader. Concurrent calls hold independent policies. Preserve the paid readers' scope order, synchronous editor capture, one authoritative group listing, pre-read byte bound, UTF-8 behavior, physical-file deduplication and exterior display labels. Keep group `match` an intersection by host identity. An unsafe pattern, incomplete walk or pattern missing its own group refuses the narrowing. Update the two closed module lists and dependency witnesses deliberately. A1's sprint identifies each guard and both existing paid callers. [Passage Search D2, D3, S42–S53](2026-11-20-passage-search.md) · [A1 runway](../../.todo/epics/epic-persona-measures-2026-11-27/sprint-a1.md)

### D2. The wire and the host port

The XML root is `prose-minion-tool-call` with a registered operation as its name. An initial call takes one or more source elements in request order. An empty `<excerpt/>` means the pinned excerpt. An empty `<selectedText/>` means every Selected Text attachment sent with the triggering writer message, in attachment order. Each marker may appear once. A join or another message supplies no such selection. A missing requested input refuses the whole call. The host supplies the captured content and its bounded extent. Repeated `<group match="…">chapters</group>` and `<path group="chapters">Drafts/one.md</path>` follow the configured-group and catalog-key rules. `match` is optional. The decoder rejects unknown fields, attributes, unsafe groups/paths and any model-supplied raw text, writer pattern or editor reference. The native measure operations take an ordered `scopes` array. Each entry is a one-property object. For example, `[{"group":{"text":"chapters","match":"Drafts/*.md"}},{"path":{"text":"Cast/Alice.md","group":"characters"}},{"group":"manuscript"},{"excerpt":""},{"selectedText":""}]` emits the corresponding scope children in array order. An empty array, malformed entry or mix with top-level scope fields or their plural aliases is a translation fault. Individual native fields remain available for simpler calls. The translator escapes each value into XML. The production XML decoder applies the same bounds and scope policy to both wires. A group/file/group parity fixture must overlap two sources and assert the result order and sentence IDs.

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

If any search target produces no tokens under the Word Search tokenizer, refuse the request. A searchable term with zero hits has a measured count of zero. When a Selected Text attachment was clipped before the writer sent it, preserve its retained and original word counts in each page and the committed receipt. Totals apply to the attached slice. An attachment outside the requested scopes has no bearing on that result.

A2 establishes the shell and adapter contract, with fixture-backed checks at the participant boundary. A3 supplies complete production measurements and enables their full tables. Create the narrow port at the composition root (`apps/vscode-extension/src/extension.ts`) and pass it through `CoreServices`. The per-turn family owns scopes, requests, formatting and paging. The host adapter runs existing services and accepts ordered frozen inputs. No handler import or model dispatch. Copy projections from actual return types. Keep physical file boundaries in `WordSearchService.searchFrozenWords`. Aggregate Metrics text in the tab's order with two newlines and trim. For a chapter/manuscript run, derive the chapter counts and lengths from the same frozen texts. M2 uses the existing `StandardsService.enrichWithStandards` path into `StandardsComparisonService`, including disabled and unavailable standards. Its catch block logs a fixed outcome at the point of failure. A failed publishing-resource read returns the original statistics. The test throws an error containing a unique path and verifies both the returned values and the absence of that path from every log line. [A3 service paths and parity oracles](../../.todo/epics/epic-persona-measures-2026-11-27/sprint-a3.md)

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

## B3a amendment · 2026-12-01

For the four counting operations, admit at most 100 resolved sources and 1 MiB (1,048,576 UTF-8 bytes) per source. Count excerpt and attached selections separately even when the same passage is also present in a catalog file. File identity still deduplicates overlapping catalog scopes. Refusals include the measured quantity, the limit and guidance for narrowing the request. The shared resolver defaults to 12 scopes. Each caller supplies its own policy; the measures adapter allows for Selected Text expansion after validating the eight wire scopes.

Fit at most 200 complete rows per call. This ceiling bounds the work of a fit probe while giving a known large window room for a chapter. The escaped evidence and continuation still must fit half the available window; an unknown window keeps its 1,200-token allowance. A clipped pinned excerpt carries its pinned and total word counts on each delivered page, including the committed receipt. Use its catalog path for the full source. A measurement runs locally, and the delivered evidence adds input tokens to the subsequent model call.

Pause boundaries include U+2026 and ASCII double hyphens. A dot between digits does not end a measured sentence or breath. Stats sentence tables and cadence use the same source-local offsets and IDs. The shared Metrics and persisted Lightbox sentence rules retain their historical treatment of decimals.

## B3b amendment · 2026-12-01

Scansion admits 65,536 UTF-8 bytes across all readable, resolved source texts in one call. The host adds the bytes after catalog deduplication and before scanning or loading the pronunciation table. The excerpt and each Selected Text attachment remain distinct inputs. A size refusal names the observed amount, the bound, and the option to measure one chapter or passage at a time. Counting retains B3a’s separate per-source bounds.

The three views project the same complete, ordered source scan. They use the same source-local sentence IDs as the stats sentence table, with no comparisons across sources. Start a chapter with `summary`. For each source show sentence and syllable totals, twin sentences, sag runs, each terminal-stress category, median and longest breath in syllables, and total pileup boundaries. Flag a sentence exactly when it has a twin, a sag, or a pileup. Each flagged sentence appears once even when it meets several conditions. The median is the middle sorted breath length or the mean of the two middle lengths. Mark absent breaths explicitly.

The default `sentences` view reports one compact row per sentence and splits only an overlong stress map into numbered chunks so every beat can be recovered. The `words` view returns B2’s detailed rows for up to eight distinct sentence IDs named in the request. Eight bounds targeted close reading and keeps validation simple. Use IDs from the same ordered scopes. Missing or unknown IDs receive a host refusal. Existing per-turn cursors retain the admitted view and frozen rows, so a continuation does not reinterpret a changed file. Logging records operation, outcome and counts.

## B3c amendment · 2026-12-01

Look up the whole normalized word in the project list first, then the dictionary. For an unlisted singular possessive ending in straight or curly apostrophe-s, repeat that lookup on its base. Keep the base’s stress. A final S, Z, SH, ZH, CH or JH adds a weak syllable ending in one consonant. Other final sounds add one consonant to the existing right-edge run. An unknown base retains unknown stress. A trailing apostrophe falls outside the word: *girls’* takes the reading for *girls*, while an unlisted plural name such as *Quillabys’* stays unknown. For an unlisted compound, split at U+002D or U+2010 and join the pronunciations in order. Each part keeps its citation stress. If a part is unknown, mark the whole compound unknown.

Pass the 65,536-byte cadence budget to the resolver as the per-file limit. A catalog file whose reported size exceeds the limit triggers a refusal before any file body is read. The same budget applies to the combined UTF-8 texts after resolution.

The summary flags each sentence with a twin, a sag or a boundary of at least five consonants. The `workshopMeasure.summaryPileupConsonants` budget sets this threshold. Source totals report all pileups and the subset reaching that threshold. The sentences view still counts every pileup, and the words view gives every boundary in each requested sentence.

## Amendment 2026-12-15 · Word Search result sections (#83)

[Decisions W1–W9](../../.todo/features/feature-workshop-search-result-sections/README.md)
amend D2–D4. A writer asking which chapters use a word most often can
receive the counts before any examples. Keep the local
`WordSearchService.searchFrozenWords` measurement and B3a's input limits
of eight scopes, 100 sources of up to 1 MiB each and eight targets of up
to 120 characters each.

**One vocabulary.** Share one closed `WORKSHOP_RESULT_SECTIONS` list with
[Category Search](2026-11-20-passage-search.md#addendum-2026-11-29--persona-category-search-requests).
Both codecs read repeated `<section>` elements. Omission selects the
operation's defaults. An explicit list replaces those defaults. Validate
each name against the operation's subset. Reject empty, duplicate or
unsupported entries so each selected section has one unambiguous place.
Emit requested sections in the order below regardless of request order.

| Section | `measure.search` | Category Search |
|---|---|---|
| `summary` | **Default.** Targets, case, context and cluster settings, then each target's total, matching file count and average gap when available | **Default.** Category, coverage and each matched term's total |
| `files` | **Default.** One row per target and file, with hits, cluster count and available average gap | Counts by file for each matched term |
| `context` | Each hit with line and context | **Default.** Up to three examples per matched term |
| `clusters` | Line range, hit count, span and snippet per cluster | Refused |

**Initial call.** Only `measure.search` gains this field among measures.
Keep scopes in their original order. Map native `section` and its plural
`sections` through `WORKSHOP_NATIVE_CALL_FIELDS` to repeated escaped XML.
Retain the empty-list fault for both native `[]` and the text `"[]"`.
`WorkshopMeasureXmlCodec` decides validity. Category uses its reply trailer.

```xml
<prose-minion-tool-call name="measure.search"><excerpt/><target>tea</target><section>files</section><section>context</section></prose-minion-tool-call>
```

**Rows before pages.** `workshopSearchRows` projects the chosen sections
from the complete measurement. Extract a pure shared formatter for the
sidebar Summary's target-then-file rows. Keep the sidebar Markdown unchanged.
Include the average gap when available in the persona's table. Bound and
neutralize free text. Repeat target and source on detail rows so each page can stand
alone. Keep source omissions, clipped-input notices and zero-hit reporting
accurate for every choice. When any sections are omitted, end each page
with their names in plain text. Tell the persona to start a fresh
`measure.search` and list every section it wants because an explicit list
replaces the defaults. Keep XML fragments out of that guidance so the
only suggested call on a page is its complete continuation when needed.

**Continuation.** Freeze the choice, ordered rows and omission guidance
in `WorkshopMeasureCapability` for this participant turn. Fit at most
200 whole rows to half the room left, or 1,200 tokens with an unknown
window. Include the escaped frame, metadata, guidance and complete next
call in the fit. Refuse if the next whole row cannot fit. With no rows,
report that fact and coverage without a cursor.

A continuation names the same operation with a single `cursor` child.
A section, target or scope beside it is `invalid-cursor`. Preserve the
UUIDv4 and positive one-based next row separated by a dot. Grant that
cursor through `stageDelivery` only after admission. Reject cursors that
were never issued, expired or belong to another operation. Replay
starts at the same frozen row after edits. The terminal page has no next call.
Start a new measurement to change sections or continue in another turn.

**Checks.** Teach frequency, density and chapter comparisons in
`measure-capability.md`. Use `resource.search` for locating passages.
Decode all forms in `measureCapabilityPromptSync.test.ts` and the native
tests. Compare two targets across multiple files against the sidebar.
Test defaults, reordered and individual sections, an old call without the
field, invalid input, missing sources, no hits, budget edges, replay after
an edit and a declined page. Keep D4 publication and accounting. Logs may
carry selected section names, operation, counts and closed outcomes only.
Keep targets, snippets, paths and raw errors private.
