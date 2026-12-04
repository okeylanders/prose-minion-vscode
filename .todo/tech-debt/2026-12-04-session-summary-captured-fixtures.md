# Capture the pre-summary session fixtures from a released build

**Date Identified**: 2026-12-04
**Reviewed**: 2026-12-04
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small (one capture from v2.17.0, one test change)
**Source**: [Release review of PR #406, P3-4](https://github.com/okeylanders/prose-minion-vscode/pull/406#issuecomment-7423872095)

## Problem

`workshop-session-v2-before-description.json` and its rolling twin are byte copies of the existing `workshop-session-v2-before-go-to*.json` fixtures. Those files predate the `description` field, so they do prove that a session without it keeps reading, but they were not saved by v2.17.0, the last release before the field. A field v2.17.0 added and the older fixtures lack would go untested.

## Recommendation

Save a named session and a rolling checkpoint with the v2.17.0 Marketplace build (made-up *Alice* text), replace the two copies with those files, and say in each test where they came from, as ADR 2026-07-30 asks.

## Related Files

- `packages/core/src/__tests__/fixtures/workshop-session-v2-before-description.json`
- `packages/core/src/__tests__/fixtures/workshop-session-v2-before-description-rolling.json`
- The test that reads them: `packages/core/src/__tests__/application/services/workshop/session/WorkshopSessionDescription.test.ts`

## Completion Criteria

- Both fixtures were saved by v2.17.0 and differ from the go-to fixtures.
- The reading tests pass on them, and their comments name the build.
