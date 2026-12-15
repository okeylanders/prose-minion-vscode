# Keep authorized reports available when one reference is stale

**Identified and reviewed on 2026-12-15** · Low priority · Open · [#494 release review, P3 item 4](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

## Problem

One ambiguous group entry can cause the entire catalog request to fail. A stale id in a multi-report read can also hide valid results. A report deleted from an otherwise valid location already counts as unavailable.

[Implementation reviewed at 35e96ec2b, `WorkshopSavedRecords`](https://github.com/okeylanders/prose-minion-vscode/blob/35e96ec2b0fe63a382944226b2a2578e9012b679/packages/core/src/application/services/workshop/saved/WorkshopSavedRecords.ts)

## Proposed change

Separate a single missing or ambiguous result from failures that invalidate the whole request. Return only items whose identity and scope still check out. Preserve the refusal on a workspace change or an incomplete authority check. Never identify a second root through an error.

## Completion criteria

Use a two-root group with duplicate names and a distinct authorized file. Mix a stale id with readable ids. Test a concurrent folder change. Verify counts and continuations without exposing the ambiguous file, hidden roots or out-of-scope text.
