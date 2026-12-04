# Cadence Listen: straight single quotes in report sections fail closed

**Status:** Open
**Priority:** Low
**Found in:** PR #359 review (Cadence Listen passage reading)

## Problem

A report section may quote several fragments in separate single-quoted
spans (`allowMultipleSingleQuotedSpans` in `passageSearchQuotedSpans`).
With straight marks (`'`) two readings stay ambiguous, and the check
withholds the whole section as `unreadableQuote`:

- a first quotation ending in `s` followed by a space and a word
  (`'looked down at his' then 'she stopped'`): the closing mark could be a
  plural possessive;
- a bare plural possessive after a quotation (`'she stopped' meets the
  guests' silence`).

Curly single marks and double marks read correctly in both cases. The
section is never shown unverified, and the sidebar names the reason under
**Why sections were left out**, so the cost is a lost section the writer
paid for, not a wrong one.

## What was done in PR #359

The packaged prompt now asks for curly or double marks around quoted
fragments in sections. No change to the check: weakening it would let a
quotation go unverified.

## If it recurs

Count `unreadableQuote` omissions in real readings before changing
anything. Options, in order of preference:

1. Strengthen the prompt's wording or its worked example.
2. Normalize a section's straight single quotes only when exactly one
   pairing verifies every span against the cited sentences, and fail
   closed otherwise.

## Related files

- `packages/core/src/infrastructure/api/services/search/passage/PassageSearchOrganizeChecks.ts`
- `packages/core/src/infrastructure/api/services/cadenceListen/CadenceListenReplyCodec.ts`
- `packages/core/resources/system-prompts/cadence-listen/00-cadence-listen.md`

## Done when

Either real readings show the omission is rare enough to close this, or a
fail-closed disambiguation lands with tests for both cases above.
