# B2 · Publish measured cadence to the Workshop

**Base and target** `epic/persona-measures-scansion`, after B1 merges. The deliverable is a fifth operation in the existing measure family. A persona can scan a scope it can already measure, receive B1's numbers beside A3's sentence IDs, and follow a continuation through the same snapshot. The engine in B1’s new `packages/core/src/tools/measure/cadence/` computes on the whole source before fitting a page. This preserves twin evidence at page boundaries. The capability spends one of the turn's tool calls. Scoring runs locally and incurs no additional provider request.

## Change surface

Paths below are relative to the repository. A2 and A3 introduce the measure modules on this list. The listed Workshop infrastructure exists on the A0 base.

| Owner | B2 change |
|---|---|
| `packages/core/src/shared/types/workshopCapabilities.ts` | Add `measure.cadence` to the closed operations, typed requests and family mapping. The version-one saved-turn guard in `packages/core/src/application/services/workshop/WorkshopSessionStateV1Shape.ts` consumes this list and `WORKSHOP_TURN_ARTIFACTS` in `packages/core/src/shared/types/messages/workshop/session.ts`. Pin both fields in the saved-turn round trip. |
| `packages/core/src/application/services/workshop/measure/` | Extend A2's codec, capability, copy and port. Use A3's exact scope grammar, snapshot, row fitting and continuation. Reuse the sentence IDs from the stats view for the same source text. Restrict operation-specific fields to cadence's schema. |
| `packages/core/src/application/services/workshop/WorkshopNativeToolCallTranslator.ts` | Set cadence's `WORKSHOP_NATIVE_CALL_FIELDS` to its codec fields. Native names and arrays still translate to XML and pass through the production codec. |
| `packages/core/src/application/services/workshop/WorkshopSessionService.ts` and `WorkshopRoomAudience.ts` alongside it | Verify the new operation in the artifact-kind mapping and room evidence policy. A guest sees the admitted rows after the invoking reply commits. A stopped or superseded run cannot publish them. |
| `apps/vscode-extension/src/extension.ts` and `packages/core/src/application/handlers/MessageHandlerContracts.ts` | Make B1's lazy engine available behind the existing measure port. A3's renderer operates on host measurements. Cadence reuses the measure family's evidence tally and its sanitized log summary. |
| `packages/core/resources/system-prompts/workshop-personas/measure-capability.md` and `packages/core/resources/help/workshop.md` | Extend the A2 grammar with a decodable cadence example. In the measure help section, explain dictionary stress in isolation, POS adjustments, dialect variation, per-project entries and unknown stress, the pause units, and what each reported measure describes. Preserve the section ID so existing help citations work. |

## Acceptance by test

Test paths in this table are relative to `packages/core/src/__tests__/`. The measure suites named here are planned for the epic.

| Test | Completion criterion |
|---|---|
| `architecture/measureCapabilityPromptSync.test.ts` and `application/services/workshop/WorkshopNativeToolCallTranslator.test.ts` | The worked XML decodes to the described cadence request. Native and XML forms decode alike, including narrowed scopes and repeated sources. Unknown fields, an empty narrowing and a writer-only scope refuse. Any quoted numeric limit is pinned to `PROMPT_BUDGETS`. Host and guest load the family's tool-use section once. |
| `application/services/workshop/measure/WorkshopMeasureCadence.test.ts` (new) | Run the family through the persona's production dispatch on excerpt, Selected Text and catalog scopes. On an Alice fixture compare IDs against stats and every row against B1's direct output, including stress, unknowns, totals, twin, sag, terminal stress, syllables by breath and consonant pileups. Include two files, one with unknown stress, and assert that file boundaries break adjacency. Instrument the provider boundary to verify zero additional model calls. |
| Same cadence suite | Fit complete rows using `reads/WorkshopReadWindowFit.ts`, including escaped evidence, metadata and the next call. Decode every emitted continuation verbatim. Across pages, results cover exactly the direct result, in order. A changed or expired snapshot and an undersized window produce the family refusal. Neither can silently skip a sentence. |
| Same cadence suite and `application/services/workshop/WorkshopRoomAudience.test.ts` | Exercise a committed host turn and the subsequent guest read, cancellation before commit, a saved session restored, and a previous-format session without cadence. Verify the family tally accounts for the delivered frame once. Search captured logs on success and refusal for sentinel names, passage text and paths. Assert the retained log data consists of operation, counts and outcome. |
| `architecture/helpReferenceSync.test.ts` and the measure family's architecture boundary suite | `help.search` finds the measure section for cadence and `help.read` explains its limits and override. Keep the host/data import and package boundary checks from B1 and the no-handler/no-model dependency check from A2. No new webview route is needed. |
| Closed operation inventories in `shared/workshopCapabilityFamily.test.ts`, `shared/workshopPersonas.test.ts`, `application/services/workshop/WorkshopCapabilityFamilies.test.ts`, and `application/services/workshop/WorkshopNativeToolCallTranslator.test.ts` | Add cadence as the fifth Prose Measures operation in the explicit family, guest evidence, artifact label and native grammar lists. The operation guard admits the formerly reserved `measure.cadence` and rejects `measure.bogus`. The room audience table adds success, partial and cancelled cadence receipts. |

## Merge and handoff

Run the full Jest suite, lint and production build and review the diff against the table. Record the measured test totals and B1's artifact size, with its unit and filename. Update the epic README status. Leave a single summary in the B2 PR linking all six sprint PRs and `questions-for-okey.md`, giving the baseline and final test counts and the bundle measurement. Merge into the scansion epic and verify both epic refs still exist. Work on the sidebar, Listen and the chapter pass starts after Okey's review.
