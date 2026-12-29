# Technical Debt

This directory contains active, concrete maintenance concerns that are not part
of the current feature scope. Resolved items belong in
`.todo/archive/tech-debt/`.

## What Belongs Here

A debt item should identify:

- A specific design or maintenance problem
- Current evidence in the repository
- The smallest credible improvement
- Risks and tradeoffs
- Related files or tests
- A status and review date

Feature requests, speculative redesigns, and completed sprint plans belong
elsewhere.

## Document Template

```markdown
# Descriptive Title

**Date Identified**: YYYY-MM-DD
**Reviewed**: YYYY-MM-DD
**Status**: Identified | In Progress | Deferred | Resolved
**Priority**: High | Medium | Low
**Estimated Effort**: ...

## Problem

## Recommendation

## Related Files

## Completion Criteria
```

## Workflow

1. Confirm the problem still exists in the current codebase.
2. Update stale paths, assumptions, and scope before scheduling work.
3. Prefer a focused debt item over a broad “clean up this area” instruction.
4. Implement on an isolated branch with relevant verification.
5. Mark the document resolved and move it to `.todo/archive/tech-debt/`.

## Active Inventory

| Priority | Item | Status |
|---|---|---|
| High | [Sidebar tools run on an old copy of a chosen file, and the report quietly isn't saved](2026-12-29-sidebar-chosen-file-goes-stale.md) (Okey) | In progress, 2.22 lane C |
| Medium | [Settings integration tests](2025-11-06-settings-integration-tests.md) | Deferred |
| Low | [Cadence sidebar focus and blocked-start status (G-1–G-4)](2026-12-02-cadence-sidebar-focus-and-status.md) | Deferred |
| Low | [Cadence Listen: straight single quotes in report sections fail closed](2026-12-03-cadence-report-straight-single-quotes.md) | Open |
| Low | [Large-file responsibility review](2025-11-19-large-file-review-needed.md) | Deferred |
| Low | [AIResourceOrchestrator loop duplication](2025-11-25-ai-resource-orchestrator-loop-duplication.md) | Identified |
| Medium | [Streaming lifecycle duplication](2025-12-05-streaming-hook-duplication.md) | Identified |
| Low | [AI service refresh duplication](2026-06-26-ai-service-refresh-duplication.md) | Identified |
| Low | [Secret-change key filtering](2026-06-26-secret-change-key-filtering.md) | Identified |
| Low | [MessageHandler self-heal cleanup](2026-06-26-messagehandler-self-heal-cleanup.md) | Identified |
| Low | [Word Search defaults product decision](2026-06-29-word-search-defaults-product-decision.md) | Deferred |
| Low | [TypeScript project references](2026-06-29-typescript-project-references.md) | Deferred |
| Low | [Logging and AI alias modernization](2026-06-29-logging-and-ai-alias-modernization.md) | Deferred |
| Low | [App-side VS Code Jest mock](2026-06-29-app-side-vscode-jest-mock.md) | Deferred |
| Low | [Manuscript read and boundary guard performance](2026-06-29-manuscript-read-and-boundary-guard-performance.md) | Deferred |
| Low | [Build command gate semantics](2026-06-29-build-command-gate-semantics.md) | Deferred |
| Medium | [Persona prompt/validator contract drift](2026-07-26-persona-prompt-validator-contract-drift.md) | Open |
| Was critical | [Workshop god files](2026-07-25-workshop-god-files.md) | Resolved — freeze decision pending |
| Medium | [Widget recommendation prompt assembly](2026-07-31-workshop-widget-recommendation-prompt-assembly.md) | Deferred |
| Low | [Filesystem missing-file error contract](2026-07-27-filesystem-missing-error-contract.md) | Partially mitigated |
| Low | [Widget-config counter integrity validation](2026-07-31-widget-config-counter-integrity.md) | Identified |
| Low | [Persistence coordinator ownership](2026-10-01-workshop-persistence-coordinator-ownership.md) | Deferred |
| Low | [Browser lists an unreadable session](2026-10-01-workshop-browser-lists-unreadable-session.md) | Identified |
| Medium | [Dictionary suggested-book reliability](2026-10-02-dictionary-suggested-book-reliability.md) | Identified |
| Low | [Writing Tools overview image](2026-10-02-writing-tools-overview-image.md) | Identified |
| Medium | [Release dependency audit](2026-10-02-release-dependency-audit-follow-up.md) (rechecked for 2.18.0: DOMPurify 3.5.x for 2.19; the full tree untriaged) | Deferred |
| Low | [Mark grouping allocation](2026-10-02-workshop-mark-grouping-allocation.md) | Identified |
| Low | [Rewind and Branch notice screenshot](2026-10-01-workshop-rewind-and-branch-notice-screenshot.md) | Identified |
| Low | [Session preview can show capability evidence](2026-10-05-workshop-session-preview-may-show-evidence.md) | Identified |
| High | [A guest's to-do makes the room unsavable](2026-10-06-workshop-guest-todo-unsavable.md) | Identified |
| High | [Show vs. Tell interactive smoke test](2026-10-09-show-vs-tell-interactive-smoke-test.md) | Open |
| Medium | [Show vs. Tell live-provider quality pass](2026-10-09-show-vs-tell-live-provider-quality-pass.md) | Open |
| Low | [Persona pronoun metadata](2026-10-09-persona-pronoun-metadata.md) | Open — writer decision |
| Medium | [Thread artifacts replay on every later turn](2026-10-11-workshop-thread-artifact-history-replay.md) | Identified |
| Low | [Transcript export mirror misstates the cascade order](2026-10-19-transcript-export-mirror-cascade-order.md) | Identified |
| Low | [Shared full-tab frame classes keep the Workshop prefix](2026-10-19-fulltab-frame-class-prefix.md) | Identified |
| Medium | [A missing relative path silently measures the active editor's file](2026-10-19-text-source-active-editor-fallback.md) | Identified |
| Low | [Part-of-speech lists count contraction fragments](2026-10-19-pos-tagger-token-fragments.md) | Identified |
| Medium | [Lightbox readings have not met a live provider](2026-10-19-lightbox-live-provider-pass.md) | Deferred (Lightbox Slice 6) |
| Low | [A Lightbox reading in flight when the chapter changes is dropped](2026-10-19-lightbox-forward-in-flight-readings.md) | Identified |
| Low | [The engine logs a provider's error type verbatim after an interrupted stream](2026-10-19-agent-run-engine-provider-error-log.md) | Identified |
| Medium | [A long unbroken run of word characters stalls word frequency for minutes](2026-10-19-pos-tagger-long-token-backtracking.md) | Identified |
| Low | [Lightbox run accounting on its exceptional paths](2026-10-19-lightbox-exceptional-path-accounting.md) | Identified |
| Low | [Dialogue % ignores single-quoted dialogue](2026-10-19-dialogue-single-quote-convention.md) (also withholds Lightbox subtext pairs in single-quoted text) | Identified |
| Low | [The Workshop does not reflow at narrow widths](2026-10-19-workshop-narrow-width-reflow.md) | Identified |
| Low | [A seed offer the Workshop refuses only times out](2026-10-19-workshop-refused-seed-offer-times-out.md) | Identified |
| Low | [A carried said line does not follow speech that moved past narration](2026-10-20-lightbox-carried-said-line-moved-speech.md) | Identified |
| Low | [The shared project picker still leans on Workshop-named seams](2026-10-20-shared-picker-workshop-named-seams.md) (the modal shell's folder, the catalog service's name) | Identified |
| Low | [The configured catalog lists only one of two same-named files across workspace folders](2026-10-20-context-catalog-cross-root-collapse.md) (older than PR #154; found in its F-02 review) | Identified |
| Low | [The Opinion's digest leaves readings out in board order](2026-10-21-lightbox-opinion-digest-board-order-cut.md) (Lightbox Slice 4D; a board over the bound loses group E first) | Identified |
| Low | [The word-pattern figures miss a form wrapped in underscore emphasis](2026-10-21-lightbox-word-patterns-miss-underscore-emphasis.md) (Lightbox Slice 4F; `_was_` counts nowhere, consistently) | Identified |
| Low | [Craft steering's construction breakdown is a next-word heuristic](2026-10-21-lightbox-steering-construction-heuristics.md) (Lightbox Slice 4F) | Identified |
| Medium | [Several Lightbox modules sit just under the 500-line limit](2026-10-21-lightbox-modules-near-size-limit.md) (Lightbox Slice 4F, with 4E merged; reviewed after 5A.1, which split the barrel and the store's rewrites out) | Identified |
| Low | [A reopened board's passages are found by today's rules](2026-10-22-lightbox-reopened-passages-use-todays-rules.md) (Lightbox Slice 5A; matters once a rule id changes) | Identified |
| Low | [A steering example of one short form cannot anchor, and its reason misleads](2026-10-21-lightbox-steering-short-example-forms.md) (PR #160 review) | Identified |
| Low | [Craft steering's counts do not open the inspector's sentence well](2026-10-21-lightbox-steering-sentence-well.md) (a follow-up from merging Slice 4E into 4F) | Identified |
| Low | [A lone straight quote counts as a word in the vocabulary figures](2026-10-21-prose-stats-punctuation-only-words.md) (PR #161 N-01; inherited; the sentences well now shows such a word outside any sentence) | Identified |
| Low | [The numbers lens's sentence and dialogue filters recompute per candidate span](2026-10-21-lightbox-numbers-filters-per-span.md) (found fixing PR #162 F-01; older than it; not on craft steering's path) | Identified |
| Low | [Equal-millisecond board claims can recover older metadata after a failed rollback](2026-10-23-lightbox-board-claims-equal-millisecond.md) (PR #164 N-03, nonblocking) | Identified |
| Low | [Offer to repair and read a Lightbox reply already in the recovery folder](2026-10-23-lightbox-repair-from-recovery.md) (Lightbox Slice 4H) | Identified |
| Medium | [Workshop widgets should read their JSON through the shared model-JSON parser](2026-10-23-widget-model-json-repair-adoption.md) (Lightbox Slice 4H; four call sites) | Identified |
| Low | [Offer the misnested-member repair to the Workshop widgets](2026-10-24-widget-misnested-member-repair.md) (Lightbox Slice 4K; after each adopts the shared parser) | Identified |
| Low | [The session codec refuses sessions saved by newer builds](2026-11-03-workshop-session-codec-downgrade-tolerance.md) (Workshop Wayfinding ADR D9; a tolerant extension slot for later releases) | Identified |
| Medium | [WorkshopApp.tsx is over three times the 500-line limit](2026-11-03-workshop-app-root-size.md) (Workshop Wayfinding Slice 1; extract the thread region before Slice 5) | Identified |
| Low | [A dictionary block that normalization empties still counts as a success](2026-11-03-dictionary-normalized-block-success.md) (Workshop Wayfinding Slice 6, PR #185 F-04's scope note; history's `modelIds` too) | Identified |
| Medium | [Workshop modals don't contain focus](2026-11-03-workshop-modal-focus-containment.md) (Workshop Wayfinding Slice 2, PR #186 F-02/N-03; the text sheet makes the frame behind it `inert`, the rest don't) | Identified |
| Low | [Rendered Markdown keeps positive `tabindex`](2026-11-04-markdown-positive-tabindex.md) (Workshop Wayfinding Slice 2, PR #186 N-01; the sheet's trap orders stops as the browser does) | Identified |
| Medium | [Lexical Gravity logs a rejected reply's text](../archive/tech-debt/2026-11-18-lexical-gravity-logs-rejected-reply-text.md) (Round Two close; the widget recommendation's rejection line too) | Resolved in the 2.18 tech-debt sweep, slice 3 |
| Medium | [Room context reads stage into whatever room is open when they land](2026-11-18-workshop-room-context-reads-unbound-to-room.md) (picker and catalog reads capture the initiating room) | Fixed on the Workshop tabs epic in [#302](https://github.com/okeylanders/prose-minion-vscode/pull/302) |
| Medium | [A send refused by the session gate loses its draft](../archive/tech-debt/2026-11-18-workshop-gated-send-loses-draft.md) (Round Two close) | Resolved in the 2.18 tech-debt sweep, slice 4 |
| Low | [Earlier turns are re-read whole after every session state](2026-11-18-workshop-earlier-turns-reread-cost.md) (ADR 2026-11-17 Q7) | Deferred |
| Low | [Explain the speed used when endpoint discovery fails](2026-11-29-workshop-speed-endpoints-unavailable.md) | Identified |
| Low | [Explain missing Fresh input in turn usage](2026-11-29-workshop-fresh-input-unreported.md) | Identified |
| Low | [Preserve a literal reply marker in quoted writer text](2026-11-29-workshop-quoted-reply-split-marker.md) | Identified |
| Low | [Restore the OpenRouter client file header](2026-11-29-openrouter-client-file-docblock.md) | Identified |
| Low | [Capture the pre-summary session fixtures from a released build](2026-12-04-session-summary-captured-fixtures.md) (PR #406 P3-4) | Identified |
| Low | [Bound the session catalog's summary lines when the room's window is unknown](2026-12-04-recall-catalog-summary-without-window.md) (PR #406 P3-6) | Identified |
| Low | [A branch's Changes performed counts the source's records](2026-12-04-session-changes-after-branch.md) (PR #406 P3-7) | Identified |
| Low | [A number that looks like a year drops the whole session draft](../archive/tech-debt/2026-12-04-session-draft-year-rule-drops-topics.md) (PR #414 P3-1) | Resolved in 2.21.1 (#520) |
| Low | [The repair skeleton's refill matches dropped placeholders to new names by count, not by field](2026-12-05-repair-skeleton-refill-binds-names-by-count.md) (PR #417, Astra re-review P3) | Identified |
| Low | [The To-dos screen calls two refusals "busy" that are not](2026-12-04-todo-screen-unavailable-reads-as-busy.md) (PR #405 F4) | Identified |
| Low | [The to-do search can decode legacy session files past its 500-file listing](../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) (release review R9-1) | Resolved in 2.19 lane A slice 3 (the session index backfill) |
| Low | [The Metrics chapter table doesn't escape `|` in a chapter's label](2026-12-04-metrics-chapter-label-pipes.md) (release review of #410, P3-1) | Identified |
| Low | [To-do paging: four edges the release review left open](../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md) (PR #418 P3-1–P3-4) | P3-1–P3-3 resolved in 2.19 lane A slice 4; P3-4 goes with the legacy-overflow backfill (slice 3) |
| Low | [Open keeps an unsaved room: three edges the release review left open](../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md) (PR #420 P3-1–P3-3, and #421's D6a clause) | Resolved: P3-1 in #421; P3-2, P3-3 and D6a's clause in 2.19 lane B (slices 2 and 5); archived |
| Low | [A file-edit card's reason after an applied or partial line](2026-12-08-file-edit-card-reason-after-applied.md) (found building #76, PR #422) | Identified |
| Low | [A directed run's press skips the session-file check](2026-12-09-session-file-check-before-directed-runs.md) (PR #445 release review P3-1) | Identified |
| Low | [A stranded Save-again lock has no Recover… path](2026-12-09-recreate-lock-has-no-recover.md) (PR #445 release review P3-5) | Identified |
| Low | [A reload doesn't return to a turn read from the earlier pages](2026-12-09-session-reload-lands-earlier-turn.md) (PR #445 release review P3-8) | Identified |
| Low | [A session reload waits on a held search result without saying why](../archive/tech-debt/2026-12-09-session-reload-waits-on-held-search-silently.md) (PR #445 release review, the P3 filed with its approval) | Resolved in 2.19 (the held reload's `waiting` line); archived |
| Low | [Next Prompt suggestions as the optional instructions' second entry](../archive/tech-debt/2026-12-09-next-prompt-as-optional-instruction.md) (2.19 merge of #435 and #442) | Resolved in 2.19 by [drawings D9](../features/feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09) ([epic](../epics/epic-workshop-optional-instructions-d9-2026-12-09/README.md)); archived |
| Low | [Workshop image assets are never swept](2026-12-09-workshop-image-assets-are-never-swept.md) (ADR 2026-12-09 P10, deliberate) | Open |
| Low | [A Workshop image's thumbnail is tied to its image by name only](2026-12-09-workshop-image-thumbnail-tied-by-name.md) (PR #449 release review P3-2) | Identified |
| Low | [A staged image's file removed before dispatch goes as a line](2026-12-09-workshop-image-file-gone-before-dispatch.md) (PR #449 release review P3-6) | Identified |
| Low | ["Choose a model…" opens the header's picker through a DOM query](2026-12-09-workshop-choose-a-model-dom-query.md) (PR #449 release review P3-6) | Identified |
| Low | [A persona's measure search prints unrounded average gaps](2026-12-09-measure-search-unrounded-gaps.md) (2.18.0 release prep, Fable) | Identified |
| Medium | ["Never overwrite" renames are check-then-rename in VS Code's disk provider](2026-12-15-never-overwrite-rename-is-check-then-rename.md) (2.20 design check, P2-2) | Identified |
| Low–Medium | [New project files and saved reports are created owner-only (0600, folders 0700)](../archive/tech-debt/2026-12-16-new-files-and-reports-owner-only.md) (2.20.0 installed smoke) | Resolved in 2.21 by #502; archived |
| Low | [Create files: boundaries.test.ts doesn't pin the service's construction and callers](2026-12-15-create-files-boundary-pins.md) (#498 release review) | Identified |
| Low | [Create files: the prospective membership matcher is tested only against the mock catalog](2026-12-15-create-files-prospective-matcher-real-provider.md) (#498 release review) | Identified |
| Low | [Create files: recording the result after the disk change has no error handling](2026-12-15-create-files-unguarded-final-record.md) (#498 release review) | Identified |
| Low | [Create files: a transient fault during the checkpoint await refuses the card for good](2026-12-15-create-files-transient-fault-refuses-card.md) (#498 release review) | Identified |
| Low | [Create files: a Branch copy can Remove the source room's file](2026-12-15-create-files-branch-copy-removes-source-file.md) (#498 release review) | Identified |
| Low | [Saved reports: a search's bounds start only at its first readable report](2026-12-17-saved-report-search-bound-starts-late.md) (#508 release review P3-1) | Identified |
| Low | [Saved reports: a row a search issued but never sent can later go out at a stale revision](2026-12-17-saved-report-search-row-stale-revision.md) (#508 release review P3-2) | Identified |
| Low | [Saved reports: a delete made elsewhere clears the Assistant's save-failed warning](../archive/tech-debt/2026-12-17-saved-report-delete-clears-save-warning.md) (#508 release review P3-3) | Resolved in 2.21.1 (#522) |
| Low | [BYOK costs: "Last request in this window" never estimates a BYOK call](2026-12-17-byok-window-request-never-estimated.md) (#510 release review P3-1) | Identified |
| Low | [BYOK costs: a cancelled Proofread or Craft Flags run on the writer's key reads badly](2026-12-17-byok-cancelled-draft-edit-cost-wording.md) (#510 release review P3-2) | Identified |
| Low | [BYOK costs: estimates read "unavailable" until something loads the model catalog](2026-12-17-byok-estimates-wait-for-catalog.md) (#510 release review P3-3) | Identified |
| Low | [BYOK costs: settle what an upstream cost of exactly 0 reads](2026-12-17-byok-upstream-zero-wording.md) (#510 release review P3-4) | Identified |
| Low | [BYOK costs: the checked-in evidence predates the per-key wording](2026-12-17-byok-evidence-predates-per-key-wording.md) (#510 release review P3-5) | Identified |
| Low | [BYOK costs: files already over 500 lines grew](2026-12-17-byok-grew-files-over-500-lines.md) (#510 release review P3-6) | Identified |
| Low–Medium | [Decision Points flags *said*, *told* and *asked* as verbs to push](../archive/tech-debt/2026-12-22-decision-points-flags-said.md) (#89 design D6) | Resolved in 2.21 by #515; archived |
| **High** | [With the default settings, thinking can spend an Assistant tool's whole reply limit](../archive/tech-debt/2026-12-22-thinking-spends-the-whole-reply-limit.md) (2.21 lane F's live check). The defaults are the same in the published 2.19.0 and 2.20.0 | Resolved in 2.21 by #517; archived |
| Low | [Create is refused, with the wrong words, when a folder above the project reports no creation time](2026-12-22-create-refused-on-zero-creation-time.md) (#515 release review, separate P3) | Identified |
| Medium | [The Dictionary saves an all-thinking result as a lookup](../archive/tech-debt/2026-12-22-dictionary-saves-all-thinking-result.md) (#517 release review P3-1) | Resolved in 2.21 by #518; archived |
| Medium | [The Workshop keeps an all-thinking reply's host line, and pays to synthesize it](../archive/tech-debt/2026-12-22-workshop-keeps-host-line-and-synthesizes-it.md) (#517 release review P3-2) | Resolved in 2.21 by #518; archived |
| Low–Medium | [A higher output ceiling can be refused on a low OpenRouter balance](../archive/tech-debt/2026-12-22-higher-ceiling-can-be-refused-on-low-balance.md) (#517 release review P3-3) | Resolved in 2.21 by #518; archived |
| Low | [A refused request with a fixed ceiling still says to lower Max Tokens](../archive/tech-debt/2026-12-22-fixed-ceiling-402-names-max-tokens.md) (#518 release review P3) | Resolved in 2.21.1 (#522) |
| Low | [`parse5` 7.3.0 has a low-surrogate advisory (GHSA-wp8c-jm64-5g84)](2026-12-24-parse5-low-surrogate-advisory.md) (2.21.0 release prep, `npm audit`) | Open; contained by Find in chat's `try/catch`, left out of 2.21.0 |
| Low | [After a reload, the Assistant says "File unavailable" for a restored excerpt whose file exists](../archive/tech-debt/2026-12-24-assistant-file-unavailable-after-reload.md) (2.21.0 installed smoke; the same in 2.20.0) | Resolved in 2.21.1 (#519) |
| Low–Medium | [Opening a session from a newer version says "Try again"](../archive/tech-debt/2026-12-24-open-refused-session-says-try-again.md) (2.21.0 installed smoke) | Resolved in 2.21.1 (#522) |
| Low | [A reply's cost table breaks "OpenRouter" mid-word](../archive/tech-debt/2026-12-24-usage-table-breaks-openrouter-mid-word.md) (2.21.0 release artwork) | Resolved in 2.21.1 (#521) |
| Low–Medium | [The Reports tab cuts a row's last line, so its cost can be out of sight](../archive/tech-debt/2026-12-24-reports-tab-row-cuts-cost.md) (2.21.0 release artwork) | Resolved in 2.21.1 (#521) |
| Low | [After a restart, a whole-file excerpt is labelled with line numbers](../archive/tech-debt/2026-12-25-whole-file-excerpt-view-lost-on-restart.md) (#519's live check) | Resolved in 2.21.1 (#525) |
| Low | [In a narrow tab, a saved item's buttons sit in a wide empty box](2026-12-25-narrow-saved-rows-stretch-button-box.md) (#521's evidence) | Identified |
| Low–Medium | [Lists in rendered Markdown have no bullets or numbers](../archive/tech-debt/2026-12-28-markdown-lists-have-no-markers.md) (#523's evidence) | Resolved in 2.21.1 (#524) |
| Low | [Checklists in rendered Markdown lose their checkboxes](2026-12-28-markdown-checklists-lose-their-boxes.md) (#524's release review) | Identified |
| Low | [Stopping one waiting run stops the other, without saying so](2026-12-29-one-stop-ends-both-waiting-reloads.md) (#532 review) | Open |
| Low | [In a narrow sidebar, the title overlaps the OpenRouter balance](2026-12-28-narrow-sidebar-title-overlaps-balance.md) (2.21.1 installed smoke) | Identified |
| Low | [The model browser's selected filter is hard to read in a light sidebar](2026-12-28-model-browser-active-filter-contrast.md) (#61's design work) | Identified |
| Medium | [Writing tools: one registry, and the Workshop's four wrong descriptions](../archive/tech-debt/2026-12-19-writing-tool-registry.md) (Okey's extensibility question, 2026-12-19) | Resolved in 2.21 by #514; archived |
| Low | [The 2.20.0 lists of what needs 2.20.0 don't name a request cut off at the response limit](../archive/tech-debt/2026-12-17-cut-off-reason-missing-from-2-20-lists.md) (#512 release review P3-1) | Resolved in 2.20.0 release prep (`8fab3ac`); archived |
| Medium | [Save session says "Nothing to draft from yet" in a room with a conversation](../archive/tech-debt/2026-12-15-session-draft-nothing-to-draft-with-turns.md) (Okey, 2026-12-15; confirmed: a room that began with a Tools run and had no typed message) | **Resolved** in 2.20 by #496 |
| Low | [measure.search's omission hint is a fragment that invites dropping the defaults](../archive/tech-debt/2026-12-15-measure-search-omission-hint-fragment.md) (2.20 design check P3-9) | **Resolved** in 2.20 by #493 |
| Low | [The Assistant's "Choose file" button's accessible name doesn't start with its label](../archive/tech-debt/2026-12-09-assistant-choose-file-accessible-name.md) (2.18.0 installed smoke) | Resolved in 2.19 by [#453](https://github.com/okeylanders/prose-minion-vscode/pull/453) (design patches, item 1) |
| Low | [Remember a batch that was running when Workshop closed](2026-12-15-batch-checkpoint.md) | Open · #494 P3 item 1 |
| Low | [Handle Stop between a paid reply and its save](2026-12-15-batch-stop-after-reply.md) | Open · #494 P3 item 2 |
| Low | [Distinguish skipped requests from paid failures in batch receipts](2026-12-15-batch-refusal-words.md) | Open · #494 P3 item 3 |
| Low | [Keep authorized reports available when one reference is stale](2026-12-15-saved-records-partial-results.md) | Open · #494 P3 item 4 |
| Low | [Fit a whole saved item when the continuation consumes the remaining space](2026-12-15-saved-records-narrow-fit.md) | Open · #494 P3 item 6 |

## Review Guidance

- Review active debt when nearby code changes, not merely on a calendar.
- Archive completed and superseded documents promptly.
- Do not treat line count, abstraction count, or test coverage percentage as a
  defect without a concrete failure mode.
- When a broad item produces a specific actionable concern, split out the
  focused concern and narrow the parent document.

## Recently resolved

- [One home for the Lightbox reading codec's field decoders](../archive/tech-debt/2026-10-19-lightbox-codec-shared-field-decoders.md): `LightboxReadingFields.ts` is the only home; the reading, plot and craft codecs lost their private copies (Lightbox Slice 4H, 2026-10-23).

- [A maximal group D response](../archive/tech-debt/2026-10-20-lightbox-group-d-response-ceiling.md), and [a maximal group E response](../archive/tech-debt/2026-10-20-lightbox-group-e-response-ceiling.md), can exceed the per-group response cap: superseded. The response's length is an ask, a reply cut off at the 12,000-token output ceiling keeps its finished blocks, and measuring typical output stays with Slice 6 (Lightbox Slice 4H, epic decisions 38 and 40, 2026-10-23).

- [A spark set aside is saved only with the board's next save](../archive/tech-debt/2026-10-22-lightbox-spark-set-aside-saves-later.md): a set-aside, and its Undo, now rewrite the file that holds the board in place, with no new file (epic decision 35; Lightbox Slice 5A.1, 2026-10-22).

- [The Boards rail drops focus after a confirmed delete](../archive/tech-debt/2026-10-22-lightbox-boards-rail-focus-after-delete.md): focus moves to the next row's Delete, or the head's Name or Rename, once the row goes; a restore whose file is gone forgets the reload pointer (Lightbox Slice 5A.1, 2026-10-22).

- [The Opinion's citation basis hashes the digest's wording](../archive/tech-debt/2026-10-21-lightbox-opinion-basis-is-rendered-text.md): a citation's basis now hashes the cited item's canonical data, and every board records the basis rule's id (epic decision 25; Lightbox Slice 5A, 2026-10-22).

- [A closing quotation mark after a sentence's end counts as a sentence](../archive/tech-debt/2026-10-21-prose-sentences-closing-quote.md): a sentence now keeps the closing marks written directly after its end, and a lower-case speech tag continues its speech's sentence ([ADR 2026-10-21](../../docs/adr/2026-10-21-sentence-closing-marks.md); `epic/lightbox-sentence-rule`, 2026-10-21).

- [Webview CSS uses features above the declared Chromium 102 floor](../archive/tech-debt/2026-10-21-webview-css-above-chromium-102.md): the writer raised the floor to VS Code 1.82 (Chromium 114); scrollbar styling and `text-wrap: pretty` stay as graceful exceptions ([ADR 2026-10-21](../../docs/adr/2026-10-21-vscode-engine-floor.md), 2026-10-21).

- [Lightbox readings vanish when the chapter changes](../archive/tech-debt/2026-10-19-lightbox-stale-readings.md): readings carry onto the changed chapter, stale and re-checked (Lightbox Slice 3, 2026-10-19).

- [Rewind and Branch main smoke](../archive/tech-debt/2026-10-01-workshop-rewind-and-branch-main-smoke.md): all checks confirmed by Okey on 2026-10-02.

- [Rewind and Branch release preparation](../archive/tech-debt/2026-10-01-workshop-rewind-and-branch-release-preparation.md): v2.7.0 published on 2026-10-02.
