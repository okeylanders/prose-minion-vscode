# A File-Edit Card's Reason After an Applied or Partial Line

**Date Identified**: 2026-12-08
**Reviewed**: 2026-12-08
**Status**: Identified
**Priority**: Low. Nothing produces such a card today; only a stored card that already holds a reason on these states reaches it.
**Estimated Effort**: Small (one branch in one function, plus a test)

Found while building #76 ([PR #422](https://github.com/okeylanders/prose-minion-vscode/pull/422), merged into `release/v2.18.0` 2026-12-08, `bb75837`). The author flagged it and the release reviewer suggested a Low tech-debt line. It predates #76: the old wording had it too.

## Problem

`workshopFileEditCardWords(state, reason, outcomes)` puts the reason's words after the state's line for `applied` and `partial`. For every other state it shows the reason's words alone.

Two readings go wrong there:

- **Some reasons contradict the card.** Several reason lines end "so nothing changed". After "Some of the changes were applied in the editor; the rest were not. Save the file to keep them." that is false.
- **An unlisted reason reads as failure.** A reason the table doesn't know falls back to the generic "The change could not be made.", which follows "Applied in the editor…".

## Evidence

- `packages/core/src/shared/constants/workshopFileEditWords.ts`, `workshopFileEditCardWords` (the `applied` / `partial` branch).
- `ProjectFileEditGateway`'s `report()` gives these two states no reason, so neither the settlement nor the handler's answers carry one. The session codec still accepts a reason on them, so a stored card can.

## Smallest Credible Improvement

For `applied` and `partial`, show the state's line alone and ignore a stored reason (lean). The line already says what happened, and a partial card's operations say which parts did not land.

If a future producer wants to say why the rest of a partial card did not land, give it its own words ("The rest were not applied: …") rather than reusing the refusal lines.

## Risks and Tradeoffs

- Ignoring the reason hides it if something starts sending one. A test that pins "no producer sends a reason on these states" would make that a deliberate change.
- No session codec change: the field stays readable and is just not drawn.

## Related Files and Tests

- `packages/core/src/shared/constants/workshopFileEditWords.ts`
- `packages/core/src/__tests__/shared/constants/workshopFileEditWords.test.ts` (pins today's reason-appended line; update it with the fix)
- `packages/core/src/application/services/fileEdits/ProjectFileEditGateway.ts`
