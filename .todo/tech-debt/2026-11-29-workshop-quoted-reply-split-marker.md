# Preserve a literal reply marker in quoted writer text

**Date Identified**: 2026-11-29
**Reviewed**: 2026-11-29
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small prompt or escaping change and parser fixtures.

## Problem

A persona can reproduce a writer’s excerpt with `<prose-minion-split/>` alone on a line. Outside a Markdown code fence the parser consumes that line as a separator. With enough text on both sides it creates two bubbles. Shorter passages can lose the literal marker even when they remain one bubble. [PR #333](https://github.com/okeylanders/prose-minion-vscode/pull/333)

## Recommendation

Define a literal representation the persona can use for quoted source, such as the existing fenced form. Include the convention in the split instructions and check it against the parser. Ordinary quotation marks on neighboring lines do not identify the marker as literal.

## Related Files

- [workshopReplyParts.ts](../../packages/core/src/utils/workshopReplyParts.ts)
- [workshopReplyParts.test.ts](../../packages/core/src/__tests__/utils/workshopReplyParts.test.ts)
- [workshopReplySplitPromptSync.test.ts](../../packages/core/src/__tests__/architecture/workshopReplySplitPromptSync.test.ts)

## Completion Criteria

A quoted-source fixture using the documented literal form retains the marker and stays in one part in streaming and settled views. An intentional standalone separator still produces a boundary between two sufficiently long passages.
