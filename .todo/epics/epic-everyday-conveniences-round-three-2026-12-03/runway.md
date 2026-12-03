# Everyday conveniences, round three · implementation runway

Release baseline `ee7d56ce8`, 2026-12-03. For the implementer and release reviewer. The first table summarizes the architecture, the slice map identifies the owners, and the witnesses describe what to exercise at the release gate.

## Change card

| Boundary | [Observed] Release behavior | [Declared] Target | Main risk |
|---|---|---|---|
| Webview | Composer, model options and Memory dialogs share state with adjacent controls | Keep key precedence, accessible names, drafts and focus while exposing the new actions | A shortcut sends the draft, or a modal discards edits |
| Room operations | Settings, named branch creation and attachment removal have different owners | Route each room edit to the initiating revision. Reserve a fresh destination for Branch | A late operation alters a replacement room |
| Persona and widget protocols | Highlight drafts assume the excerpt. Gesture commits require a generated dictionary | Authorize a configured file through the existing resolver. Accept validated menu-only results | A stale file is marked or saved writer data becomes unreadable |
| Recall and help | To-dos and catalog see different slices of history. Help indexes Markdown sections | Share a 200-session admission window, bound actual reads and results, and teach the features | A partial scan appears complete |

The ten decisions are assigned in the [epic](README.md). P3's live confirmation belongs in the Extension Development Host pass. Implementation gate **APPROVED** subject to the kickoff's per-slice hard stops.

## Ownership and runtime

The arrows trace two changes across the webview, host handler, room service and persistence or editor boundary. Bracketed names identify the owner at each step.

```text
[Model picker] --requested model + displayed room revision--> [Panel-bound session handler]
   --resolve saved Workshop tuple, recheck admission--> [Room coordinator] --checkpoint--> [Private room slot]
[Persona completion] --exact highlight candidate--> [Highlight authorization]
   --group/path lookup--> [Configured resource listing] --host-owned identity--> [Held offer]
[Writer applies] --offer + revision--> [Highlight authorization] --resolve again--> [Live editor quote check]
```

[Proposed] The handler admits mutations, the aggregate changes room state and the adapter owns panel and file identities. A new room action belongs to its feature handler and its closed route inventory. A new widget mode belongs in that widget's contracts and service. The shared parser, provider engine and checkpoint store retain their present responsibilities.

## Ordered slice map

Paths are relative to `packages/core/src/` unless rooted at `apps/`, `packages/` or `docs/`. In webview rows, **UI** means `presentation/webview`. Paths and symbols refer to the release baseline. Each row pairs observed behavior with its proposed edit and verification.

### 1. Composer newline

`UI/components/workshop/WorkshopComposer.tsx` checks composition, then delegates to `UI/hooks/domain/workshop/controllers/useWorkshopComposerMentions.ts`, then handles send. Shift+Enter passes the mention controller. `WorkshopComposerFooter.tsx` owns the hint ID. `UI/styles/workshop/shell.css` clips it in cold and narrow layouts. Move the same ID above the buttons and retain the independent cache description. Alt/Option+Enter must replace the current selection at the caret through an undoable editor operation. Exercise platform names, an active mention, composition, warm/cold and 300/440 widths in the composer tests and Chromium. Teach `workshop#start-a-conversation`.

### 2. Picker settings panel

`UI/components/shared/{ModelBrowserOptions,ModelBrowserModal}.tsx` and `UI/index.css` own the panel. The group already has the accessible name “Options for …”, but its visible heading only names the model. The list already scrolls independently. Style the shared group and measure sticky behavior with actual options, list scroll and Done at 500px and wide. Preserve names in `ModelBrowserRunOptions.test.tsx`. Compare before/after at both widths and themes. Teach `overview#speed-price-and-reasoning`.

### 3. Picker actions in a pinned room

`UI/components/workshop/WorkshopModelPin.tsx` starts the picker with the setting. The path through `UI/components/fulltab/FullTabHeaderStatus.tsx` and `UI/components/shared/{ModelSelector,ModelBrowserModal,ModelBrowserOptions}.tsx` writes settings. Rows have their own writer in `UI/hooks/domain/useModelRunPreferences.ts`. Supply room actions and the displayed pin from `UI/WorkshopApp.tsx` and `UI/hooks/domain/workshop/useWorkshopRoom.ts`. Extend the pin intent in `shared/types/messages/workshop/session.ts`, `application/handlers/domain/workshop/{WorkshopSessionMessageHandler,WorkshopRouteContracts,WorkshopRoomHandler,WorkshopSliceComposition}.ts` and `application/services/workshop/WorkshopSessionPersistenceCoordinator.ts`. Resolve the selected model’s saved Workshop tuple, then recheck revision, pin and busy state under the gate. Preserve the pin codec and unpinned settings path. Exercise P1–P3, replacement during lookup, zero preference writes and notices in `WorkshopModelPin.test.ts` and `WorkshopApp.modelHeader.test.tsx`. Teach `workshop#pin-a-model-to-a-session`.

### 4. Memory settings link

`UI/WorkshopApp.tsx` owns the two dialogs. The note omits the adapter `UI/components/workshop/memory/WorkshopMemoryManagerMount.tsx` between the app and `WorkshopMemoryBrowserModal.tsx`. Pass the header action through that adapter. Give `WorkshopConversationBehaviorModal.tsx` an optional initial tab. Settings already open beneath the manager must retain their drafts. Test focus on the Memory tab or Manage memories button as appropriate in `WorkshopApp.memoryManager.test.tsx` and the dialog tests. Teach `workshop-memory#saving-project-notes`.

### 5. Remove all room context

`UI/components/workshop/ContextPanel.tsx` shows standing attachments. `application/handlers/domain/workshop/WorkshopContextHandler.ts` and `application/services/workshop/WorkshopSessionService.ts` currently remove one pill at a time. Add one route with room revision and request ID in `shared/types/messages/{base,index,workshop/context}.ts`, `UI/hooks/domain/workshop/useWorkshopRoom.ts` and `UI/WorkshopApp.tsx`. Wire it through `WorkshopSliceComposition.ts` to the coordinator’s `runContextRefresh`, like `WorkshopPinnedContextHandler.ts`. Check actual message history inside the gate. Mutate once and report the result once. In `__tests__/architecture/boundaries.test.ts` add the new route to the context handler's exact list. Its runtime witness, `__tests__/application/handlers/domain/workshop/WorkshopRoomHandler.seams.test.ts`, checks the same router's registered route and exact count. Test late send, replacement, confirmation/cancel, context revision and zero template writes. Assert excerpt and staged message attachments survive. Update Pinned Context in AGENTS.md and Workshop help.

### 6. Unsaved branch

The note predates the existing new-tab delivery. `apps/vscode-extension/src/application/providers/{WorkshopPanelProvider,WorkshopPanelTab}.ts` open a fresh tab and defer restored-draft delivery until its webview listens. Currently the coordinator first proves and writes a named session. Change `application/services/workshop/{WorkshopSessionBranch,WorkshopSessionPersistenceCoordinator}.ts`, retaining the pure `session/WorkshopSessionRewind.ts` transform. Reserve the destination and editor group through `application/handlers/MessageHandlerContracts.ts` before awaiting the cut. Carry that destination through the room handler/composition and registry. Remove saved-source checks, named promotion and branch-only refusal words. Hydrate the destination with its own session/slot identity, descriptive title, cache key and pin. Tabs ADR D3b supports memory-only rooms. In `UI/hooks/domain/workshop/controllers/useWorkshopSessionSurfaces.ts` and the confirm/bubble components, route both gestures to the same Branch action. Check busy refusal, no Branch file writes, named claims, source composer/held results, target draft delivery across mount, and reopen/reload in the coordinator, branch route and VS Code tab integration suites. Update the Branch bullet and Workshop help.

### 7. Highlights in a configured file

`application/handlers/domain/workshop/WorkshopRoomHandler.ts` and `application/services/workshop/highlights/WorkshopReplyHighlights.ts` authorize excerpt highlights. Drift: completion already counts a missing/manual target as unavailable in `application/services/workshop/WorkshopRunCompletion.ts`. Parse an exact optional file in `utils/workshopReplyHighlights.ts`. Keep that transient pair out of `WorkshopHighlightRecord.ts`'s saved drawable. Resolve it only with `application/services/ConfiguredResourceLookup.ts` and a fresh configured group listing from `WorkshopContextIntakeService.ts`. Resolve again at Apply. Compare host identities, check room/reply and bind excerpt version only on the excerpt path. Add the four decided reasons to `shared/types/workshopTrailerOutcomes.ts`, `application/services/workshop/trailerOutcomes/WorkshopTrailerDropReasons.ts` and `shared/constants/workshopTrailerOutcomeWords.ts`. Keep the exact mapper and editor-port boundary. Exercise both prompt examples in `workshopHighlightsPromptSync.test.ts`, all three lookup failures, missing target, ambiguous/outside/unsafe input, same-excerpt handling, changed identity and closed-file Show/Clear. `apps/vscode-extension/src/platform/vscode/VsCodeWorkshopHighlightDocuments.ts` already opens a document. Add Workshop Highlights to AGENTS.md and update persona grammar and Workshop help.

### 8. Gesture Playground

`UI/hooks/domain/workshop/widgets/useGesturePlayground.ts` has an empty persisted state already included in `UI/WorkshopApp.tsx`. Add the absent-means-on preference there. `UI/components/workshop/widgets/gesturePlayground/{WorkshopGesturePlaygroundModal.tsx,gesturePlayground.css}` own the eight design states. The note understates the host gates: `application/services/workshop/widgets/gesturePlayground/{GesturePlaygroundOneShotCommit,GesturePlaygroundConfigCodec}.ts` require a nonempty dictionary. Require the field, admit an empty string, refuse inclusion of an empty dictionary and preserve selection integrity. Older reader rejection propagates through session validation. Keep old session fixtures reading and test blank-field round-trip. In `shared/types/messages/workshop/gesturePlayground.ts`, the feature handler and `infrastructure/api/services/widgets/GesturePlaygroundService.ts`, distinguish initial alternatives-only generation from More's merge. Reuse the strict standalone menu decoder. Add a prompt and worked example in `packages/core/resources/system-prompts/gesture-dictionary/` and the dedicated ceiling in `shared/constants/promptBudgets.ts` with its exact ledger in `__tests__/architecture/promptBudgets.test.ts`. Test stage announcements, failure without partial menu, redacted logs, commit and More both ways. Compare all reference PNGs including 380px in evidence. Update Workshop help and its Widget Replies and Session Codec guidance.

### 9. One recall window

`shared/constants/promptBudgets.ts` names the group `workshopTranscriptRecall`. Its three current limits feed `application/services/workshop/recall/{WorkshopTranscriptRecallService,WorkshopRecallCorpusSelection}.ts` and `WorkshopTranscriptRecallXmlCodec.ts`. Keep bookmarks separate. Drift: `WorkshopRecallDocumentLoader.ts` charges after decoding and permits one cold-file overshoot, while the catalog drops the supplied room window in `WorkshopTranscriptRecallCapability.ts`. Admit to-do reads within the remaining byte budget, including an indivisible last file, while preserving existing behavior for other reads. Pass catalog output through `WorkshopRecallCatalogOperation.ts` and the complete-row fitting precedent in `reads/WorkshopReadWindowFit.ts`. Report actual scanned and omitted counts. Test 200/201, cold/cache mixes, a small room and an ample room. Synchronize `transcript-recall-capability.md`, the grammar witness `transcriptRecallPromptSync.test.ts`, AGENTS.md and Workshop help.

### 10. OpenRouter BYOK help

`packages/core/resources/help/overview.md` supplies the stable headings. Insert the drafted section immediately after “Settings and models”. `application/services/workshop/help/WorkshopHelpReference.ts` discovers it by heading. Verify the link and three real bundled-resource searches through `help.search`. The closed manifest `packages/core/resources/help/index.json` maps command/setting IDs; BYOK introduces neither. Keep the existing Settings mapping and section IDs. No provider integration is involved.

## Review gate and verification

| Scenario / quality | Admission and measurable outcome | Witness |
|---|---|---|
| Replacement during a request · reliability | Drop a pinned pick or context removal from the previous room. No writes reach either the new room or saved preference/template | Room-level mutation and interposed replacement tests |
| Branch during focus change · data integrity | One new slot, zero named files, draft delivered once to the captured destination; source owns its prior claim and history | Multi-tab integration, folderless and single-root reopen |
| File target changes after offer · authorization | Apply refuses the changed host file before decoration; logs contain counts and fixed reasons | Configured-pair and routed highlight tests |
| Menu-only chip reopened · compatibility | Exact config preserves empty string and selections; older writer fixtures continue to open | Codec, commit, restore and prompt-example tests |
| Large recall corpus · performance and honesty | Inspect at most 200 sessions within the applicable byte budget; present whole rows and accurate truncation counts | Recall service and capability tests |
| Every visible change · accessibility | Confirm real names, focus and widths in both themes; section IDs continue to resolve | Per-slice harness, helpReferenceSync and Chromium 114 CSS floor |

[Inferred] A UI-only patch would make a stale gesture appear successful and leave the host’s authority unchanged. A generalized new mutation bus would duplicate the existing panel-bound handlers, storage rules and route lists. The selected change extends those owners directly. A future widget variant can add its own prompt/decoder and one explicit budget entry without teaching the session store its grammar.

**Re-plan verdict · REFINED.** The initial map followed the notes' named owners. Inspection added the Memory mount, pinned run-row writer, initial destination reservation, strict to-do admission and catalog fitting. The existing file resolver can satisfy HX1–HX3. The bracketed flow above, persisted shapes and witnesses agree. Visual fit at 500px and the live model comparison remain empirical checks. Neither requires a new storage format or a design decision before implementation.

Each sprint branches from the last merged epic head. Integrate the current release before slice 6, before Close and before shipping. Retain concurrent entries in budget, reason, boundary and help tables. On Close, reconcile every sprint PR, visual evidence, defaults, Extension Development Host checklist and memory-bank entry. Check the final head against the queued release reviewer’s verdict.
