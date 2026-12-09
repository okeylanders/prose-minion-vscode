# Kickoff prompt: Recommended Next Prompt (2.19, lane C, #75)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

**Spec:** the [#75 note](../../features/feature-workshop-recommended-next-prompt/README.md). Q1–Q3 and R1–R7 are decided (Okey, 2026-12-08); build them as written, and its completion criteria are the tests. Read **Workshop Trailer Outcomes**, **Workshop Memory Index and Suggestion Level** (a setting-gated prompt section and the system-message rebuild), **Workshop Composer `@` Mentions** (Tab's rules) and **Workshop Selected Text** (the composer's restore rule) in `AGENTS.md`, and ADR 2026-12-04.

- **Slice 0:** an addendum to ADR 2026-12-04, not a new ADR: the trailer, its bounds in `PROMPT_BUDGETS.workshopNextPrompt`, the runs that may carry it (host and guest replies; never an edit offer's answer or a search-results delivery), the `nextPrompt` turn field (optional, exact, no `schemaVersion` bump, an authentic pre-field fixture), the `trailerOutcomes` side and its closed drop reasons, the setting, and the export and recall omission.
- **Slice 1, host.** The trailer joins `extractWorkshopReplyControls`' one pass; a new drop reason doesn't compile until `WorkshopTrailerDropReasons` maps it and the trailer-outcome words give it a phrase. The prompt section is gated by `proseMinion.workshop.nextPrompt.suggestions` through the system-message rebuild. `workshopTurnForWebview` sends the webview the neutralized, bounded text (R6 and the note's Safety section).
- **Slice 2, composer.** R2's ghost is derived, never an event. R3's placeholder and hint, R4's keys. Keep the `@` list's Tab rule and IME rule exactly; tests for each case in the note. Screenshots at 760 and 1240 px, both themes.
- **Lane D runs beside you** (`epic/workshop-drawings`): it also adds a setting-gated persona prompt section. Whoever lands second keeps both entries (ground rules, "Shared with other lanes").
- **Lane E (images, later) builds on your composer.** Keep the placeholder and hint logic in a pure util, so an image pill above the composer doesn't need to change it.
- Help: `packages/core/resources/help/workshop.md` and `help/index.json`; regenerate the tables (the manifest changes). `AGENTS.md` gets a short **Workshop Recommended Next Prompt** section.

## Done

Three slices merged into `epic/workshop-next-prompt`; the release PR APPROVED and merged; the note's criteria checked and its status updated; `live-pass.md` complete (a persona suggests; Tab, Escape, the `@` list; a reload and a Rewind; the setting off).
