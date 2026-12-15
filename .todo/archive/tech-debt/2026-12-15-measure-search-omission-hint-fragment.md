# measure.search's omission hint is a fragment that invites dropping the defaults

**Date:** 2026-12-15
**Status:** **Resolved** in 2.20 by [#493](https://github.com/okeylanders/prose-minion-vscode/pull/493) (`d58e935`, 2026-12-15): the hint says to list every section wanted, with no XML fragment, and the sync test follows it with a fresh call. The release reviewer confirmed both completion criteria.
**Priority:** Low
**Found in:** the 2.20 design check (P3-9) and the release review of [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480#issuecomment-7725831547), which asked for this note before merge

## Problem

When a `measure.search` result leaves sections out (#83's `<section>` choice; the defaults are `summary` and `files`), it ends with:

> For omitted sections, start a new measure.search and include the sections you want. You can add `<section>context</section>` `<section>clusters</section>`.

`WorkshopMeasureCapability.ts` builds it from `omittedSections`. Two problems:

- **It's a fragment, not a whole call,** so it sits outside the family rule that every hint and continuation decodes as written.
- **"You can add" invites the persona to send only the named sections.** An explicit list replaces the defaults, so a persona that sends only `<section>context</section>` loses `summary` and `files`. `measure-capability.md` does teach "An explicit list replaces the defaults", which is why this is Low.

## Recommendation

Do one of these:
- **Write the complete fresh call.** The request's scopes and targets are in the measurement snapshot. Name every section the persona already had plus the omitted ones, so the hint decodes as written and the sync test can follow it.
- **Or change the words** to "list every section you want, for example `<section>summary</section><section>files</section><section>context</section>`".

Either way, add the hint to the measure prompt sync test's decoded forms.

## Related Files

- `packages/core/src/application/services/workshop/measure/WorkshopMeasureCapability.ts`, the omitted-sections line
- `packages/core/resources/system-prompts/workshop-personas/measure-capability.md`
- The measure prompt sync test
- [2.20 design check](../../releases/v2.20.0-design-check.md), P3-9

## Completion Criteria

- The hint is a complete call, or says to list every section wanted.
- A test sends the hint's call and gets the sections the persona had, plus the ones it asked for.
