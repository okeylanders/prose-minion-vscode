# Bound the total input to one Workshop counting measure

**Priority** Low (release review N-2). **Status** Open.

## Why this matters

`measure.stats`, `measure.flags`, `measure.frequency` and `measure.search` accept up to 100 sources of up to 1 MiB each. A single call can therefore admit 100 MiB of text. A broad group of notes or exports can keep the extension host busy while the writer is editing. The B3a benchmark for `measure.frequency` on one 1 MiB manuscript measured 0.921–1.655 seconds of synchronous analysis in three fresh processes. Latency for a large group still needs measurement. [B3a benchmark](https://github.com/okeylanders/prose-minion-vscode/pull/341) · [Release finding N-2](https://github.com/okeylanders/prose-minion-vscode/pull/342#issuecomment-7321227084)

## Follow-up

Measure extension-host latency and peak memory across realistic project groups. Use those results to choose an aggregate UTF-8 byte budget alongside the existing source-count and per-source limits in `PROMPT_BUDGETS.workshopMeasure`. Apply it to resolved text, including excerpts and Selected Text, before the synchronous measurement starts. Account for files that have grown since listing. The refusal should report the actual bytes and limit and suggest narrowing the group with `match`.

Exercise a mixed-source request at the limit and one byte over. Confirm the over-limit call avoids invoking the analysis service and logs only counts and outcomes. The existing single-file manuscript and 40-chapter group should still complete. The relevant code is in `packages/core/src/shared/constants/promptBudgets.ts`, `packages/core/src/application/services/projectScopes/ProjectScopeFiles.ts` and `packages/core/src/infrastructure/api/services/measurement/ProjectWorkshopMeasures.ts`.
