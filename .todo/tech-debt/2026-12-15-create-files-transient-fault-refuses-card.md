# Create files: a transient fault during the checkpoint await refuses the card for good

**Date:** 2026-12-15
**Status:** Identified
**Priority:** Low
**Found in:** [#498 release review](https://github.com/okeylanders/prose-minion-vscode/pull/498#issuecomment-7751524941) (P3; a note was asked for before merge)

## Problem

`ProjectFileCreateService.mutate` checks `after = fault()` once its durable checkpoint is read back. A transient fault in that window settles as terminal `refused`: an authority-epoch move from a setting change, a briefly unavailable host, or a momentary second workspace root. Only `checkpoint` and `busy` put the card back to pending. ADR D18 treats a known refusal as terminal, but a transient `unavailable` isn't a known refusal: the writer loses Create for a fault that has already passed.

## Recommendation

Split transient faults (`unavailable`, an epoch move, `one-folder` appearing mid-await) from known refusals. A transient fault puts the card back to `pending` with the host's words, so the writer can press Create again, as `busy` does today. Record the choice in ADR 2026-11-05 D18. Add tests for each transient fault.

## Related Files

`ProjectFileCreateService.ts` (`mutate`), ADR 2026-11-05 D18, `shared/constants/workshopFileEditWords.ts`

## Completion Criteria

A transient fault during the checkpoint await restores the pending card, with tests, and D18 says so.
