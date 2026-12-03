# Cadence in the Metrics sidebar

**Accepted December 2, 2026.** Cadence gives a writer two distinct actions on a passage. Measure draws the rhythm immediately and free of charge. Listen offers one priced model call to interpret the same passage. Okey approved the design, its Q1–Q10 recommendations and the Listen prompt on December 1. The starting release contains B3c and its corrected trailing-apostrophe behavior. [Design](../../.todo/features/feature-read-aloud-cadence/design.md) · [Listen contract](../../.todo/features/feature-read-aloud-cadence/listen-prompt/README.md) · [Persona Measures ADR](2026-11-30-workshop-persona-measures.md) · [B3c release](https://github.com/okeylanders/prose-minion-vscode/pull/349)

## Ownership and lifetime

Cadence is the fourth tool in Metrics. The React domain hook `useCadence` owns display state, outgoing actions and message subscriptions following the tripartite hook pattern. The Metrics toolbar wraps at 380px. The measured view, pronunciation sheet and Listen result use the approved visible and accessible names. Copy uses the host's cadence table. The sentence and claim lists support roving focus and reciprocal navigation. The four overlays have shapes and text descriptions. The heavy pileup uses the existing five-consonant budget.

`MetricsHandler` registers `CadenceRoute` following the arrangement of `SearchHandler` and `PassageSearchRoute`. It correlates requests and exposes typed outcomes. The extension composition root constructs a single snapshot service per window and injects it through CoreServices. The platform adapter owns live VS Code documents and settings. The existing cadence engine owns pronunciations, positions and all measured figures. Workshop continues using its existing scan entry point.

### Measure and reveal

1. On Measure, capture the chosen selection or file from the last active text editor, including an untitled or dirty buffer. A collapsed selection has its own refusal. The host captures document identity and lifetime, exact UTF-16 range, display filename, display lines and text in one synchronous read. Check the 65,536-byte UTF-8 limit before scanning and report the chosen source's word count on refusal.
2. Capture the effective project pronunciations once and scan exactly that text. Store a successful result under a host-minted opaque ID with its source, scan and pronunciation basis. Retain the most recent eight successful results per window. An evicted ID asks the writer to measure again. A superseded completion cannot replace a newer request. This extends the bounded-capture pattern of Workshop selection snapshots, with exact ranges and whole-source refusal.
3. Send the drawing data, short source label and ID to the view. Actions refer back to the ID and a sentence ID or word position within that snapshot. The host resolves them before reading or editing. Revealing a sentence translates its offsets relative to the original capture into an exact editor range. Validate the live document and measured extent again after opening its editor. If that extent cannot safely be identified, show “The file has changed since this was measured.”
4. The result continues to name its frozen source when the editor moves. Measuring identical text keeps a reading eligible for lighting. Measuring changed text keeps its cards with the earlier-version label and disables their lighting. Pricing always belongs to the current measurement. Reload drops all measurements and readings. The only Cadence view preferences persisted are source choice and the four overlay switches.

### Pronunciation settings

The workspace setting accepts existing ARPABET strings and space-separated syllable stresses such as `1 0 0`. The latter supplies known stress and unknown consonant edges. An unknown edge breaks a pileup. An apostrophe-s derives from a stress-only base with the same stress and no inferred edge. A trailing apostrophe uses the spelling before it, as in B3c. The pronunciation sheet edits stress for known or unknown words. The raw ARPABET form remains available in workspace settings.

Add explicit workspace-value read and update operations through SettingsStore and its VS Code adapter. Existing global updates keep their existing target. A write changes one normalized entry in the workspace value. Serialize writes from the window, reread the setting before each edit and preserve unrelated entries. Adding at 128 entries is refused in words. Existing entries can still be changed or removed. A missing folder or invalid input gets the design's actionable explanation. A successful change remeasures the captured passage with the new list and returns focus to the word.

## Listen

Register the `cadence` model scope throughout the existing model configuration path, including the Settings overlay and the inline selector. An empty `proseMinion.cadenceModel` follows the effective Workshop model. Measurement requires neither a model nor a key.

After a successful measure or a model change, the host prices the frozen request without calling a model. Assemble the numbered resources under `packages/core/resources/system-prompts/cadence-listen/`. The user message includes the frozen passage and one compact row per sentence with full engine IDs. Build quoted text and word spans from the original UTF-16 offsets. The worked example is tested byte for byte with the production builder and decoded with the production reader.

Keep the priced messages, completion options, model, credential lifetime, pronunciation revision and snapshot ID with a host-held plan key. The press supplies the key. Reserve one run, recheck the plan before dispatch, and consume the key once. A mismatch prompts repricing. A missing listed price has its own display and still allows a call. A missing credential disables Listen. Stop and credential rotation fence off late results. A retry requires a fresh press. The estimate uses the shared approximate-price formatter and appears before the call. The finished reading displays the model and claim counts.

Decode complete replies within the versioned sentinel frame. At a provider length stop, salvage only whole claims. Validate each claim's stance, ordered unique cited IDs, the named measure in the cited rows, and any quotation against the frozen passage. Apply both approved phrasing fences. The model supplies the reading. Every displayed count and stress mark comes from the host. Drop invalid claims and count them. An empty valid judgment, all rejected claims, a malformed reply, provider failure, cancellation and a cutoff each have distinct outcomes. A works-against claim with a suggestion may carry one line. Withhold an invalid line independently. For a valid line, call `scanCadenceSource` once using the snapshot's pronunciation basis and draw the resulting stresses.

## Defaults

| Decision | Value and reason |
| --- | --- |
| Snapshot retention | Eight successful measurements, oldest first, matching Workshop's bounded window. Each holds at most 64 KiB of source. |
| First use | Selection, four overlays enabled, key disclosure open, consistent with Fable's initial view. |
| Pronunciation form | Space-separated digits 0, 1 or 2, using the existing 32-token bound. The workspace list admits 128 entries. |
| Listen input and output | 1,500 passage words. Allow 8,000 tokens for the visible reply and room for the selected model’s reasoning within known model and context limits. Price the frozen input, a visible reply estimate (900 tokens plus two per word and 55 per sentence, up to 4,200), and expected reasoning. Each press of Start reading authorizes one call. |
| Prompt asks | Four cited sentences, 25 words for the moment, eight for who, 45 for the reading, 25 for the suggestion and 40 for the line. Exceeding an ask alone does not reject a claim. |
| Unpublished safety limits | 48 claims as a defensive ceiling. Apply a fourfold safety multiple to field asks, following the bounded-reply pattern. Store these values in PROMPT_BUDGETS and keep them out of prompt instructions. |
| Logging | Counts, durations and outcome categories only. Source text, words, names, pronunciations, paths, model reply text and suggested wording stay out of logs. |

Live-following the editor would move sentence IDs under a reading. Resolving a paid request from a client-supplied scan would also make it possible for the priced text and sent text to diverge. Frozen host snapshots and single-use plans address both problems. The cost is bounded window memory and an explicit Measure press. The design leaves audio and chapter-wide readings to other work.

[Implementation runway](../../.todo/features/feature-read-aloud-cadence/runway.md) · [Feature decisions R1–R7](../../.todo/features/feature-read-aloud-cadence/README.md)


## Expanded Listen reading

The packaged Cadence Listen prompt lives beside the other analysis prompts in
`packages/core/resources/system-prompts/`. Its framed response opens with the passage reading so the verdict can arrive
before the first detailed finding. Each section cites sentences from the frozen
measurement. The decoder checks those IDs and quoted text, then retains complete,
supported sections and findings even on a provider length stop. Older responses
can still cite checked findings by their original ordinals. A rejected finding
does not invalidate a section independently supported by measured sentences.
The report records a bounded list of section names and reasons for omissions.
The webview can explain a missing section without retaining its unverified prose.

The shared report contract, prompt loader, request builder and decoder are
independent of the sidebar. The sidebar owns displaying the report and navigating
to the measured sentences. A future Workshop caller can reuse the same paid
service, confirmation and checked reading.
