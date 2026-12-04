# Tech debt: the Metrics tab merges same-named files across workspace roots

**Date:** 2026-12-01
**Status:** ✅ RESOLVED (2026-12-04, `sprint/debt-05-metrics-roots`). The resolver deduplicates by `hostFileIdentity`. Per-chapter stats come from the files as read; before, `analyzeMultipleFiles` found each again by its relative path, so both rows would have read the first root's file. Each file carries its root's name when several roots are open (`ch01.md · alice`). `MetricsTabMultiRoot.test.ts` pins before (1 chapter, 11 words) and after (2, 16) against `measure.stats`, plus an unchanged single root.
**Priority:** Low
**Found by:** the independent release review of Persona Measures step 1 (`docs/pr-reviews/persona-measures-step-1-release-review.md`, P3-4, on `epic/persona-measures`), by reading the code. No test shows it yet.

## Problem

`TextSourceResolver.resolveChapters` and `resolveManuscript` deduplicate files by their workspace-relative path, without the root (`packages/core/src/infrastructure/text/TextSourceResolver.ts`, around lines 96 and 127).

- **What goes wrong:** in a multi-root workspace where two roots both hold `ch01.md`, the Metrics tab counts one of them and silently drops the other.
- **Measures disagree:** the Workshop's `measure.*` family deduplicates by absolute host identity, so it counts both. In that layout, "every number matches the Metrics tab" fails, and the tab is the one that's wrong.

## Fix

- Deduplicate by absolute identity, as the measures and Passage Search do (`ProjectScopeFiles`).
- Name each file's root in the tab's chapter table when several roots are open, as `resource.catalog` names a file's workspace folder.
- Add a two-root test with *Alice*-style made-up files, and pin the before and after figures.

## Completion criteria

- [x] Two roots each holding `ch01.md` are both counted by the Metrics tab (test).
- [x] The tab's figures match `measure.stats` for the same group in that layout (test).
- [x] A single-root workspace's figures are unchanged (test).

## Related files

- `packages/core/src/infrastructure/text/TextSourceResolver.ts`
- `packages/core/src/application/handlers/domain/MetricsHandler.ts`
- `packages/core/src/application/services/projectScopes/` (on `epic/persona-measures`)
