# Create files: recording the result after the disk change has no error handling

**Date:** 2026-12-15
**Status:** Identified
**Priority:** Low
**Found in:** [#498 release review](https://github.com/okeylanders/prose-minion-vscode/pull/498#issuecomment-7751524941) (P3; a note was asked for before merge)

## Problem

In `WorkshopProjectFileAction.ts` (around line 101), `context.record(final, true)` runs the full codec after publish or trash, outside a `try`. Every settle shape the reviewer found passes the codec. But if one ever threw, no answer would be posted, and the card would stay "Creating…" (or "Removing…") until the room was reopened, when it reads `unknown`. That's honest, but stuck in the meantime.

## Recommendation

Wrap the final record. If it throws, log the closed reason, post the card's `unknown` state with the host's words, and leave the durable checkpoint as written, so a reopen reads `unknown` as today. Add a test with a codec that throws on the settle shape.

## Related Files

`packages/core/src/application/handlers/domain/workshop/WorkshopProjectFileAction.ts`

## Completion Criteria

A throwing record leaves the card `unknown`, never stuck on Creating or Removing, with a test.
