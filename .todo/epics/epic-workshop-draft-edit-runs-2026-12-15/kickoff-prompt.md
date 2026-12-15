# Build and review kickoff · B · Persona Draft Edit runs

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/workshop-draft-edit-runs` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [#82 · P1–P11](../../features/feature-workshop-persona-draft-edit-runs/README.md)

## 00 · Two addenda

Read Draft Edit, Workshop tab ownership, Trailer Outcomes and Workshop Passage Search Requests. Extend 2026-10-21 for the pricing and command port and 2026-11-19 for P1–P11. Document the handoff from room-owned request to document-owned run. Agree the shared controls and admission contract with A. Keep search-specific result delivery separate.

## 01 · Price and start

Build one `DraftEditRunStarter` through `extension.ts` and `CoreServices`. Share the editor commands’ actual start path. Workshop must never name the editor, annotator, applier or use cases. Add Proofread pricing. Capture the approved model, settings, text/version, target, categories, scope and cost basis. A changed plan sends nothing. Read the opened editor beside Workshop with focus preserved, then call `begin` synchronously with the watch. Run once and release on every exit. Verify closure, reopen, edit during pricing, Clear and existing command behavior.

## 02 · Writer consent and outcome

One `<prose-minion-draft-edit-run>` per reply for a verified excerpt file or configured key. Default whole file. Offer verified selection lines only when applicable. Intersect requested categories with settings and count exclusions. Refuse none enabled and over-bound Craft Flags. Show approximate cost for both. No Fix or automatic call. Okey approved both run cards in the design review.

Run once per card through shared admission. Stop cancels. Started work survives tab close and room replacement, with no receipt leaking into a new room. Preserve the other pass’s flags and flags outside the selection. Persist the optional exact card and outcome counts, derive running on the host. Export one event. On the writer’s next message to that persona deliver the pass, file, counts and `problems.read` hint once. No flag text or automatic reply. Include typed `draftEditRun` outcomes, grammar, sync tests and both commit paths.

## 04 · Keep Stop available

Cover cancellation from VS Code progress after Workshop closes or the room changes. Extend the run-lifetime ADR first. Preserve command behavior, the one-door rule and the document handoff. Closing Workshop by itself still lets a dispatched run finish. A deliberate Stop must reach only its own unfinished work.

## Review before release

B owns the card, shared admission and `DraftEditRunStarter`. Agree the reusable controls with A before A03. Keep D’s Category delivery intact. Coordinate trailer and prompt registries with C. Include failing-then-passing regression cases, the [live pass](live-pass.md), help and before-field evidence where applicable. Report each head to the orchestrator.
