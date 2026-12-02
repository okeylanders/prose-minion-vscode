# Cadence sidebar implementation runway

## Change card · 30 seconds

| Status | Scope | Decision owner | Release base |
| --- | --- | --- | --- |
| **READY FOR REVIEW** · C0 design gate | C1 host measurement through C4 release evidence | Okey approved Q1–Q10 on December 1 | `5f9868ae6`, the B3c merge on `release/v2.18.0` |

[Declared] Give writers two actions on the same passage. **Measure** freezes and draws local cadence. **Listen** offers a price and sends that frozen passage for one model judgment when the writer presses it. Counts, stress and sentence IDs remain host measurements. [Approved design](design.md) · [Kickoff and shipping](c-kickoff-prompt.md) · [Sidebar ADR](../../../docs/adr/2026-12-02-cadence-sidebar.md) · [Engine ADR](../../../docs/adr/2026-11-30-workshop-persona-measures.md)

| Move | Owner | Failure to catch |
| --- | --- | --- |
| Capture the live buffer once, retain eight successful snapshots, expose drawing data and a handle | C1 host and editor adapter | A duplicate word on the same line reveals the wrong occurrence |
| Register Cadence as the fourth Metrics tool and keep measurement state ephemeral | C2 Metrics route, hook and view | Selection movement changes the passage under a reading |
| Price one Listen call, bind its inputs, validate the framed reply | C3 model scope, planning service and codec | A stale price permits a charge, or unchecked model text masquerades as a measured count |
| Render every approved state, check help and preserve package boundaries | C4 production webview evidence | A 300px keyboard user cannot reach an action visible in a mockup |

[Proposed] Implementers can begin C1 once C0 merges on green. The owner decisions and release prerequisite are settled. The [ADR defaults](../../../docs/adr/2026-12-02-cadence-sidebar.md#defaults) cover implementation choices. The diagrams and files below are for a maintainer reviewing the change or a developer taking a sprint.

## Architecture delta · 2 minutes

**Question:** Where does evidence originate and which action can reach a provider? This component-level map covers the sidebar in one extension window. Arrows name requests or dependencies. The upper path runs locally; the lower branch starts on Listen.

```mermaid
flowchart LR
  M[Metrics tab and useCadence] -->|source choice or held IDs| R[CadenceRoute in MetricsHandler]
  R -->|capture, locate or remeasure| S[CadenceSnapshots]
  S -->|read buffer or reveal verified span| E[VS Code editor adapter]
  S -->|freeze word and sentence measures| C[CadenceService]
  R -->|apply one workspace edit| W[CadencePronunciationWriter]
  W -->|read and write workspace value| T[SettingsStore adapter]
  R -->|plan, confirm or stop| L[Listen service and reply codec]
  L -->|resolve plan against frozen passage and basis| S
  L -->|send held messages once at accepted price| A[AIResourceManager cadence scope]
```

[Observed] Today, `extension.ts` constructs the cadence engine for Workshop. `ProjectWorkshopMeasures` invokes its scan and projects rows. `MetricsHandler` registers the three existing Metrics tools, and `MetricsTab` renders them. `SearchHandler` delegates registration and disposal of Passage Search to a route. [Host construction](../../../apps/vscode-extension/src/extension.ts) · [Metrics routes](../../../packages/core/src/application/handlers/domain/MetricsHandler.ts) · [Search route precedent](../../../packages/core/src/application/handlers/domain/PassageSearchRoute.ts)

[Proposed] The following tree shows the change at the same boundaries. Paths are relative to `packages/core/src/` unless marked otherwise. `+` adds, `~` extends, `=` identifies an existing boundary.

```text
                              Before                         Target
Application route             domain/MetricsHandler          ~ MetricsHandler → + CadenceRoute
Application window services   Workshop selection cache       + application/services/cadence/{CadenceSnapshots,CadencePronunciationWriter}
Infrastructure measurement    CadenceService.scan            ~ frozen scan basis and suggested-line entry point
Core engine                   scanCadenceSource              = source-local sentence, word, breath and pileup offsets
Platform and app adapters     EditorContext, SettingsStore   + CadenceEditor port; ~ VS Code capture/reveal and workspace operations
Shared wire                   messages/{base,index}         ~ MessageType and both directions → + messages/cadence
Webview                       MetricsTab, useMetrics, App    ~ fourth tool → + useCadence and measured/Listen components
Provider and settings         ModelScope, AIResourceManager  ~ cadence → assistant; + Listen planner/builder/codec
Resources                     Workshop cadence grammar      = Workshop contract; + cadence-listen numbered prompts and sidebar help
```

[Proposed] **Measure → Show in editor.** The route captures selection or active document from the last focused real text editor in one synchronous read, including untitled/dirty buffers. Store URI/lifetime, original UTF-16 range, exact text, display lines and basename, then check 65,536 UTF-8 bytes before scanning. Mint the snapshot after a successful current request. Reveal uses the held sentence range plus the captured start offset and verifies the same measured extent before and after awaiting editor display. Wrong IDs, eviction, closure or ambiguous edits give the designed refusal. A workspace pronunciation save remeasures the held passage. [C1 contracts and tests](sprint-c1.md)

[Proposed] **Price → Listen → inspect.** The host renders the approved passage/table from the held snapshot. Price the exact messages, selected model and completion options. At Run reserve a single-use slot, recheck inputs/key/pricing, then dispatch once. Stop or key retirement discards late output. The codec validates cited IDs, measure and quotations before display. Only a permitted suggested line is scanned locally using the original pronunciation basis. Showing a reading linked to an earlier measurement disables its lighting. [C3 contracts and tests](sprint-c3.md) · [Worked request and reply](listen-prompt/10-example.md)

## Implementation and review · 10 minutes

### Registry and ownership ledger

Paths in backticks within the core rows use the core root above. Proposed additions are called out. Test names identify the witnesses to run or extend.

| Sprint / layer | File changes and responsibility | Consumers and checks |
| --- | --- | --- |
| C1 platform | New `platform/CadenceEditor.ts` defines live capture and exact-range reveal. The existing app adapter `src/platform/vscode/VsCodeEditorContext.ts` implements it alongside `platform/EditorContext.ts`. `getActiveSelection` may return remembered text; `currentSelection` has lines but lacks absolute offsets. Existing `DocumentEditor.reveal(uri)` exposes no range. The new user action needs read/show authority only. | Capture before the first await. Test same-line duplicates, reversed selection, CRLF, astral characters, unsaved/untitled files, deselection and close/reopen in `VsCodeEditorContext.test.ts`. |
| C1 workspace | `platform/SettingsStore.ts`, app `src/platform/vscode/VsCodeSettingsStore.ts`, `workspaceCadencePronunciations.ts`, `__tests__/mocks/platform.ts`, app manifest `proseMinion.cadence.pronunciations`. Extend the store with explicit workspace-value access. Existing `update` targets Global, and effective configuration merges object values. Use unscoped `inspect(...).workspaceValue` and `ConfigurationTarget.Workspace` for all roots. | New `application/services/cadence/CadencePronunciationWriter.ts` owns serialized read-modify-write, capacity, conflict and plain-word outcomes. Re-read inside the queue, preserve unrelated raw entries and allow editing/removing at capacity. VS Code offers no cross-window compare-and-swap. Exercise external edits, normalized duplicate keys, write failures and no-folder refusal. |
| C1 engine and service | `tools/measure/cadence/cadencePronunciations.ts` accepts space-separated 0/1/2 alongside ARPABET. A stress-only word contributes beats, with unknown phoneme edges. `infrastructure/api/services/measurement/CadenceService.ts` supplies an immutable pronunciation basis and local suggested-line scan. New `application/services/cadence/CadenceSnapshots.ts` stores frozen text, scan, effective basis and location under opaque IDs. | Preserve Workshop's existing scan and B3c whole-word, possessive and compound rules. A held suggestion remains measurable after settings change. Compare real dictionary results in `cadenceMeasures.test.ts`; cover evicted IDs, late completion and both sides of the byte limit in C1. |
| C1/C2 host assembly and wire | App `src/extension.ts`, `application/handlers/MessageHandlerContracts.ts`, `MessageHandler.ts`, `domain/MetricsHandler.ts`, proposed `domain/CadenceRoute.ts`. Add `shared/types/messages/cadence.ts`, closed `MessageType` entries in `shared/types/messages/base.ts`, barrel export **and both** `WebviewToExtensionMessage` and `ExtensionToWebviewMessage` unions in `shared/types/messages/index.ts`. C2 registers five requests (`CADENCE_SOURCE_REQUEST`, `CADENCE_MEASURE`, `CADENCE_COPY`, `CADENCE_SHOW_SENTENCE`, `CADENCE_EDIT_PRONUNCIATION`) and three answers (`CADENCE_SOURCE`, `CADENCE_MEASURE_RESULT`, `CADENCE_ACTION_RESULT`). The source preview can follow focus without measuring. C3 adds correlated plan/run/stop/reading outcomes there. | One window-owned snapshot service; route owns request correlation, validation, typed transport and disposal. Webview requests identify host records; the host derives offsets, evidence and counts. Preserve route registration coverage and `providerAssembly.test.ts`. [New-tool checklist](../../../AGENTS.md#adding-a-new-analysis-tool) |
| C2 presentation | Under `presentation/webview/`: new `hooks/domain/useCadence.ts` with state/actions/persisted projection, extend `hooks/domain/useMetrics.ts` tool union, `hooks/useAppMessageRouter.ts`, `App.tsx` composition and `components/tabs/MetricsTab.tsx`. Add `components/metrics/cadence/` and import `styles/cadence.css` in `index.css`; retain the shared `components/shared/TabBar.tsx` behavior elsewhere. | Render source choice in Cadence, wrap its toolbar at ≤380px, retain whitespace/punctuation and word-local beats. Sags are one-based syllable positions, so they may start mid-word. Mark both twin ends. Draw every pileup, heavier at B3c's five-consonant budget. Only source choice and four overlay switches hydrate through `hooks/usePersistence.ts`. [C2 states and witnesses](sprint-c2.md) |
| C3 model setting | App manifest adds empty `proseMinion.cadenceModel`. `shared/types/messages/configuration.ts` adds model scope and following relation; `infrastructure/api/orchestration/ModelScopeSelections.ts` adds setting key; `AIResourceManager.ts` builds/retires its bundle. Extend `infrastructure/api/orchestration/AgentRunPolicies.ts` execution policy and caller matrix plus `application/handlers/domain/ConfigurationHandler.ts` following/reset behavior. `MessageHandler.ts` watches the key and publishes `MODEL_DATA`. Extend webview `hooks/domain/useModelsSettings.ts`, `components/shared/modelFollowing.ts`, `modelRunCopy.ts`, `components/SettingsOverlay.tsx` and mount the shared model selector in Listen. | Follow Workshop (`assistant`) until explicitly picked; reset restores following. Check both selectors, external changes, empty credentials and the closed `defaultModelSelectionsSync.test.ts` inventories. [Model-setting checklist](../../../AGENTS.md#adding-a-new-analysis-tool) |
| C3 paid service | Add `infrastructure/api/services/cadenceListen/` for the request builder, plan/run service and bounded response codec. Expose necessary host constructors via `packages/core/src/index.ts`. Reuse `infrastructure/api/parsers/ModelJsonRepair.ts`, shared Craft Flags phrasing checks and existing model pricing/preflight. Install the approved numbered prompts under `packages/core/resources/system-prompts/cadence-listen/`. Add `cadence.listen` in `shared/constants/promptBudgets.ts` for all placeholders, output bounds and private safety ceilings. | Compare the worked request byte-for-byte to the builder on the merged engine; feed its reply to the production codec. At a length stop salvage only complete items; a failed claim is counted, an invalid optional line is withheld independently. A deliberately empty judgment, all-invalid set, malformed frame and provider failure have distinct outcomes. [Reply fields and fences](listen-prompt/README.md) |
| C4 evidence | `packages/core/resources/help/index.json` and help content; regenerate manifest-derived tables with `apps/vscode-extension/scripts/generate-help-tables.js`. Add `docs/pr-reviews/evidence/cadence-sidebar/` with real webview harness, checked comparisons and an index. Update the feature status, release ledger and any design mismatch in the feature directory. | `helpReferenceSync.test.ts`, `webviewCssFloor.test.ts`, host package checks, bundle bytes before/after. Compare each of 14 states in four width/theme combinations to Fable's PNGs. Keyboard, accessible-name, focus, noncolor marks and reduced-motion checks accompany screenshots. [C4 evidence gate](sprint-c4.md) · [Mockups](assets/) |

### Blast radius and fitness scenarios

| Dimension / risk | Stimulus → consequence | Measurable witness |
| --- | --- | --- |
| Structural · HIGH | A generic handler grows a cadence engine import, or a view bundles dictionary/model code | Keep domain decisions in feature services. Host-only bundling and app→core boundaries still pass; each new message has one owner. |
| Runtime · HIGH | Selection changes during scan, writer scrolls to a duplicate or a stale reading arrives | Newer request wins; IDs refer to the original text and exact occurrence. Earlier reading stays identifiable with unlit chips. C1/C2/C3 race cases. |
| Public wire and stored state · HIGH | A reload or prior-format state revives a passage, old plan or reading | Missing preferences get initial selection and enabled overlays. Only validated preferences cross `getState/setState`; restore gives an empty measurement. No historical content migration. |
| Financial and privacy · HIGH | Model, price, list or key changes after estimate; double press, stop or malformed model output | Zero provider calls on Measure or stale plan; one on accepted Listen. No late publish or implicit retry. Captured logs contain counts/durations/outcomes and omit sentinel prose, path, name, phonemes and response. |
| Accessibility and packaging · MODERATE | Wrapped controls clip at 300px, theme erases a beat distinction, assistance text drifts | Chromium 114 floor, genuine 300/440 dark/light fits, roving focus and reciprocal claim chips, decoded help, manifest/prompt sync, unchanged Workshop fixtures. |
| Coordination and evolution · MODERATE | Simultaneous edits diverge in the message barrel or composition root | Merge C1→C2→C3→C4; each sprint updates its wire, router, props and closed-list tests together. Future overlay extends the Cadence projection/key, while another paid tool owns its own planner and codec. |

[Inferred] The sensitive boundaries are the exact UTF-16 origin, immutable pronunciation basis, pre-send plan check, and what the hook persists. A minimal patch that re-reads the active selection in each handler loses citation identity. A generic framework for all Metrics tools would couple instant measurements to credentials and plan lifecycle. Narrow host services, a closed route family and a view-specific hook add one explicit seam at each trust transition. The main tradeoffs are eight retained source bodies plus their scans, and a required Measure press. [Snapshot precedent](../../../packages/core/src/application/services/workshop/selection/EditorSelectionSnapshots.ts) · [Priced-run precedent](../../../packages/core/src/application/handlers/domain/PassageSearchRoute.ts)

### Re-plan verdict and gate

**REFINED.** The initial sketch reused a Workshop selection snapshot and the existing settings writer. Inspection found that two selections with equal text on one line collide there, the cache clips its body, and the settings writer targets Global. C1 therefore captures exact document extent at press and writes the workspace value explicitly. C3 also needs the pre-send check on the first paid call. Source identity, price and list mutations are independently testable. [Settings adapter](../../../apps/vscode-extension/src/platform/vscode/VsCodeSettingsStore.ts) · [Selection adapter](../../../apps/vscode-extension/src/platform/vscode/VsCodeEditorContext.ts)

[Unknown] External manual settings writes can race VS Code's whole-object update. Re-read just before writing, surface conflicts without discarding siblings, and test that two saves in this window serialize. Reopen the ADR if a comparable caller needs cross-process atomic writes, a provider cannot retain an exact priced call, or the worked example fails the real B3c engine. Preserve the measured before/after evidence. A test that can pass only by weakening its boundary or an impossible Q/R decision invokes the kickoff hard stop. C4 records any difference from the supplied mockups with both images. Human decisions remain the signed-off Q1–Q10; release approval belongs to the independent reviewer for the current epic head. [Shipping and hard stops](c-kickoff-prompt.md#shipping)

### Test ownership at the merge gates

| Slice | Witness named in sprint | Regression caught |
| --- | --- | --- |
| C1 | `CadenceSnapshots.test.ts`, `CadencePronunciationWriter.test.ts`, `cadenceMeasures.test.ts` | Eviction on ninth success, saved pronunciation/frozen suggested line, untouched ARPABET and possession/compound rules |
| C2 | `CadenceRoute.test.ts`, hook and component cases in [C2](sprint-c2.md) | Typed source preview vs explicit press, copied rows equal the host's detailed table, exact sentence reveal, focus and overlay units |
| C3 | `cadenceListenPrompt.test.ts`, `CadenceListenReplyCodec.test.ts`, `CadenceListenService.test.ts`, `CadenceListenRoute.test.ts` | 1,500/1,501-word boundary, proof of single dispatch, checks on two phrasing fences and cited facts, whole-item salvage, measured line |
| C4 | `webviewCssFloor.test.ts`, `helpReferenceSync.test.ts`, production VSIX inspection and Playwright matrix | 14 paired state sheets / 56 rendered variants, responsive toolbar, no provider or raw dictionary code in browser, packaged v2 table/licenses/prompts/help |

## Evidence appendix · inspect on demand

[Observed] File sizes at the C base give review context. `MetricsHandler.ts` is 178 lines and owns registration, `MetricsTab.tsx` is 131 and owns toolbar selection, `App.tsx` is 411 and composes hooks, and `messages/index.ts` is 600 and enumerates both wire directions. Keep changes to these high-fan-in files to construction, projection or registry additions (estimated 5–30 lines each per sprint, moderate confidence); isolate state machines and rendering in their own modules. `CadenceService.ts` is 38 lines and `cadencePronunciations.ts` is 65; these are appropriate extension points for basis capture and parsing. Existing tests of the full Workshop cadence path keep its behavior observable throughout.

[Declared] The release gates are the full Jest suite, host/webview/extension typecheck, lint, production build and sprint diff review. Compare packaged assets on release builds. Cross-check evidence against [the 14 design states and their accessible interactions](design.md#6-every-state), [the B3c release and review](https://github.com/okeylanders/prose-minion-vscode/pull/349), [the numbered prompt drafts](listen-prompt/) and [the visual harness precedent](../../../docs/pr-reviews/evidence/lightbox-slice-2a-visual/harness.js).
