# Create files: boundaries.test.ts doesn't pin the service's construction and callers

**Date:** 2026-12-15
**Status:** Identified
**Priority:** Low
**Found in:** [#498 release review](https://github.com/okeylanders/prose-minion-vscode/pull/498#issuecomment-7751524941) (P3; a note was asked for before merge)

## Problem

ADR 2026-11-05 D15 says the architecture guard pins `ProjectFileCreateService`'s construction, its callers and the mutating port. Today `new ProjectFileCreateService` appears only in `apps/vscode-extension/src/extension.ts`, and only `WorkshopProjectFileAction.ts` calls `.create` or `.remove`. But `boundaries.test.ts` pins only `ProjectFileHost`'s owner, the host's `publish` and `trash`, no filesystem writes in Workshop modules, and the barrel and `CoreServices` field. Nothing stops a second construction or a new caller from slipping in.

## Recommendation

Add closed lists to `boundaries.test.ts`: the one file allowed to construct `ProjectFileCreateService`, and the one module allowed to call `create` and `remove`. Each new entry is then a deliberate edit, as for the other services.

## Related Files

`packages/core/src/__tests__/architecture/boundaries.test.ts`, `ProjectFileCreateService`, `WorkshopProjectFileAction.ts`, `apps/vscode-extension/src/extension.ts`

## Completion Criteria

The guard fails on a second construction or a new caller, with a test for each.
